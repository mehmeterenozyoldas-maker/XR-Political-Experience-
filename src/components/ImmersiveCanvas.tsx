import React, { useRef, useEffect, useState, useMemo, useSyncExternalStore, useCallback } from 'react';
import { adjustValue } from '../utils';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Text } from '@react-three/drei';
import { XR, XRDomOverlay, XROrigin, createXRStore, useXR } from '@react-three/xr';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { useWebRTC } from '../useWebRTC';
import QRCode from 'react-qr-code';
import { BroadcastBeacon } from './BroadcastBeacon';
import { EmpathyBridge } from './EmpathyBridge';
import { SpatialWristHUD } from './SpatialWristHUD';
import { DrawerTab, SpatialTimeline } from './SpatialTimeline';
import { CountryData } from '../types';
import { spatialAudio } from '../utils/spatialAudioHaptics';

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = new RoomEnvironment();
    const rt = pmrem.fromScene(env, 0.04);
    scene.environment = rt.texture;
    env.dispose();
    pmrem.dispose();

    return () => {
      scene.environment = null;
      rt.dispose();
    };
  }, [gl, scene]);

  return null;
}

function SpatialAudioHapticsLoop({ userScore, selectedScore }: { userScore: number | null; selectedScore: number | null }) {
  useEffect(() => {
    spatialAudio.setBustPositions([-1.72, 2.52, -1.85], [1.72, 2.52, -1.85], [0, 2.34, -2.25]);

    const handleInteraction = () => {
      spatialAudio.startAmbientSpatialDrone();
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
    };
    window.addEventListener('click', handleInteraction);
    window.addEventListener('touchstart', handleInteraction);

    return () => {
      window.removeEventListener('click', handleInteraction);
      window.removeEventListener('touchstart', handleInteraction);
    };
  }, []);

  useFrame(({ camera }, delta) => {
    spatialAudio.updateListenerPose(camera);
    spatialAudio.updateCensorshipDampening(userScore, selectedScore, Math.min(delta, 0.1));
  });

  return null;
}

const NOOP_RAYCAST = () => null;

const store = createXRStore({
  controller: {
    rayPointer: {
      clickThresholdMs: 1200,
      minDistance: 0.15,
      rayModel: { maxLength: 6, size: 0.005, color: '#00e5ff' },
      cursorModel: { size: 0.04, color: '#00ffa2' },
    },
    grabPointer: {
      clickThresholdMs: 1200,
    },
  },
  hand: {
    rayPointer: {
      clickThresholdMs: 1200,
      minDistance: 0.15,
      rayModel: { maxLength: 6, size: 0.004, color: '#00e5ff' },
      cursorModel: { size: 0.035, color: '#00ffa2' },
    },
    touchPointer: {
      clickThresholdMs: 1200,
      hoverRadius: 0.08,
      downRadius: 0.025,
    },
    grabPointer: {
      clickThresholdMs: 1200,
    },
  },
  transientPointer: {
    clickThresholdMs: 1200,
    cursorModel: { size: 0.04, color: '#00ffa2' },
  },
  gaze: {
    clickThresholdMs: 1200,
    cursorModel: { size: 0.035, color: '#00e5ff' },
  },
  screenInput: {
    clickThresholdMs: 1200,
  },
});

interface XRSceneControllerProps {
  xrMode: 'vr' | 'ar';
  onSessionStateChange: (active: boolean, sessionMode: XRSessionMode | null) => void;
  onSwitchXRMode: (target: 'vr' | 'ar') => void;
  onExitXR: () => void;
}

function XRSceneController({
  xrMode,
  onSessionStateChange,
  onSwitchXRMode,
  onExitXR,
}: XRSceneControllerProps) {
  const session = useXR((state) => state.session);
  const sessionMode = useXR((state) => state.mode);
  const mixerState = useSyncExternalStore(
    spatialAudio.subscribe,
    spatialAudio.getMixerState,
    spatialAudio.getMixerState
  );

  useEffect(() => {
    const active = Boolean(session);
    onSessionStateChange(active, sessionMode);
    if (active) {
      spatialAudio.startAmbientSpatialDrone();
    }
  }, [session, sessionMode, onSessionStateChange]);

  if (!session) return null;

  return (
    <XRDomOverlay className="pointer-events-none fixed inset-0 z-50 flex flex-col justify-between p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/20 bg-black/75 px-3 py-1.5 text-xs text-white backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-semibold tracking-wide">
            {sessionMode === 'immersive-ar' ? 'AR PASSTHROUGH' : 'VR IMMERSIVE'}
          </span>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              spatialAudio.toggleMute();
              spatialAudio.playFoley('click');
            }}
            className="cursor-pointer rounded-full border border-white/25 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md"
          >
            {mixerState.muted ? 'UNMUTE' : `AUDIO ${Math.round(mixerState.masterVolume * 100)}%`}
          </button>
          <button
            type="button"
            onClick={() => onSwitchXRMode(xrMode === 'ar' ? 'vr' : 'ar')}
            className="cursor-pointer rounded-full border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-200 backdrop-blur-md"
          >
            {xrMode === 'ar' ? 'Switch to VR' : 'Switch to AR'}
          </button>
          <button
            type="button"
            onClick={onExitXR}
            className="cursor-pointer rounded-full border border-rose-400/50 bg-rose-500/25 px-3 py-1.5 text-xs font-bold text-rose-200 backdrop-blur-md"
          >
            Exit XR
          </button>
        </div>
      </div>
    </XRDomOverlay>
  );
}

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const fragmentShaderSingle = `
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec2 uResolution;
uniform float uPixels;
uniform bool uMirror;

void main() {
  vec2 uv = vUv;
  if (uMirror) {
    uv.x = 1.0 - uv.x;
  }

  if (uPixels > 1.0) {
    vec2 size = uResolution / uPixels;
    uv = floor(uv * size) / size;
  }

  vec4 color = texture2D(tDiffuse, uv);

  // Subtle edge vignette for curved screen depth
  float distX = abs(vUv.x - 0.5) * 2.0;
  float distY = abs(vUv.y - 0.5) * 2.0;
  float edgeDist = max(pow(distX, 4.0), pow(distY, 4.0));
  color.rgb = mix(color.rgb, vec3(0.0), edgeDist * 0.35);

  gl_FragColor = color;
}
`;

interface SpatialScreenProps {
  position: [number, number, number];
  rotation: [number, number, number];
  videoElement: HTMLVideoElement | null;
  score: number | null;
  lowestScore: number | null;
  highestScore: number | null;
  usingFallback: boolean;
  title: string;
  countryName: string;
  accentColor?: string;
}

function SpatialScreen({
  position,
  rotation,
  videoElement,
  score,
  lowestScore,
  highestScore,
  usingFallback,
  title,
  countryName,
  accentColor = '#00e5ff',
}: SpatialScreenProps) {
  const meshRef = useRef<THREE.Mesh>(null);

  const placeholderTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 384;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, 512, 384);
      ctx.strokeStyle = '#172033';
      ctx.lineWidth = 1.5;
      for (let x = 0; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 384);
        ctx.stroke();
      }
      for (let y = 0; y < 384; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(512, y);
        ctx.stroke();
      }
      ctx.fillStyle = '#00e5ff';
      ctx.font = '600 18px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('AWAITING CAMERA STREAM', 256, 192);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  const videoTexture = useMemo(() => {
    if (videoElement) {
      const tex = new THREE.VideoTexture(videoElement);
      tex.minFilter = THREE.NearestFilter;
      tex.magFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    }
    return null;
  }, [videoElement]);

  useEffect(() => {
    return () => {
      placeholderTexture.dispose();
    };
  }, [placeholderTexture]);

  useEffect(() => {
    return () => {
      videoTexture?.dispose();
    };
  }, [videoTexture]);

  const uniforms = useMemo(() => ({
    tDiffuse: { value: placeholderTexture },
    uResolution: { value: new THREE.Vector2(1024, 768) },
    uPixels: { value: 1.0 },
    uMirror: { value: false },
  }), [placeholderTexture]);

  useFrame(({ size }) => {
    if (meshRef.current && meshRef.current.material) {
      const mat = meshRef.current.material as THREE.ShaderMaterial;
      mat.uniforms.tDiffuse.value = videoTexture || placeholderTexture;
      mat.uniforms.uResolution.value.set(size.width, size.height);
      mat.uniforms.uPixels.value = score === null ? 1.0 : adjustValue(score, lowestScore, highestScore);
      mat.uniforms.uMirror.value = !usingFallback;
    }
  });

  return (
    <group position={position} rotation={rotation}>
      {/* Curved Video Screen */}
      <mesh ref={meshRef}>
        <cylinderGeometry args={[1.7, 1.7, 1.06, 36, 1, true, Math.PI - Math.PI / 4.2, Math.PI * (2 / 4.2)]} />
        <shaderMaterial
          vertexShader={vertexShader}
          fragmentShader={fragmentShaderSingle}
          uniforms={uniforms}
          side={THREE.DoubleSide}
          transparent={true}
        />
      </mesh>

      {/* Beveled Metallic Housing Frame */}
      <mesh>
        <cylinderGeometry args={[1.725, 1.725, 1.11, 36, 1, true, Math.PI - Math.PI / 4.0, Math.PI * (2 / 4.0)]} />
        <meshPhysicalMaterial
          color="#050812"
          metalness={0.88}
          roughness={0.18}
          clearcoat={0.9}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Clean Screen Header Banner (clear of bust nameplate above) */}
      <group position={[0, 0.65, 0]}>
        <Text fontSize={0.042} color="#94a3b8" anchorX="center" anchorY="middle" letterSpacing={0.1}>
          {title}
        </Text>
        <Text position={[0, -0.055, 0]} fontSize={0.062} color={accentColor} anchorX="center" anchorY="middle">
          {countryName.toUpperCase()}
        </Text>
      </group>
    </group>
  );
}

interface ImmersiveCanvasProps {
  userCountry?: string;
  userScore: number | null;
  selectedCountryName?: string;
  selectedScore: number | null;
  lowestScore: number | null;
  highestScore: number | null;
  canvasWidth: number;
  viewMode?: 'desktop' | 'vr';
  sessionType?: 'solo' | 'multi';
  countries?: CountryData[];
  user1CountryData?: CountryData | null;
  user2CountryData?: CountryData | null;
  onSelectUser1?: (country: CountryData) => void;
  onSelectUser2?: (country: CountryData) => void;
  onToggleSessionType?: () => void;
}

export function ImmersiveCanvas({
  userCountry = "Your Location",
  userScore,
  selectedCountryName = "Selected Country",
  selectedScore,
  lowestScore,
  highestScore,
  canvasWidth,
  viewMode = 'desktop',
  sessionType = 'multi',
  countries = [],
  user1CountryData = null,
  user2CountryData = null,
  onSelectUser1 = () => {},
  onSelectUser2 = () => {},
  onToggleSessionType = () => {},
}: ImmersiveCanvasProps) {
  const [localVideoElement, setLocalVideoElement] = useState<HTMLVideoElement | null>(null);
  const [remoteVideoElement, setRemoteVideoElement] = useState<HTMLVideoElement | null>(null);
  
  const [mode, setMode] = useState<'local' | 'viewer' | 'camera' | null>(null);
  const [roomId, setRoomId] = useState('');
  const [xrMode, setXrMode] = useState<'vr' | 'ar'>('vr');
  const [inXR, setInXR] = useState(false);
  const [xrStatusNotice, setXrStatusNotice] = useState<string | null>(null);
  const [showXRHelp, setShowXRHelp] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('pillars');
  const [webglLost, setWebglLost] = useState(false);

  const mixerState = useSyncExternalStore(
    spatialAudio.subscribe,
    spatialAudio.getMixerState,
    spatialAudio.getMixerState
  );

  const handleXRSessionStateChange = useCallback(
    (active: boolean, sessionMode: XRSessionMode | null) => {
      setInXR(active);
      if (active && sessionMode) {
        setXrMode(sessionMode === 'immersive-ar' ? 'ar' : 'vr');
        setXrStatusNotice(null);
      }
    },
    []
  );

  const exitXRSession = useCallback(async () => {
    const activeSession = store.getState().session;
    if (activeSession) {
      try {
        await activeSession.end();
      } catch (err) {
        console.warn('Could not end XR session cleanly:', err);
      }
    }
  }, []);

  const enterXRMode = useCallback(async (target: 'vr' | 'ar') => {
    setXrStatusNotice(null);
    spatialAudio.startAmbientSpatialDrone();
    const targetSessionMode: XRSessionMode = target === 'ar' ? 'immersive-ar' : 'immersive-vr';

    try {
      const currentSession = store.getState().session;
      const currentMode = store.getState().mode;
      if (currentSession) {
        if (currentMode === targetSessionMode) return;
        await currentSession.end();
      }

      if (typeof navigator !== 'undefined' && 'xr' in navigator && navigator.xr) {
        const supported = await navigator.xr.isSessionSupported(targetSessionMode).catch(() => true);
        if (!supported && !store.getState().emulator) {
          setXrMode(target);
          setXrStatusNotice(
            `${target === 'ar' ? 'AR Passthrough' : 'Immersive VR'} is not supported on this device/browser. Previewing ${target.toUpperCase()} viewport on screen.`
          );
          return;
        }
      }

      const session = target === 'ar' ? await store.enterAR() : await store.enterVR();
      if (session) {
        setXrMode(target);
      } else {
        setXrMode(target);
        setXrStatusNotice(
          `Could not start ${target === 'ar' ? 'AR Passthrough' : 'VR'} WebXR session. Previewing ${target.toUpperCase()} layout.`
        );
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'WebXR session request failed';
      setXrMode(target);
      setXrStatusNotice(`WebXR ${target.toUpperCase()} unavailable (${message}). Showing desktop preview.`);
    }
  }, []);

  useEffect(() => {
    // Check URL parameters for direct camera mode from mobile QR scan
    const params = new URLSearchParams(window.location.search);
    const urlMode = params.get('mode');
    const urlRoom = params.get('room');
    if (urlMode === 'camera' && urlRoom) {
      setMode('camera');
      setRoomId(urlRoom);
    } else {
      // Auto-generate a 4 digit room code
      setRoomId(Math.floor(1000 + Math.random() * 9000).toString());
    }
  }, []);

  // WebRTC hooks with default FRONT camera ('user')
  const { 
    localStream, 
    remoteStream, 
    startSending, 
    toggleCamera, 
    currentFacingMode, 
    connected, 
    connectionStatus 
  } = useWebRTC(
    mode === 'viewer' || mode === 'camera' ? roomId : '', 
    "user"
  );

  // Auto-start sending if loaded in camera or viewer mode
  useEffect(() => {
    if ((mode === 'camera' || mode === 'viewer') && !localStream) {
      startSending("user");
    }
  }, [mode, startSending, localStream]);

  // Bind local camera stream
  useEffect(() => {
    if (localStream) {
      const video = document.createElement("video");
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      video.srcObject = localStream;
      video.addEventListener("loadedmetadata", () => {
        setLocalVideoElement(video);
        video.play().catch(console.error);
      });
    }
  }, [localStream]);

  // Bind remote peer camera stream (WebRTC)
  useEffect(() => {
    if (remoteStream) {
      const video = document.createElement("video");
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      video.srcObject = remoteStream;

      const bindVideo = () => {
        setRemoteVideoElement(video);
        video.play().catch(err => console.error("Remote video play error:", err));
      };

      video.addEventListener("loadedmetadata", bindVideo);
      video.addEventListener("canplay", bindVideo);
      if (video.readyState >= 1) {
        bindVideo();
      }
    }
  }, [remoteStream]);

  // Handle Direct Local Camera Mode (Solo Mode)
  useEffect(() => {
    if (mode === 'local') {
      const video = document.createElement("video");
      video.autoplay = true;
      video.playsInline = true;
      video.muted = true;
      
      navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } })
        .catch(() => navigator.mediaDevices.getUserMedia({ video: true }))
        .then((stream) => {
          if (stream) {
            video.srcObject = stream;
            video.addEventListener("loadedmetadata", () => {
              setLocalVideoElement(video);
              video.play().catch(console.error);
            });
          }
        })
        .catch((err) => console.log("Local camera access error:", err));
    }
  }, [mode]);

  // Auto-start local camera if sessionType changed to 'solo' and mode is not set
  useEffect(() => {
    if (sessionType === 'solo' && !mode) {
      setMode('local');
    }
  }, [sessionType, mode]);

  // Initial Launcher Dashboard when role/mode is not yet selected
  if (!mode) {
    const shareUrl = `${window.location.origin}${window.location.pathname}?mode=camera&room=${roomId}`;
    return (
      <div className="relative w-full border border-white/30 bg-black/90 flex flex-col items-center justify-center p-6 font-geist overflow-y-auto text-white backdrop-blur-md rounded-b-lg" style={{ width: canvasWidth, height: canvasWidth * 0.75 }}>
        
        <div className="flex items-center gap-2 mb-1">
          <span className={`px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold rounded ${viewMode === 'vr' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30' : 'bg-white/10 text-white/80'}`}>
            {viewMode === 'vr' ? '🥽 VR Headset Space' : '🖥️ Desktop View'}
          </span>
          <span className="px-2 py-0.5 text-[10px] uppercase tracking-widest font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 rounded">
            {sessionType === 'solo' ? '1-User Solo' : '2-User Multiplayer'}
          </span>
        </div>

        <h3 className="mb-1 text-xl font-semibold tracking-wide text-center">
          {sessionType === 'solo' ? 'Solo Spatial Empathy Visualizer' : 'Multi-User VR Empathy Connection'}
        </h3>
        <p className="mb-5 text-xs text-white/60 text-center max-w-lg">
          {sessionType === 'solo'
            ? 'Experience real-time press freedom censorship shaders directly on your local camera feed.'
            : 'Connect User 1 (VR Headset) and User 2 (Laptop / Mobile Camera) into a shared spatial environment with dynamic Empathy Bridge.'}
        </p>
        
        {sessionType === 'multi' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-xl">
            
            {/* USER 1 CARD */}
            <div className="border border-emerald-500/40 bg-emerald-500/5 p-4 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400"></span>
                  <p className="text-sm font-semibold text-emerald-300">USER 1: VR Headset / Host</p>
                </div>
                <p className="text-[11px] text-white/70 leading-relaxed mb-3">
                  Puts on Meta Quest or opens Laptop. Launches spatial VR dual screens & connects webcam.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <button 
                  onClick={() => setMode('viewer')}
                  className="w-full bg-emerald-500 hover:bg-emerald-400 text-black py-2.5 px-3 rounded-lg font-semibold text-xs transition-all shadow-[0_0_20px_rgba(0,255,150,0.25)] cursor-pointer"
                >
                  Start VR Space (Room: {roomId})
                </button>
              </div>
            </div>

            {/* USER 2 CARD */}
            <div className="border border-cyan-500/40 bg-cyan-500/5 p-4 rounded-xl flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400"></span>
                  <p className="text-sm font-semibold text-cyan-300">USER 2: Desktop / Phone Peer</p>
                </div>
                <p className="text-[11px] text-white/70 leading-relaxed mb-3">
                  Enter User 1's Room Code to join the shared spatial VR environment or stream your webcam.
                </p>
              </div>

              <div className="flex flex-col gap-2">
                <input 
                  type="text" 
                  placeholder="Enter Room Code (e.g. 1234)" 
                  value={roomId}
                  onChange={(e) => setRoomId(e.target.value)}
                  className="border border-white/30 bg-black/60 text-white placeholder-white/40 px-2.5 py-1.5 rounded-lg w-full outline-none focus:border-cyan-400 font-mono text-xs text-center"
                />

                <div className="flex flex-col gap-1.5">
                  <button 
                    onClick={() => {
                      if (roomId) {
                        setMode('viewer');
                        startSending("user");
                      }
                    }}
                    className="bg-cyan-400 text-black hover:bg-cyan-300 py-2 px-3 rounded-lg font-bold text-xs transition-colors cursor-pointer w-full shadow-md"
                  >
                    🖥️ Join 3D VR Space (Desktop / Laptop)
                  </button>

                  <button 
                    onClick={() => {
                      if (roomId) {
                        setMode('camera');
                        startSending("user");
                      }
                    }}
                    className="bg-white/10 text-white hover:bg-white/20 border border-white/20 py-1.5 px-3 rounded-lg font-medium text-xs transition-colors cursor-pointer w-full"
                  >
                    📱 Stream Camera Feed Only (Mobile / Phone)
                  </button>
                </div>
                
                <div className="flex items-center justify-center gap-2 pt-1">
                  <span className="text-[10px] text-white/50">Or scan with phone camera:</span>
                  <div className="bg-white p-1 inline-block rounded shadow">
                    <QRCode value={shareUrl} size={42} />
                  </div>
                </div>
              </div>
            </div>

          </div>
        ) : (
          /* SOLO MODE CARD */
          <div className="border border-white/20 bg-white/5 p-6 rounded-xl flex flex-col items-center gap-4 w-full max-w-md text-center">
            <p className="text-xs text-white/80">
              Solo Mode uses your local webcam or VR headset camera to render spatial press freedom shaders on both screens.
            </p>
            <button 
              onClick={() => setMode('local')}
              className="w-full bg-white text-black hover:bg-white/90 p-3 rounded-lg font-semibold text-xs transition-all shadow-lg cursor-pointer"
            >
              Start Solo Camera Experience
            </button>
          </div>
        )}

      </div>
    );
  }

  // Camera Streaming Mode (User 2 or Mobile Camera Peer)
  if (mode === 'camera') {
    return (
      <div className="relative w-full border border-white/30 bg-black flex flex-col items-center justify-center text-white p-6 font-geist rounded-b-lg" style={{ width: canvasWidth, height: canvasWidth * 0.75 }}>
        <h3 className="mb-1 text-lg font-medium tracking-wide">Live Camera Feed Mode</h3>
        <p className="mb-2 text-white/70 text-xs">Connected to Room Code: <strong className="text-white text-sm bg-white/10 px-2 py-0.5 rounded font-mono">{roomId}</strong></p>
        <div className={`mb-3 px-3 py-1 text-xs font-semibold rounded-full border ${connected ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' : 'bg-amber-500/10 border-amber-500/30 text-amber-400'}`}>
          {connected ? "● Live Streaming to VR Headset Space" : `○ Status: ${connectionStatus}`}
        </div>
        
        <div className="flex gap-2 mb-3">
          <button 
            onClick={() => toggleCamera()}
            className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-3 py-1.5 rounded-lg font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 10c0-4.418-3.582-8-8-8s-8 3.582-8 8h3l-4 4-4-4h3c0-6.075 4.925-11 11-11s11 4.925 11 11h-3z"/></svg>
            Flip Camera ({currentFacingMode === 'user' ? 'Front' : 'Rear'})
          </button>
          {!localStream && (
            <button 
              onClick={() => startSending()}
              className="bg-emerald-500 text-black px-4 py-1.5 rounded-lg font-semibold text-xs hover:bg-emerald-400 transition-colors cursor-pointer"
            >
              Enable Camera
            </button>
          )}
        </div>

        {localVideoElement && (
           <div className="relative w-full max-w-sm rounded-lg overflow-hidden border border-white/20 shadow-2xl">
             <video 
               ref={(ref) => { if (ref) ref.srcObject = localStream }}
               autoPlay 
               playsInline 
               muted 
               className="w-full aspect-video object-cover"
             />
             <div className="absolute bottom-2 left-2 bg-black/70 backdrop-blur-md px-2 py-1 text-[10px] text-emerald-300 font-mono rounded">
               Streaming Feed ({currentFacingMode === 'user' ? 'Front Camera' : 'Rear Camera'}) → VR Room {roomId}
             </div>
           </div>
        )}

        <button 
          onClick={() => setMode(null)}
          className="mt-6 text-xs text-white/50 hover:text-white underline cursor-pointer"
        >
          Disconnect / Exit Mode
        </button>
      </div>
    );
  }

  // Determine active video feeds for User 1 & User 2
  const user1Video = localVideoElement || remoteVideoElement;
  const user2Video = sessionType === 'solo' || mode === 'local' 
    ? localVideoElement 
    : (remoteVideoElement || localVideoElement);

  return (
    <div className="relative w-full border border-white/30 bg-black rounded-b-lg overflow-hidden" style={{ width: canvasWidth, height: canvasWidth * 0.75 }}>
      {/* 2D Overlay Controls */}
      <div className="absolute inset-0 z-10 pointer-events-none">
        <button
          onClick={() => setMode(null)}
          className="absolute top-4 left-4 bg-black/60 backdrop-blur-xl text-white border border-white/20 px-3 py-1.5 pointer-events-auto cursor-pointer hover:bg-white hover:text-black transition-all font-medium text-xs rounded-full tracking-wide flex items-center gap-1.5"
        >
          ← Change Mode
        </button>

        {mode === 'viewer' && (
          <div className="absolute top-14 left-4 bg-black/80 border border-white/20 px-3 py-1 text-[11px] rounded-md backdrop-blur-md text-white/90 flex items-center gap-2 pointer-events-auto">
            <span>Room: <strong className="font-mono text-emerald-300">{roomId}</strong></span>
            <span>| WebRTC: <span className={connected ? "text-emerald-400 font-semibold" : "text-amber-400"}>{connectionStatus}</span></span>
            <button 
              onClick={() => toggleCamera()}
              className="ml-2 bg-white/20 hover:bg-white/40 text-white px-2 py-0.5 rounded text-[10px] cursor-pointer"
            >
              Flip Cam ({currentFacingMode})
            </button>
          </div>
        )}

        {mode === 'viewer' && !connected && sessionType === 'multi' && (
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-black/90 border border-white/20 backdrop-blur-xl text-white p-5 rounded-2xl text-center shadow-[0_0_50px_rgba(0,0,0,0.9)] pointer-events-auto max-w-sm">
            <p className="font-semibold text-base tracking-wide text-cyan-300">Awaiting User 2 Stream...</p>
            <p className="text-xs text-white/60 mt-1">On Laptop / Desktop: Enter Room Code <strong className="text-white font-mono bg-white/10 px-1.5 py-0.5 rounded">{roomId}</strong></p>
            <div className="mt-3 p-1.5 bg-white rounded-lg inline-block">
              <QRCode value={`${window.location.origin}${window.location.pathname}?mode=camera&room=${roomId}`} size={100} />
            </div>
            <p className="text-[10px] text-emerald-400/80 mt-1">{connectionStatus}</p>
          </div>
        )}

        <div className="absolute top-4 right-4 flex items-center gap-2 pointer-events-auto">
          <button
            onClick={() => {
              spatialAudio.toggleMute();
              spatialAudio.playFoley('click');
            }}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold tracking-wide cursor-pointer transition-colors border flex items-center gap-1.5 ${
              mixerState.muted
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30'
                : mixerState.unlocked
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/25'
                  : 'bg-white/10 text-white/80 border-white/20 hover:bg-white/20'
            }`}
            title="Toggle HRTF Spatial Audio & Foley SFX"
          >
            {mixerState.muted ? 'AUDIO: MUTED' : mixerState.unlocked ? `AUDIO: ${Math.round(mixerState.masterVolume * 100)}%` : 'ENABLE AUDIO'}
          </button>

          <button
            onClick={() => setShowXRHelp(!showXRHelp)}
            className="w-7 h-7 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-full text-xs font-bold flex items-center justify-center cursor-pointer transition-colors"
            title="What is the difference between VR and AR Passthrough?"
          >
            ?
          </button>

          <button
            type="button"
            onClick={() => void enterXRMode('vr')}
            className={`px-3.5 py-1.5 cursor-pointer transition-all font-medium text-xs rounded-full tracking-wide flex items-center gap-1.5 ${
              xrMode === 'vr' 
                ? 'bg-emerald-400 text-black shadow-[0_0_20px_rgba(0,255,150,0.5)] font-bold'
                : 'bg-emerald-500/20 hover:bg-emerald-400 text-emerald-300 hover:text-black border border-emerald-500/40'
            }`}
            title="Full Immersive VR Skybox World"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 14v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1.5a1.5 1.5 0 0 0-1.5-1.5v-1a1.5 1.5 0 0 0-1.5-1.5h-3a1.5 1.5 0 0 0-1.5 1.5v1a1.5 1.5 0 0 0-1.5 1.5H6a2 2 0 0 1-2-2z"/></svg>
            VR Mode
          </button>

          <button
            type="button"
            onClick={() => void enterXRMode('ar')}
            className={`px-3.5 py-1.5 cursor-pointer transition-all font-medium text-xs rounded-full tracking-wide flex items-center gap-1.5 ${
              xrMode === 'ar'
                ? 'bg-cyan-400 text-black shadow-[0_0_20px_rgba(0,220,255,0.5)] font-bold'
                : 'bg-cyan-500/20 hover:bg-cyan-400 text-cyan-300 hover:text-black border border-cyan-500/40'
            }`}
            title="Mixed Reality Camera Passthrough Mode"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            AR Passthrough
          </button>

          {inXR && (
            <button
              type="button"
              onClick={() => void exitXRSession()}
              className="px-3 py-1.5 cursor-pointer rounded-full text-xs font-bold tracking-wide bg-rose-500/25 hover:bg-rose-500 text-rose-200 hover:text-white border border-rose-500/50 transition-colors"
            >
              Exit XR
            </button>
          )}
        </div>

        {/* Inline Dismissible WebXR Status Notice */}
        {xrStatusNotice && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-black/90 border border-amber-400/50 px-4 py-2 rounded-full text-xs text-amber-200 backdrop-blur-xl shadow-2xl pointer-events-auto flex items-center gap-3 z-20 max-w-md">
            <span>{xrStatusNotice}</span>
            <button
              type="button"
              onClick={() => setXrStatusNotice(null)}
              className="text-white/70 hover:text-white font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {/* VR vs AR Help Popover */}
        {showXRHelp && (
          <div className="absolute top-14 right-4 bg-black/95 border border-cyan-500/50 p-4 rounded-xl max-w-xs text-xs text-white backdrop-blur-xl shadow-2xl pointer-events-auto z-20">
            <div className="flex justify-between items-center mb-2 pb-1 border-b border-white/10">
              <span className="font-bold text-cyan-300 uppercase tracking-wider text-[11px]">VR Mode vs AR Passthrough</span>
              <button onClick={() => setShowXRHelp(false)} className="text-white/60 hover:text-white font-bold cursor-pointer">✕</button>
            </div>
            
            <div className="space-y-2.5 leading-relaxed">
              <div>
                <p className="font-semibold text-emerald-400 flex items-center gap-1">VR Mode (Virtual World):</p>
                <p className="text-white/70 text-[11px] mt-0.5">Replaces your physical surroundings with a 360° dark cyber skybox & floor grid. Total immersion inside a virtual space.</p>
              </div>

              <div>
                <p className="font-semibold text-cyan-400 flex items-center gap-1">AR Passthrough (Mixed Reality):</p>
                <p className="text-white/70 text-[11px] mt-0.5">Removes the virtual skybox and uses headset cameras to show your real physical room. Holographic screens float in your real environment!</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/90 text-white text-sm">
          Restoring WebGL spatial context...
        </div>
      )}

      <Canvas
        camera={{ position: [0, 1.55, 0.45], fov: 64 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.08;
          const canvas = gl.domElement;
          canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setWebglLost(true);
          });
          canvas.addEventListener('webglcontextrestored', () => {
            setWebglLost(false);
          });
        }}
      >
        <XR store={store}>
          <XROrigin position={[0, 0, 0]} />
          <XRSceneController
            xrMode={xrMode}
            onSessionStateChange={handleXRSessionStateChange}
            onSwitchXRMode={(target) => void enterXRMode(target)}
            onExitXR={() => void exitXRSession()}
          />
          <StudioEnvironment />
          <SpatialAudioHapticsLoop userScore={userScore} selectedScore={selectedScore} />

          {/* Calibrated 3-Point Studio Lighting (Warm Key, Cool Fill, Rim) */}
          <hemisphereLight args={['#a5d8ff', '#090d16', 0.65]} />
          <directionalLight position={[1.5, 4.5, 3.5]} intensity={1.45} color="#fff5e6" />
          <directionalLight position={[-3.0, 2.5, -2.5]} intensity={0.75} color="#00e5ff" />
          <directionalLight position={[3.0, 2.0, -3.0]} intensity={0.65} color="#00ffa2" />

          <OrbitControls
            enabled={!inXR}
            enableZoom={true}
            minDistance={0.6}
            maxDistance={3.8}
            enablePan={false}
            minPolarAngle={Math.PI * 0.25}
            maxPolarAngle={Math.PI * 0.72}
            enableDamping
            dampingFactor={0.07}
            target={[0, 1.55, -1.75]}
          />

          {/* 360 Sky Enclosure (Rendered ONLY in VR mode so AR Passthrough reveals physical room) */}
          {xrMode === 'vr' && (
            <>
              <color attach="background" args={['#02040a']} />
              <fog attach="fog" args={['#02040a', 5, 24]} />
              <mesh scale={[-1, 1, 1]} position={[0, 0, 0]} raycast={NOOP_RAYCAST}>
                <sphereGeometry args={[36, 32, 32]} />
                <meshBasicMaterial color={viewMode === 'vr' ? '#010308' : '#02040a'} side={THREE.BackSide} />
              </mesh>
              <gridHelper args={[28, 28, '#1b2842', '#0b1120']} position={[0, 0, 0]} raycast={NOOP_RAYCAST} />
            </>
          )}

          {/* ERGONOMIC NON-OVERLAPPING SPATIAL COCKPIT */}
          <group position={[0, 0, 0]}>
            {/* LEFT WING: USER 1 CURVED SCREEN & BROADCAST SIGNAL BEACON */}
            <SpatialScreen
              position={[-1.72, 1.38, -1.85]}
              rotation={[0, 0.44, 0]}
              videoElement={user1Video}
              score={userScore}
              lowestScore={lowestScore}
              highestScore={highestScore}
              usingFallback={false}
              title={sessionType === 'solo' ? 'YOUR LOCATION FEED' : 'USER 1 (VR / LOCAL)'}
              countryName={userCountry}
              accentColor="#00ffa2"
            />

            <BroadcastBeacon
              position={[-1.72, 2.52, -1.85]}
              rotation={[0, 0.44, 0]}
              score={userScore !== null ? userScore : 75}
              label={`P1 · ${userCountry.toUpperCase()}`}
              isLocal={true}
            />

            {/* RIGHT WING: USER 2 CURVED SCREEN & BROADCAST SIGNAL BEACON */}
            <SpatialScreen
              position={[1.72, 1.38, -1.85]}
              rotation={[0, -0.44, 0]}
              videoElement={user2Video}
              score={selectedScore}
              lowestScore={lowestScore}
              highestScore={highestScore}
              usingFallback={false}
              title={sessionType === 'solo' ? 'TARGET COUNTRY SHADER' : 'USER 2 (DESKTOP / PEER)'}
              countryName={selectedCountryName}
              accentColor={selectedScore !== null && selectedScore < 45 ? '#ff2a55' : '#00e5ff'}
            />

            <BroadcastBeacon
              position={[1.72, 2.52, -1.85]}
              rotation={[0, -0.44, 0]}
              score={selectedScore !== null ? selectedScore : 45}
              label={`P2 · ${selectedCountryName.toUpperCase()}`}
              isLocal={false}
            />

            {/* CENTER OVERHEAD EMPATHY BRIDGE LINKING BEACON EMITTERS */}
            <EmpathyBridge
              score1={userScore}
              score2={selectedScore}
              country1={userCountry}
              country2={selectedCountryName}
              pos1={[-1.72, 2.795, -1.85]}
              pos2={[1.72, 2.795, -1.85]}
              cardPosition={[0, 2.34, -2.25]}
            />

            {/* CENTER EYE-LEVEL IN-VR 5-PILLAR, TIMELINE & AUDIO MIXER DRAWER */}
            <SpatialTimeline
              position={[0, 1.52, -2.22]}
              user1CountryData={user1CountryData}
              user2CountryData={user2CountryData}
              isOpen={drawerOpen}
              activeTab={drawerTab}
              onTabChange={setDrawerTab}
              sideColor={selectedScore !== null && selectedScore < 45 ? '#ff2a55' : '#00e5ff'}
            />

            {/* LOWER ANGLED TACTILE COCKPIT CONSOLE */}
            <SpatialWristHUD
              position={[0, 0.88, -1.12]}
              rotation={[-0.55, 0, 0]}
              roomId={roomId}
              connected={connected}
              connectionStatus={connectionStatus}
              countries={countries}
              user1CountryData={user1CountryData}
              user2CountryData={user2CountryData}
              onSelectUser1={onSelectUser1}
              onSelectUser2={onSelectUser2}
              sessionType={sessionType}
              onToggleSessionType={onToggleSessionType}
              onToggleCamera={toggleCamera}
              facingMode={currentFacingMode}
              xrMode={xrMode}
              inXR={inXR}
              onToggleXrMode={() => {
                const next = xrMode === 'vr' ? 'ar' : 'vr';
                if (inXR) {
                  void enterXRMode(next);
                } else {
                  setXrMode(next);
                }
              }}
              onExitXR={() => void exitXRSession()}
              drawerOpen={drawerOpen}
              onToggleDrawer={() => setDrawerOpen((o) => !o)}
              onOpenAudioMixer={() => {
                setDrawerOpen(true);
                setDrawerTab('mixer');
              }}
            />
          </group>
        </XR>
      </Canvas>
    </div>
  );
}
