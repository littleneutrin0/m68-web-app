import { useState, useCallback } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Hook para xestionar unha conversa única coa "voz interna".
 * A voz que responde determínase automaticamente polo estado do xogo
 * (dominantVoice), pero a conversa é un só fío continuo.
 * Cada mensaxe de IA leva asociada a voz que respondeu.
 */
export default function useAIChat() {
  // Conversa única: [{sender, text, voiceId?, timestamp}]
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  const sendMessage = useCallback(async (text, dominantVoice, sceneContext) => {
    const userMsg = { sender: 'user', text, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE}/api/ai/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          voiceId: dominantVoice,
          sceneId: sceneContext.sceneId,
          sceneText: sceneContext.sceneText,
          sceneAiContext: sceneContext.sceneAiContext,
          gameState: sceneContext.gameState,
          conversationHistory: messages.slice(-10),
        }),
      });

      const data = await response.json();
      const reply = data?.reply || data?.error || 'Non podo pensar con claridade...';
      const respondingVoice = data?.voiceId || dominantVoice;

      setMessages(prev => [...prev, {
        sender: 'ai',
        text: reply,
        voiceId: respondingVoice,
        timestamp: Date.now(),
      }]);
    } catch (err) {
      console.error('Erro ao conectar coa IA:', err);
      setMessages(prev => [...prev, {
        sender: 'ai',
        text: 'Non podo pensar con claridade...',
        voiceId: dominantVoice,
        timestamp: Date.now(),
      }]);
    } finally {
      setIsLoading(false);
    }
  }, [messages]);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    isLoading,
    sendMessage,
    clearMessages,
  };
}
