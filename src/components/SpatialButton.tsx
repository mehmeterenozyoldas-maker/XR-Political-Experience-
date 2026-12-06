import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, ThreeEvent } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import { spatialAudio } from '../utils/spatialAudioHaptics';

export function createRoundedRectShape(width: number, height: number, radius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -width / 2;
  const y = -height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  shape.moveTo(x + r, y);
  shape.lineTo(x + width - r, y);
  shape.quadraticCurveTo(x + width, y, x + width, y + r);
  shape.lineTo(x + width, y + height - r);
  shape.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  shape.lineTo(x + r, y + height);
  shape.quadraticCurveTo(x, y + height, x, y + height - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

const NOOP_RAYCAST = () => null;

interface SpatialButtonProps {
  position?: [number, number, number];
  width: number;
  height: number;
  depth?: number;
  radius?: number;
  label: string;
  rightLabel?: string;
  fontSize?: number;
  active?: boolean;
  disabled?: boolean;
  accentColor?: string;
  baseColor?: string;
  activeColor?: string;
  textColor?: string;
  alignLeft?: boolean;
  onClick?: () => void;
}

export function SpatialButton({
  position = [0, 0, 0],
  width,
  height,
  depth = 0.014,
  radius = 0.012,
  label,
  rightLabel,
  fontSize = 0.022,
  active = false,
  disabled = false,
  accentColor = '#00e5ff',
  baseColor = '#0c1322',
  activeColor = '#0e293d',
  textColor = '#f1f5f9',
  alignLeft = false,
  onClick,
}: SpatialButtonProps) {
  const buttonGroupRef = useRef<THREE.Group>(null);
  const hoveredPointers = useRef<Set<number>>(new Set());
  const pressedPointers = useRef<Set<number>>(new Set());
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const geometry = useMemo(() => {
    const shape = createRoundedRectShape(width, height, radius);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
      curveSegments: 8,
    });
    geo.computeVertexNormals();
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    return geo;
  }, [width, height, depth, radius]);

  const rimGeometry = useMemo(() => {
    const shape = createRoundedRectShape(width + 0.004, height + 0.004, radius + 0.002);
    return new THREE.ShapeGeometry(shape, 8);
  }, [width, height, radius]);

  useEffect(() => {
    return () => {
      hoveredPointers.current.clear();
      pressedPointers.current.clear();
      geometry.dispose();
      rimGeometry.dispose();
    };
  }, [geometry, rimGeometry]);

  // Reset hover/press cleanly if button becomes disabled while hovered
  useEffect(() => {
    if (disabled) {
      hoveredPointers.current.clear();
      pressedPointers.current.clear();
      setHovered(false);
      setPressed(false);
    }
  }, [disabled]);

  useFrame((_, delta) => {
    if (!buttonGroupRef.current) return;
    const dt = Math.min(delta, 0.1);
    const targetZ = disabled
      ? 0
      : pressed
        ? -0.008
        : hovered
          ? 0.008
          : active
            ? 0.004
            : 0;
    buttonGroupRef.current.position.z = THREE.MathUtils.damp(
      buttonGroupRef.current.position.z,
      targetZ,
      18,
      dt
    );
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (disabled) return;
    const pid = e.pointerId ?? -1;
    const wasHovered = hoveredPointers.current.size > 0;
    hoveredPointers.current.add(pid);
    setHovered(true);
    if (e.pointerType === 'mouse' || !e.pointerType) {
      document.body.style.cursor = 'pointer';
    }
    if (!wasHovered) {
      spatialAudio.playHoverFeedback(0.18);
    }
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const pid = e.pointerId ?? -1;
    hoveredPointers.current.delete(pid);
    pressedPointers.current.delete(pid);
    setHovered(hoveredPointers.current.size > 0);
    setPressed(pressedPointers.current.size > 0);
    if (hoveredPointers.current.size === 0 && (e.pointerType === 'mouse' || !e.pointerType)) {
      document.body.style.cursor = 'auto';
    }
  };

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (disabled) return;
    const pid = e.pointerId ?? -1;
    pressedPointers.current.add(pid);
    setPressed(true);
  };

  const handlePointerUp = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const pid = e.pointerId ?? -1;
    pressedPointers.current.delete(pid);
    setPressed(pressedPointers.current.size > 0);
  };

  const handlePointerCancel = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const pid = e.pointerId ?? -1;
    hoveredPointers.current.delete(pid);
    pressedPointers.current.delete(pid);
    setHovered(hoveredPointers.current.size > 0);
    setPressed(pressedPointers.current.size > 0);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (disabled) return;
    onClick?.();
  };

  const fillColor = disabled
    ? '#0a0f18'
    : active
      ? activeColor
      : hovered
        ? '#162238'
        : baseColor;

  const rimOpacity = disabled ? 0.12 : active ? 0.95 : hovered ? 0.75 : 0.28;
  const frontZ = depth + 0.004;

  return (
    <group position={position}>
      <group ref={buttonGroupRef}>
        {/* Tactile Beveled Button Cap (Sole Ray/Touch Collider for 100% Surface Hit) */}
        <mesh
          geometry={geometry}
          onPointerOver={handlePointerOver}
          onPointerOut={handlePointerOut}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={handleClick}
        >
          <meshStandardMaterial
            color={fillColor}
            roughness={hovered ? 0.25 : 0.38}
            metalness={0.65}
            emissive={active || hovered ? accentColor : '#000000'}
            emissiveIntensity={active ? 0.18 : hovered ? 0.1 : 0}
          />
        </mesh>

        {/* Subtle Glowing Backplate Rim (Non-blocking for XR ray/touch) */}
        <mesh geometry={rimGeometry} position={[0, 0, -0.001]} raycast={NOOP_RAYCAST}>
          <meshBasicMaterial color={accentColor} transparent opacity={rimOpacity} />
        </mesh>

        {/* Primary Label (Non-blocking so Text glyphs never swallow XR clicks) */}
        <Text
          position={[alignLeft ? -width / 2 + 0.022 : 0, 0, frontZ]}
          fontSize={fontSize}
          color={disabled ? '#475569' : active ? '#ffffff' : textColor}
          anchorX={alignLeft ? 'left' : 'center'}
          anchorY="middle"
          maxWidth={rightLabel ? width - 0.14 : width - 0.025}
          raycast={NOOP_RAYCAST}
        >
          {label}
        </Text>

        {/* Optional Right-Aligned Metric / Score Label */}
        {rightLabel && (
          <Text
            position={[width / 2 - 0.022, 0, frontZ]}
            fontSize={fontSize * 0.95}
            color={active ? '#ffffff' : accentColor}
            anchorX="right"
            anchorY="middle"
            raycast={NOOP_RAYCAST}
          >
            {rightLabel}
          </Text>
        )}
      </group>
    </group>
  );
}
