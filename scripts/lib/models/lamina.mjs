// Lámina de contacto. Uso: node lamina.mjs salida.png columnas lado img...
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const tools = process.env.FP_TOOLS ?? path.join(os.homedir(), '.cache/family-poly-tools');
const sharp = createRequire(path.join(tools, 'package.json'))('sharp');
const [, , out, cols, size, ...files] = process.argv;
const n = Number(cols);
const s = Number(size);
const tiles = await Promise.all(
  files.map(async (f, i) => ({
    input: await sharp(f).resize(s, s, { fit: 'contain', background: '#dfe5ea' }).toBuffer(),
    left: (i % n) * s,
    top: Math.floor(i / n) * s,
  })),
);
await sharp({
  create: { width: n * s, height: Math.ceil(files.length / n) * s, channels: 3, background: '#dfe5ea' },
})
  .composite(tiles)
  .toFile(out);
