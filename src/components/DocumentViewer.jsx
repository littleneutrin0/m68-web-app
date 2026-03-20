import React, { useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { assetUrl } from '../lib/assets';

// ─── HELPERS ─────────────────────────────────────────────────────
const getItemImages = (img) => img.split(',').map(s => s.trim());
const toJpg = (filename) => filename.replace(/\.[^.]+$/, '.jpg');
const thumbSrc = (filename) => assetUrl(`/img/items/thumb/${toJpg(filename)}`);
const fullSrc = (filename) => assetUrl(`/img/items/full/${toJpg(filename)}`);

/**
 * Panel de inventario/arquivo con visor de documentos.
 * Optimizado para desktop (panel ancho, zoom) e móbil (swipe).
 */
const DocumentViewer = ({ isOpen, onClose, inventory }) => {
    const [selectedItem, setSelectedItem] = useState(null);
    const [viewerPage, setViewerPage] = useState(0);
    const [isZoomed, setIsZoomed] = useState(false);
    const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
    const touchStartRef = useRef(null);
    const imageContainerRef = useRef(null);

    const openItem = useCallback((item) => {
        setViewerPage(0);
        setIsZoomed(false);
        setSelectedItem(item);
    }, []);

    const closeItem = useCallback(() => {
        setSelectedItem(null);
        setIsZoomed(false);
    }, []);

    const toggleZoom = useCallback((e) => {
        e.stopPropagation();
        if (!isZoomed) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - rect.left) / rect.width) * 100;
            const y = ((e.clientY - rect.top) / rect.height) * 100;
            setZoomPos({ x, y });
        }
        setIsZoomed(prev => !prev);
    }, [isZoomed]);

    const handleZoomMove = useCallback((e) => {
        if (!isZoomed) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
        const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
        setZoomPos({ x, y });
    }, [isZoomed]);

    if (!isOpen) return null;

    return (
        <div
            onClick={(e) => e.stopPropagation()}
            className="fixed inset-y-0 left-0 w-full md:w-[420px] lg:w-[480px] bg-[#0a0a0a]/95 border-r-4 border-red-700 z-[100] flex flex-col shadow-[20px_0_50px_rgba(0,0,0,0.8)] backdrop-blur-sm"
        >
            {/* CABECEIRA */}
            <div className="p-4 border-b-2 border-white/10 flex justify-between items-center bg-black/50">
                <div>
                    <h2 className="text-white font-black uppercase tracking-widest text-lg">Arquivo</h2>
                    <p className="text-[10px] text-white/30 uppercase tracking-widest">
                        {inventory.length} documento{inventory.length !== 1 ? 's' : ''}
                    </p>
                </div>
                <button
                    onClick={onClose}
                    className="text-white/60 hover:text-white text-2xl leading-none px-2"
                >
                    &times;
                </button>
            </div>

            {/* LISTA DE DOCUMENTOS */}
            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
                {inventory.length === 0 ? (
                    <div className="border-2 border-dashed border-white/10 p-10 text-center mt-8">
                        <div className="text-4xl opacity-20 mb-4">&#128193;</div>
                        <p className="text-white/25 text-xs uppercase tracking-[0.2em]">
                            O teu cartafol está baleiro
                        </p>
                        <p className="text-white/15 text-[10px] uppercase tracking-widest mt-2">
                            Os documentos irán chegando durante a historia
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {inventory.map((item, index) => (
                            <motion.button
                                key={item.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: index * 0.05 }}
                                onClick={() => openItem(item)}
                                className="bg-[#f0f0f0] p-2 shadow-[4px_4px_0px_black] text-black relative group cursor-pointer
                                    active:shadow-none active:translate-x-1 active:translate-y-1 transition-all text-left hover:bg-white"
                                style={{ transform: `rotate(${index % 2 === 0 ? '1' : '-0.5'}deg)` }}
                            >
                                <div className="w-full aspect-[4/3] bg-gray-300 mb-2 overflow-hidden border border-black/20 relative">
                                    <img
                                        src={thumbSrc(getItemImages(item.img)[0])}
                                        alt={item.name}
                                        loading="lazy"
                                        className="w-full h-full object-cover grayscale contrast-125 group-hover:grayscale-0 transition-all duration-300"
                                        onError={(e) => { e.target.style.display = 'none'; }}
                                    />
                                    {getItemImages(item.img).length > 1 && (
                                        <div className="absolute top-1 left-1 bg-black/70 text-white text-[8px] font-bold px-1.5 py-0.5 tracking-wider">
                                            1/{getItemImages(item.img).length}
                                        </div>
                                    )}
                                </div>
                                <p className="font-bold text-[11px] uppercase tracking-tight leading-tight line-clamp-2">
                                    {item.name}
                                </p>
                            </motion.button>
                        ))}
                    </div>
                )}
            </div>

            {/* VISOR DE DOCUMENTO (MODAL FULLSCREEN) */}
            <AnimatePresence>
                {selectedItem && (() => {
                    const images = getItemImages(selectedItem.img);
                    const hasMultiple = images.length > 1;
                    return (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-[150] bg-black/95 backdrop-blur-sm flex items-center justify-center p-4 md:p-8"
                            onClick={closeItem}
                        >
                            <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.9, opacity: 0 }}
                                className="relative bg-[#e6e3dc] w-full max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-[95vh] shadow-[0_0_60px_rgba(0,0,0,0.8)] flex flex-col"
                                onClick={(e) => e.stopPropagation()}
                            >
                                <div className="h-2 bg-red-700 w-full shrink-0" />

                                {/* Cabeceira do documento */}
                                <div className="flex justify-between items-start p-4 md:px-6 border-b-2 border-black/10 shrink-0">
                                    <div className="flex-1 min-w-0 pr-3">
                                        <p className="text-red-700 font-bold text-[9px] uppercase tracking-[0.2em] mb-1">
                                            Arquivo Histórico // Ref: {selectedItem.id}
                                        </p>
                                        <h3 className="text-black font-black uppercase text-lg leading-tight">
                                            {selectedItem.name}
                                        </h3>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setIsZoomed(z => !z); }}
                                            className="w-9 h-9 bg-black/10 hover:bg-black/20 text-black font-bold flex items-center justify-center transition-colors text-lg"
                                            title={isZoomed ? 'Reducir' : 'Ampliar'}
                                        >
                                            {isZoomed ? '\u2212' : '\u002B'}
                                        </button>
                                        <button
                                            onClick={closeItem}
                                            className="w-9 h-9 bg-black text-white font-bold flex items-center justify-center
                                                active:bg-red-700 transition-colors shadow-[2px_2px_0px_rgba(0,0,0,0.3)]"
                                        >
                                            &#10005;
                                        </button>
                                    </div>
                                </div>

                                {/* Imaxe con zoom */}
                                <div
                                    ref={imageContainerRef}
                                    className={`flex-1 min-h-0 bg-[#d0cdc5] border-x-0 relative flex items-center justify-center p-3 md:p-6 shadow-inner overflow-hidden ${isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
                                    onTouchStart={(e) => { touchStartRef.current = e.touches[0].clientX; }}
                                    onTouchEnd={(e) => {
                                        if (!hasMultiple || touchStartRef.current === null) return;
                                        const diff = touchStartRef.current - e.changedTouches[0].clientX;
                                        if (Math.abs(diff) > 50) {
                                            setIsZoomed(false);
                                            setViewerPage(prev => diff > 0
                                                ? Math.min(prev + 1, images.length - 1)
                                                : Math.max(prev - 1, 0)
                                            );
                                        }
                                        touchStartRef.current = null;
                                    }}
                                    onClick={toggleZoom}
                                    onMouseMove={handleZoomMove}
                                >
                                    {hasMultiple && !isZoomed && viewerPage > 0 && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setViewerPage(p => p - 1); }}
                                            className="absolute left-2 md:left-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 md:w-12 md:h-12 bg-black/60 hover:bg-black/80 text-white flex items-center justify-center text-xl md:text-2xl transition-colors border border-white/20"
                                        >
                                            &#9668;
                                        </button>
                                    )}
                                    {hasMultiple && !isZoomed && viewerPage < images.length - 1 && (
                                        <button
                                            onClick={(e) => { e.stopPropagation(); setViewerPage(p => p + 1); }}
                                            className="absolute right-2 md:right-4 top-1/2 -translate-y-1/2 z-10 w-10 h-10 md:w-12 md:h-12 bg-black/60 hover:bg-black/80 text-white flex items-center justify-center text-xl md:text-2xl transition-colors border border-white/20"
                                        >
                                            &#9658;
                                        </button>
                                    )}
                                    <img
                                        src={fullSrc(images[viewerPage])}
                                        alt={selectedItem.name}
                                        className="max-w-full max-h-full object-contain mix-blend-multiply transition-transform duration-200"
                                        style={isZoomed ? {
                                            transform: 'scale(2.5)',
                                            transformOrigin: `${zoomPos.x}% ${zoomPos.y}%`,
                                            cursor: 'zoom-out',
                                        } : undefined}
                                        draggable={false}
                                    />

                                    {/* Indicación de zoom */}
                                    {!isZoomed && (
                                        <div className="absolute bottom-2 right-2 bg-black/50 text-white text-[9px] uppercase tracking-widest px-2 py-1 pointer-events-none hidden md:block">
                                            Clic para ampliar
                                        </div>
                                    )}
                                </div>

                                {/* Footer: páxinas + info */}
                                <div className="p-3 md:px-6 border-t-2 border-black/10 shrink-0">
                                    {hasMultiple && (
                                        <div className="flex justify-center gap-2 mb-2">
                                            {images.map((_, i) => (
                                                <button
                                                    key={i}
                                                    onClick={() => { setViewerPage(i); setIsZoomed(false); }}
                                                    className={`w-2.5 h-2.5 transition-all ${i === viewerPage ? 'bg-red-700 scale-125' : 'bg-black/20 hover:bg-black/40'}`}
                                                />
                                            ))}
                                        </div>
                                    )}
                                    <div className="flex justify-between items-center text-[9px] text-black/30 uppercase tracking-widest">
                                        <span>Santiago de Compostela</span>
                                        {hasMultiple && (
                                            <span className="text-black/50 font-bold">
                                                {viewerPage + 1} / {images.length}
                                            </span>
                                        )}
                                        <span>1968</span>
                                    </div>
                                </div>
                            </motion.div>
                        </motion.div>
                    );
                })()}
            </AnimatePresence>
        </div>
    );
};

export default DocumentViewer;
