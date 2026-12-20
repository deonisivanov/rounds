import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4188'
export default defineConfig({
  testDir: './e2e',
  webServer: {
    command: 'node_modules/.bin/vite preview --host 127.0.0.1 --port 4188 --strictPort',
    url: baseURL,
  },
  use: { baseURL, locale: 'ru-RU', timezoneId: 'Europe/Warsaw', reducedMotion: 'reduce' },
  projects: [
    { name: 'desktop', use: { browserName: 'webkit' } },
    ...[430, 375].flatMap((width) =>
      (['light', 'dark'] as const).map((colorScheme) => ({
        name: `${width}-${colorScheme}`,
        use: {
          browserName: 'webkit' as const,
          isMobile: true,
          hasTouch: true,
          colorScheme,
          viewport: { width, height: width === 430 ? 932 : 812 },
        },
      })),
    ),
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
})
