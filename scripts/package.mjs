// Prepara release/Family Poly: una carpeta para copiar a cualquier equipo con Node.js, sin instalar nada más.
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'release', 'Family Poly');
const { status } = spawnSync(process.execPath, [join(root, 'scripts', 'build.mjs')], { stdio: 'inherit' });
if (status !== 0) process.exit(status ?? 1);
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, 'dist'), join(out, 'dist'), { recursive: true });
for (const file of ['Family Poly.bat', 'Family Poly.command', 'family-poly.sh']) {
  copyFileSync(join(root, file), join(out, file));
  if (!file.endsWith('.bat')) chmodSync(join(out, file), 0o755);
}
copyFileSync(join(root, 'scripts', 'lib', 'LEEME.txt'), join(out, 'LEEME.txt'));
console.log(`Listo para copiar: ${out}`);
