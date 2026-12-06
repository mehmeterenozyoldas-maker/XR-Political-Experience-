import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';

interface BroadcastBeaconProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  score: number | null;
  label: string;
  isLocal?: boolean;
}

const _targetColor = new THREE.Color();
const _colorLow = new THREE.Color('#ff2a55');
const _colorMid = new THREE.Color('#00e5ff');
const _colorHigh = new THREE.Color('#00ffa2');

function createSoftParticleTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1.0)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function BroadcastBeacon({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  score,
  label,
  isLocal = false,
}: BroadcastBeaconProps) {
  const spireGroupRef = useRef<THREE.Group>(null);
  const arc1Ref = useRef<THREE.Mesh>(null);
  const arc2Ref = useRef<THREE.Mesh>(null);
  const arc3Ref = useRef<THREE.Mesh>(null);
  const emitterRef = useRef<THREE.Mesh>(null);
  const collarRingRef = useRef<THREE.Mesh>(null);
  const particlesRef = useRef<THREE.Points>(null);

  const numScore = score !== null && !isNaN(score) ? score : 50;
  const normScore = Math.max(0, Math.min(100, numScore)) / 100;
  const isLow = normScore < 0.45;
  const isHigh = normScore >= 0.7;

  const statusLabel = isLow ? 'SIGNAL JAMMED' : isHigh ? 'OPEN BROADCAST' : 'FILTERED SIGNAL';

  const animState = useRef({
    norm: normScore,
    censorship: 1 - normScore,
    color: new THREE.Color(isLow ? '#ff2a55' : isHigh ? '#00ffa2' : '#00e5ff'),
  });

  // 1. Anodized Architectural Pedestal Base (Lathe)
  const plinthGeometry = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.0, -0.25),
      new THREE.Vector2(0.185, -0.25),
      new THREE.Vector2(0.195, -0.23),
      new THREE.Vector2(0.165, -0.195),
      new THREE.Vector2(0.088, -0.17),
      new THREE.Vector2(0.068, -0.14),
      new THREE.Vector2(0.0, -0.14),
    ];
    const geo = new THREE.LatheGeometry(pts, 32);
    geo.computeVertexNormals();
    return geo;
  }, []);

  // 2. Central Carrier Signal Core Shader Material (Harmonic pulses vs Redacted Blackout)
  const coreMaterial = useMemo(() => {
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uScoreNorm: { value: normScore },
        uAccent: { value: new THREE.Color('#00e5ff') },
      },
      transparent: true,
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        uniform float uTime;
        uniform float uScoreNorm;

        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          vec3 pos = position;
          float censor = 1.0 - uScoreNorm;
          float severity = smoothstep(0.35, 0.95, censor);
          float slice = floor(uv.y * 16.0);
          float jitter = step(0.68, fract(sin(slice * 37.2 + floor(uTime * 11.0)) * 43758.5453));
          pos.x += sin(uTime * 19.0 + slice) * jitter * severity * 0.014;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uScoreNorm;
        uniform vec3 uAccent;
        varying vec2 vUv;
        varying vec3 vNormal;

        float hash(float n) { return fract(sin(n) * 43758.5453); }

        void main() {
          float censor = 1.0 - uScoreNorm;
          float fresnel = pow(1.0 - clamp(abs(vNormal.z), 0.0, 1.0), 1.8);

          // Upward carrier pulse waves
          float speed = mix(1.4, 4.2, censor);
          float wave = 0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * speed);
          float packet = smoothstep(0.72, 0.98, fract(vUv.y * 2.5 - uTime * 0.85));

          // Censorship blackout bands slicing the core
          float band = floor(vUv.y * 14.0);
          float gate = step(mix(1.05, 0.42, smoothstep(0.35, 0.95, censor)), hash(band + floor(uTime * 7.0) * 0.17));

          vec3 col = uAccent * (0.45 + wave * 0.35 + packet * 0.65 + fresnel * 0.45);
          col *= (1.0 - gate * 0.88);
          float alpha = mix(0.92, 0.35, gate) * (0.75 + 0.25 * packet);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
  }, []);

  // 3. Signal Packet / Static Interference Particle Cloud
  const particleCount = 96;
  const particleTexture = useMemo(() => createSoftParticleTexture(), []);
  const [positions, seeds] = useMemo(() => {
    const pos = new Float32Array(particleCount * 3);
    const seedArr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      seedArr[i * 3] = Math.random(); // phase
      seedArr[i * 3 + 1] = Math.random() * Math.PI * 2; // angle
      seedArr[i * 3 + 2] = Math.random(); // radial jitter
    }
    return [pos, seedArr];
  }, []);

  useEffect(() => {
    return () => {
      plinthGeometry.dispose();
      coreMaterial.dispose();
      particleTexture.dispose();
    };
  }, [plinthGeometry, coreMaterial, particleTexture]);

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const dt = Math.min(delta, 0.1);

    const s = animState.current;
    s.norm = THREE.MathUtils.damp(s.norm, normScore, 4.5, dt);
    s.censorship = 1 - s.norm;

    if (s.norm < 0.45) {
      _targetColor.copy(_colorLow);
    } else if (s.norm >= 0.7) {
      _targetColor.copy(_colorHigh);
    } else {
      _targetColor.copy(_colorMid);
    }
    s.color.lerp(_targetColor, 1 - Math.exp(-5 * dt));

    coreMaterial.uniforms.uTime.value = t;
    coreMaterial.uniforms.uScoreNorm.value = s.norm;
    coreMaterial.uniforms.uAccent.value.copy(s.color);

    const censorSeverity = Math.max(0, (0.55 - s.norm) / 0.55);

    if (spireGroupRef.current) {
      spireGroupRef.current.position.y = Math.sin(t * 1.4 + (isLocal ? 0 : 1.7)) * 0.015;
    }

    // Orbital telemetry arcs: smooth harmonic sweep when open, erratic jitter when censored
    const jitterA = censorSeverity > 0.15 ? Math.sin(t * 17.0) * censorSeverity * 0.18 : 0;
    const jitterB = censorSeverity > 0.15 ? Math.cos(t * 23.0) * censorSeverity * 0.22 : 0;

    if (arc1Ref.current) {
      arc1Ref.current.rotation.z = t * 0.65 + jitterA;
      arc1Ref.current.rotation.x = 0.62 + Math.sin(t * 0.4) * 0.08;
    }
    if (arc2Ref.current) {
      arc2Ref.current.rotation.z = -t * 0.85 + jitterB;
      arc2Ref.current.rotation.y = 0.45 + Math.cos(t * 0.5) * 0.12;
    }
    if (arc3Ref.current) {
      arc3Ref.current.rotation.z = t * 1.15 - jitterA;
    }

    if (emitterRef.current) {
      const pulseScale = 1 + Math.sin(t * (2.5 + censorSeverity * 7.0)) * (0.08 + censorSeverity * 0.12);
      emitterRef.current.scale.setScalar(pulseScale);
      emitterRef.current.rotation.y = t * 0.9;
    }

    if (collarRingRef.current) {
      collarRingRef.current.rotation.z = -t * 0.35;
    }

    // Particles: rising ordered orbital rings when open -> scattered static cloud when censored
    if (particlesRef.current) {
      const posAttr = particlesRef.current.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < particleCount; i++) {
        const phase = seeds[i * 3];
        const baseAngle = seeds[i * 3 + 1];
        const rJitter = seeds[i * 3 + 2];

        const cycle = (phase + t * (0.28 + censorSeverity * 0.45)) % 1.0;

        // Open broadcast: tight rising helical envelope from plinth to emitter tip
        const cleanRadius = 0.12 + Math.sin(cycle * Math.PI) * 0.14;
        const cleanAngle = baseAngle + t * 0.9 + cycle * 2.2;
        const cleanY = -0.15 + cycle * 0.52;

        // Censored static: chaotic radial burst & high-frequency scatter
        const staticBurst = 0.18 + rJitter * 0.34;
        const staticAngle = baseAngle + Math.sin(t * 9.0 + i) * 1.6;
        const staticY = -0.05 + (rJitter - 0.35) * 0.58 + Math.cos(t * 13.0 + i * 0.7) * 0.06;

        const r = THREE.MathUtils.lerp(cleanRadius, staticBurst, censorSeverity);
        const angle = THREE.MathUtils.lerp(cleanAngle, staticAngle, censorSeverity);
        const y = THREE.MathUtils.lerp(cleanY, staticY, censorSeverity);

        posAttr.setXYZ(i, Math.cos(angle) * r, y, Math.sin(angle) * r);
      }
      posAttr.needsUpdate = true;
    }
  });

  const accentHex = isLow ? '#ff2a55' : isHigh ? '#00ffa2' : '#00e5ff';

  return (
    <group position={position} rotation={rotation}>
      <group ref={spireGroupRef}>
        {/* 1. Anodized Pedestal Base */}
        <mesh geometry={plinthGeometry}>
          <meshPhysicalMaterial
            color="#0a101d"
            metalness={0.88}
            roughness={0.22}
            clearcoat={0.85}
            envMapIntensity={1.2}
          />
        </mesh>

        {/* Grounding Collar Ring */}
        <mesh ref={collarRingRef} position={[0, -0.175, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.145, 0.0045, 10, 48]} />
          <meshBasicMaterial color={accentHex} transparent opacity={0.85} />
        </mesh>

        {/* 2. Three Architectural Structural Struts Framing Core */}
        {[0, 1, 2].map((idx) => {
          const a = (idx / 3) * Math.PI * 2 + Math.PI / 6;
          const rx = Math.cos(a) * 0.062;
          const rz = Math.sin(a) * 0.062;
          return (
            <mesh key={idx} position={[rx, 0.04, rz]} rotation={[Math.sin(a) * 0.06, 0, -Math.cos(a) * 0.06]}>
              <cylinderGeometry args={[0.0055, 0.0085, 0.38, 10]} />
              <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.25} />
            </mesh>
          );
        })}

        {/* 3. Central Glowing Signal Carrier Core */}
        <mesh position={[0, 0.04, 0]} material={coreMaterial}>
          <cylinderGeometry args={[0.015, 0.034, 0.36, 24, 16, false]} />
        </mesh>

        {/* Top Collector Collar */}
        <mesh position={[0, 0.22, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.048, 0.0045, 10, 32]} />
          <meshStandardMaterial color="#334155" metalness={0.9} roughness={0.2} />
        </mesh>

        {/* 4. Precision Transceiver Emitter Tip */}
        <mesh ref={emitterRef} position={[0, 0.275, 0]} scale={[0.75, 1.5, 0.75]}>
          <octahedronGeometry args={[0.032, 0]} />
          <meshBasicMaterial color={accentHex} />
        </mesh>

        {/* 5. Concentric Orbital Telemetry Arcs */}
        <mesh ref={arc1Ref} position={[0, 0.08, 0]} rotation={[0.62, 0.15, 0]}>
          <torusGeometry args={[0.20, 0.0045, 10, 48, Math.PI * 1.25]} />
          <meshBasicMaterial color={accentHex} transparent opacity={0.78} />
        </mesh>

        <mesh ref={arc2Ref} position={[0, 0.13, 0]} rotation={[-0.55, 0.45, 0]}>
          <torusGeometry args={[0.255, 0.0038, 10, 48, Math.PI * 1.1]} />
          <meshBasicMaterial color={accentHex} transparent opacity={0.55} />
        </mesh>

        <mesh ref={arc3Ref} position={[0, 0.21, 0]} rotation={[Math.PI / 2.2, 0, 0]}>
          <torusGeometry args={[0.145, 0.0035, 10, 40, Math.PI * 1.4]} />
          <meshBasicMaterial color="#e2e8f0" transparent opacity={0.45} />
        </mesh>

        {/* 6. Signal Packets / Static Interference Particles */}
        <points ref={particlesRef}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[positions, 3]} />
          </bufferGeometry>
          <pointsMaterial
            size={0.032}
            map={particleTexture}
            alphaMap={particleTexture}
            color={accentHex}
            transparent
            opacity={0.78}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
      </group>

      {/* 7. Unobstructed Editorial Telemetry Nameplate below Pedestal */}
      <group position={[0, -0.345, 0.02]}>
        <mesh position={[0, 0, -0.008]}>
          <planeGeometry args={[0.68, 0.125]} />
          <meshStandardMaterial
            color="#030712"
            roughness={0.45}
            metalness={0.5}
            transparent
            opacity={0.86}
          />
        </mesh>
        <mesh position={[0, 0.062, -0.004]}>
          <planeGeometry args={[0.68, 0.0038]} />
          <meshBasicMaterial color={accentHex} />
        </mesh>
        <Text
          position={[0, 0.025, 0.004]}
          fontSize={0.032}
          color="#e2e8f0"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.06}
          maxWidth={0.63}
        >
          {label}
        </Text>
        <Text
          position={[0, -0.025, 0.004]}
          fontSize={0.038}
          color={accentHex}
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.04}
        >
          {`RSF ${Math.round(numScore)} · ${statusLabel}`}
        </Text>
      </group>
    </group>
  );
}
