import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Preserve the browser's host and port for Django's same-origin CSRF check.
      '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false },
    },
  },
});
