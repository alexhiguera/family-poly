import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const root = import.meta.dirname;
const TYPES: Record<string, string> = {
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.hdr': 'application/octet-stream',
};

/** En desarrollo sirve /models, /thumbs y /textures desde assets/ y las páginas en sus rutas definitivas. */
function gameAssets(): Plugin {
  return {
    name: 'family-poly-assets',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = decodeURIComponent((req.url ?? '/').split('?')[0]!);
        if (path === '/' || path.startsWith('/pantalla/')) req.url = '/apps/host/index.html';
        else if (path === '/m' || path.startsWith('/m/')) req.url = '/apps/mobile/index.html';
        else if (/^\/(models|thumbs|textures)\//.test(path)) {
          const file = resolve(join(root, 'assets', path));
          if (file.startsWith(join(root, 'assets')) && existsSync(file) && statSync(file).isFile()) {
            res.setHeader('content-type', TYPES[extname(file)] ?? 'application/octet-stream');
            createReadStream(file).pipe(res);
            return;
          }
          res.statusCode = 404;
          res.end();
          return;
        }
        next();
      });
    },
  };
}

const server = `http://localhost:${process.env.PORT ?? 4777}`;

export default defineConfig({
  root,
  appType: 'mpa',
  publicDir: false,
  plugins: [react(), gameAssets()],
  resolve: { dedupe: ['react', 'react-dom', 'three', '@react-three/fiber'] },
  server: {
    port: 5173,
    strictPort: true,
    host: true,
    proxy: { '/socket.io': { target: server, ws: true, changeOrigin: false }, '/api': server },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
    target: ['chrome107', 'safari16', 'firefox110'],
    chunkSizeWarningLimit: 1600,
    rollupOptions: { input: [join(root, 'apps/host/index.html'), join(root, 'apps/mobile/index.html')] },
  },
});
