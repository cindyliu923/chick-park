import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900,
    // the game, and the owner's dashboard (its data needs the ADMIN_KEY; the page itself holds nothing secret)
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), admin: resolve(__dirname, 'admin/index.html') } },
  },
});
