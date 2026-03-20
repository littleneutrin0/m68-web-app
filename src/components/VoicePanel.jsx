import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import voicesConfig from '../data/voices.json';

/**
 * Panel de conversa cunha "voz interna" única.
 * A personalidade que responde determínase automaticamente
 * polas decisións do xogador (dominantVoice).
 * Cada mensaxe de IA mostra a voz que respondeu (cor + nome).
 */
const VoicePanel = ({
  isOpen,
  onClose,
  dominantVoice,
  messages,
  isLoading,
  onSendMessage,
  sceneContext,
}) => {
  const [inputValue, setInputValue] = useState('');
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const currentVoice = voicesConfig.voices[dominantVoice] || voicesConfig.voices[voicesConfig.defaultVoice];

  // Auto-scroll ao fondo
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  // Focus no input ao abrir
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [isOpen]);

  const handleSend = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!inputValue.trim() || isLoading) return;
    onSendMessage(inputValue.trim(), dominantVoice, sceneContext);
    setInputValue('');
  };

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`fixed inset-y-0 right-0 w-full md:w-[420px] bg-black/95 border-l-4 transform transition-transform duration-300 ease-out z-[100] flex flex-col shadow-[-20px_0_50px_rgba(0,0,0,0.8)] ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
      style={{ borderColor: currentVoice?.color || '#dc2626' }}
    >
      {/* CABECEIRA */}
      <div className="p-4 border-b border-white/10 flex justify-between items-center bg-black/50">
        <div>
          <h2 className="text-white font-black uppercase tracking-widest text-lg flex items-center gap-2">
            <span
              className="w-7 h-7 rounded-full flex items-center justify-center text-sm font-black text-white transition-colors duration-500"
              style={{ backgroundColor: currentVoice?.color }}
            >
              {currentVoice?.icon}
            </span>
            <span>Voz Interna</span>
          </h2>
          <p className="text-[10px] text-white/40 uppercase tracking-widest mt-0.5">
            Dominante: <span className="font-bold" style={{ color: currentVoice?.color }}>{currentVoice?.label}</span>
          </p>
        </div>
        <button
          onClick={onClose}
          className="text-white/60 hover:text-white text-2xl leading-none px-2"
        >
          &times;
        </button>
      </div>

      {/* ÁREA DE MENSAXES */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 font-mono custom-scrollbar">
        {messages.length === 0 && (
          <div className="text-center py-8 space-y-3">
            <p className="text-white/20 text-xs italic">
              {currentVoice?.greeting || 'Podes falar comigo...'}
            </p>
            <div className="flex justify-center gap-2 flex-wrap px-4">
              {Object.values(voicesConfig.voices).map(v => (
                <span
                  key={v.label}
                  className="text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm"
                  style={{ color: v.color, borderColor: v.color + '44' }}
                >
                  {v.label}
                </span>
              ))}
            </div>
            <p className="text-white/15 text-[9px] uppercase tracking-widest">
              A voz que responde depende das t&uacute;as decisi&oacute;ns
            </p>
          </div>
        )}

        {messages.map((msg, idx) => {
          const msgVoice = msg.voiceId ? voicesConfig.voices[msg.voiceId] : null;

          return (
            <div
              key={idx}
              className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
            >
              {msg.sender === 'user' ? (
                <span className="text-[10px] uppercase tracking-widest mb-1 opacity-40 text-white">TI</span>
              ) : (
                <span
                  className="text-[10px] uppercase tracking-widest mb-1 font-bold flex items-center gap-1"
                  style={{ color: msgVoice?.color || currentVoice?.color }}
                >
                  <span
                    className="w-4 h-4 rounded-full inline-flex items-center justify-center text-[8px] font-black text-white"
                    style={{ backgroundColor: msgVoice?.color || currentVoice?.color }}
                  >
                    {msgVoice?.icon || '?'}
                  </span>
                  {msgVoice?.label || 'Voz'}
                </span>
              )}
              <div
                className={`max-w-[85%] p-3 text-sm border-2 ${
                  msg.sender === 'user'
                    ? 'border-white/30 text-white bg-white/5'
                    : 'text-white/90 shadow-[3px_3px_0px_rgba(0,0,0,0.5)]'
                }`}
                style={
                  msg.sender !== 'user'
                    ? {
                        borderColor: msgVoice?.color || '#dc2626',
                        backgroundColor: msgVoice?.colorBg || 'rgba(220,38,38,0.15)',
                      }
                    : undefined
                }
              >
                {msg.text}
              </div>
            </div>
          );
        })}

        {isLoading && (
          <div className="flex flex-col items-start">
            <span className="text-[10px] uppercase mb-1" style={{ color: currentVoice?.color }}>
              Pensando...
            </span>
            <div className="flex gap-1">
              {[0, 1, 2].map(i => (
                <motion.div
                  key={i}
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: currentVoice?.color }}
                  animate={{ opacity: [0.3, 1, 0.3] }}
                  transition={{ duration: 1, repeat: Infinity, delay: i * 0.2 }}
                />
              ))}
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* INPUT */}
      <form onSubmit={handleSend} className="p-3 border-t border-white/10 bg-black">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Escribe os teus pensamentos..."
            className="w-full bg-[#111] text-white font-mono p-3 pr-12 border-2 border-white/20 focus:outline-none placeholder-white/30 text-sm"
            style={{ borderColor: isLoading ? currentVoice?.color + '44' : undefined }}
            disabled={isLoading}
          />
          <button
            type="submit"
            disabled={isLoading}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-lg transition-colors"
            style={{ color: currentVoice?.color }}
          >
            &#10148;
          </button>
        </div>
      </form>
    </div>
  );
};

export default VoicePanel;
