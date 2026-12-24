// Compila la web y el servidor en dist/: una carpeta autosuficiente que solo necesita Node.js.
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, process.env.FP_DIST ?? 'dist');
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

rmSync(dist, { recursive: true, force: true });
await Promise.all([
  build({
    root,
    configFile: join(root, 'vite.config.ts'),
    logLevel: 'warn',
    build: { outDir: join(dist, 'client') },
  }),
  esbuild.build({
    entryPoints: [join(root, 'apps/server/src/index.ts')],
    outfile: join(dist, 'server.mjs'),
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node22',
    define: { 'process.env.FAMILY_POLY_VERSION': JSON.stringify(version) },
    // Dependencias CommonJS empaquetadas como ESM: necesitan `require` y __dirname.
    banner: {
      js: "import{createRequire as __cr}from'node:module';import{fileURLToPath as __fu}from'node:url';import{dirname as __dn}from'node:path';const require=__cr(import.meta.url);const __filename=__fu(import.meta.url);const __dirname=__dn(__filename);",
    },
    external: ['bufferutil', 'utf-8-validate', 'pino-pretty'],
    legalComments: 'none',
  }),
]);
for (const folder of ['models', 'thumbs', 'textures']) {
  const from = join(root, 'assets', folder);
  if (existsSync(from)) cpSync(from, join(dist, 'client', folder), { recursive: true });
}
writeFileSync(
  join(dist, 'package.json'),
  `${JSON.stringify({ name: 'family-poly', version, type: 'module' }, null, 2)}\n`,
);
console.log(`Family Poly ${version} compilado en ${dist}`);
