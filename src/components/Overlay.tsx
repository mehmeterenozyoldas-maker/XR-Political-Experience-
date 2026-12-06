import React from 'react';
import { ScrambleText } from './ScrambleText';
import { motion } from 'motion/react';
import { spatialAudio } from '../utils/spatialAudioHaptics';

interface OverlayProps {
  onEnter: () => void;
}

export function Overlay({ onEnter }: OverlayProps) {
  const handleEnter = () => {
    spatialAudio.startAmbientSpatialDrone();
    spatialAudio.playFoley('drawerOpen');
    onEnter();
  };

  return (
    <motion.div 
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.8 }}
      className="fixed inset-0 flex items-center justify-center bg-black/80 backdrop-blur-md z-[9999] text-white"
    >
      <div className="w-[90%] sm:w-[70%] md:w-[50%] text-center flex flex-col items-center justify-center">
        <ScrambleText
          text="CENSORED"
          as="h1"
          className="text-[23vw] sm:text-[20vw] md:text-[14vw] leading-[0.5] font-geo m-0 p-0"
        />
        <motion.h3
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 1 }}
          className="pt-2.5 font-semibold"
        >
          Visualizing press freedom indexes around the world through camera pixellation.
        </motion.h3>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 1 }}
          className="w-full sm:w-[80%] md:w-[70%] mt-4"
        >
          A project that translates abstract data into an experience that illustrates what our world can feel like with restricted access to information.
        </motion.p>
        <motion.button
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.9, duration: 1 }}
          onClick={handleEnter}
          className="intro-button mt-8 border-[1.5px] border-white/50 bg-white/10 text-white px-5 py-2.5 text-xl cursor-pointer hover:bg-white hover:text-black transition-colors"
        >
          <span>Enter</span>
        </motion.button>
      </div>
    </motion.div>
  );
}
