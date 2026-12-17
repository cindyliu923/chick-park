import { defineConfig, type Plugin } from 'vite';
import { resolve } from 'node:path';

/** the game itself (a big chunk the start-up script imports once signing in is sorted) starts
 *  downloading with the page, not after: a preload hint for it in the page's head */
function preloadGame(): Plugin {
  return {
    name: 'preload-game',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle || !ctx.filename.endsWith('/index.html') || ctx.filename.includes('/admin/')) return html;
        const game = Object.values(ctx.bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/client/main.ts'));
        return game ? html.replace('</head>', `  <link rel="modulepreload" crossorigin href="/${game.fileName}">\n</head>`) : html;
      },
    },
  };
}

export default defineConfig({
  plugins: [preloadGame()],
  // round shapes get only as many sides as their size needs (see src/client/three-lod.ts)
  resolve: { alias: [{ find: /^three-real$/, replacement: resolve(__dirname, 'node_modules/three/build/three.module.js') }, { find: /^three$/, replacement: resolve(__dirname, 'src/client/three-lod.ts') }] },
  build: {
    outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 900, target: 'es2022', // (the game builds in steps with top-level await)
    // the game, and the owner's dashboard (its data needs the ADMIN_KEY; the page itself holds nothing secret)
    rollupOptions: { input: { main: resolve(__dirname, 'index.html'), admin: resolve(__dirname, 'admin/index.html') } },
  },
});
