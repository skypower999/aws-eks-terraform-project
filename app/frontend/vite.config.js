// ---------------------------------------------------------------------------
// vite.config.js
//
// Vite does two jobs:
//   1. `npm run dev`   - a fast development server with hot reload (port 5173)
//   2. `npm run build` - compiles everything into a static `dist/` folder
//
// Only #2 matters for Kubernetes. `dist/` is what we copy into an nginx image
// in Phase 2. Vite itself never runs in production.
// ---------------------------------------------------------------------------

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],

  server: {
    port: 5173,

    // Listen on all interfaces, not just localhost.
    // Needed later when the dev server runs inside a container.
    host: true,

    // THE DEV PROXY - an important idea.
    //
    // The browser page is served from http://localhost:5173.
    // The API runs on   http://localhost:3000.
    // Different port = different origin = the browser blocks the call (CORS).
    //
    // This proxy makes the Vite dev server forward anything starting with
    // /api to the backend. So the browser only ever talks to :5173 and
    // believes everything is one origin.
    //
    // This is a small local version of exactly what an Ingress does in
    // Phase 6: one entry point, routed by path to different backends.
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },

  build: {
    outDir: 'dist',
    // Keep the build honest about size - warn if a bundle gets fat.
    chunkSizeWarningLimit: 600,
  },
});
