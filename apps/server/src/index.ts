import { homedir, platform } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanAddresses } from './net.ts';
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

async function start() {
  for (let port = wanted; port < wanted + 10; port++) {
    try {
      return await startServer({ port, dataDir, clientDir, version: env.FAMILY_POLY_VERSION });
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EADDRINUSE') throw e;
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

let closing = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const)
  process.on(signal, () => {
    if (closing) return;
    closing = true;
    server.close().finally(() => process.exit(0));
  });
