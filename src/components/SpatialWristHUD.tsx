import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { CountryData } from '../types';
import { spatialAudio } from '../utils/spatialAudioHaptics';
import { createRoundedRectShape, SpatialButton } from './SpatialButton';

type TierFilter = 'all' | 'good' | 'problems' | 'critical';
type SortMode = 'rank' | 'alpha';

const NOOP_RAYCAST = () => null;

interface SpatialWristHUDProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  roomId: string;
  connected: boolean;
  connectionStatus: string;
  countries: CountryData[];
  user1CountryData: CountryData | null;
  user2CountryData: CountryData | null;
  onSelectUser1: (country: CountryData) => void;
  onSelectUser2: (country: CountryData) => void;
  sessionType: 'solo' | 'multi';
  onToggleSessionType: () => void;
  onToggleCamera: () => void;
  facingMode: 'user' | 'environment';
  xrMode?: 'vr' | 'ar';
  inXR?: boolean;
  onToggleXrMode?: () => void;
  onExitXR?: () => void;
  drawerOpen?: boolean;
  onToggleDrawer?: () => void;
  onOpenAudioMixer?: () => void;
}

const VISIBLE_ROWS = 5;

function getScoreAccent(score: number): string {
  if (score >= 70) return '#00ffa2';
  if (score >= 45) return '#00e5ff';
  return '#ff2a55';
}

export function SpatialWristHUD({
  position = [0, 0.88, -1.12],
  rotation = [-0.55, 0, 0],
  roomId,
  connected,
  countries,
  user1CountryData,
  user2CountryData,
  onSelectUser1,
  onSelectUser2,
  sessionType,
  onToggleSessionType,
  onToggleCamera,
  facingMode,
  xrMode = 'vr',
  inXR = false,
  onToggleXrMode,
  onExitXR,
  drawerOpen = true,
  onToggleDrawer,
  onOpenAudioMixer,
}: SpatialWristHUDProps) {
  const [activeTarget, setActiveTarget] = useState<'user1' | 'user2'>('user2');
  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('rank');
  const [scrollOffset, setScrollOffset] = useState(0);

  const mixerState = useSyncExternalStore(
    spatialAudio.subscribe,
    spatialAudio.getMixerState,
    spatialAudio.getMixerState
  );

  // Filter & sort countries cleanly
  const filteredCountries = useMemo(() => {
    const valid = countries.filter((c) => typeof c['Score 2025'] === 'number' && !isNaN(c['Score 2025']));
    const byTier = valid.filter((c) => {
      const s = c['Score 2025'];
      if (tierFilter === 'good') return s >= 70;
      if (tierFilter === 'problems') return s >= 45 && s < 70;
      if (tierFilter === 'critical') return s < 45;
      return true;
    });

    return [...byTier].sort((a, b) => {
      if (sortMode === 'alpha') {
        return a.Country_EN.localeCompare(b.Country_EN);
      }
      return b['Score 2025'] - a['Score 2025'];
    });
  }, [countries, tierFilter, sortMode]);

  const maxOffset = Math.max(0, filteredCountries.length - VISIBLE_ROWS);
  const clampedOffset = Math.min(scrollOffset, maxOffset);
  const visibleSlice = filteredCountries.slice(clampedOffset, clampedOffset + VISIBLE_ROWS);

  // Reset scroll when changing filter/sort
  useEffect(() => {
    setScrollOffset(0);
  }, [tierFilter, sortMode]);

  // Console chassis beveled geometry
  const chassisGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.18, 0.78, 0.032);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 3,
      curveSegments: 12,
    });
    geo.computeVertexNormals();
    return geo;
  }, []);

  const trimGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.195, 0.795, 0.036);
    return new THREE.ShapeGeometry(shape, 12);
  }, []);

  useEffect(() => {
    return () => {
      chassisGeo.dispose();
      trimGeo.dispose();
    };
  }, [chassisGeo, trimGeo]);

  const handleSelectCountry = (country: CountryData) => {
    const score = country['Score 2025'] ?? 50;
    spatialAudio.playInteractionFeedback(score);
    if (activeTarget === 'user1') {
      onSelectUser1(country);
    } else {
      onSelectUser2(country);
    }
  };

  const activeSelection = activeTarget === 'user1' ? user1CountryData : user2CountryData;
  const activeAccent = activeTarget === 'user1' ? '#00ffa2' : '#00e5ff';

  const scrollThumbProgress = maxOffset > 0 ? clampedOffset / maxOffset : 0;
  const scrollTrackHeight = 0.255;
  const thumbHeight = 0.055;
  const thumbY = 0.005 + (scrollTrackHeight / 2 - thumbHeight / 2) * (1 - scrollThumbProgress * 2);

  return (
    <group position={position} rotation={rotation}>
      {/* Console Base Deck */}
      <mesh geometry={chassisGeo} position={[0, 0, -0.024]}>
        <meshPhysicalMaterial
          color="#060b16"
          metalness={0.82}
          roughness={0.28}
          clearcoat={0.75}
          clearcoatRoughness={0.2}
          envMapIntensity={1.1}
        />
      </mesh>

      {/* Perimeter Trim Accent */}
      <mesh geometry={trimGeo} position={[0, 0, -0.026]} raycast={NOOP_RAYCAST}>
        <meshBasicMaterial color={activeAccent} transparent opacity={0.32} />
      </mesh>

      {/* Header Row: Title + Audio Mixer Shortcut + Exit XR + WebRTC Status */}
      <Text
        position={[-0.53, 0.34, 0.005]}
        fontSize={0.022}
        color="#e2e8f0"
        anchorX="left"
        anchorY="middle"
        letterSpacing={0.07}
        raycast={NOOP_RAYCAST}
      >
        SPATIAL COCKPIT CONSOLE
      </Text>

      <SpatialButton
        position={[inXR ? -0.025 : 0.075, 0.34, 0.005]}
        width={inXR ? 0.165 : 0.175}
        height={0.036}
        depth={0.008}
        radius={0.008}
        fontSize={0.015}
        label={mixerState.soloSide === 'both' ? 'AUDIO MIXER' : `SOLO ${mixerState.soloSide.toUpperCase()}`}
        active={mixerState.soloSide !== 'both'}
        accentColor={mixerState.muted ? '#ff2a55' : '#00ffa2'}
        activeColor="#07362b"
        onClick={() => {
          spatialAudio.playFoley('drawerOpen');
          onOpenAudioMixer?.();
        }}
      />

      {inXR && (
        <SpatialButton
          position={[0.165, 0.34, 0.005]}
          width={0.155}
          height={0.036}
          depth={0.008}
          radius={0.008}
          fontSize={0.0155}
          label="EXIT XR"
          active
          accentColor="#ff2a55"
          activeColor="#3d0b19"
          onClick={() => {
            spatialAudio.playFoley('click');
            onExitXR?.();
          }}
        />
      )}

      <Text
        position={[0.53, 0.34, 0.005]}
        fontSize={0.018}
        color={connected ? '#00ffa2' : '#94a3b8'}
        anchorX="right"
        anchorY="middle"
        raycast={NOOP_RAYCAST}
      >
        {`ROOM #${roomId || '----'} · ${connected ? 'PEER LIVE' : 'LOCAL'}`}
      </Text>

      {/* Divider */}
      <mesh position={[0, 0.305, 0.004]} raycast={NOOP_RAYCAST}>
        <planeGeometry args={[1.08, 0.0018]} />
        <meshBasicMaterial color="#334155" />
      </mesh>

      {/* Row 1: Target Switcher (User 1 vs User 2) */}
      <SpatialButton
        position={[-0.275, 0.255, 0.004]}
        width={0.52}
        height={0.055}
        fontSize={0.019}
        label={`USER 1: ${user1CountryData?.Country_EN ?? 'Auto'}`}
        rightLabel={
          user1CountryData ? `${Math.round(user1CountryData['Score 2025'])}` : '--'
        }
        alignLeft
        active={activeTarget === 'user1'}
        accentColor="#00ffa2"
        activeColor="#07362b"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setActiveTarget('user1');
        }}
      />

      <SpatialButton
        position={[0.275, 0.255, 0.004]}
        width={0.52}
        height={0.055}
        fontSize={0.019}
        label={`USER 2: ${user2CountryData?.Country_EN ?? 'Target'}`}
        rightLabel={
          user2CountryData ? `${Math.round(user2CountryData['Score 2025'])}` : '--'
        }
        alignLeft
        active={activeTarget === 'user2'}
        accentColor="#00e5ff"
        activeColor="#0a2e45"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setActiveTarget('user2');
        }}
      />

      {/* Row 2: Freedom Tier Filter Tabs + Sort Toggle */}
      <SpatialButton
        position={[-0.435, 0.18, 0.004]}
        width={0.19}
        height={0.044}
        fontSize={0.016}
        label={`ALL (${countries.length || 0})`}
        active={tierFilter === 'all'}
        accentColor={activeAccent}
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTierFilter('all');
        }}
      />
      <SpatialButton
        position={[-0.225, 0.18, 0.004]}
        width={0.20}
        height={0.044}
        fontSize={0.016}
        label="GOOD 70+"
        active={tierFilter === 'good'}
        accentColor="#00ffa2"
        activeColor="#07362b"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTierFilter('good');
        }}
      />
      <SpatialButton
        position={[-0.01, 0.18, 0.004]}
        width={0.205}
        height={0.044}
        fontSize={0.0155}
        label="ISSUES 45–69"
        active={tierFilter === 'problems'}
        accentColor="#ffb700"
        activeColor="#3b2806"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTierFilter('problems');
        }}
      />
      <SpatialButton
        position={[0.205, 0.18, 0.004]}
        width={0.20}
        height={0.044}
        fontSize={0.0155}
        label="CRITICAL <45"
        active={tierFilter === 'critical'}
        accentColor="#ff2a55"
        activeColor="#3d0b19"
        onClick={() => {
          spatialAudio.playFoley('switch');
          setTierFilter('critical');
        }}
      />
      <SpatialButton
        position={[0.425, 0.18, 0.004]}
        width={0.21}
        height={0.044}
        fontSize={0.0155}
        label={sortMode === 'rank' ? 'SORT: SCORE' : 'SORT: A–Z'}
        active={sortMode === 'alpha'}
        accentColor="#94a3b8"
        onClick={() => {
          spatialAudio.playFoley('click');
          setSortMode((m) => (m === 'rank' ? 'alpha' : 'rank'));
        }}
      />

      {/* Row 3: Scrollable 5-Row Country Selector List */}
      <group position={[0, -0.02, 0.004]}>
        {/* Recessed List Backdrop */}
        <mesh position={[-0.055, 0, -0.002]}>
          <planeGeometry args={[0.96, 0.31]} />
          <meshStandardMaterial color="#03060f" roughness={0.6} metalness={0.3} />
        </mesh>

        {visibleSlice.length === 0 ? (
          <Text position={[-0.055, 0, 0.01]} fontSize={0.022} color="#64748b" anchorX="center" raycast={NOOP_RAYCAST}>
            No countries match this tier
          </Text>
        ) : (
          visibleSlice.map((country, idx) => {
            const rowY = 0.118 - idx * 0.059;
            const score = country['Score 2025'];
            const isSelected = activeSelection?.Country_EN === country.Country_EN;
            const rowAccent = getScoreAccent(score);
            const rankStr = country.Rank ? `#${country.Rank}` : '';

            return (
              <SpatialButton
                key={country.ISO || country.Country_EN}
                position={[-0.055, rowY, 0]}
                width={0.93}
                height={0.050}
                depth={0.01}
                radius={0.009}
                fontSize={0.019}
                label={`${rankStr ? rankStr + '  ' : ''}${country.Country_EN}`}
                rightLabel={`RSF ${score.toFixed(1)}`}
                alignLeft
                active={isSelected}
                accentColor={rowAccent}
                baseColor="#0b1220"
                activeColor="#10293d"
                onClick={() => handleSelectCountry(country)}
              />
            );
          })
        )}

        {/* Right Scroll Controls & Thumb Track */}
        <SpatialButton
          position={[0.485, 0.115, 0]}
          width={0.095}
          height={0.054}
          fontSize={0.024}
          label="▲"
          disabled={clampedOffset <= 0}
          accentColor={activeAccent}
          onClick={() => {
            spatialAudio.playFoley('scroll');
            setScrollOffset((o) => Math.max(0, o - VISIBLE_ROWS));
          }}
        />

        {/* Scroll Track */}
        <mesh position={[0.485, 0.0, 0.001]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.014, scrollTrackHeight - 0.1]} />
          <meshBasicMaterial color="#1e293b" />
        </mesh>
        {/* Scroll Thumb */}
        <mesh position={[0.485, thumbY * 0.52, 0.003]} raycast={NOOP_RAYCAST}>
          <planeGeometry args={[0.018, 0.036]} />
          <meshBasicMaterial color={activeAccent} />
        </mesh>

        <SpatialButton
          position={[0.485, -0.115, 0]}
          width={0.095}
          height={0.054}
          fontSize={0.024}
          label="▼"
          disabled={clampedOffset >= maxOffset}
          accentColor={activeAccent}
          onClick={() => {
            spatialAudio.playFoley('scroll');
            setScrollOffset((o) => Math.min(maxOffset, o + VISIBLE_ROWS));
          }}
        />
      </group>

      {/* Row 4: Mode, Hardware & Audio Quick Strip */}
      <group position={[0, -0.255, 0.004]}>
        <SpatialButton
          position={[-0.432, 0, 0]}
          width={0.204}
          height={0.058}
          fontSize={0.0165}
          label={sessionType === 'solo' ? 'MODE: SOLO' : 'MODE: 2-PLAYER'}
          active={sessionType === 'multi'}
          accentColor="#a855f7"
          activeColor="#2d124d"
          onClick={() => {
            spatialAudio.playFoley('switch');
            onToggleSessionType();
          }}
        />

        <SpatialButton
          position={[-0.216, 0, 0]}
          width={0.204}
          height={0.058}
          fontSize={0.0165}
          label={`CAM: ${facingMode === 'user' ? 'FRONT' : 'REAR'}`}
          active={facingMode === 'environment'}
          accentColor="#38bdf8"
          activeColor="#0c2f4a"
          onClick={() => {
            spatialAudio.playFoley('switch');
            onToggleCamera();
          }}
        />

        <SpatialButton
          position={[0, 0, 0]}
          width={0.204}
          height={0.058}
          fontSize={0.0165}
          label={xrMode === 'ar' ? 'VIEW: AR PASS' : 'VIEW: VR SPACE'}
          active={xrMode === 'ar'}
          accentColor="#00e5ff"
          activeColor="#083344"
          onClick={() => {
            spatialAudio.playFoley('switch');
            onToggleXrMode?.();
          }}
        />

        <SpatialButton
          position={[0.216, 0, 0]}
          width={0.204}
          height={0.058}
          fontSize={0.0165}
          label={drawerOpen ? 'DRAWER: ON' : 'DRAWER: OFF'}
          active={drawerOpen}
          accentColor="#00ffa2"
          activeColor="#07362b"
          onClick={() => {
            spatialAudio.playFoley(drawerOpen ? 'drawerClose' : 'drawerOpen');
            onToggleDrawer?.();
          }}
        />

        <SpatialButton
          position={[0.432, 0, 0]}
          width={0.204}
          height={0.058}
          fontSize={0.0165}
          label={mixerState.muted ? 'AUDIO: MUTED' : `AUDIO: ${Math.round(mixerState.masterVolume * 100)}%`}
          active={!mixerState.muted}
          accentColor={mixerState.muted ? '#ff2a55' : '#00ffa2'}
          activeColor="#07362b"
          onClick={() => {
            spatialAudio.toggleMute();
            spatialAudio.playFoley('click');
          }}
        />
      </group>

      {/* Footer Hint */}
      <Text
        position={[0, -0.34, 0.005]}
        fontSize={0.0165}
        color="#64748b"
        anchorX="center"
        anchorY="middle"
        raycast={NOOP_RAYCAST}
      >
        {`Showing ${filteredCountries.length ? clampedOffset + 1 : 0}–${Math.min(
          clampedOffset + VISIBLE_ROWS,
          filteredCountries.length
        )} of ${filteredCountries.length} nations · Select target above, then choose a nation`}
      </Text>
    </group>
  );
}
