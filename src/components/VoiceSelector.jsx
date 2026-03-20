import React from 'react';
import voicesConfig from '../data/voices.json';

/**
 * Barra de tabs horizontal coas 6 voces internas.
 * Cada voz ten a súa cor e icona. A voz activa destácase.
 */
const VoiceSelector = ({ activeVoice, onSelect, unreadVoices = new Set() }) => {
  const voiceEntries = Object.entries(voicesConfig.voices);

  return (
    <div className="flex gap-1 overflow-x-auto px-2 py-2 bg-black/50">
      {voiceEntries.map(([voiceId, voice]) => {
        const isActive = voiceId === activeVoice;
        const hasUnread = unreadVoices.has(voiceId);

        return (
          <button
            key={voiceId}
            onClick={() => onSelect(voiceId)}
            className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-sm text-xs font-mono font-bold uppercase tracking-wider transition-all whitespace-nowrap ${
              isActive
                ? 'text-white scale-105'
                : 'text-white/50 hover:text-white/80'
            }`}
            style={{
              backgroundColor: isActive ? voice.color + '33' : 'transparent',
              borderBottom: isActive ? `2px solid ${voice.color}` : '2px solid transparent',
            }}
          >
            <span
              className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black text-white"
              style={{ backgroundColor: voice.color }}
            >
              {voice.icon}
            </span>
            <span className="hidden sm:inline">{voice.label}</span>
            {/* Indicador de non lido */}
            {hasUnread && !isActive && (
              <span
                className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full animate-pulse"
                style={{ backgroundColor: voice.color }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
};

export default VoiceSelector;
