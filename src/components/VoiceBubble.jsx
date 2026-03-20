import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import voicesConfig from '../data/voices.json';

/**
 * Burbullas flotantes de interxección automática.
 * Aparecen no lado esquerdo cando as voces "falan" automaticamente
 * en momentos clave (estilo Disco Elysium).
 */
const VoiceBubble = ({ interjections, onDismiss, onOpenVoice }) => {
  return (
    <div className="fixed left-4 top-1/4 z-[80] flex flex-col gap-3 max-w-sm pointer-events-auto">
      <AnimatePresence>
        {interjections.map((interj, idx) => {
          const voice = voicesConfig.voices[interj.voiceId];
          if (!voice || !interj.text) return null;

          return (
            <motion.div
              key={`${interj.voiceId}-${idx}`}
              initial={{ opacity: 0, x: -100, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: -50, scale: 0.9 }}
              transition={{ delay: idx * 0.3, duration: 0.5, ease: 'easeOut' }}
              className="relative cursor-pointer group"
              onClick={() => onOpenVoice?.(interj.voiceId)}
            >
              <div
                className="p-3 pr-8 rounded-sm border-l-4 backdrop-blur-md shadow-lg"
                style={{
                  borderColor: voice.color,
                  background: `linear-gradient(135deg, ${voice.colorBg}, rgba(0,0,0,0.85))`,
                }}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black text-white"
                    style={{ backgroundColor: voice.color }}
                  >
                    {voice.icon}
                  </span>
                  <span
                    className="text-xs font-bold uppercase tracking-widest"
                    style={{ color: voice.color }}
                  >
                    {voice.label}
                  </span>
                </div>
                <p className="text-white/90 text-sm font-mono leading-snug">
                  {interj.text}
                </p>
              </div>
              {/* Botón cerrar */}
              <button
                onClick={(e) => { e.stopPropagation(); onDismiss?.(); }}
                className="absolute top-1 right-1 text-white/40 hover:text-white text-sm"
              >
                &times;
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};

export default VoiceBubble;
