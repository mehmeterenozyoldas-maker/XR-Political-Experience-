import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { createRoundedRectShape } from './SpatialButton';

interface EmpathyBridgeProps {
  score1: number | null;
  score2: number | null;
  country1?: string;
  country2?: string;
  pos1?: [number, number, number];
  pos2?: [number, number, number];
  cardPosition?: [number, number, number];
}

export function EmpathyBridge({
  score1,
  score2,
  country1 = 'User 1',
  country2 = 'User 2',
  pos1 = [-1.78, 2.72, -1.85],
  pos2 = [1.78, 2.72, -1.85],
  cardPosition = [0, 2.34, -2.25],
}: EmpathyBridgeProps) {
  const particlesRef = useRef<THREE.Points>(null);

  const s1 = score1 !== null ? score1 : 75;
  const s2 = score2 !== null ? score2 : 45;

  const scoreDelta = Math.abs(s1 - s2);
  const empathyIndex = Math.max(0, Math.min(100, Math.round(100 - scoreDelta * 0.85)));

  let bridgeColor = '#00ffa2';
  let statusText = 'HIGH EMPATHY RESONANCE';
  if (empathyIndex < 45) {
    bridgeColor = '#ff2a55';
    statusText = 'CRITICAL PERSPECTIVE GAP';
  } else if (empathyIndex < 75) {
    bridgeColor = '#ffb700';
    statusText = 'MODERATE CULTURAL SHIFT';
  }

  // Arc curve connecting the two cyber-busts overhead
  const curvePoints = useMemo(() => {
    const p1 = new THREE.Vector3(...pos1);
    const p2 = new THREE.Vector3(...pos2);
    const mid = new THREE.Vector3(
      (p1.x + p2.x) / 2,
      Math.max(p1.y, p2.y) + 0.42,
      (p1.z + p2.z) / 2 - 0.15
    );
    const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
    return curve.getPoints(48);
  }, [pos1, pos2]);

  const lineObj = useMemo(() => {
    const geo = new THREE.BufferGeometry().setFromPoints(curvePoints);
    const mat = new THREE.LineBasicMaterial({
      color: bridgeColor,
      transparent: true,
      opacity: 0.72,
    });
    return new THREE.Line(geo, mat);
  }, [curvePoints]);

  useEffect(() => {
    (lineObj.material as THREE.LineBasicMaterial).color.set(bridgeColor);
  }, [lineObj, bridgeColor]);

  useEffect(() => {
    return () => {
      lineObj.geometry.dispose();
      (lineObj.material as THREE.Material).dispose();
    };
  }, [lineObj]);

  // Beveled central empathy panel
  const cardGeo = useMemo(() => {
    const shape = createRoundedRectShape(1.28, 0.5, 0.024);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.015,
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
    const shape = createRoundedRectShape(1.3, 0.52, 0.028);
    return new THREE.ShapeGeometry(shape, 10);
  }, []);

  useEffect(() => {
    return () => {
      cardGeo.dispose();
      borderGeo.dispose();
    };
  }, [cardGeo, borderGeo]);

  // Soft signal packet sprite & positions along arc
  const minScore = Math.min(s1, s2);
  const scatterSeverity =
    minScore < 45
      ? Math.min(1, (45 - minScore) / 35)
      : empathyIndex < 45
        ? Math.min(0.8, (45 - empathyIndex) / 45)
        : 0;

  const particleCount = 54;
  const particlePositions = useMemo(() => new Float32Array(particleCount * 3), []);

  const particleSprite = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 32, 32);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      particleSprite.dispose();
    };
  }, [particleSprite]);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    const mat = lineObj.material as THREE.LineBasicMaterial;
    if (scatterSeverity > 0.1) {
      const flicker = 0.42 + 0.35 * Math.sin(t * 21.0) * Math.cos(t * 7.3);
      mat.opacity = Math.max(0.18, flicker);
    } else {
      mat.opacity = 0.78;
    }

    if (!particlesRef.current) return;
    const posAttr = particlesRef.current.geometry.attributes.position as THREE.BufferAttribute;

    const p1x = pos1[0], p1y = pos1[1], p1z = pos1[2];
    const p2x = pos2[0], p2y = pos2[1], p2z = pos2[2];
    const midY = Math.max(p1y, p2y) + 0.42;
    const midZ = (p1z + p2z) / 2 - 0.15;
    const midX = (p1x + p2x) / 2;

    for (let i = 0; i < particleCount; i++) {
      // Alternate bidirectional signal packets between Beacon 1 and Beacon 2
      const direction = i % 2 === 0 ? 1 : -1;
      const rawU = (i / particleCount + t * 0.24 * direction) % 1.0;
      const u = rawU < 0 ? rawU + 1.0 : rawU;
      const inv = 1 - u;

      let x = inv * inv * p1x + 2 * inv * u * midX + u * u * p2x;
      let y = inv * inv * p1y + 2 * inv * u * midY + u * u * p2y;
      let z = inv * inv * p1z + 2 * inv * u * midZ + u * u * p2z;

      if (scatterSeverity > 0.02) {
        // Scatter signal packets into static interference around mid-span & censored wings
        const envelope = Math.sin(u * Math.PI);
        const burst = scatterSeverity * (0.08 + 0.26 * envelope);
        x += Math.sin(t * 17.0 + i * 2.13) * burst * 0.85;
        y += Math.cos(t * 23.0 + i * 1.47) * burst;
        z += Math.sin(t * 19.0 - i * 3.07) * burst * 0.7;
      }

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  });

  return (
    <group>
      {/* Overhead Curved Signal Carrier Arc */}
      <primitive object={lineObj} />

      {/* Bidirectional Signal Packets / Static Interference */}
      <points ref={particlesRef}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[particlePositions, 3]} />
        </bufferGeometry>
        <pointsMaterial
          size={scatterSeverity > 0.25 ? 0.048 : 0.058}
          map={particleSprite}
          alphaMap={particleSprite}
          color={bridgeColor}
          transparent
          opacity={0.92}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Central Empathy Resonance Card */}
      <group position={cardPosition}>
        <mesh geometry={cardGeo} position={[0, 0, -0.016]}>
          <meshPhysicalMaterial
            color="#060b16"
            metalness={0.82}
            roughness={0.22}
            clearcoat={0.85}
            envMapIntensity={1.1}
          />
        </mesh>

        <mesh geometry={borderGeo} position={[0, 0, -0.018]}>
          <meshBasicMaterial color={bridgeColor} transparent opacity={0.42} />
        </mesh>

        <Text
          position={[0, 0.165, 0.008]}
          fontSize={0.036}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.12}
        >
          CULTURAL EMPATHY BRIDGE
        </Text>

        <Text
          position={[0, 0.055, 0.008]}
          fontSize={0.115}
          color={bridgeColor}
          anchorX="center"
          anchorY="middle"
        >
          {`${empathyIndex}%`}
        </Text>

        <Text
          position={[0, -0.065, 0.008]}
          fontSize={0.034}
          color="#f8fafc"
          anchorX="center"
          anchorY="middle"
          letterSpacing={0.06}
        >
          {statusText}
        </Text>

        <Text
          position={[0, -0.155, 0.008]}
          fontSize={0.025}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
          maxWidth={1.18}
        >
          {`DELTA ${Math.abs(Math.round(s1 - s2))} PTS · ${country1.toUpperCase()} ↔ ${country2.toUpperCase()}`}
        </Text>
      </group>
    </group>
  );
}
