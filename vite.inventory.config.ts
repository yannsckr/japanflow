import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';

export default defineConfig({
  plugins: [react()],
  publicDir: path.resolve(__dirname, 'inventory-pwa/public'),
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: { host: '0.0.0.0', port: 8082 },
  preview: { host: '0.0.0.0', port: 8082 },
  build: {
    outDir: 'dist-inventory',
    emptyOutDir: true,
    rollupOptions: { input: path.resolve(__dirname, 'inventory.html') },
  },
});
