import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Determine base path:
// 1. Explicit VITE_BASE_PATH if provided
// 2. '/EV-charging-station-finder/' when deployed to GitHub Pages (detected via GITHUB_PAGES or GITHUB_ACTIONS env vars)
// 3. Default to '/' for unified root hosting (Render, local dev, Docker)
const basePath = process.env.VITE_BASE_PATH || (
  process.env.GITHUB_PAGES === 'true' || process.env.GITHUB_ACTIONS === 'true'
    ? '/EV-charging-station-finder/'
    : '/'
);

export default defineConfig({
  base: basePath,
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true
      }
    }
  }
})

