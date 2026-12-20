import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Rounds',
        short_name: 'Rounds',
        lang: 'ru',
        description: 'Boxing sessions and prepaid training balance',
        start_url: '/',
        display: 'standalone',
        theme_color: '#17191b',
        background_color: '#17191b',
        icons: [192, 512].map((size) => ({
          src: `/icon-${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
      },
      workbox: { globPatterns: ['**/*.{html,js,css}', 'apple-touch-icon.png'] },
    }),
  ],
  test: {
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      include: ['src/ledger/*.ts'],
      exclude: ['**/*.test.ts'],
      thresholds: { lines: 100, branches: 100 },
    },
  },
})
