import { spawn } from 'node:child_process';
import { homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isWsl, lanAddresses } from './net.ts';
import { startServer } from './server.ts';

const here = dirname(fileURLToPath(import.meta.url));
const { env } = process;

/** Las partidas se guardan fuera del programa para que sobrevivan a una actualización. */
function defaultDataDir(): string {
  if (platform() === 'win32')
    return join(env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'), 'FamilyPoly');
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Application Support', 'FamilyPoly');
  return join(env.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'), 'family-poly');
}

const dataDir = resolve(env.FAMILY_POLY_DATA ?? defaultDataDir());
const clientDir = resolve(env.FAMILY_POLY_CLIENT ?? join(here, 'client'));
const wanted = Number(env.PORT ?? 4777);

/** Abre la pantalla principal en el navegador del equipo. */
function openBrowser(url: string) {
  const [command, ...args] =
    platform() === 'win32'
      ? ['cmd', '/c', 'start', '', url]
      : isWsl()
        ? ['cmd.exe', '/c', 'start', url]
        : platform() === 'darwin'
          ? ['open', url]
          : ['xdg-open', url];
  const child = spawn(command!, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log(`  Abre esta dirección en el navegador: ${url}`));
  child.unref();
}
const wantsBrowser = process.argv.includes('--abrir');

/** ¿Lo que ocupa el puerto es otro Family Poly? Dos servidores no deben compartir las partidas. */
async function alreadyRunning(port: number): Promise<boolean> {
  try {
    const reply = await fetch(`http://127.0.0.1:${port}/api/info`, { signal: AbortSignal.timeout(1500) });
    return reply.ok && 'isHost' in ((await reply.json()) as object);
  } catch {
    return false;
  }
}

async function start() {
  for (let port = wanted; port < wanted + 10; port++) {
    try {
      return await startServer({ port, dataDir, clientDir, version: process.env.FAMILY_POLY_VERSION });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
      if (!env.FAMILY_POLY_DATA && (await alreadyRunning(port))) {
        const url = `http://localhost:${port}`;
        console.log(`\n  Family Poly ya estaba en marcha: ${url}\n`);
        if (wantsBrowser) openBrowser(url);
        process.exit(0);
      }
    }
  }
  throw new Error(`No hay ningún puerto libre entre ${wanted} y ${wanted + 9}.`);
}

const server = await start();
console.log('\n  FAMILY POLY está en marcha\n');
console.log(`  Pantalla principal (este equipo):  http://localhost:${server.port}`);
for (const { address, name } of lanAddresses())
  console.log(`  Móviles:  http://${address}:${server.port}/m   (${name})`);
console.log(`\n  Partidas guardadas en: ${dataDir}`);
console.log('  Para cerrar el juego, pulsa Ctrl+C.\n');
process.send?.({ port: server.port });
if (wantsBrowser) openBrowser(`http://localhost:${server.port}`);

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    server.close().finally(() => process.exit(0));
  });
