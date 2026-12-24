// Compila la web y el servidor en dist/: una carpeta autosuficiente que solo necesita Node.js.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
// Las licencias de las bibliotecas incluidas acompañan al juego.
const { stdout } = spawnSync('npm', ['ls', '--omit=dev', '--all', '--parseable'], {
  cwd: root,
  encoding: 'utf8',
  shell: process.platform === 'win32',
});
const notices = [...new Set(stdout.split(/\r?\n/).filter((p) => p.includes('node_modules')))]
  .filter((p) => !p.includes('@fp'))
  .flatMap((path) => {
    const file = existsSync(path) && readdirSync(path).find((n) => /^(licen[sc]e|copying)/i.test(n));
    if (!file) return [];
    const { name, version: v } = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
    return [
      `${'='.repeat(78)}\n${name} ${v}\n${'='.repeat(78)}\n${readFileSync(join(path, file), 'utf8').trim()}`,
    ];
  });
writeFileSync(
  join(dist, 'LICENCIAS.txt'),
  `Family Poly incluye estas bibliotecas y tipografías.\n\n${notices.join('\n\n')}\n`,
);
console.log(`Family Poly ${version} compilado en ${dist}`);
