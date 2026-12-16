import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir:'./e2e', timeout:65000, workers:1, retries:0,
  use:{baseURL:'http://localhost:4317',screenshot:'only-on-failure',trace:'retain-on-failure'},
  projects:[
    {name:'chrome',use:{browserName:'chromium',channel:'chrome'}},
    {name:'edge',use:{browserName:'chromium',channel:'msedge'}},
  ],
  webServer:{command:'node apps/api/main.ts',url:'http://localhost:4317/api/v1/health',reuseExistingServer:false,timeout:45000,
    env:{PORT:'4317',APP_ORIGIN:'http://localhost:4317',DEMO_MODE:'true',DEMO_SEED:'true',PAYMENT_ADAPTER:'mock',LOCAL_DB_PATH:'.data/browser-'+process.pid}},
});
