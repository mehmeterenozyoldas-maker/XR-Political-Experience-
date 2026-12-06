import * as THREE from 'three';
import * as Tone from 'tone';

export type SoloSide = 'both' | 'user1' | 'user2';

export type FoleyType =
  | 'hover'
  | 'click'
  | 'switch'
  | 'scroll'
  | 'drawerOpen'
  | 'drawerClose'
  | 'confirm'
  | 'censorGlitch';

export interface AudioMixerState {
  initialized: boolean;
  unlocked: boolean;
  muted: boolean;
  masterVolume: number; // 0.0 - 1.0
  soloSide: SoloSide;
  stemsLevel: number; // 0.0 - 1.0
  foleyLevel: number; // 0.0 - 1.0
}

export interface BustAcousticTelemetry {
  score: number;
  cutoffHz: number;
  bitDepth: number;
  glitchActive: boolean;
}

export interface AcousticTelemetry {
  user1: BustAcousticTelemetry;
  user2: BustAcousticTelemetry;
  empathyDelta: number;
}

const FOLEY_URLS = {
  tickA: '/audio/foley/tick_001.wav',
  tickB: '/audio/foley/tick_002.wav',
  clickA: '/audio/foley/click_001.wav',
  clickB: '/audio/foley/click_003.wav',
  switchA: '/audio/foley/switch_001.wav',
  toggleA: '/audio/foley/toggle_001.wav',
  scroll: '/audio/foley/scroll_001.wav',
  open: '/audio/foley/open_001.wav',
  close: '/audio/foley/close_001.wav',
  glassA: '/audio/foley/glass_001.wav',
  glassB: '/audio/foley/glass_003.wav',
  confirm: '/audio/foley/confirmation_001.wav',
  select: '/audio/foley/select_002.wav',
  glitchA: '/audio/foley/glitch_001.wav',
  glitchB: '/audio/foley/glitch_002.wav',
  error: '/audio/foley/error_002.wav',
} as const;

type FoleyBufferKey = keyof typeof FOLEY_URLS;

const STEM_U1_URL = '/audio/stems/stem_u1_pad.wav';
const STEM_U2_URL = '/audio/stems/stem_u2_pad.wav';

export function triggerHapticPulse(intensity = 0.6, durationMs = 120) {
  if (typeof navigator !== 'undefined' && 'getGamepads' in navigator) {
    try {
      const gamepads = navigator.getGamepads();
      for (const gp of gamepads) {
        if (!gp) continue;
        if (gp.hapticActuators && gp.hapticActuators.length > 0) {
          gp.hapticActuators[0].pulse(Math.min(1, Math.max(0, intensity)), durationMs);
        } else if ((gp as unknown as { vibrationActuator?: any }).vibrationActuator) {
          (gp as unknown as { vibrationActuator: any }).vibrationActuator.playEffect('dual-rumble', {
            startDelay: 0,
            duration: durationMs,
            weakMagnitude: intensity,
            strongMagnitude: intensity,
          });
        }
      }
    } catch {
      // Ignore unsupported gamepad haptics
    }
  }

  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(durationMs);
    } catch {
      // Ignore mobile fallback errors
    }
  }
}

function computeBustProfile(rawScore: number | null): BustAcousticTelemetry & { crusherWet: number } {
  const score = Math.max(0, Math.min(100, rawScore ?? 65));
  let cutoffHz = 260 + Math.pow(score / 100, 2.25) * 13740;
  if (score < 30) {
    cutoffHz = Math.min(cutoffHz, 560);
  } else if (score < 45) {
    cutoffHz = Math.min(cutoffHz, 1550);
  }

  const bitDepth =
    score >= 68 ? 16 : Math.max(4, Math.round(4 + ((score - 10) / 58) * 12));
  const crusherWet =
    score >= 68 ? 0 : Math.min(0.85, Math.max(0, (68 - score) / 68));

  return {
    score,
    cutoffHz: Math.round(cutoffHz),
    bitDepth,
    glitchActive: score < 45,
    crusherWet,
  };
}

class SpatialAudioEngine {
  private mixerState: AudioMixerState = {
    initialized: false,
    unlocked: false,
    muted: false,
    masterVolume: 0.75,
    soloSide: 'both',
    stemsLevel: 0.85,
    foleyLevel: 0.85,
  };

  private telemetry: AcousticTelemetry = {
    user1: { score: 75, cutoffHz: 7450, bitDepth: 16, glitchActive: false },
    user2: { score: 45, cutoffHz: 1550, bitDepth: 11, glitchActive: false },
    empathyDelta: 30,
  };

  private subscribers = new Set<() => void>();

  private masterLimiter: Tone.Limiter | null = null;
  private masterGain: Tone.Gain | null = null;
  private stemsBus: Tone.Gain | null = null;
  private foleyBus: Tone.Gain | null = null;

  // User 1 HRTF Chain (Left Bust)
  private u1Panner: Tone.Panner3D | null = null;
  private u1SoloGain: Tone.Gain | null = null;
  private u1StutterGain: Tone.Gain | null = null;
  private u1Filter: Tone.Filter | null = null;
  private u1Crusher: Tone.BitCrusher | null = null;
  private u1Player: Tone.Player | null = null;
  private u1Synth: Tone.PolySynth | null = null;

  // User 2 HRTF Chain (Right Bust)
  private u2Panner: Tone.Panner3D | null = null;
  private u2SoloGain: Tone.Gain | null = null;
  private u2StutterGain: Tone.Gain | null = null;
  private u2Filter: Tone.Filter | null = null;
  private u2Crusher: Tone.BitCrusher | null = null;
  private u2Player: Tone.Player | null = null;
  private u2Synth: Tone.PolySynth | null = null;

  // Center Empathy Bridge Harmonic Layer
  private bridgePanner: Tone.Panner3D | null = null;
  private bridgeDelay: Tone.FeedbackDelay | null = null;
  private bridgeSynth: Tone.PolySynth | null = null;

  // Bundled CC0 Foley Buffers
  private foleyBuffers = new Map<FoleyBufferKey, Tone.ToneAudioBuffer>();
  private loadingPromise: Promise<void> | null = null;
  private stemsStarted = false;
  private pulseClock = 0;
  private pulseStep = 0;
  private glitchClock = 0;
  private lastHoverAt = 0;
  private lastTelemetryEmitAt = 0;

  private pos1: [number, number, number] = [-1.72, 2.58, -1.85];
  private pos2: [number, number, number] = [1.72, 2.58, -1.85];
  private bridgePos: [number, number, number] = [0, 2.32, -2.25];

  // Pre-allocated scratch vectors for 0-GC listener camera sync
  private scratchPos = new THREE.Vector3();
  private scratchQuat = new THREE.Quaternion();
  private scratchFwd = new THREE.Vector3();
  private scratchUp = new THREE.Vector3();

  public subscribe = (listener: () => void): (() => void) => {
    this.subscribers.add(listener);
    return () => {
      this.subscribers.delete(listener);
    };
  };

  private notify() {
    this.subscribers.forEach((cb) => cb());
  }

  public getMixerState = (): AudioMixerState => {
    return this.mixerState;
  };

  public getTelemetry = (): AcousticTelemetry => {
    return this.telemetry;
  };

  private updateMixerState(patch: Partial<AudioMixerState>) {
    this.mixerState = { ...this.mixerState, ...patch };
    this.applyMixerGains();
    this.notify();
  }

  private buildGraphIfNeeded() {
    if (this.mixerState.initialized || typeof window === 'undefined') return;

    try {
      this.masterLimiter = new Tone.Limiter(-2).toDestination();
      this.masterGain = new Tone.Gain(
        this.mixerState.muted ? 0 : this.mixerState.masterVolume
      ).connect(this.masterLimiter);

      this.stemsBus = new Tone.Gain(this.mixerState.stemsLevel).connect(this.masterGain);
      this.foleyBus = new Tone.Gain(this.mixerState.foleyLevel).connect(this.masterGain);

      // User 1 HRTF Bust Chain
      this.u1Panner = new Tone.Panner3D({
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 1.5,
        rolloffFactor: 0.7,
        positionX: this.pos1[0],
        positionY: this.pos1[1],
        positionZ: this.pos1[2],
      }).connect(this.stemsBus);

      this.u1SoloGain = new Tone.Gain(1).connect(this.u1Panner);
      this.u1StutterGain = new Tone.Gain(1).connect(this.u1SoloGain);
      this.u1Filter = new Tone.Filter({
        type: 'lowpass',
        frequency: 7450,
        Q: 1.5,
        rolloff: -24,
      }).connect(this.u1StutterGain);

      let u1Target: Tone.ToneAudioNode = this.u1Filter;
      try {
        this.u1Crusher = new Tone.BitCrusher(16).connect(this.u1Filter);
        this.u1Crusher.wet.value = 0;
        u1Target = this.u1Crusher;
      } catch {
        this.u1Crusher = null;
      }

      this.u1Player = new Tone.Player({
        url: STEM_U1_URL,
        loop: true,
        fadeIn: 0.8,
        volume: -5,
      }).connect(u1Target);

      this.u1Synth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.45, decay: 0.4, sustain: 0.55, release: 1.6 },
        volume: -17,
      }).connect(u1Target);

      // User 2 HRTF Bust Chain
      this.u2Panner = new Tone.Panner3D({
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 1.5,
        rolloffFactor: 0.7,
        positionX: this.pos2[0],
        positionY: this.pos2[1],
        positionZ: this.pos2[2],
      }).connect(this.stemsBus);

      this.u2SoloGain = new Tone.Gain(1).connect(this.u2Panner);
      this.u2StutterGain = new Tone.Gain(1).connect(this.u2SoloGain);
      this.u2Filter = new Tone.Filter({
        type: 'lowpass',
        frequency: 1550,
        Q: 1.6,
        rolloff: -24,
      }).connect(this.u2StutterGain);

      let u2Target: Tone.ToneAudioNode = this.u2Filter;
      try {
        this.u2Crusher = new Tone.BitCrusher(12).connect(this.u2Filter);
        this.u2Crusher.wet.value = 0.2;
        u2Target = this.u2Crusher;
      } catch {
        this.u2Crusher = null;
      }

      this.u2Player = new Tone.Player({
        url: STEM_U2_URL,
        loop: true,
        fadeIn: 0.8,
        volume: -5,
      }).connect(u2Target);

      this.u2Synth = new Tone.PolySynth(Tone.FMSynth, {
        harmonicity: 2,
        modulationIndex: 1.5,
        envelope: { attack: 0.3, decay: 0.4, sustain: 0.45, release: 1.4 },
        volume: -18,
      }).connect(u2Target);

      // Empathy Bridge Center Harmonic Arpeggio Bus
      this.bridgePanner = new Tone.Panner3D({
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 1.8,
        rolloffFactor: 0.55,
        positionX: this.bridgePos[0],
        positionY: this.bridgePos[1],
        positionZ: this.bridgePos[2],
      }).connect(this.stemsBus);

      this.bridgeDelay = new Tone.FeedbackDelay({
        delayTime: 0.375,
        feedback: 0.28,
        wet: 0.35,
      }).connect(this.bridgePanner);

      this.bridgeSynth = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'sine' },
        envelope: { attack: 0.08, decay: 0.35, sustain: 0.25, release: 1.2 },
        volume: -19,
      }).connect(this.bridgeDelay);

      this.mixerState = { ...this.mixerState, initialized: true };
      this.preloadFoleyBuffers();
      this.applyMixerGains();
      this.notify();
    } catch (err) {
      console.warn('SpatialAudioEngine graph init error:', err);
    }
  }

  private preloadFoleyBuffers() {
    if (this.loadingPromise) return;
    this.loadingPromise = Promise.all(
      (Object.keys(FOLEY_URLS) as FoleyBufferKey[]).map(
        (key) =>
          new Promise<void>((resolve) => {
            try {
              const buffer = new Tone.ToneAudioBuffer(
                FOLEY_URLS[key],
                () => {
                  this.foleyBuffers.set(key, buffer);
                  resolve();
                },
                () => resolve()
              );
            } catch {
              resolve();
            }
          })
      )
    ).then(() => undefined);
  }

  public async unlockAndStart(): Promise<void> {
    this.buildGraphIfNeeded();
    try {
      await Tone.start();
      const ctx = Tone.getContext();
      if (ctx.state !== 'running') {
        await ctx.resume();
      }
      if (!this.mixerState.unlocked) {
        this.mixerState = { ...this.mixerState, unlocked: true };
        this.notify();
      }

      await Tone.loaded();
      if (!this.stemsStarted) {
        if (this.u1Player && this.u1Player.loaded && this.u1Player.state !== 'started') {
          this.u1Player.start();
        }
        if (this.u2Player && this.u2Player.loaded && this.u2Player.state !== 'started') {
          this.u2Player.start();
        }
        this.stemsStarted = true;
      }
    } catch {
      // Browser autoplay restriction until next user gesture
    }
  }

  public startAmbientSpatialDrone() {
    void this.unlockAndStart();
  }

  private applyMixerGains() {
    const now = Tone.now();
    const targetMaster = this.mixerState.muted ? 0 : this.mixerState.masterVolume;

    if (this.masterGain) {
      this.masterGain.gain.rampTo(targetMaster, 0.08, now);
    }
    if (this.stemsBus) {
      this.stemsBus.gain.rampTo(this.mixerState.stemsLevel, 0.08, now);
    }
    if (this.foleyBus) {
      this.foleyBus.gain.rampTo(this.mixerState.foleyLevel, 0.08, now);
    }

    const u1Level = this.mixerState.soloSide === 'user2' ? 0.0 : 1.0;
    const u2Level = this.mixerState.soloSide === 'user1' ? 0.0 : 1.0;

    if (this.u1SoloGain) {
      this.u1SoloGain.gain.rampTo(u1Level, 0.1, now);
    }
    if (this.u2SoloGain) {
      this.u2SoloGain.gain.rampTo(u2Level, 0.1, now);
    }
  }

  public setMasterVolume(volume: number) {
    const clamped = Math.max(0, Math.min(1, Math.round(volume * 20) / 20));
    this.updateMixerState({
      masterVolume: clamped,
      muted: clamped <= 0 ? true : this.mixerState.muted && clamped > 0 ? false : this.mixerState.muted,
    });
  }

  public toggleMute() {
    void this.unlockAndStart();
    this.updateMixerState({ muted: !this.mixerState.muted });
  }

  public setMuted(muted: boolean) {
    if (!muted) void this.unlockAndStart();
    this.updateMixerState({ muted });
  }

  public setSoloSide(soloSide: SoloSide) {
    this.updateMixerState({ soloSide });
  }

  public setStemsLevel(level: number) {
    this.updateMixerState({ stemsLevel: Math.max(0, Math.min(1, level)) });
  }

  public setFoleyLevel(level: number) {
    this.updateMixerState({ foleyLevel: Math.max(0, Math.min(1, level)) });
  }

  public setBustPositions(
    pos1: [number, number, number],
    pos2: [number, number, number],
    bridgePos: [number, number, number] = [0, 2.32, -2.25]
  ) {
    this.pos1 = pos1;
    this.pos2 = pos2;
    this.bridgePos = bridgePos;

    if (this.u1Panner) this.u1Panner.setPosition(pos1[0], pos1[1], pos1[2]);
    if (this.u2Panner) this.u2Panner.setPosition(pos2[0], pos2[1], pos2[2]);
    if (this.bridgePanner) this.bridgePanner.setPosition(bridgePos[0], bridgePos[1], bridgePos[2]);
  }

  public updateListenerPose(camera: THREE.Camera) {
    if (!this.mixerState.initialized || !this.mixerState.unlocked) return;

    try {
      camera.getWorldPosition(this.scratchPos);
      camera.getWorldQuaternion(this.scratchQuat);
      this.scratchFwd.set(0, 0, -1).applyQuaternion(this.scratchQuat).normalize();
      this.scratchUp.set(0, 1, 0).applyQuaternion(this.scratchQuat).normalize();

      const listener = Tone.getListener();
      listener.positionX.value = this.scratchPos.x;
      listener.positionY.value = this.scratchPos.y;
      listener.positionZ.value = this.scratchPos.z;
      listener.forwardX.value = this.scratchFwd.x;
      listener.forwardY.value = this.scratchFwd.y;
      listener.forwardZ.value = this.scratchFwd.z;
      listener.upX.value = this.scratchUp.x;
      listener.upY.value = this.scratchUp.y;
      listener.upZ.value = this.scratchUp.z;
    } catch {
      // Ignore transient WebAudio listener errors
    }
  }

  public updateCensorshipDampening(
    score1: number | null,
    score2: number | null,
    delta = 0.016
  ) {
    const p1 = computeBustProfile(score1);
    const p2 = computeBustProfile(score2);
    const empathyDelta = Math.round(Math.abs(p1.score - p2.score));

    const changed =
      Math.abs(this.telemetry.user1.score - p1.score) >= 0.5 ||
      Math.abs(this.telemetry.user2.score - p2.score) >= 0.5 ||
      this.telemetry.empathyDelta !== empathyDelta;

    this.telemetry = {
      user1: {
        score: p1.score,
        cutoffHz: p1.cutoffHz,
        bitDepth: p1.bitDepth,
        glitchActive: p1.glitchActive,
      },
      user2: {
        score: p2.score,
        cutoffHz: p2.cutoffHz,
        bitDepth: p2.bitDepth,
        glitchActive: p2.glitchActive,
      },
      empathyDelta,
    };

    const nowMs = performance.now();
    if (changed && nowMs - this.lastTelemetryEmitAt > 120) {
      this.lastTelemetryEmitAt = nowMs;
      this.notify();
    }

    if (!this.mixerState.initialized || !this.mixerState.unlocked) return;

    const now = Tone.now();
    try {
      if (this.u1Filter) {
        this.u1Filter.frequency.rampTo(p1.cutoffHz, 0.25, now);
        this.u1Filter.Q.rampTo(p1.score < 45 ? 3.2 : 1.4, 0.25, now);
      }
      if (this.u1Crusher) {
        this.u1Crusher.bits.value = p1.bitDepth;
        this.u1Crusher.wet.rampTo(p1.crusherWet, 0.25, now);
      }

      if (this.u2Filter) {
        this.u2Filter.frequency.rampTo(p2.cutoffHz, 0.25, now);
        this.u2Filter.Q.rampTo(p2.score < 45 ? 3.4 : 1.4, 0.25, now);
      }
      if (this.u2Crusher) {
        this.u2Crusher.bits.value = p2.bitDepth;
        this.u2Crusher.wet.rampTo(p2.crusherWet, 0.25, now);
      }

      this.stepGenerativeMusic(delta, p1.score, p2.score, empathyDelta);
      this.stepCensorshipGlitchGate(delta, p1.score, p2.score);
    } catch {
      // Ignore timing jitter during initialization
    }
  }

  private stepGenerativeMusic(
    delta: number,
    score1: number,
    score2: number,
    empathyDelta: number
  ) {
    if (this.mixerState.muted || this.mixerState.stemsLevel <= 0.01) return;

    this.pulseClock += delta;
    if (this.pulseClock < 1.35) return;
    this.pulseClock = 0;
    this.pulseStep = (this.pulseStep + 1) % 8;

    // Harmonic beds anchored to each bust + bridge empathy interval
    const u1Notes =
      score1 >= 65
        ? ['A3', 'E4', 'G4', 'B4']
        : score1 >= 45
          ? ['A3', 'C4', 'E4', 'G4']
          : ['A2', 'Bb2', 'Eb3', 'A2'];
    const u2Notes =
      score2 >= 65
        ? ['E4', 'B4', 'D5', 'F#5']
        : score2 >= 45
          ? ['E3', 'G3', 'B3', 'D4']
          : ['E2', 'F2', 'Bb2', 'E2'];

    if (this.pulseStep % 2 === 0 && this.u1Synth && this.mixerState.soloSide !== 'user2') {
      const note = u1Notes[(this.pulseStep / 2) % u1Notes.length];
      this.u1Synth.triggerAttackRelease(note, 1.8, undefined, 0.45);
    }

    if (this.pulseStep % 2 === 1 && this.u2Synth && this.mixerState.soloSide !== 'user1') {
      const note = u2Notes[Math.floor(this.pulseStep / 2) % u2Notes.length];
      this.u2Synth.triggerAttackRelease(note, 1.5, undefined, 0.42);
    }

    if (this.bridgeSynth && this.mixerState.soloSide === 'both') {
      const bridgeScale =
        empathyDelta <= 15
          ? ['A4', 'E5', 'B5', 'G5']
          : empathyDelta <= 35
            ? ['A4', 'C5', 'E5', 'D5']
            : ['A4', 'Bb4', 'Eb5', 'F#4'];
      const note = bridgeScale[this.pulseStep % bridgeScale.length];
      this.bridgeSynth.triggerAttackRelease(note, 0.65, undefined, 0.35);
    }
  }

  private stepCensorshipGlitchGate(delta: number, score1: number, score2: number) {
    this.glitchClock += delta;
    if (this.glitchClock < 0.09) return;
    this.glitchClock = 0;

    if (this.u1StutterGain) {
      if (score1 < 45 && this.mixerState.soloSide !== 'user2') {
        const dropChance = ((45 - score1) / 45) * 0.42;
        const gate = Math.random() < dropChance ? 0.14 + Math.random() * 0.25 : 1.0;
        this.u1StutterGain.gain.rampTo(gate, 0.025);
      } else {
        this.u1StutterGain.gain.rampTo(1.0, 0.08);
      }
    }

    if (this.u2StutterGain) {
      if (score2 < 45 && this.mixerState.soloSide !== 'user1') {
        const dropChance = ((45 - score2) / 45) * 0.45;
        const gate = Math.random() < dropChance ? 0.12 + Math.random() * 0.25 : 1.0;
        this.u2StutterGain.gain.rampTo(gate, 0.025);
      } else {
        this.u2StutterGain.gain.rampTo(1.0, 0.08);
      }
    }
  }

  private playBufferSample(
    key: FoleyBufferKey,
    gainLevel = 0.5,
    playbackRate = 1.0,
    filterHz = 12000
  ) {
    if (!this.mixerState.unlocked || !this.foleyBus || this.mixerState.muted) return;
    const buffer = this.foleyBuffers.get(key);
    if (!buffer || !buffer.loaded) return;

    try {
      const source = new Tone.ToneBufferSource({
        url: buffer,
        playbackRate,
        onended: () => {
          source.dispose();
          localGain.dispose();
          localFilter.dispose();
        },
      });
      const localFilter = new Tone.Filter(filterHz, 'lowpass');
      const localGain = new Tone.Gain(gainLevel);

      source.connect(localFilter);
      localFilter.connect(localGain);
      localGain.connect(this.foleyBus);
      source.start();
    } catch {
      // Ignore transient sample playback issues
    }
  }

  public playHoverFeedback(intensity = 0.18) {
    const now = performance.now();
    if (now - this.lastHoverAt < 65) return;
    this.lastHoverAt = now;

    triggerHapticPulse(intensity, 20);
    if (!this.mixerState.unlocked || this.mixerState.muted || this.mixerState.foleyLevel <= 0.01) {
      return;
    }
    this.playBufferSample('tickA', 0.22, 1.04 + Math.random() * 0.08, 7000);
  }

  public playFoley(type: FoleyType, score?: number | null) {
    void this.unlockAndStart();

    if (type === 'hover') {
      this.playHoverFeedback(0.18);
      return;
    }

    if (type === 'scroll') {
      triggerHapticPulse(0.22, 24);
      this.playBufferSample('scroll', 0.34, 0.98 + Math.random() * 0.06, 8500);
      return;
    }

    if (type === 'switch') {
      triggerHapticPulse(0.35, 45);
      this.playBufferSample('switchA', 0.42, 1.0, 9500);
      return;
    }

    if (type === 'drawerOpen') {
      triggerHapticPulse(0.4, 60);
      this.playBufferSample('open', 0.45, 1.0, 9500);
      return;
    }

    if (type === 'drawerClose') {
      triggerHapticPulse(0.32, 48);
      this.playBufferSample('close', 0.42, 1.0, 8500);
      return;
    }

    if (type === 'click') {
      triggerHapticPulse(0.32, 40);
      this.playBufferSample('clickA', 0.4, 1.0, 9000);
      return;
    }

    if (type === 'censorGlitch') {
      triggerHapticPulse(0.88, 180);
      this.playBufferSample('glitchA', 0.46, 0.94, 1600);
      this.playSynthAccent(score ?? 25);
      return;
    }

    // 'confirm'
    const effScore = score ?? 70;
    if (effScore < 45) {
      triggerHapticPulse(0.85, 175);
      this.playBufferSample('glitchB', 0.45, 0.95, 1400);
    } else if (effScore >= 70) {
      triggerHapticPulse(0.42, 55);
      this.playBufferSample('glassA', 0.44, 1.0, 12000);
    } else {
      triggerHapticPulse(0.5, 65);
      this.playBufferSample('select', 0.42, 1.0, 5200);
    }
    this.playSynthAccent(effScore);
  }

  public playInteractionFeedback(score: number | null) {
    const effScore = score ?? 65;
    this.playFoley(effScore < 45 ? 'censorGlitch' : 'confirm', effScore);
  }

  private playSynthAccent(score: number) {
    if (!this.mixerState.unlocked || !this.foleyBus || this.mixerState.muted) return;
    try {
      const isCensored = score < 45;
      const synth = new Tone.Synth({
        oscillator: { type: isCensored ? 'sawtooth' : 'sine' },
        envelope: { attack: 0.008, decay: isCensored ? 0.28 : 0.16, sustain: 0, release: 0.12 },
        volume: isCensored ? -14 : -16,
      });
      const filter = new Tone.Filter(isCensored ? 420 : 6200, 'lowpass');
      synth.connect(filter);
      filter.connect(this.foleyBus);

      const freq = isCensored ? 110 + score * 1.8 : 420 + score * 4.4;
      synth.triggerAttackRelease(freq, isCensored ? 0.26 : 0.14);
      setTimeout(() => {
        synth.dispose();
        filter.dispose();
      }, 600);
    } catch {
      // Ignore synth transient errors
    }
  }

  public dispose() {
    const nodes: Array<{ dispose?: () => unknown } | null> = [
      this.u1Player,
      this.u1Synth,
      this.u1Crusher,
      this.u1Filter,
      this.u1StutterGain,
      this.u1SoloGain,
      this.u1Panner,
      this.u2Player,
      this.u2Synth,
      this.u2Crusher,
      this.u2Filter,
      this.u2StutterGain,
      this.u2SoloGain,
      this.u2Panner,
      this.bridgeSynth,
      this.bridgeDelay,
      this.bridgePanner,
      this.stemsBus,
      this.foleyBus,
      this.masterGain,
      this.masterLimiter,
    ];
    nodes.forEach((n) => {
      try {
        n?.dispose?.();
      } catch {
        // Ignore cleanup errors
      }
    });
    this.foleyBuffers.forEach((buf) => {
      try {
        buf.dispose();
      } catch {
        // Ignore buffer cleanup
      }
    });
    this.foleyBuffers.clear();
    this.stemsStarted = false;
    this.mixerState = {
      ...this.mixerState,
      initialized: false,
      unlocked: false,
    };
    this.notify();
  }
}

export const spatialAudio = new SpatialAudioEngine();
