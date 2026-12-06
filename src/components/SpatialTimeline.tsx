import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { CountryData } from '../types';
import { SoloSide, spatialAudio } from '../utils/spatialAudioHaptics';
import { createRoundedRectShape, SpatialButton } from './SpatialButton';

export type DrawerTab = 'pillars' | 'timeline' | 'mixer';

const NOOP_RAYCAST = () => null;

interface SpatialTimelineProps {
  position?: [number, number, number];
  user1CountryData: CountryData | null;
  user2CountryData: CountryData | null;
  isOpen?: boolean;
  sideColor?: string;
  activeTab?: DrawerTab;
  onTabChange?: (tab: DrawerTab) => void;
}

const PILLARS: {
  key: keyof Pick<
    CountryData,
    'Political Context' | 'Economic Context' | 'Legal Context' | 'Social Context' | 'Safety'
  >;
  label: string;
  desc: string;
}[] = [
  {
    key: 'Political Context',
    label: 'Political Context',
    desc: 'Autonomy of editorial coverage from state or political pressure.',
  },
  {
    key: 'Economic Context',
    label: 'Economic Context',
    desc: 'Freedom from financial, ownership, or advertising leverage.',
  },
  {
    key: 'Legal Context',
    label: 'Legal Framework',
    desc: 'Legal protections enabling reporting without censorship or prosecution.',
  },
  {
    key: 'Social Context',
    label: 'Sociocultural',
    desc: 'Absence of social/cultural taboos or intimidation restricting topics.',
  },
  {
    key: 'Safety',
    label: 'Journalist Safety',
    desc: 'Physical, psychological, and digital security while reporting.',
  },
];

const LEVEL_STEPS = [
  { label: 'OFF', value: 0 },
  { label: 'LOW', value: 0.35 },
  { label: 'MED', value: 0.65 },
  { label: 'FULL', value: 1.0 },
];

export function SpatialTimeline({
  position = [0, 1.48, -2.22],
  user1CountryData,
  user2CountryData,
  isOpen = true,
  sideColor = '#00e5ff',
  activeTab: controlledTab,
  onTabChange,
}: SpatialTimelineProps) {
  const drawerRef = useRef<THREE.Group>(null);
  const [internalTab, setInternalTab] = useState<DrawerTab>('pillars');
  const activeTab = controlledTab ?? internalTab;

  const setTab = (tab: DrawerTab) => {
    setInternalTab(tab);
    onTabChange?.(tab);
  };

  const [selectedPillarIdx, setSelectedPillarIdx] = useState(0);
  const [activeNode, setActiveNode] = useState<number>(3);

  const mixerState = useSyncExternalStore(
    spatialAudio.subscribe,
    spatialAudio.getMixerState,
    spatialAudio.getMixerState
  );
  const telemetry = useSyncExternalStore(
    spatialAudio.subscribe,
    spatialAudio.getTelemetry,
    spatialAudio.getTelemetry
  );

  const primaryCountry = user2CountryData || user1CountryData;
  const score1 = user1CountryData?.['Score 2025'] ?? 75;
  const score2 = user2CountryData?.['Score 2025'] ?? 45;

  const panelGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.48, 0.92, 0.028);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.computeVertexNormals();
    return geo;
  }, []);

  const borderGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.5, 0.94, 0.032);
    return new THREE.ShapeGeometry(shape, 10);
  }, []);

  useEffect(() => {
    return () => {
      panelGeo.dispose();
      borderGeo.dispose();
    };
  }, [panelGeo, borderGeo]);

  useFrame((_, delta) => {
    if (!drawerRef.current) return;
    const dt = Math.min(delta, 0.1);
    const targetScale = isOpen ? 1 : 0.001;
    const nextScale = THREE.MathUtils.damp(drawerRef.current.scale.y, targetScale, 12, dt);
    drawerRef.current.scale.set(nextScale, nextScale, nextScale);
    drawerRef.current.visible = nextScale > 0.02;
  });

  if (!primaryCountry) return null;

  const score = primaryCountry['Score 2025'] ?? 50;
  const safety = primaryCountry.Safety ?? 50;
  const legal = primaryCountry['Legal Context'] ?? 50;

  const timelineEvents = [
    {
      year: '2010',
      title: 'RSF Baseline Era',
      stat: `Est. Index: ${Math.min(100, Math.round(score * 1.15))} / 100`,
      description: 'Early digital journalism frameworks and press legislation tracking.',
      status: score > 60 ? 'Satisfactory' : 'Difficult',
    },
    {
      year: '2018',
      title: 'Surveillance & Cyber Laws',
      stat: `Legal Score: ${Math.round(legal)} / 100`,
      description: 'Expansion of encrypted communication rules and cyber-libel statutes.',
      status: legal > 55 ? 'Protected' : 'Restricted',
    },
    {
      year: '2022',
      title: 'Safety & Crisis Measures',
      stat: `Safety Score: ${Math.round(safety)} / 100`,
      description: 'Emergency policy shifts impacting field coverage and journalist protection.',
      status: safety > 65 ? 'Safe Zone' : 'Critical Threat',
    },
    {
      year: '2025',
      title: 'AI & Information Index',
      stat: `RSF 2025: ${Math.round(score)} / 100`,
      description: 'Algorithmic filtering, media concentration, and verification challenges.',
      status: score >= 70 ? 'Good Freedom' : score >= 45 ? 'Noticeable Issues' : 'Critical',
    },
  ];

  const barMaxWidth = 0.72;
  const activePillar = PILLARS[selectedPillarIdx];

  const activeSegments = Math.round(
    (mixerState.muted ? 0 : mixerState.masterVolume) * 10
  );

  return (
    <group ref={drawerRef} position={position}>
      {/* Beveled Glass Chassis */}
      <mesh geometry={panelGeo} position={[0, 0, -0.02]}>
        <meshPhysicalMaterial
          color="#050a14"
          metalness={0.8}
          roughness={0.24}
          clearcoat={0.85}
          envMapIntensity={1.1}
        />
      </mesh>

      <mesh geometry={borderGeo} position={[0, 0, -0.022]} raycast={NOOP_RAYCAST}>
        <meshBasicMaterial color={sideColor} transparent opacity={0.38} />
      </mesh>

      {/* Top 3 Drawer Tabs */}
      <SpatialButton
        position={[-0.445, 0.38, 0.003]}
        width={0.425}
        height={0.056}
        fontSize={0.0185}
        label="5-PILLAR RSF"
        active={activeTab === 'pillars'}
        accentColor="#00e5ff"
        activeColor="#0a2e45"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTab('pillars');
        }}
      />

      <SpatialButton
        position={[0, 0.38, 0.003]}
        width={0.425}
        height={0.056}
        fontSize={0.0185}
        label="2010–2025 TIMELINE"
        active={activeTab === 'timeline'}
        accentColor={sideColor}
        activeColor="#0e2a3b"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTab('timeline');
        }}
      />

      <SpatialButton
        position={[0.445, 0.38, 0.003]}
        width={0.425}
        height={0.056}
        fontSize={0.0185}
        label={mixerState.muted ? 'AUDIO MIXER (MUTE)' : 'AUDIO MIXER'}
        active={activeTab === 'mixer'}
        accentColor={mixerState.muted ? '#ff2a55' : '#00ffa2'}
        activeColor={mixerState.muted ? '#3d0b19' : '#07362b'}
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTab('mixer');
        }}
      />

      {/* TAB 1: 5-PILLAR SIDE-BY-SIDE COMPARISON */}
      {activeTab === 'pillars' && (
        <group position={[0, 0.02, 0.004]}>
          <Text position={[-0.64, 0.275, 0]} fontSize={0.02} color="#94a3b8" anchorX="left" raycast={NOOP_RAYCAST}>
            PILLAR METRIC
          </Text>
          <Text position={[0.12, 0.275, 0]} fontSize={0.02} color="#00ffa2" anchorX="center" raycast={NOOP_RAYCAST}>
            {`U1: ${user1CountryData?.Country_EN ?? 'Local'} (${Math.round(score1)})`}
          </Text>
          <Text position={[0.52, 0.275, 0]} fontSize={0.02} color={sideColor} anchorX="center" raycast={NOOP_RAYCAST}>
            {`U2: ${user2CountryData?.Country_EN ?? 'Target'} (${Math.round(score2)})`}
          </Text>

          {PILLARS.map((pillar, idx) => {
            const rowY = 0.19 - idx * 0.095;
            const v1 = user1CountryData?.[pillar.key] ?? 50;
            const v2 = user2CountryData?.[pillar.key] ?? 50;
            const w1 = Math.max(0.02, (Math.min(100, v1) / 100) * barMaxWidth);
            const w2 = Math.max(0.02, (Math.min(100, v2) / 100) * barMaxWidth);
            const isSelected = selectedPillarIdx === idx;
            const v2Color = v2 < 35 ? '#ff2a55' : v2 >= 70 ? '#00ffa2' : '#00e5ff';

            return (
              <group key={pillar.key} position={[0, rowY, 0]}>
                <SpatialButton
                  position={[-0.44, 0, 0]}
                  width={0.44}
                  height={0.072}
                  depth={0.008}
                  radius={0.008}
                  fontSize={0.019}
                  label={pillar.label}
                  alignLeft
                  active={isSelected}
                  accentColor={sideColor}
                  onClick={() => {
                    spatialAudio.playInteractionFeedback(v2);
                    setSelectedPillarIdx(idx);
                  }}
                />

                <group position={[0.18, 0.016, 0]}>
                  <mesh position={[0, 0, -0.001]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[barMaxWidth, 0.02]} />
                    <meshBasicMaterial color="#0f172a" />
                  </mesh>
                  <mesh position={[-barMaxWidth / 2 + w1 / 2, 0, 0.002]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[w1, 0.018]} />
                    <meshBasicMaterial color="#00ffa2" />
                  </mesh>
                  <Text position={[barMaxWidth / 2 + 0.08, 0, 0.002]} fontSize={0.019} color="#00ffa2" anchorX="right" raycast={NOOP_RAYCAST}>
                    {`${Math.round(v1)}`}
                  </Text>
                </group>

                <group position={[0.18, -0.016, 0]}>
                  <mesh position={[0, 0, -0.001]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[barMaxWidth, 0.02]} />
                    <meshBasicMaterial color="#0f172a" />
                  </mesh>
                  <mesh position={[-barMaxWidth / 2 + w2 / 2, 0, 0.002]} raycast={NOOP_RAYCAST}>
                    <planeGeometry args={[w2, 0.018]} />
                    <meshBasicMaterial color={v2Color} />
                  </mesh>
                  <Text position={[barMaxWidth / 2 + 0.08, 0, 0.002]} fontSize={0.019} color={v2Color} anchorX="right" raycast={NOOP_RAYCAST}>
                    {`${Math.round(v2)}`}
                  </Text>
                </group>
              </group>
            );
          })}

          <mesh position={[0, -0.32, -0.002]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[1.34, 0.14]} />
            <meshStandardMaterial color="#030712" roughness={0.5} />
          </mesh>
          <Text position={[0, -0.295, 0.003]} fontSize={0.021} color="#ffffff" anchorX="center" raycast={NOOP_RAYCAST}>
            {activePillar.label.toUpperCase()}
          </Text>
          <Text
            position={[0, -0.34, 0.003]}
            fontSize={0.019}
            color="#cbd5e1"
            anchorX="center"
            maxWidth={1.26}
            textAlign="center"
            raycast={NOOP_RAYCAST}
          >
            {activePillar.desc}
          </Text>
        </group>
      )}

      {/* TAB 2: INTERACTIVE 2010-2025 TIMELINE */}
      {activeTab === 'timeline' && (
        <group position={[0, 0.02, 0.004]}>
          <Text position={[0, 0.27, 0]} fontSize={0.024} color={sideColor} anchorX="center" letterSpacing={0.06} raycast={NOOP_RAYCAST}>
            {`${primaryCountry.Country_EN.toUpperCase()} · HISTORICAL TRAJECTORY`}
          </Text>

          <mesh position={[0, 0.14, 0]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[1.05, 0.005]} />
            <meshBasicMaterial color="#334155" />
          </mesh>

          {timelineEvents.map((evt, idx) => {
            const xPos = -0.48 + idx * 0.32;
            const isSelected = activeNode === idx;

            return (
              <group key={evt.year} position={[xPos, 0.14, 0.006]}>
                <SpatialButton
                  position={[0, 0, 0]}
                  width={0.22}
                  height={0.075}
                  depth={0.012}
                  radius={0.014}
                  fontSize={0.024}
                  label={evt.year}
                  active={isSelected}
                  accentColor={sideColor}
                  onClick={() => {
                    setActiveNode(idx);
                    spatialAudio.playInteractionFeedback(score);
                  }}
                />
              </group>
            );
          })}

          {timelineEvents[activeNode] && (
            <group position={[0, -0.14, 0.004]}>
              <mesh position={[0, 0, -0.002]} raycast={NOOP_RAYCAST}>
                <planeGeometry args={[1.32, 0.36]} />
                <meshStandardMaterial color="#030712" roughness={0.5} />
              </mesh>
              <Text position={[0, 0.105, 0.004]} fontSize={0.03} color="#ffffff" anchorX="center" raycast={NOOP_RAYCAST}>
                {`${timelineEvents[activeNode].title} (${timelineEvents[activeNode].year})`}
              </Text>
              <Text position={[0, 0.035, 0.004]} fontSize={0.024} color={sideColor} anchorX="center" raycast={NOOP_RAYCAST}>
                {`${timelineEvents[activeNode].stat}  ·  ${timelineEvents[activeNode].status}`}
              </Text>
              <Text
                position={[0, -0.055, 0.004]}
                fontSize={0.022}
                color="#cbd5e1"
                anchorX="center"
                maxWidth={1.2}
                textAlign="center"
                raycast={NOOP_RAYCAST}
              >
                {timelineEvents[activeNode].description}
              </Text>
            </group>
          )}
        </group>
      )}

      {/* TAB 3: IN-VR HRTF SPATIAL AUDIO MIXER */}
      {activeTab === 'mixer' && (
        <group position={[0, 0.02, 0.004]}>
          {/* Row 1: Master Volume & Mute */}
          <Text position={[-0.64, 0.25, 0]} fontSize={0.02} color="#94a3b8" anchorX="left" raycast={NOOP_RAYCAST}>
            MASTER OUTPUT
          </Text>
          <Text
            position={[-0.64, 0.205, 0]}
            fontSize={0.024}
            color={mixerState.muted ? '#ff2a55' : '#00ffa2'}
            anchorX="left"
            raycast={NOOP_RAYCAST}
          >
            {mixerState.muted ? 'MUTED' : `${Math.round(mixerState.masterVolume * 100)}%`}
          </Text>

          <SpatialButton
            position={[-0.28, 0.225, 0]}
            width={0.095}
            height={0.062}
            fontSize={0.028}
            label="−"
            accentColor="#00e5ff"
            onClick={() => {
              spatialAudio.playFoley('click');
              spatialAudio.setMasterVolume(mixerState.masterVolume - 0.1);
            }}
          />

          {/* 10-Segment Meter Bar */}
          <group position={[0.025, 0.225, 0]}>
            <mesh position={[0, 0, -0.002]} raycast={NOOP_RAYCAST}>
              <planeGeometry args={[0.47, 0.056]} />
              <meshStandardMaterial color="#030712" roughness={0.5} />
            </mesh>
            {Array.from({ length: 10 }).map((_, idx) => {
              const filled = idx < activeSegments;
              const segColor =
                idx >= 8 ? '#ffb700' : idx >= 5 ? '#00e5ff' : '#00ffa2';
              return (
                <mesh
                  key={idx}
                  position={[-0.202 + idx * 0.045, 0, 0.002]}
                  raycast={NOOP_RAYCAST}
                >
                  <planeGeometry args={[0.036, 0.036]} />
                  <meshBasicMaterial
                    color={filled ? (mixerState.muted ? '#ff2a55' : segColor) : '#131d31'}
                  />
                </mesh>
              );
            })}
          </group>

          <SpatialButton
            position={[0.33, 0.225, 0]}
            width={0.095}
            height={0.062}
            fontSize={0.028}
            label="+"
            accentColor="#00e5ff"
            onClick={() => {
              spatialAudio.playFoley('click');
              spatialAudio.setMasterVolume(mixerState.masterVolume + 0.1);
            }}
          />

          <SpatialButton
            position={[0.535, 0.225, 0]}
            width={0.23}
            height={0.062}
            fontSize={0.019}
            label={mixerState.muted ? 'UNMUTE' : 'MUTE ALL'}
            active={mixerState.muted}
            accentColor={mixerState.muted ? '#ff2a55' : '#00ffa2'}
            activeColor="#3d0b19"
            onClick={() => {
              spatialAudio.toggleMute();
              spatialAudio.playFoley('switch');
            }}
          />

          {/* Row 2: HRTF Beacon Solo Selector */}
          <Text position={[-0.64, 0.12, 0]} fontSize={0.02} color="#94a3b8" anchorX="left" raycast={NOOP_RAYCAST}>
            HRTF BEACON SOLO
          </Text>
          {(
            [
              { id: 'both', label: 'BOTH BEACONS', x: -0.02, accent: '#00e5ff', activeBg: '#0a2e45' },
              { id: 'user1', label: 'SOLO U1 (LEFT)', x: 0.265, accent: '#00ffa2', activeBg: '#07362b' },
              { id: 'user2', label: 'SOLO U2 (RIGHT)', x: 0.55, accent: '#38bdf8', activeBg: '#0c2f4a' },
            ] as { id: SoloSide; label: string; x: number; accent: string; activeBg: string }[]
          ).map((opt) => (
            <SpatialButton
              key={opt.id}
              position={[opt.x, 0.12, 0]}
              width={0.26}
              height={0.056}
              fontSize={0.0175}
              label={opt.label}
              active={mixerState.soloSide === opt.id}
              accentColor={opt.accent}
              activeColor={opt.activeBg}
              onClick={() => {
                spatialAudio.playFoley('switch');
                spatialAudio.setSoloSide(opt.id);
              }}
            />
          ))}

          {/* Row 3: Ambient Stems Level */}
          <Text position={[-0.64, 0.025, 0]} fontSize={0.02} color="#94a3b8" anchorX="left" raycast={NOOP_RAYCAST}>
            AMBIENT STEMS
          </Text>
          {LEVEL_STEPS.map((step, idx) => {
            const isSelected = Math.abs(mixerState.stemsLevel - step.value) < 0.15;
            return (
              <SpatialButton
                key={`stem-${step.label}`}
                position={[-0.12 + idx * 0.22, 0.025, 0]}
                width={0.195}
                height={0.052}
                fontSize={0.018}
                label={step.label}
                active={isSelected}
                accentColor="#00ffa2"
                activeColor="#07362b"
                onClick={() => {
                  spatialAudio.playFoley('click');
                  spatialAudio.setStemsLevel(step.value);
                }}
              />
            );
          })}

          {/* Row 4: Foley SFX Level */}
          <Text position={[-0.64, -0.065, 0]} fontSize={0.02} color="#94a3b8" anchorX="left" raycast={NOOP_RAYCAST}>
            TACTILE FOLEY SFX
          </Text>
          {LEVEL_STEPS.map((step, idx) => {
            const isSelected = Math.abs(mixerState.foleyLevel - step.value) < 0.15;
            return (
              <SpatialButton
                key={`foley-${step.label}`}
                position={[-0.12 + idx * 0.22, -0.065, 0]}
                width={0.195}
                height={0.052}
                fontSize={0.018}
                label={step.label}
                active={isSelected}
                accentColor="#00e5ff"
                activeColor="#0a2e45"
                onClick={() => {
                  spatialAudio.setFoleyLevel(step.value);
                  spatialAudio.playFoley('click');
                }}
              />
            );
          })}

          {/* Footer: Live DSP Acoustic Telemetry */}
          <mesh position={[0, -0.245, -0.002]} raycast={NOOP_RAYCAST}>
            <planeGeometry args={[1.34, 0.22]} />
            <meshStandardMaterial color="#030712" roughness={0.5} />
          </mesh>
          <Text position={[-0.62, -0.175, 0.003]} fontSize={0.0185} color="#64748b" anchorX="left" letterSpacing={0.06} raycast={NOOP_RAYCAST}>
            LIVE HRTF CENSORSHIP DSP TELEMETRY (TONE.JS + CC0 STEMS)
          </Text>
          <Text position={[-0.62, -0.225, 0.003]} fontSize={0.0205} color="#00ffa2" anchorX="left" raycast={NOOP_RAYCAST}>
            {`U1 BEACON (${user1CountryData?.Country_EN ?? 'Local'}): LPF ${telemetry.user1.cutoffHz} Hz  ·  ${telemetry.user1.bitDepth}-BIT  ·  ${telemetry.user1.glitchActive ? 'STUTTER GLITCH' : 'CLEAR'}`}
          </Text>
          <Text
            position={[-0.62, -0.27, 0.003]}
            fontSize={0.0205}
            color={telemetry.user2.glitchActive ? '#ff2a55' : '#00e5ff'}
            anchorX="left"
            raycast={NOOP_RAYCAST}
          >
            {`U2 BEACON (${user2CountryData?.Country_EN ?? 'Target'}): LPF ${telemetry.user2.cutoffHz} Hz  ·  ${telemetry.user2.bitDepth}-BIT  ·  ${telemetry.user2.glitchActive ? 'STUTTER GLITCH' : 'CLEAR'}`}
          </Text>
          <Text position={[-0.62, -0.315, 0.003]} fontSize={0.0185} color="#cbd5e1" anchorX="left" raycast={NOOP_RAYCAST}>
            {`EMPATHY DELTA: ${telemetry.empathyDelta} PTS  ·  AUDIO ENGINE: ${mixerState.unlocked ? 'ACTIVE HRTF' : 'AWAITING GESTURE'}`}
          </Text>
        </group>
      )}
    </group>
  );
}
