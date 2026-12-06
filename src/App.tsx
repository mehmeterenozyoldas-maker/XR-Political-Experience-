import React, { useEffect, useState, useRef } from 'react';
import { CountryData } from './types';
import { parseCSV } from './utils';
import { Overlay } from './components/Overlay';
import { InfoPopup } from './components/InfoPopup';
import { ImmersiveCanvas } from './components/ImmersiveCanvas';
import { Dropdown } from './components/Dropdown';
import { ScrambleText } from './components/ScrambleText';
import { AnimatePresence } from 'motion/react';
import csvFileUrl from '/2025.csv?url';
import { spatialAudio } from './utils/spatialAudioHaptics';

export default function App() {
  const [showOverlay, setShowOverlay] = useState(true);
  const [showInfo, setShowInfo] = useState(false);
  const [countries, setCountries] = useState<CountryData[]>([]);
  
  // View & Session Mode State
  const [viewMode, setViewMode] = useState<'desktop' | 'vr'>('desktop');
  const [sessionType, setSessionType] = useState<'solo' | 'multi'>('multi');

  // User 1 & User 2 Country Data
  const [user1CountryName, setUser1CountryName] = useState<string>("Loading...");
  const [user1CountryData, setUser1CountryData] = useState<CountryData | null>(null);
  const [user1Score, setUser1Score] = useState<number | null>(null);

  const [user2CountryData, setUser2CountryData] = useState<CountryData | null>(null);
  const [minMax, setMinMax] = useState<{ min: number; max: number }>({ min: 0, max: 100 });
  
  const [canvasWidth, setCanvasWidth] = useState(750);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Responsive Canvas Width Logic with debounce
    let timeoutId: number;
    const updateWidth = () => {
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(() => {
        if (containerRef.current) {
          const parentWidth = containerRef.current.clientWidth;
          const width = parentWidth > 820 ? 820 : parentWidth;
          setCanvasWidth(width);
        }
      }, 100);
    };
    
    if (containerRef.current) {
      const parentWidth = containerRef.current.clientWidth;
      setCanvasWidth(parentWidth > 820 ? 820 : parentWidth);
    }
    
    window.addEventListener('resize', updateWidth);
    return () => {
      window.removeEventListener('resize', updateWidth);
      window.clearTimeout(timeoutId);
    };
  }, []);

  useEffect(() => {
    // Fetch CSV
    fetch(csvFileUrl)
      .then(res => res.text())
      .then(text => {
        const data = parseCSV(text);
        setCountries(data);
        
        // Calculate min/max scores
        const scores = data
          .map((row) => row["Score 2025"])
          .filter((val) => typeof val === "number" && !isNaN(val));
        const min = Math.min(...scores);
        const max = Math.max(...scores);
        setMinMax({ min, max });

        // Set default User 2 country if available
        if (data.length > 5) {
          setUser2CountryData(data[5]); // Default comparison
        }

        // Fetch User Location
        fetch("/api/location")
          .then((res) => res.json())
          .then((locationData) => {
            const locCountry = locationData.country_name;
            setUser1CountryName(locCountry || "Unknown Location");
            const match = data.find(
              (row) => row["Country_EN"]?.toLowerCase() === locCountry?.toLowerCase()
            );
            if (match) {
              setUser1CountryData(match);
              setUser1Score(match["Score 2025"]);
            }
          })
          .catch((err) => {
            console.error("Error fetching location:", err);
            setUser1CountryName("Unknown Location");
          });
      })
      .catch(err => console.error("Error loading CSV", err));
  }, []);

  return (
    <div className={`min-h-screen text-white overflow-x-hidden font-geist ${viewMode === 'vr' ? 'bg-zinc-950' : 'bg-black'}`}>
      <AnimatePresence>
        {showOverlay && <Overlay key="overlay" onEnter={() => setShowOverlay(false)} />}
      </AnimatePresence>
      
      <div className="p-[1.5%] pt-2 flex flex-col md:flex-row md:items-start items-center justify-center">
        {/* Left Side */}
        <div id="leftSide" className="w-full md:w-auto flex flex-col items-center" ref={containerRef}>
          
          {/* Header & Mode Selector Bar */}
          <div className="flex flex-col mb-4 items-center md:items-start w-full max-w-[820px]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-3 pb-2 border-b border-white/10">
              <div>
                <ScrambleText 
                  text="CENSORED" 
                  as="h1" 
                  trigger="hover" 
                  className="font-geo text-[56px] sm:text-[72px] m-0 p-0 leading-none cursor-default tracking-tight" 
                />
                <div className="flex items-center text-xs md:text-sm mt-1">
                  <h2 className="m-0 font-normal text-white/80">Press Freedom Spatial Empathy System</h2>
                  <button 
                    onClick={() => setShowInfo(!showInfo)}
                    className="ml-2.5 bg-white border border-white text-black px-2 py-0.5 hover:bg-black hover:text-white transition-colors text-xs font-semibold cursor-pointer"
                  >
                    INFO
                  </button>
                </div>
              </div>

              {/* VR Mode vs Desktop Mode Toggle */}
              <div className="flex flex-col items-end gap-2">
                <div className="bg-white/10 p-1 rounded-lg border border-white/20 flex gap-1 backdrop-blur-md">
                  <button
                    onClick={() => setViewMode('desktop')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                      viewMode === 'desktop' ? 'bg-white text-black font-semibold shadow-md' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                    Desktop Mode
                  </button>
                  <button
                    onClick={() => setViewMode('vr')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                      viewMode === 'vr' ? 'bg-emerald-400 text-black font-semibold shadow-[0_0_15px_rgba(0,255,150,0.4)]' : 'text-white/70 hover:text-white'
                    }`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 14v-4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-1.5a1.5 1.5 0 0 0-1.5-1.5v-1a1.5 1.5 0 0 0-1.5-1.5h-3a1.5 1.5 0 0 0-1.5 1.5v1a1.5 1.5 0 0 0-1.5 1.5H6a2 2 0 0 1-2-2z"/></svg>
                    VR Headset Mode
                  </button>
                </div>

                {/* Solo vs Multi-User Mode Badge */}
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-white/50 text-[11px]">Experience:</span>
                  <button
                    onClick={() => setSessionType('solo')}
                    className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                      sessionType === 'solo' ? 'border-cyan-400 text-cyan-300 bg-cyan-400/10' : 'border-white/20 text-white/60'
                    }`}
                  >
                    Solo Mode
                  </button>
                  <button
                    onClick={() => setSessionType('multi')}
                    className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                      sessionType === 'multi' ? 'border-emerald-400 text-emerald-300 bg-emerald-400/10' : 'border-white/20 text-white/60'
                    }`}
                  >
                    Multi-User (2-Player)
                  </button>
                </div>
              </div>
            </div>
          </div>
          
          {/* Main Canvas Frame */}
          <div className="flex flex-col w-full" style={{ maxWidth: canvasWidth }}>
            
            {/* Country Selectors Bar for User 1 & User 2 */}
            <div className="flex justify-between items-center w-full mb-1 bg-white/5 border border-white/20 p-2 rounded-t-lg backdrop-blur-md gap-2" style={{ width: canvasWidth }}>
              
              {/* User 1 Country Selection */}
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="w-2 h-2 rounded-full bg-emerald-400 flex-shrink-0"></span>
                <span className="text-xs font-semibold text-emerald-300 whitespace-nowrap">USER 1:</span>
                <div className="max-w-[180px] flex-1">
                  <Dropdown 
                    countries={countries} 
                    selectedCountry={user1CountryData?.Country_EN || user1CountryName}
                    onSelect={(country) => {
                      spatialAudio.playInteractionFeedback(country["Score 2025"]);
                      setUser1CountryData(country);
                      setUser1CountryName(country["Country_EN"]);
                      setUser1Score(country["Score 2025"]);
                    }} 
                  />
                </div>
              </div>

              <div className="text-white/30 text-xs font-mono px-2">VS</div>

              {/* User 2 Country Selection */}
              <div className="flex items-center gap-2 flex-1 min-w-0 justify-end">
                <span className="w-2 h-2 rounded-full bg-cyan-400 flex-shrink-0"></span>
                <span className="text-xs font-semibold text-cyan-300 whitespace-nowrap">USER 2:</span>
                <div className="max-w-[180px] flex-1">
                  <Dropdown 
                    countries={countries} 
                    selectedCountry={user2CountryData?.Country_EN || null}
                    onSelect={(country) => {
                      spatialAudio.playInteractionFeedback(country["Score 2025"]);
                      setUser2CountryData(country);
                      setShowInfo(true);
                    }} 
                  />
                </div>
              </div>

            </div>
            
            <ImmersiveCanvas 
              userCountry={user1CountryName}
              userScore={user1Score}
              selectedCountryName={user2CountryData?.["Country_EN"] || "Target Country"}
              selectedScore={user2CountryData?.["Score 2025"] ?? null}
              lowestScore={minMax.min}
              highestScore={minMax.max}
              canvasWidth={canvasWidth}
              viewMode={viewMode}
              sessionType={sessionType}
              countries={countries}
              user1CountryData={user1CountryData}
              user2CountryData={user2CountryData}
              onSelectUser1={(c) => {
                setUser1CountryData(c);
                setUser1CountryName(c["Country_EN"]);
                setUser1Score(c["Score 2025"]);
              }}
              onSelectUser2={(c) => {
                setUser2CountryData(c);
              }}
              onToggleSessionType={() => setSessionType(s => s === 'solo' ? 'multi' : 'solo')}
            />
          </div>
        </div>

        {/* Right Side (Info Popup) */}
        {showInfo && (
          <InfoPopup countryData={user2CountryData} />
        )}
      </div>
    </div>
  );
}
