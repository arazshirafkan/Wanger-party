import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const api = process.env.API_URL ?? 'http://localhost:4000';
export default defineConfig({
  plugins: [react(), tailwind()],
  server: { port: 5173, proxy: { '/api': api, '/ws': { target: api, ws: true } } },
  // Everything stays a same-origin file, which keeps the content security policy strict.
  build: { assetsInlineLimit: 0, sourcemap: false, chunkSizeWarningLimit: 400 },
});
