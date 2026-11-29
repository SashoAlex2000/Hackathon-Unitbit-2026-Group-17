import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// The browser only ever talks to the Vite dev server (port 5173). Requests to /api
// are forwarded ("proxied") to the backend, so the browser never calls port 8000
// itself and the backend needs no CORS setup.
//   - Locally:   the backend runs at http://localhost:8000 (the default below).
//   - In Docker: docker-compose.yml sets API_URL=http://backend:8000.
// This file runs in Node (not in the browser), so it can read process.env.
const apiUrl = process.env.API_URL ?? 'http://localhost:8000'

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // Fail instead of silently moving to another port if 5173 is taken.
    strictPort: true,
    proxy: { '/api': apiUrl },
  },
  // Vitest (the test runner) reads its settings from this same file.
  test: {
    // jsdom: a simulated browser page inside Node, so components can render in tests.
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    // The default limit is 5 s per test. Tests that fill in the whole form key by key take
    // about 4 s, and longer when all test files run at the same time.
    testTimeout: 15000,
  },
})
