import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Relative, so the build also runs from a subfolder such as GitHub Pages.
  base: './',
  define: { __BUILT__: JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*', 'data/tokens.json'],
      manifest: {
        name: 'Overboard',
        short_name: 'Overboard',
        description: 'When your board gets out of hand. Virtual tokens for paper Commander games.',
        display: 'fullscreen',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        background_color: '#12252d',
        theme_color: '#12252d',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,txt}'],
        maximumFileSizeToCacheInBytes: 6e6,
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/cards\.scryfall\.io\//,
            handler: 'CacheFirst',
            options: { cacheName: 'card-images', expiration: { maxEntries: 1500, maxAgeSeconds: 180 * 86400 }, cacheableResponse: { statuses: [200] } },
          },
        ],
      },
    }),
  ],
});
