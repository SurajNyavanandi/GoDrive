import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import path from 'path';
import process from 'node:process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Environment files live inside client/
const clientRoot = __dirname;

// https://vite.dev/config/
export default defineConfig({
  envDir: clientRoot,
  plugins: [react(), tailwindcss()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests/setup.js',
    testTimeout: 15000,
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
              return 'vendor-react';
            }
            if (id.includes('lucide-react')) {
              return 'vendor-icons';
            }
            if (id.includes('tesseract.js')) {
              return 'vendor-ocr';
            }
            if (id.includes('jsqr')) {
              return 'vendor-qr';
            }
            return 'vendor';
          }
        },
      },
    },
  },
  server: {
    hmr: false,
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: 'all',
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || process.env.VITE_BACKEND_API_URL || 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
      '/health': {
        target: process.env.VITE_BACKEND_URL || process.env.VITE_BACKEND_API_URL || 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': {
        target: process.env.VITE_BACKEND_URL || process.env.VITE_BACKEND_API_URL || 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
      '/health': {
        target: process.env.VITE_BACKEND_URL || process.env.VITE_BACKEND_API_URL || 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
    },
  },
});
