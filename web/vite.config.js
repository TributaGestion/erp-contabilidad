import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// El backend (Express + Postgres) sigue siendo el de siempre — este
// frontend nuevo sólo le habla por /api, igual que lo hacía public/index.html.
// En desarrollo, Vite corre en su propio puerto (5173) y reenvía /api al
// servidor Express (puerto 3000, "npm start" en la raíz del proyecto).
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Se sirve en producción bajo /nuevo/ (ver src/server.js), junto a la app
  // clásica en /. Con base '/' los assets (JS/CSS) quedarían apuntando a
  // /assets/... en vez de /nuevo/assets/... y no cargarían.
  base: '/nuevo/',
  server: {
    proxy: {
      '/api': { target: 'http://localhost:3000', changeOrigin: true },
    },
  },
  build: {
    outDir: '../public-react',
    emptyOutDir: true,
  },
})
