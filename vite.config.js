import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Single-deployment SPA config.
// In local dev, the /api functions are not served by Vite itself —
// run `vercel dev` (recommended) so both the SPA and the serverless
// functions run together on one port, matching production exactly.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173
  }
});
