import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import historiaData from '../data/historia.json';
import voicesConfig from '../data/voices.json';
import VoicePanel from './VoicePanel';
import VoiceBubble from './VoiceBubble';
import DocumentViewer from './DocumentViewer';
import useAIChat from '../hooks/useAIChat';
import useVoiceEngine from '../hooks/useVoiceEngine';
import { getDominantVoice } from '../lib/voiceRules';
import { assetUrl } from '../lib/assets';

// ─── CONSTANTES ──────────────────────────────────────────────────
const MAX_SCENE_HISTORY = 50;
const AMBIENT_VOLUME = 0.07;
const VO_VOLUME = 1.0;
const SFX_VOLUME = 0.7;
const FADE_DURATION_MS = 1500;
const SFX_FADE_MS = 600;
const DATE_CARD_DURATION_MS = 8000;
const SCENE_FADE_MS = 500;

// ─── FUNCIONES DE PARSEO ─────────────────────────────────────────

const COMMAND_REGEX = /\{\{(SCENE_START|SHOW|HIDE|ITEM|IA_CONTEXT|IA_PROMPT|IF|ELSE|ELSEIF|ENDIF|DATE|AUDIO|IMG|VO|SFX|VIDEO|VIDEO_BG)(?::\s*(.+?))?\}\}/g;
const SPEAKER_REGEX = /^([A-ZÁÉÍÓÚÑ a-záéíóúñ]+):(.+)/;

const processLine = (line) => {
    if (!line) return { speaker: null, text: '', commands: [], conditional: null };

    const commands = [];
    let conditional = null;

    for (const match of line.matchAll(COMMAND_REGEX)) {
        const type = match[1];
        const args = match[2]?.trim() || '';

        if (type === 'IF' || type === 'ELSEIF') {
            const eqIndex = args.indexOf('=');
            conditional = {
                type,
                variable: args.slice(0, eqIndex),
                value: args.slice(eqIndex + 1)
            };
        } else if (type === 'ELSE' || type === 'ENDIF') {
            conditional = { type };
        } else {
            commands.push({ type, args });
        }
    }

    const text = line.replace(COMMAND_REGEX, '').trim();
    const speakerMatch = text.match(SPEAKER_REGEX);

    return speakerMatch
        ? { speaker: speakerMatch[1].trim(), text: speakerMatch[2].trim(), commands, conditional }
        : { speaker: null, text, commands, conditional };
};

const parseScript = (rawText, gameState = {}) => {
    if (!rawText) return [];

    const lines = rawText.split('[DIALOGUE_BREAK]').map(l => l.trim()).filter(Boolean);
    const parsed = lines.map(processLine);

    // A. FILTRADO CONDICIONAL
    const filtered = [];
    let skipMode = false;
    let chainMatched = false;

    for (const line of parsed) {
        const cond = line.conditional;

        if (cond?.type === 'IF') {
            const isMatch = String(gameState[cond.variable.trim()] || '').trim() === cond.value.trim();
            skipMode = !isMatch;
            chainMatched = isMatch;
            continue;
        }
        if (cond?.type === 'ELSEIF') {
            if (chainMatched) {
                skipMode = true;
            } else {
                const isMatch = String(gameState[cond.variable.trim()] || '').trim() === cond.value.trim();
                skipMode = !isMatch;
                chainMatched = isMatch;
            }
            continue;
        }
        if (cond?.type === 'ELSE') {
            skipMode = chainMatched;
            continue;
        }
        if (cond?.type === 'ENDIF') {
            skipMode = false;
            chainMatched = false;
            continue;
        }

        if (!skipMode) filtered.push(line);
    }

    // B. FUSIÓN DE COMANDOS
    const merged = [];
    let pendingCommands = [];

    for (const line of filtered) {
        pendingCommands.push(...line.commands);

        if (line.text?.trim()) {
            merged.push({ ...line, commands: pendingCommands });
            pendingCommands = [];
        }
    }

    if (pendingCommands.length > 0) {
        if (merged.length > 0) {
            merged[merged.length - 1].commands.push(...pendingCommands);
        } else {
            merged.push({ speaker: null, text: "", commands: pendingCommands, conditional: null });
        }
    }

    return merged;
};

// ─── COMPONENTE PRINCIPAL ────────────────────────────────────────
const GameEngine = () => {
    // --- ESTADOS DO XOGO ---
    const [isLobby, setIsLobby] = useState(true);
    const [currentSceneId, setCurrentSceneId] = useState("1. INT. AULA. FACULTADE DE CIENCIAS - DÍA");
    const [gameState, setGameState] = useState({});
    const [dialogueIndex, setDialogueIndex] = useState(0);
    const [areChoicesVisible, setAreChoicesVisible] = useState(false);
    const [activeCharacters, setActiveCharacters] = useState({});
    const [showDateCard, setShowDateCard] = useState(false);
    const [sceneOpacity, setSceneOpacity] = useState(1);
    const [sceneHistory, setSceneHistory] = useState([]);
    const [showMinimap, setShowMinimap] = useState(false);
    const [currentBg, setCurrentBg] = useState(null);
    const [currentAmbient, setCurrentAmbient] = useState(null);

    // --- ESTADOS DA IA ---
    const [isVoicePanelOpen, setIsVoicePanelOpen] = useState(false);
    const { messages: chatMessages, isLoading: chatLoading, sendMessage: sendAIMessage } = useAIChat();
    const { interjections, requestInterjections, dismissInterjections, resetScene } = useVoiceEngine(voicesConfig);

    // --- INVENTARIO ---
    const [inventory, setInventory] = useState([]);
    const [isInventoryOpen, setIsInventoryOpen] = useState(false);
    const [itemNotification, setItemNotification] = useState(null);
    const [hasNewItem, setHasNewItem] = useState(false);

    // --- REFS ---
    const voiceAudioRef = useRef(null);
    const ambientAudioRef = useRef(null);
    const sfxAudioRef = useRef(null);
    const prevSceneIdRef = useRef(currentSceneId);

    // --- DATOS DERIVADOS ---
    const currentScene = historiaData[currentSceneId];
    const script = useMemo(
        () => parseScript(currentScene?.text || '', gameState),
        [currentScene, gameState]
    );
    const sceneIds = useMemo(() => Object.keys(historiaData), []);
    const isFullVideoScene = !!(currentScene?.media?.VIDEO && !currentScene?.media?.VIDEO_BG);

    // Voz dominante segundo o estado do xogo
    const dominantVoice = useMemo(
        () => getDominantVoice(gameState, voicesConfig),
        [gameState]
    );

    // Contexto para a IA
    const sceneContext = useMemo(() => ({
        sceneId: currentSceneId,
        sceneText: script[dialogueIndex]?.text || '',
        sceneAiContext: currentScene?.ai?.AI_CONTEXT || currentScene?.ai?.IA_CONTEXT || '',
        gameState,
    }), [currentSceneId, script, dialogueIndex, currentScene, gameState]);

    // --- PRE-CARGA DE ASSETS ---
    const assetsToPreload = useMemo(() => {
        const assets = [];
        if (currentScene?.media?.IMG) {
            const base = currentScene.media.IMG;
            assets.push(assetUrl(`/img/fondos/${base}.png`), assetUrl(`/img/fondos/${base}.jpg`));
        }
        const characterNames = new Set();
        script.forEach(line => {
            (line.commands || []).forEach(cmd => {
                if (('SCENE_START' === cmd.type || 'SHOW' === cmd.type) && cmd.args) {
                    const charName = cmd.args.split('@')[0]?.trim();
                    if (charName) characterNames.add(charName);
                }
            });
        });
        characterNames.forEach(name => {
            assets.push(assetUrl(`/img/personajes/${name}.png`), assetUrl(`/img/personajes/${name}.jpg`));
        });
        return assets;
    }, [currentScene, script]);

    useEffect(() => {
        assetsToPreload.forEach(src => { new Image().src = src; });
    }, [assetsToPreload]);

    // ─── UTILIDADES DE AUDIO ─────────────────────────────────────

    const fadeOutAudio = useCallback((audioElement, duration = FADE_DURATION_MS) => {
        if (!audioElement || audioElement.paused) return Promise.resolve();
        return new Promise((resolve) => {
            const startVolume = audioElement.volume;
            const steps = 20;
            const stepTime = duration / steps;
            const volumeStep = startVolume / steps;
            let currentStep = 0;
            const interval = setInterval(() => {
                currentStep++;
                audioElement.volume = Math.max(0, startVolume - volumeStep * currentStep);
                if (currentStep >= steps) {
                    clearInterval(interval);
                    audioElement.pause();
                    audioElement.volume = startVolume;
                    resolve();
                }
            }, stepTime);
        });
    }, []);

    const fadeInAudio = useCallback((audioElement, targetVolume, duration = SFX_FADE_MS) => {
        if (!audioElement) return;
        audioElement.volume = 0;
        const steps = 15;
        const stepTime = duration / steps;
        const volumeStep = targetVolume / steps;
        let currentStep = 0;
        const interval = setInterval(() => {
            currentStep++;
            audioElement.volume = Math.min(targetVolume, volumeStep * currentStep);
            if (currentStep >= steps) {
                clearInterval(interval);
                audioElement.volume = targetVolume;
            }
        }, stepTime);
    }, []);

    const playAudioFile = useCallback((baseName, options = {}) => {
        if (!baseName?.trim()) return null;
        const { loop = false, volume = 1.0 } = options;
        const stem = baseName.replace(/\.(mp3|ogg|wav|m4a)$/i, '');
        const urls = [
            assetUrl(`/audio/${stem}.m4a`),
            assetUrl(`/audio/${stem}.mp3`),
            assetUrl(`/audio/${stem}.wav`),
        ];
        const audio = new Audio();
        audio.loop = loop;
        audio.volume = volume;
        const tryNext = (i) => {
            if (i >= urls.length) return;
            audio.src = urls[i];
            audio.play().catch(() => tryNext(i + 1));
        };
        tryNext(0);
        return audio;
    }, []);

    const stopAudioRef = useCallback((ref) => {
        if (ref.current) {
            ref.current.pause();
            ref.current = null;
        }
    }, []);

    // ─── EFECTOS DE AUDIO ────────────────────────────────────────

    // VOZ (VO)
    useEffect(() => {
        if (isLobby || !script.length) return;
        const voCmd = script[dialogueIndex]?.commands?.find(c => c.type === 'VO' && c.args?.trim());
        if (!voCmd) return;
        stopAudioRef(voiceAudioRef);
        voiceAudioRef.current = playAudioFile(voCmd.args.trim(), { loop: false, volume: VO_VOLUME });
        return () => stopAudioRef(voiceAudioRef);
    }, [dialogueIndex, script, isLobby, playAudioFile, stopAudioRef, currentSceneId]);

    // SFX
    useEffect(() => {
        if (isLobby || !script.length) return;
        const sfxCmd = script[dialogueIndex]?.commands?.find(c => c.type === 'SFX' && c.args?.trim());
        if (!sfxCmd) return;
        if (sfxAudioRef.current) fadeOutAudio(sfxAudioRef.current, SFX_FADE_MS);
        const audio = playAudioFile(sfxCmd.args.trim(), { loop: false, volume: 0 });
        sfxAudioRef.current = audio;
        if (audio) fadeInAudio(audio, SFX_VOLUME, SFX_FADE_MS);
        return () => {
            if (sfxAudioRef.current) {
                fadeOutAudio(sfxAudioRef.current, SFX_FADE_MS);
                sfxAudioRef.current = null;
            }
        };
    }, [dialogueIndex, script, isLobby, playAudioFile, fadeOutAudio, fadeInAudio, currentSceneId]);

    // Inicializar fondo e audio ao cambiar de escena
    useEffect(() => {
        setCurrentBg(currentScene?.media?.IMG || null);
        setCurrentAmbient(currentScene?.media?.AUDIO || null);
    }, [currentSceneId]);

    // Cambio de fondo (IMG) por liña
    useEffect(() => {
        if (isLobby || !script.length) return;
        const imgCmd = script[dialogueIndex]?.commands?.find(c => c.type === 'IMG' && c.args?.trim());
        if (imgCmd) setCurrentBg(imgCmd.args.trim());
    }, [dialogueIndex, script, isLobby, currentSceneId]);

    // Cambio de audio ambiental por liña
    useEffect(() => {
        if (isLobby || !script.length) return;
        const audioCmd = script[dialogueIndex]?.commands?.find(c => c.type === 'AUDIO' && c.args?.trim());
        if (audioCmd) setCurrentAmbient(audioCmd.args.trim());
    }, [dialogueIndex, script, isLobby, currentSceneId]);

    // Ambiental — loop continuo con crossfade
    useEffect(() => {
        const prevAmbient = ambientAudioRef.current;
        ambientAudioRef.current = null;
        if (isLobby || !currentAmbient || currentScene?.media?.VIDEO) {
            if (prevAmbient) fadeOutAudio(prevAmbient);
            return;
        }
        const firstTrack = String(currentAmbient).split(',')[0].trim();
        if (!firstTrack) {
            if (prevAmbient) fadeOutAudio(prevAmbient);
            return;
        }
        ambientAudioRef.current = playAudioFile(firstTrack, { loop: true, volume: AMBIENT_VOLUME });
        if (prevAmbient) fadeOutAudio(prevAmbient);
        return () => {
            if (ambientAudioRef.current) {
                fadeOutAudio(ambientAudioRef.current);
                ambientAudioRef.current = null;
            }
        };
    }, [currentAmbient, isLobby, playAudioFile, fadeOutAudio]);

    // ─── NAVEGACIÓN ──────────────────────────────────────────────

    const pushSceneToHistory = useCallback((sceneId) => {
        setSceneHistory(prev =>
            (prev.length >= MAX_SCENE_HISTORY ? prev.slice(1) : prev).concat(sceneId)
        );
    }, []);

    const changeSceneWithFade = useCallback((targetId) => {
        setSceneOpacity(0);
        setTimeout(() => {
            pushSceneToHistory(currentSceneId);
            setDialogueIndex(0);
            setCurrentSceneId(targetId);
            resetScene(); // Reset interxeccións para a nova escena
            setTimeout(() => setSceneOpacity(1), 100);
        }, SCENE_FADE_MS);
    }, [currentSceneId, pushSceneToHistory, resetScene]);

    // LÓXICA ROUTER
    useEffect(() => {
        if (isLobby || !currentScene?.ai?.ROUTER) return;
        const router = currentScene.ai.ROUTER;
        const currentValue = String(gameState[router.variable] || '');
        const target = currentValue === router.value ? router.targetTrue : router.targetFalse;
        setCurrentSceneId(target);
    }, [currentSceneId, currentScene, gameState, isLobby]);

    // INTERTÍTULOS (DATE cards)
    useEffect(() => {
        if (currentScene?.media?.DATE) {
            setShowDateCard(true);
            const timer = setTimeout(() => setShowDateCard(false), DATE_CARD_DURATION_MS);
            return () => clearTimeout(timer);
        }
        setShowDateCard(false);
    }, [currentSceneId, currentScene]);

    // ─── INTERXECCIÓNS AUTOMÁTICAS ───────────────────────────────
    // Solicitar interxeccións cando se mostran as opcións
    useEffect(() => {
        if (areChoicesVisible && currentScene?.choices?.length > 1) {
            requestInterjections(
                currentSceneId,
                script.map(l => l.text).join(' '),
                currentScene?.ai?.AI_CONTEXT || currentScene?.ai?.IA_CONTEXT || '',
                gameState
            );
        }
    }, [areChoicesVisible]);

    // ─── XESTIÓN DE PERSONAXES ───────────────────────────────────

    const executeCommands = useCallback((commands, resetFirst = false) => {
        if (!commands?.length && !resetFirst) return;

        setActiveCharacters(prevChars => {
            const newChars = resetFirst ? {} : { ...prevChars };

            (commands || []).forEach(command => {
                if (command.type === 'ITEM') {
                    const [id, name, img] = command.args.split('@').map(s => s.trim());
                    if (id && name && img) {
                        setInventory(prev => {
                            if (prev.some(i => i.id === id)) return prev;
                            return [...prev, { id, name, img }];
                        });
                        setHasNewItem(true);
                        setItemNotification({ id, name, img });
                        setTimeout(() => setItemNotification(null), 4000);
                    }
                }
                else if (command.type === 'SCENE_START' || command.type === 'SHOW') {
                    const [charName, position = 'center'] = command.args.split('@').map(s => s.trim());
                    if (charName) newChars[charName] = position;
                }
                else if (command.type === 'HIDE') {
                    const charName = command.args.split('@')[0]?.trim();
                    if (charName) delete newChars[charName];
                }
            });
            return newChars;
        });
    }, []);

    // Executar comandos ao cambiar de escena ou avanzar diálogo
    useEffect(() => {
        const isNewScene = prevSceneIdRef.current !== currentSceneId;
        prevSceneIdRef.current = currentSceneId;
        setAreChoicesVisible(false);
        if (!isLobby && script.length > 0) {
            const safeIndex = Math.min(dialogueIndex, script.length - 1);
            executeCommands(script[safeIndex]?.commands, isNewScene);
        }
    }, [currentSceneId, script, dialogueIndex, executeCommands, isLobby]);

    // ─── HANDLERS DE INTERACCIÓN ─────────────────────────────────

    const handleScreenClick = useCallback(() => {
        if (isVoicePanelOpen || isInventoryOpen) return; // Non avanzar se un panel está aberto
        if (isFullVideoScene || showDateCard) {
            if (showDateCard) setShowDateCard(false);
            return;
        }
        if (areChoicesVisible) return;

        if (dialogueIndex < script.length - 1) {
            setDialogueIndex(prev => prev + 1);
        } else {
            // Auto-avanzar en "Continuar" dunha soa opción
            if (currentScene?.choices?.length === 1) {
                const label = currentScene.choices[0].label.toLowerCase().trim();
                if (label.includes("continuar") || label.includes(">>")) {
                    changeSceneWithFade(currentScene.choices[0].target);
                    return;
                }
            }
            if (currentScene?.choices?.length > 0) {
                setAreChoicesVisible(true);
            }
        }
    }, [isVoicePanelOpen, isInventoryOpen, isFullVideoScene, showDateCard, areChoicesVisible, dialogueIndex, script, currentScene, changeSceneWithFade]);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (isVoicePanelOpen || isInventoryOpen) return;
            if (e.code === 'Space' || e.code === 'ArrowRight') {
                e.preventDefault();
                handleScreenClick();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleScreenClick, isVoicePanelOpen, isInventoryOpen]);

    const handleChoice = useCallback((choice) => {
        dismissInterjections();
        if (choice.state_changes?.length > 0) {
            setGameState(prev => {
                const updated = { ...prev };
                choice.state_changes.forEach(sc => { updated[sc.variable] = sc.value; });
                return updated;
            });
        } else if (choice.state_change) {
            setGameState(prev => ({ ...prev, [choice.state_change.variable]: choice.state_change.value }));
        }

        if (choice.target) {
            pushSceneToHistory(currentSceneId);
            setCurrentSceneId(choice.target);
            setSceneOpacity(1);
            setDialogueIndex(0);
            resetScene();
        }
    }, [currentSceneId, pushSceneToHistory, dismissInterjections, resetScene]);

    const handleBack = useCallback((e) => {
        e.stopPropagation();
        if (sceneHistory.length === 0) return;
        const prev = sceneHistory[sceneHistory.length - 1];
        setSceneHistory(h => h.slice(0, -1));
        setCurrentSceneId(prev);
        setDialogueIndex(0);
        setAreChoicesVisible(false);
        setSceneOpacity(1);
        resetScene();
    }, [sceneHistory, resetScene]);

    const handleMinimapSelect = useCallback((sceneId, e) => {
        e?.stopPropagation();
        setCurrentSceneId(sceneId);
        setDialogueIndex(0);
        setAreChoicesVisible(false);
        setShowMinimap(false);
        setSceneOpacity(1);
        resetScene();
    }, [resetScene]);

    const handleVideoEnded = useCallback(() => {
        if (!isFullVideoScene || !currentScene?.choices?.[0]?.target) return;
        pushSceneToHistory(currentSceneId);
        setDialogueIndex(0);
        setCurrentSceneId(currentScene.choices[0].target);
        setSceneOpacity(1);
    }, [isFullVideoScene, currentScene, currentSceneId, pushSceneToHistory]);

    // Abrir panel de voz desde unha burbulla
    const handleOpenVoiceFromBubble = useCallback(() => {
        setIsVoicePanelOpen(true);
    }, []);

    // ─── RENDER ──────────────────────────────────────────────────

    if (!currentScene) {
        return (
            <div className="p-10 text-white font-mono bg-red-900 h-screen">
                ERRO: ESCENA NON ATOPADA ({currentSceneId})
            </div>
        );
    }

    const currentLine = script[dialogueIndex] || { speaker: null, text: "..." };
    const isLastLine = dialogueIndex === script.length - 1;

    // ── LOBBY ────────────────────────────────────────────────────
    if (isLobby) {
        return (
            <div className="relative h-screen w-full bg-black overflow-hidden font-mono text-white">
                <style>{`
                    @keyframes slowZoom { 0% { transform: scale(1); } 100% { transform: scale(1.2); } }
                    @keyframes grain { 0%, 100% { transform: translate(0, 0); } 10% { transform: translate(-5%, -10%); } 20% { transform: translate(-15%, 5%); } 30% { transform: translate(7%, -25%); } 40% { transform: translate(-5%, 25%); } 50% { transform: translate(-15%, 10%); } 60% { transform: translate(15%, 0%); } 70% { transform: translate(0%, 15%); } 80% { transform: translate(3%, 35%); } 90% { transform: translate(-10%, 10%); } }
                    .animate-grain { animation: grain 8s steps(10) infinite; }
                    .animate-slow-zoom { animation: slowZoom 20s linear infinite alternate; }
                `}</style>
                <div className="absolute inset-0 z-0 overflow-hidden">
                    <div className="absolute inset-0 bg-cover bg-center animate-slow-zoom grayscale contrast-125 brightness-50" style={{ backgroundImage: `url('${assetUrl('/img/fondos/aula.png')}')` }} />
                    <div className="absolute inset-0 bg-red-900/40 mix-blend-multiply" />
                </div>
                <div className="relative z-30 flex flex-col h-full justify-between p-4 md:p-8">
                    {/* Header */}
                    <div className="flex justify-between items-start border-b-2 border-white/50 pb-3">
                        <div className="text-xs md:text-sm font-bold tracking-[0.2em] opacity-80">SANTIAGO DE COMPOSTELA, 1968</div>
                        <div className="text-xs md:text-sm font-bold tracking-[0.2em] text-red-500">/// EXPERIENCIA INTERACTIVA</div>
                    </div>
                    {/* Main: Title */}
                    <div className="flex flex-col items-center justify-center flex-grow">
                        <h1 className="font-neil text-4xl md:text-[7rem] leading-[0.85] tracking-normal text-transparent bg-clip-text bg-gradient-to-b from-white to-gray-400 drop-shadow-[0_10px_10px_rgba(0,0,0,0.8)] text-center">
                            ANTES DE<br/><span className="text-red-600">MAIO</span>
                        </h1>
                        <p className="mt-4 text-lg md:text-2xl font-impact inline-block shadow-[8px_8px_0px_rgba(220,38,38,0.8)]">UN PROXECTO DE AQUELADAS</p>
                        <p className="mt-6 text-sm text-gray-400 max-w-md text-center font-mono">
                            Unha experiencia narrativa interactiva sobre o movemento estudantil
                            en Santiago de Compostela durante a ditadura franquista.
                        </p>
                    </div>
                    {/* Button */}
                    <div className="flex flex-col items-center gap-2 mb-6">
                        <button onClick={() => setIsLobby(false)} className="group relative px-10 py-4 bg-transparent overflow-hidden border-4 border-white text-white font-black text-xl uppercase tracking-widest hover:text-black transition-colors duration-300">
                            <span className="absolute inset-0 w-full h-full bg-white transform -translate-x-full group-hover:translate-x-0 transition-transform duration-300 ease-out mix-blend-difference" />
                            <span className="relative">COMEZAR ▶</span>
                        </button>
                    </div>
                    {/* Logos institucionais */}
                    <div className="flex items-center justify-center gap-6 md:gap-10 pb-2">
                        <img src={assetUrl('/img/logos/deputacion-coruna.png')} alt="Deputación da Coruña" className="h-10 md:h-16 w-auto invert" />
                        <img src={assetUrl('/img/logos/cultura-dereito.png')} alt="A Cultura é un Dereito" className="h-10 md:h-16 w-auto invert" />
                        <img src={assetUrl('/img/logos/compostela-memoria.png')} alt="Compostela é Memoria" className="h-10 md:h-16 w-auto invert" />
                        <img src={assetUrl('/img/logos/concello-santiago.png')} alt="Concello de Santiago" className="h-10 md:h-16 w-auto" />
                    </div>
                </div>
            </div>
        );
    }

    // ── XOGO ──────────────────────────────────────────────────────
    return (
        <div className="relative w-full h-screen bg-black overflow-hidden font-mono select-none cursor-pointer" onClick={handleScreenClick}>

            {/* BARRA SUPERIOR DE CONTROIS */}
            <div className="absolute top-4 left-4 right-4 z-50 flex justify-between items-center pointer-events-none">
                {/* ESQUERDA: Atrás */}
                <div className="pointer-events-auto">
                    {sceneHistory.length > 0 && (
                        <button
                            type="button"
                            onClick={handleBack}
                            className="px-4 py-2 bg-black/80 border-2 border-white/60 text-white text-sm font-bold uppercase tracking-wider hover:bg-white hover:text-black transition-all opacity-60 hover:opacity-100"
                        >
                            &#8592; Atrás
                        </button>
                    )}
                </div>

                {/* DEREITA: Inventario + Voces */}
                <div className="pointer-events-auto flex items-center gap-3">
                    {/* BOTÓN INVENTARIO */}
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setIsInventoryOpen(true); setHasNewItem(false); }}
                        className="relative w-11 h-11 rounded-full flex items-center justify-center text-lg transition-all border-2 border-white/40 bg-black/60 hover:bg-black/80 hover:scale-110 text-white/70 hover:text-white"
                        title="Arquivo"
                    >
                        &#128193;
                        {hasNewItem && (
                            <span className="absolute -top-1 -right-1 w-3.5 h-3.5 bg-red-600 rounded-full border-2 border-black animate-pulse" />
                        )}
                    </button>

                    {/* BOTÓN CEREBRO (voces) */}
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); setIsVoicePanelOpen(true); }}
                        className="w-11 h-11 rounded-full flex items-center justify-center text-lg transition-all border-2 hover:scale-110"
                        style={{
                            backgroundColor: voicesConfig.voices[dominantVoice]?.color + '33' || 'rgba(220,38,38,0.2)',
                            borderColor: voicesConfig.voices[dominantVoice]?.color || '#dc2626',
                            color: voicesConfig.voices[dominantVoice]?.color || '#dc2626',
                        }}
                        title="Voces internas"
                    >
                        &#129504;
                    </button>
                </div>
            </div>

            {/* BOTÓN MINIMAP (debug) */}
            {new URLSearchParams(window.location.search).has('debug') && (
                <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setShowMinimap(true); }}
                    className="absolute top-4 right-20 z-50 px-3 py-2 bg-amber-600/90 border border-amber-400 text-white text-xs font-mono hover:bg-amber-500"
                >
                    MAP
                </button>
            )}

            {/* MINIMAP DEBUG */}
            {showMinimap && (
                <div
                    className="fixed inset-0 z-[200] bg-black/90 flex flex-col p-4"
                    onClick={(e) => e.target === e.currentTarget && setShowMinimap(false)}
                >
                    <div className="flex justify-between items-center mb-4 border-b border-white/40 pb-2">
                        <h2 className="text-white font-bold uppercase tracking-wider">Escenas (debug)</h2>
                        <button type="button" onClick={() => setShowMinimap(false)} className="text-white hover:text-red-400 px-2">Cerrar</button>
                    </div>
                    <div className="flex-1 overflow-y-auto grid gap-1 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
                        {sceneIds.map((id) => (
                            <button
                                key={id}
                                type="button"
                                onClick={(e) => handleMinimapSelect(id, e)}
                                className={`text-left px-3 py-2 rounded text-sm font-mono border transition-colors whitespace-normal break-words ${
                                    id === currentSceneId
                                        ? 'bg-red-700 border-red-500 text-white'
                                        : 'bg-gray-800 border-gray-600 text-white hover:bg-gray-700'
                                }`}
                            >
                                {id}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* FONDO (imaxe/vídeo) */}
            <div
                className="absolute inset-0 transition-opacity duration-500 ease-in-out"
                style={{ opacity: sceneOpacity }}
            >
                <div className="absolute inset-0 z-0">
                    {currentScene.media?.VIDEO ? (
                        <video
                            key={currentSceneId}
                            src={assetUrl(`/video/${currentScene.media.VIDEO}`)}
                            autoPlay
                            loop={!!currentScene.media?.VIDEO_BG}
                            playsInline
                            muted={!!currentScene.media?.VIDEO_BG}
                            onEnded={handleVideoEnded}
                            className="w-full h-full object-cover"
                        />
                    ) : currentBg ? (
                        <img
                            key={currentBg}
                            src={assetUrl(`/img/fondos/${currentBg}.png`)}
                            onError={(e) => { e.target.src = assetUrl(`/img/fondos/${currentBg}.jpg`); }}
                            alt="BG"
                            className="w-full h-full object-cover sepia-[.3] contrast-110 brightness-90"
                        />
                    ) : (
                        <div className="w-full h-full bg-[#111]" />
                    )}
                    {!currentScene.media?.VIDEO && (
                        <div className="absolute inset-0 bg-[radial-gradient(circle,transparent_50%,black_100%)] opacity-80" />
                    )}
                </div>

                {/* PERSONAXES */}
                {!isFullVideoScene && (
                <div className="absolute bottom-0 left-0 right-0 z-10 h-full pointer-events-none flex justify-center items-end pb-0">
                    {Object.entries(activeCharacters).map(([charName, position]) => {
                        const positionClass = position === 'left' ? 'left-[5%]' : position === 'right' ? 'right-[5%]' : 'transform left-1/2 -translate-x-1/2';
                        return (
                            <img
                                key={charName}
                                src={assetUrl(`/img/personajes/${charName}.png`)}
                                alt={charName}
                                className={`absolute bottom-0 ${positionClass} max-h-[90vh] w-auto object-contain drop-shadow-[0_10px_20px_rgba(0,0,0,0.8)] transition-all duration-700 ease-in-out grayscale-[0.2]`}
                            />
                        );
                    })}
                </div>
                )}
            </div>

            {/* INTERTÍTULO (DATE CARD) */}
            {showDateCard && currentScene.media?.DATE && (
                <div className="absolute inset-0 z-[100] bg-black flex flex-col items-center justify-center animate-fade-in cursor-pointer">
                    <div className="border-t-2 border-b-2 border-red-600 py-8 px-12 bg-black">
                        <h2 className="text-4xl md:text-6xl text-white font-mono uppercase tracking-[0.2em] text-center typewriter-effect">
                            {currentScene.media.DATE}
                        </h2>
                    </div>
                    <p className="mt-8 text-gray-500 text-xs animate-pulse font-mono uppercase tracking-widest">
                        PREME PARA SALTAR
                    </p>
                    <style>{`
                        .typewriter-effect {
                            animation: typing 2s steps(40, end), blink-caret .75s step-end infinite;
                            white-space: nowrap;
                            overflow: hidden;
                            border-right: .15em solid orange;
                        }
                        @keyframes typing { from { width: 0 } to { width: 100% } }
                        @keyframes blink-caret { from, to { border-color: transparent } 50% { border-color: #ef4444; } }
                    `}</style>
                </div>
            )}

            {/* CAIXA DE DIÁLOGO */}
            {!isFullVideoScene && (
            <div className={`absolute bottom-0 left-0 right-0 z-40 transition-all duration-500 ${areChoicesVisible ? 'opacity-0 translate-y-20' : 'opacity-100'}`}>
                <div className="w-full bg-black/90 border-t-8 border-red-700 p-6 md:p-10 pb-12 shadow-[0_-10px_40px_rgba(0,0,0,1)] relative flex flex-col items-start gap-4 backdrop-blur-md">
                    {currentLine.speaker && (
                        <div className="absolute -top-7 left-8 md:left-20 bg-red-700 text-white font-bold text-xl px-6 py-1 uppercase tracking-widest border-2 border-black transform -skew-x-12 shadow-md">
                            {currentLine.speaker}
                        </div>
                    )}
                    <p className="text-white text-lg md:text-2xl font-medium leading-relaxed font-mono w-full max-w-6xl mx-auto">
                        {currentLine.text || '…'}
                    </p>
                    {!isLastLine && <div className="absolute bottom-4 right-8 animate-bounce text-red-500 text-2xl">&#9660;</div>}
                </div>
            </div>
            )}

            {/* PANEL DE DECISIÓN / OPCIÓNS */}
            {areChoicesVisible && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center animate-fade-in bg-black/80 backdrop-blur-md">
                    {currentScene.choices.length > 1 ? (
                        <div className="flex flex-col items-center justify-center w-full max-w-3xl px-4">
                            <div className="bg-red-700 text-white px-6 py-2 mb-8 font-black uppercase text-xl tracking-widest border-2 border-white transform -rotate-2">Que fago?</div>
                            <div className="flex flex-col gap-4 w-full">
                                {currentScene.choices.map((choice, index) => (
                                    <button key={index} onClick={(e) => { e.stopPropagation(); handleChoice(choice); }}
                                       className="group relative w-full min-h-[5rem] h-auto py-4 bg-[#f5f5f5] border-4 border-black text-black hover:bg-white transition-all shadow-[8px_8px_0px_0px_rgba(200,0,0,1)] hover:translate-x-1 hover:-translate-y-1">
                                        <div className="relative z-10 flex justify-between px-6 items-center h-full gap-4">
                                            <span className="text-lg md:text-xl font-bold uppercase font-mono whitespace-normal text-left leading-tight flex-1">
                                                {choice.label}
                                            </span>
                                            <span className="text-red-600 text-2xl shrink-0">&#10148;</span>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="absolute bottom-20 right-10 z-50">
                            <button onClick={(e) => { e.stopPropagation(); handleChoice(currentScene.choices[0]); }}
                                className="bg-white text-black px-8 py-5 font-bold text-2xl hover:bg-red-600 hover:text-white transition-all border-4 border-black shadow-[6px_6px_0px_0px_rgba(255,255,255,0.8)] flex items-center gap-3 font-mono animate-pulse">
                                CONTINUAR &#9654;
                            </button>
                        </div>
                    )}
                </div>
            )}

            {/* BURBULLAS DE INTERXECCIÓN (voces automáticas) */}
            {interjections.length > 0 && (
                <VoiceBubble
                    interjections={interjections}
                    onDismiss={dismissInterjections}
                    onOpenVoice={handleOpenVoiceFromBubble}
                />
            )}

            {/* PANEL DE VOCES (chat) */}
            <VoicePanel
                isOpen={isVoicePanelOpen}
                onClose={() => setIsVoicePanelOpen(false)}
                dominantVoice={dominantVoice}
                messages={chatMessages}
                isLoading={chatLoading}
                onSendMessage={sendAIMessage}
                sceneContext={sceneContext}
            />

            {/* PANEL DE INVENTARIO / ARQUIVO */}
            <DocumentViewer
                isOpen={isInventoryOpen}
                onClose={() => { setIsInventoryOpen(false); setHasNewItem(false); }}
                inventory={inventory}
            />

            {/* NOTIFICACIÓN DE NOVO ITEM */}
            {itemNotification && (
                <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-[90] animate-fade-in">
                    <div className="bg-black/90 border-2 border-red-700 px-6 py-3 flex items-center gap-3 shadow-[4px_4px_0px_rgba(220,38,38,0.8)]">
                        <span className="text-2xl">&#128196;</span>
                        <div>
                            <p className="text-[10px] text-red-500 uppercase tracking-widest font-bold">Novo documento</p>
                            <p className="text-white text-sm font-mono font-bold">{itemNotification.name}</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default GameEngine;
