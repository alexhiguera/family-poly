/** Une capturas en una lámina. Uso: npx tsx tests/movil-lamina.ts salida.png alto imagen... */
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const [out, height, ...files] = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 2000, height: 800 } });
const images = files.map((f) => {
  const src = `data:image/png;base64,${readFileSync(f).toString('base64')}`;
  return `<figure><img src="${src}" height="${height}"><figcaption>${f.split('/').at(-1)}</figcaption></figure>`;
});
await page.setContent(
  `<style>body{margin:0;display:inline-flex;gap:14px;padding:10px;background:#888;font:15px sans-serif}figure{margin:0}img{display:block}</style>${images.join('')}`,
);
await page.locator('body').screenshot({ path: out! });
await browser.close();
