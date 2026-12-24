import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/preparar.ts',
  // Cada prueba arranca su propio servidor y su propia base de datos: pueden ir en paralelo.
  fullyParallel: true,
  workers: 6,
  timeout: 120_000,
  expect: { timeout: 12_000 },
  reporter: [['list'], ['json', { outputFile: 'test-results/informe.json' }]],
  use: {
    locale: 'es-ES',
    screenshot: 'only-on-failure',
    launchOptions: { args: ['--enable-unsafe-swiftshader'] },
  },
});
