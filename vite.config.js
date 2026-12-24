import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: process.env.ANTEPRIMA ? { outDir: 'anteprima', assetsInlineLimit: 200000, rollupOptions: { output: { codeSplitting: false } } } : { outDir: 'docs' }, // docs: cartella letta da GitHub Pages
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icona-180.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,png,ttf}'] },
      manifest: {
        name: 'Casa',
        short_name: 'Casa',
        description: 'Luci, clima, tapparelle e prese in una sola app',
        lang: 'it',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#1d1714',
        theme_color: '#1d1714',
        icons: [
          { src: 'icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icona-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icona-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
})
