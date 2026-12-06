// Configuração do comparativo de desempenho (suíte de paridade com Cypress e Robot).
// A página (robot_framework/app) precisa estar servida em http://localhost:5173.
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './paridade',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'paridade-results.json' }]],
  use: {
    baseURL: 'http://localhost:5173',
    channel: 'chrome',
    headless: true,
    viewport: { width: 1280, height: 720 },
    testIdAttribute: 'data-test',
    trace: 'off',
  },
});
