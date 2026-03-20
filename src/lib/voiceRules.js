/**
 * Motor de regras para as voces internas (estilo Disco Elysium).
 * Determina a voz dominante e selecciona voces activas para interxeccións.
 */

/**
 * Determina a voz dominante baseándose no estado do xogo.
 * Segue o mesmo patrón que archetypes.json de build_steam.
 */
export function getDominantVoice(gameState, voicesConfig) {
  if (!voicesConfig?.rules) return voicesConfig?.defaultVoice || 'MEDO';

  for (const rule of voicesConfig.rules) {
    const actual = String(gameState[rule.variable] ?? '').trim();
    if (actual === String(rule.value).trim()) {
      return rule.voice;
    }
  }
  return voicesConfig.defaultVoice || 'MEDO';
}

/**
 * Selecciona que voces deben falar automaticamente nunha escena.
 * Puntúa cada voz por coincidencia de keywords co texto da escena.
 * Devolve as top N voces.
 */
export function selectActiveVoices(sceneText, sceneAiContext, voicesConfig, maxVoices = 3) {
  if (!voicesConfig?.voices) return [];

  const fullText = `${sceneText || ''} ${sceneAiContext || ''}`.toLowerCase();
  const scores = [];

  for (const [voiceId, voice] of Object.entries(voicesConfig.voices)) {
    let score = 0;
    for (const keyword of voice.triggerKeywords || []) {
      if (fullText.includes(keyword.toLowerCase())) {
        score++;
      }
    }
    if (score > 0) {
      scores.push({ voiceId, score });
    }
  }

  // Ordenar por puntuación descendente e devolver os top N
  scores.sort((a, b) => b.score - a.score);
  return scores.slice(0, maxVoices).map(s => s.voiceId);
}
