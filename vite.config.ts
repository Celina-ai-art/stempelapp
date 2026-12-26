import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        id: '/',
        name: 'Stempel – Studio-Zeiterfassung',
        short_name: 'Stempel',
        description:
          'Studio-Zeiterfassung für Designagenturen: ein- und ausstempeln, Pausen, Kundenprojekte, Berichte, Urlaubsanträge und private Nachrichten – alles an einem Ort.',
        lang: 'de',
        dir: 'ltr',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        display_override: ['standalone', 'minimal-ui'],
        orientation: 'any',
        theme_color: '#111218',
        background_color: '#f2f0ea',
        categories: ['productivity', 'business', 'utilities'],
        prefer_related_applications: false,
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        shortcuts: [
          {
            name: 'Heute – Stempeluhr',
            short_name: 'Heute',
            description: 'Arbeitszeit starten, Pause oder Feierabend',
            url: '/',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Zeiten',
            short_name: 'Zeiten',
            description: 'Einträge nachtragen und bearbeiten',
            url: '/zeiten',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Nachrichten',
            short_name: 'Chats',
            description: 'Private Nachrichten mit dem Team',
            url: '/nachrichten',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
          {
            name: 'Mein Bereich',
            short_name: 'Mein Bereich',
            description: 'Persönliche Übersicht mit Urlaub und Statistik',
            url: '/mein-bereich',
            icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2,woff,json}'],
        navigateFallback: '/index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: true,
    port: 5190,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 5190,
  },
});
