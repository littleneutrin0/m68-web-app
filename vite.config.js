import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import fs from 'fs'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Plugin para copiar só os fonts (non os 5GB de media) ao dist en build
function copyFontsOnly() {
  return {
    name: 'copy-fonts-only',
    writeBundle() {
      const srcFonts = path.resolve(__dirname, 'public/fonts')
      const destFonts = path.resolve(__dirname, 'dist/fonts')
      if (fs.existsSync(srcFonts)) {
        fs.mkdirSync(destFonts, { recursive: true })
        for (const file of fs.readdirSync(srcFonts)) {
          fs.copyFileSync(path.join(srcFonts, file), path.join(destFonts, file))
        }
      }
    },
  }
}

export default defineConfig({
  plugins: [react(), copyFontsOnly()],
  // En dev, usar o public/ completo (symlink a build_teatro) para ter todos os assets
  // En build, desactivar publicDir para non copiar 5GB de media ao dist
  publicDir: process.env.NODE_ENV === 'production' ? false : 'public',
  server: {
    port: 5174,
    host: true,
    proxy: {
      '/api': {
        target: 'http://localhost:3002',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
  },
})
