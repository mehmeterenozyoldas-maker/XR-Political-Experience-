import React, { useState } from 'react';
import { CountryData } from '../types';
import { ScrambleText } from './ScrambleText';
import { motion, AnimatePresence } from 'motion/react';

interface InfoPopupProps {
  countryData: CountryData | null;
}

export function InfoPopup({ countryData }: InfoPopupProps) {
  const [openPopupId, setOpenPopupId] = useState<string | null>(null);

  const togglePopup = (id: string) => {
    setOpenPopupId(openPopupId === id ? null : id);
  };

  const categories = [
    {
      id: 'pop-up-1',
      title: 'Political context',
      score: countryData?.['Political Context'],
      bgOpacity: 'bg-black/70',
      desc: 'Evaluates how free and supported the media is in holding political powers accountable without pressure or interference from the state or political groups.',
    },
    {
      id: 'pop-up-2',
      title: 'Economic context',
      score: countryData?.['Economic Context'],
      bgOpacity: 'bg-black/60',
      desc: 'Evaluates how much financial pressure (whether from the government, advertisers, or owners) affects media independence and fairness.',
    },
    {
      id: 'pop-up-3',
      title: 'Legal framework',
      score: countryData?.['Legal Context'],
      bgOpacity: 'bg-black/50',
      desc: 'Evaluates how well journalists are protected by laws to freely express themselves, access information, and avoid punishment or violence for their work.',
    },
    {
      id: 'pop-up-4',
      title: 'Sociocultural context',
      score: countryData?.['Social Context'],
      bgOpacity: 'bg-black/40',
      desc: 'Evaluates how much social or cultural biases and taboos prevent journalists from covering certain topics or expressing themselves freely.',
    },
    {
      id: 'pop-up-5',
      title: 'Security',
      score: countryData?.['Safety'],
      bgOpacity: 'bg-black/30',
      desc: 'Evaluates how physically, emotionally, and professionally safe journalists are while doing their job, including threats, violence, and intimidation.',
    },
  ];

  return (
    <div className="w-[350px] sm:w-[650px] lg:w-[50vw] xl:w-[750px] max-w-full p-0 sm:p-4 lg:p-8 pt-4 lg:pr-0 lg:pb-[0.5%] flex flex-col flex-shrink-0" id="infoPopup">
      <div className="flex flex-col">
        <div className="bg-white/10 text-white p-5 m-0 text-xl text-center border border-white/30 backdrop-blur-sm">
          {countryData ? (
            <>
              Score Breakdown of <ScrambleText text={countryData.Country_EN} trigger="mount" duration={200} as="span" className="font-bold" />
            </>
          ) : (
            "Waiting for selection"
          )}
        </div>
        
        {categories.map((cat, i) => (
          <div key={cat.id}>
            <div 
              className="flex flex-row justify-between relative p-4 m-0 border-b border-l border-r border-white/30 cursor-pointer select-none bg-black/50"
              onClick={() => togglePopup(cat.id)}
            >
              {/* Progress bar background */}
              <div 
                className={`absolute top-0 left-0 h-full bg-white/20 transition-all duration-500`} 
                style={{ width: `${cat.score || 0}%` }}
              />
              
              <div className="flex items-center gap-2 relative z-10 text-white">
                <div className="title font-bold w-4">{openPopupId === cat.id ? '↑' : '↓'}</div>
                <div>{cat.title}</div>
              </div>
              <div className="relative z-10 text-white">
                {cat.score !== undefined ? Math.round(cat.score) : 'X'}/100
              </div>
            </div>
            
            <AnimatePresence>
              {openPopupId === cat.id && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3 }}
                  className="overflow-hidden border-b border-l border-r border-white/30 bg-white/5"
                >
                  <p className="m-0 p-2.5 text-white/80">
                    {cat.desc}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row border-b border-l border-r border-white/30 bg-black/50">
        <div className="flex flex-col sm:border-r border-white/30 sm:w-1/2">
          <div className="bg-white/10 text-white text-center p-1.5 border-b border-white/30">The Data</div>
          <div className="p-4 text-sm md:text-base text-white/90">
            The data for this project is produced by the non-profit organization <span className="bg-white/20 italic px-1 rounded-sm">Reporters without Borders</span>. Their annual press freedom scores <span className="bg-white/20 px-1 rounded-sm">compare the press freedom of 180 countries and territories</span> to combat censorship, protect journalists, and advocate for free independent media globally.
          </div>
          <a className="text-cyan-400 hover:text-cyan-300 pl-4 pb-4 underline" href="https://rsf.org/en/index" target="_blank" rel="noopener noreferrer">View official list</a>
        </div>
        <div className="flex flex-col sm:w-1/2 border-t sm:border-t-0 border-white/30">
          <div className="bg-white/10 text-white text-center p-1.5 border-b border-white/30">What is Press Freedom?</div>
          <div className="p-4 text-justify italic text-sm md:text-base text-white/90">
            “<span className="bg-white/20 px-1 rounded-sm">Press freedom</span> is defined as the ability of journalists as individuals and collectives to select, produce, and disseminate news in the public interest <span className="bg-white/20 px-1 rounded-sm">independent of political, economic, legal, and social interference</span> and in the absence of threats to their physical and mental safety.” [Reporters without Borders]
          </div>
          <a className="text-cyan-400 hover:text-cyan-300 pl-4 pb-4 underline" href="https://rsf.org/" target="_blank" rel="noopener noreferrer">Find out more</a>
        </div>
      </div>

      <div className="bg-white/5 border-l border-r border-b border-white/30 text-white/70 p-2.5 m-0 flex flex-row flex-wrap items-center justify-center text-sm">
        <div>Website by</div>
        &nbsp;
        <a href="https://juliadaser.com" target="_blank" rel="noopener noreferrer" className="text-white hover:text-cyan-300 underline">Julia Daser</a>
        &nbsp;
        <div>and</div>
        &nbsp;
        <a href="https://www.altrs.wiki" target="_blank" rel="noopener noreferrer" className="text-white hover:text-cyan-300 underline">Robin Altman</a>
      </div>
      <div className="p-6"></div>
    </div>
  );
}
