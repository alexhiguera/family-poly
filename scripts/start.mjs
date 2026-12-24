// Arranque desde el código fuente: instala y compila solo si hace falta, y abre el juego.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Family Poly necesita Node.js 22.13 o posterior; tienes la ${process.versions.node}.`);
  process.exit(1);
}

const run = (command, args) => {
  const { status } = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (status !== 0) process.exit(status ?? 1);
};

/** Fecha de la última modificación dentro de una carpeta. */
const newest = (path) => {
  const info = statSync(path);
  if (!info.isDirectory()) return info.mtimeMs;
  return Math.max(
    0,
    ...readdirSync(path)
      .filter((name) => name !== 'node_modules' && name !== 'test' && name !== 'demo')
      .map((name) => newest(join(path, name))),
  );
};

const server = join(root, 'dist', 'server.mjs');
const sources = ['apps', 'packages', 'assets/models', 'assets/thumbs', 'package.json', 'vite.config.ts'];
if (!existsSync(server) || sources.some((p) => newest(join(root, p)) > statSync(server).mtimeMs)) {
  if (!existsSync(join(root, 'node_modules'))) run('npm', ['ci', '--no-audit', '--no-fund']);
  console.log('Compilando Family Poly…');
  run('npm', ['run', 'build']);
}

const args = process.argv.includes('--no-abrir') ? [] : ['--abrir'];
const child = spawn(process.execPath, ['--disable-warning=ExperimentalWarning', server, ...args], {
  stdio: 'inherit',
});
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
child.on('exit', (code) => process.exit(code ?? 0));
