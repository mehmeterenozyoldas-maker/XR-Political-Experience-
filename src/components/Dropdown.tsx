import React, { useState, useRef, useEffect } from 'react';
import { CountryData } from '../types';

interface DropdownProps {
  countries: CountryData[];
  selectedCountry?: string | null;
  onSelect: (country: CountryData) => void;
}

export function Dropdown({ countries, selectedCountry = null, onSelect }: DropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState('');
  const [selectedCountryName, setSelectedCountryName] = useState<string | null>(selectedCountry);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedCountry) {
      setSelectedCountryName(selectedCountry);
    }
  }, [selectedCountry]);

  // Close when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const filteredCountries = countries.filter(c => 
    c.Country_EN && c.Country_EN.toLowerCase().startsWith(filter.toLowerCase())
  );

  const handleSelect = (country: CountryData, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedCountryName(country.Country_EN);
    setFilter('');
    setIsOpen(false);
    onSelect(country);
  };

  const handleInputClick = () => {
    setIsOpen(true);
  };

  return (
    <div className="relative font-sans border border-white/30 border-b-0 cursor-pointer bg-white/5 backdrop-blur-sm" ref={dropdownRef}>
      <input
        type="text"
        placeholder={selectedCountryName || "Select Country"}
        className="bg-transparent font-geist text-base border-none cursor-pointer text-left py-2.5 px-2.5 h-10 w-full min-w-[200px] flex items-center box-border outline-none shadow-none text-white placeholder-white/70 focus:placeholder-white/30"
        value={filter}
        onChange={(e) => {
          setFilter(e.target.value);
          setIsOpen(true);
        }}
        onClick={handleInputClick}
      />
      
      {isOpen && (
        <div className="absolute bg-black/90 backdrop-blur-md w-[calc(100%+2px)] -left-[1px] border border-white/30 top-full z-[12] h-auto max-h-[300px] overflow-y-auto no-scrollbar">
          <ul className="list-none p-0 m-0 w-full">
            {filteredCountries.map(country => (
              <li 
                key={country.ISO}
                className="dropdown-menu-item w-full cursor-pointer p-2.5 px-5 box-border bg-transparent text-white hover:bg-white/10 transition-colors"
                onClick={(e) => handleSelect(country, e)}
              >
                <span>{country.Country_EN}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
