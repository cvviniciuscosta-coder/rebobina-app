import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  optimizeDeps: {
    exclude: ['@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'require-corp',
    },
  },
  plugins: [
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Guarda o core do FFmpeg (~31 MB) para a gravação funcionar offline
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,jpeg,wasm,woff2,mp4}'],
      },
      manifest: {
        name: 'Rebobina — Rebobine o que você viveu',
        short_name: 'Rebobina',
        description: 'Transforma vídeos soltos da galeria em videoclipes com cara de fita VHS, no ritmo da música. Tudo no seu aparelho.',
        theme_color: '#171717',
        background_color: '#171717',
        display: 'standalone',
        icons: [
          {
            src: '/favicon_grande.jpeg',
            sizes: '1024x1024',
            type: 'image/jpeg',
            purpose: 'any maskable',
          },
        ],
      },
    }),
  ],
});
