import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.', testMatch: 'audit.spec.ts', timeout: 60000,
  expect: { timeout: 10000 }, workers: 2,
  outputDir: './audit-traces',
  reporter: [['list'], ['json', {outputFile: './supplementary-results.json'}], ['html', {outputFolder: './supplementary-html', open: 'never'}]],
  use: {baseURL: process.env.BASE_URL ?? 'http://localhost:4173', acceptDownloads: true, screenshot: 'only-on-failure', trace: 'retain-on-failure'},
  projects: [{name:'desktop', use:{...devices['Desktop Chrome'], viewport:{width:1440,height:1000}}}],
  webServer: process.env.BASE_URL ? undefined : {command:'node scripts/serve-static.mjs out 4173', cwd:process.cwd(), port:4173, reuseExistingServer:true}
});
