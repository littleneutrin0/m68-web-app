import { useState, useRef, useCallback } from 'react';
import { selectActiveVoices } from '../lib/voiceRules';

const API_BASE = import.meta.env.VITE_API_URL || '';

/**
 * Hook que xestiona as interxeccións automáticas das voces.
 * Cando hai un momento de decisión, solicita ao servidor que
 * 2-3 voces comenten a situación automaticamente.
 */
export default function useVoiceEngine(voicesConfig) {
  const [interjections, setInterjections] = useState([]);
  const lastSceneRef = useRef(null);
  const cooldownRef = useRef(false);

  const requestInterjections = useCallback(async (sceneId, sceneText, sceneAiContext, gameState) => {
    // Evitar repetir na mesma escena ou durante cooldown
    if (cooldownRef.current || lastSceneRef.current === sceneId) return;
    cooldownRef.current = true;
    lastSceneRef.current = sceneId;

    // Seleccionar voces relevantes para esta escena
    const activeVoices = selectActiveVoices(sceneText, sceneAiContext, voicesConfig);
    if (activeVoices.length === 0) {
      cooldownRef.current = false;
      return;
    }

    try {
      const response = await fetch(`${API_BASE}/api/ai/interject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId,
          sceneText,
          sceneAiContext,
          gameState,
          activeVoices,
        }),
      });

      const data = await response.json();
      if (data.interjections?.length) {
        setInterjections(data.interjections);
        // Auto-limpiar despois de 30 segundos (tempo suficiente para ler)
        setTimeout(() => setInterjections([]), 30000);
      }
    } catch (err) {
      console.error('Erro nas interxeccións:', err);
    } finally {
      // Cooldown de 3 segundos entre interxeccións
      setTimeout(() => { cooldownRef.current = false; }, 3000);
    }
  }, [voicesConfig]);

  const dismissInterjections = useCallback(() => {
    setInterjections([]);
  }, []);

  const resetScene = useCallback(() => {
    lastSceneRef.current = null;
  }, []);

  return {
    interjections,
    requestInterjections,
    dismissInterjections,
    resetScene,
  };
}
