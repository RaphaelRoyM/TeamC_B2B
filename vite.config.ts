import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',           // changed from autoUpdate — needed for update prompt in Step 5
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'icons/*.png'],

      manifest: {
        name: 'PartsBook',
        short_name: 'PartsBook',
        description: 'B2B product catalog for field sales reps and dealers',
        theme_color: '#2F4858',
        background_color: '#ffffff',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },

      workbox: {
        // ── App shell — cache-first ──────────────────────────────────────────
        // JS, CSS, HTML files built by Vite are precached automatically.
        // They load instantly from cache on every visit.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],

        // ── Supabase API — network-first ─────────────────────────────────────
        // Try network first. If offline, serve the cached response.
        // This keeps product data, categories, and brands available offline.
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/rest\/v1\/(products|categories|brands|inventory|product_images)/,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'supabase-catalogue',
              networkTimeoutSeconds: 5,       // fall back to cache after 5s
              expiration: {
                maxEntries: 100,
                maxAgeSeconds: 60 * 60 * 24,  // 24 hours
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },

          // ── Supabase Storage images — cache-first ──────────────────────────
          // Product images rarely change. Serve from cache immediately,
          // update in background.
          {
            urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/product-images\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'product-images',
              expiration: {
                maxEntries: 500,
                maxAgeSeconds: 60 * 60 * 24 * 30,  // 30 days
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },

          // ── Google Fonts / external assets — stale-while-revalidate ────────
          {
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\//,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365,  // 1 year
              },
            },
          },
        ],
      },
    }),
  ],
})
