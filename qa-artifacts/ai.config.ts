import {defineConfig, devices} from '@playwright/test';
export default defineConfig({testDir:'.',testMatch:'ai.spec.ts',timeout:600000,expect:{timeout:15000},workers:1,
 outputDir:'./ai-traces',reporter:[['list'],['json',{outputFile:'./ai-studio-results.json'}]],
 use:{baseURL:'http://localhost:4175',acceptDownloads:true,trace:'retain-on-failure',screenshot:'only-on-failure'},
 projects:[{name:'real-model-chromium',use:{...devices['Desktop Chrome'],viewport:{width:1440,height:1000}}}],
 webServer:{command:'node scripts/serve-static.mjs out 4175',cwd:process.cwd(),port:4175,reuseExistingServer:true}});
