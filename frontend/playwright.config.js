import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: { baseURL: 'http://localhost:5173', screenshot: 'on' },
  projects: [375, 768, 1280].map(width => ({
    name: String(width), use: { viewport: { width, height: 850 } },
  })),
  webServer: [
    { command: 'node src/server.js', cwd: '../backend', url: 'http://localhost:4000/api/health' },
    { command: 'npm run dev -- --strictPort', url: 'http://localhost:5173' },
  ],
});
