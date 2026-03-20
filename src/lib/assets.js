/**
 * Helper para resolver rutas de assets estáticos.
 * En produción apunta ao CDN (Cloudflare R2), en dev usa /public local.
 *
 * Configúrase coa env var VITE_ASSETS_CDN_URL no build:
 *   VITE_ASSETS_CDN_URL=https://m68-assets.example.com npm run build
 */
const CDN_BASE = import.meta.env.VITE_ASSETS_CDN_URL || '';

export function assetUrl(path) {
  // Asegurar que a ruta comeza con /
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${CDN_BASE}${cleanPath}`;
}
