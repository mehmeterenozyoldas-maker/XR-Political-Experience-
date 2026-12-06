import React, { useEffect, useState, useRef } from 'react';

interface ScrambleTextProps {
  text: string;
  duration?: number; // total duration in ms
  fps?: number;
  trigger?: 'mount' | 'hover';
  className?: string;
  as?: any;
}

export function ScrambleText({
  text,
  duration = 1000,
  fps = 20,
  trigger = 'mount',
  className = '',
  as: Component = 'span' as any,
}: ScrambleTextProps) {
  const [displayText, setDisplayText] = useState(text);
  const isHovered = useRef(false);
  const intervalRef = useRef<number | null>(null);

  const chars = "!@BLIWNCP1FEqrguwievslqWGWLA90247{";

  const runScramble = () => {
    if (intervalRef.current !== null) {
      clearInterval(intervalRef.current);
    }
    const intervalTime = 1000 / fps;
    const totalFrames = Math.floor(duration / intervalTime);
    let frame = 0;
    const length = text.length;

    intervalRef.current = window.setInterval(() => {
      let output = "";
      for (let i = 0; i < length; i++) {
        const currentChar = text[i];
        if (currentChar === " ") {
          output += " ";
        } else if (frame / totalFrames > i / length) {
          output += currentChar;
        } else {
          output += chars[Math.floor(Math.random() * chars.length)];
        }
      }
      setDisplayText(output);
      frame++;
      
      if (frame >= totalFrames) {
        if (intervalRef.current !== null) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        setDisplayText(text);
      }
    }, intervalTime);
  };

  useEffect(() => {
    if (trigger === 'mount') {
      runScramble();
    }
    return () => {
      if (intervalRef.current !== null) clearInterval(intervalRef.current);
    };
  }, [text, trigger]);

  const handleMouseEnter = () => {
    if (trigger === 'hover') {
      isHovered.current = true;
      runScramble();
    }
  };

  return (
    <Component className={className} onMouseEnter={handleMouseEnter}>
      {displayText}
    </Component>
  );
}
