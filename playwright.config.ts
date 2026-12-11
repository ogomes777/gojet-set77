import { defineConfig } from '@playwright/test';
const PORT = Number(process.env.E2E_PORT ?? 3200);
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  workers: 2,
  reporter: [['list'], ['json', { outputFile: 'qa/tmp/e2e-results.json' }]],
  use: { baseURL: `http://localhost:${PORT}`, locale: 'pt-BR', launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] } },
  projects: [
    { name: 'desktop-1440', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'mobile-390', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } },
  ],
  webServer: { command: `npx next start -H 127.0.0.1 -p ${PORT}`, port: PORT, reuseExistingServer: true, timeout: 120_000 },
});
