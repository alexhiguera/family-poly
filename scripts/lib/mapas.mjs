// Captura los tableros con los bancos de pruebas. Necesita Vite: npx vite --port 5182
// Uso: node scripts/lib/mapas.mjs <carpeta> [--vista 2d|3d] [--lado 1600x900] [--consulta 'hora=noche'] [mapa…]
// Miniaturas del selector: node scripts/lib/mapas.mjs assets/thumbs/maps --webp 640 --lado 960x720 --consulta camara=isometrica
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const opts = { vista: '3d', lado: '1600x900', consulta: '', webp: '' };
const args = process.argv.slice(2);
const out = args.shift();
while (args[0]?.startsWith('--')) opts[args.shift().slice(2)] = args.shift();
const maps = args.length ? args : ['bilbao', 'nuevayork', 'londres'];
const [width, height] = opts.lado.split('x').map(Number);
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  channel: process.env.FP_CANAL,
  args: ['--enable-unsafe-swiftshader'],
});
await Promise.all(
  maps.map(async (map) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.on('console', (m) => m.type() === 'error' && console.log(map, m.text()));
    page.on('pageerror', (e) => console.log(map, 'error:', e.message));
    page.on('response', (r) => r.status() >= 400 && console.log(map, r.status(), r.url()));
    await page.goto(
      `http://localhost:5182/packages/renderer-${opts.vista}/demo/index.html?mapa=${map}&auto=0&calma&camara=fija&calidad=medio&${opts.consulta}`,
    );
    await page.waitForFunction((flat) => (flat ? window.demo : window.ready), opts.vista === '2d', {
      timeout: 170_000,
    });
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(opts.vista === '2d' ? 600 : 4000);
    const png = await page.screenshot({ timeout: 120_000 });
    const sharp = createRequire(join(homedir(), '.cache/family-poly-tools/package.json'))('sharp');
    const image = sharp(png);
    if (opts.webp)
      await image
        .resize(Number(opts.webp))
        .webp({ quality: 82 })
        .toFile(join(out, `${map}.webp`));
    else await image.toFile(join(out, `${map}-${opts.vista}.png`));
    console.log(map, 'listo');
  }),
);
await browser.close();
