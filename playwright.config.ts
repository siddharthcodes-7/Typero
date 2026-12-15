import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'qa',
  testMatch: 'react-redesign.spec.ts',
  fullyParallel: false,
  workers: 1,
  timeout: 75_000,
  use: {
    baseURL: 'http://127.0.0.1:4178',
    channel: 'chrome',
    viewport: {width: 1440, height: 900},
    launchOptions: {args: ['--enable-unsafe-swiftshader']},
  },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4178 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4178',
  },
})
