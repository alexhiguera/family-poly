// Capturas del banco de pruebas del tablero 2D. Uso: node scripts/lib/2d/capturas.mjs <carpeta> [guion…]
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const [out, ...wanted] = process.argv.slice(2);
const base = 'http://localhost:5182/packages/renderer-2d/demo/index.html';
const cache = join(homedir(), '.cache/ms-playwright');
const own = chromium.executablePath();
// Si falta el Chromium de esta versión de Playwright vale el último instalado.
const spare = readdirSync(cache)
  .filter((d) => /^chromium-\d+$/.test(d))
  .sort()
  .at(-1);
const folder =
  spare && ['chrome-linux64', 'chrome-linux'].map((d) => join(cache, spare, d, 'chrome')).find(existsSync);
const browser = await chromium.launch({
  executablePath: existsSync(own) ? own : folder,
  args: ['--enable-unsafe-swiftshader'],
});

async function open(query, size) {
  const page = await browser.newPage({ viewport: size });
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && console.log('consola:', m.text()));
  page.on('response', (r) => r.status() >= 400 && console.log(r.status(), r.url()));
  page.on('pageerror', (e) => console.log('error:', e.message));
  await page.goto(`${base}?${query}`);
  await page.waitForFunction(() => window.demo?.useStage.getState().game);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  return page;
}
const shot = (page, name) => page.screenshot({ path: join(out, `${name}.png`) });
/** Reproduce un evento suelto y captura instantes concretos (en ms). */
async function event(page, name, body, times) {
  await page.evaluate(body);
  const start = Date.now();
  for (const t of times) {
    await page.waitForTimeout(Math.max(0, t - (Date.now() - start)));
    await shot(page, `${name}-${t}`);
  }
}

const HD = { width: 1920, height: 1080 };
const scripts = {
  inicio: async () => shot(await open('auto=0&jugadores=6&reparto=0', HD), 'inicio-1080'),
  media: async () => shot(await open('auto=0&jugadores=5&saltar=420&reparto=4&semilla=5', HD), 'media-1080'),
  qhd: async () =>
    shot(
      await open('auto=0&jugadores=4&saltar=300&reparto=4&semilla=8', { width: 2560, height: 1440 }),
      'media-1440',
    ),
  uhd: async () =>
    shot(
      await open('auto=0&jugadores=6&saltar=500&reparto=4&semilla=9', { width: 3840, height: 2160 }),
      'media-2160',
    ),
  mini: async () =>
    shot(await open('auto=0&jugadores=6&saltar=300&reparto=4', { width: 700, height: 700 }), 'media-700'),
  dados: async () => {
    const page = await open('auto=0&jugadores=3', HD);
    await event(page, 'dados', () => window.demo.next(), [350, 800, 1300, 2300, 3100, 3300, 3500, 5000]);
  },
  carta: async () => {
    const page = await open('auto=0&jugadores=3', HD);
    await event(
      page,
      'carta',
      () => {
        const { stage, state } = window.demo;
        const { decks: _d, ...game } = state;
        stage.push(game, [{ type: 'cardDrawn', player: 'p0', deck: 'cuadrilla', card: 10, n: 9001 }], 1);
      },
      [250, 600, 1500],
    );
  },
  efectos: async () => {
    const page = await open('auto=0&jugadores=4&saltar=200&reparto=4&semilla=8', HD);
    const run = (name, ev, times) =>
      event(
        page,
        name,
        `(() => { const { stage, state } = window.demo; const { decks, ...game } = state; stage.push(game, [${JSON.stringify({ ...ev, n: Math.floor(Math.random() * 1e6) + 9000 })}], 1); })()`,
        times,
      );
    await run(
      'pago',
      { type: 'money', from: 'p0', to: 'p1', amount: 180, reason: 'alquiler', tile: 14 },
      [250, 550],
    );
    await page.waitForTimeout(1500);
    await run('compra', { type: 'bought', player: 'p2', tile: 24, price: 240 }, [250, 700]);
    await page.waitForTimeout(1800);
    await run('calabozo', { type: 'jailed', player: 'p1', reason: 'casilla' }, [400, 900, 1300, 2100]);
    await page.waitForTimeout(1200);
    await run('bote', { type: 'potCollected', player: 'p0', amount: 450 }, [500, 1100]);
  },
  venta: async () => {
    const page = await open('auto=0&jugadores=4&saltar=60', HD);
    await page.evaluate(() =>
      window.demo.edit((s) => {
        s.phase = { name: 'buy', actor: s.turn.playerId };
        s.turn.pendingBuy = 24;
        s.pot = 350;
        s.players[1].position = 10;
        s.players[1].inJail = true;
        s.players[2].position = 10;
        s.players[2].inJail = false;
      }),
    );
    await page.waitForTimeout(600);
    await shot(page, 'venta');
    await page.evaluate(() =>
      window.demo.edit((s) => {
        s.auction = { tile: 37, highBid: 210, highBidder: 'p1', passed: [], bids: [] };
        s.phase = { name: 'auction', actor: null };
      }),
    );
    await page.waitForTimeout(600);
    await shot(page, 'subasta');
  },
};
scripts.obras = async () => {
  const page = await open('auto=0&jugadores=4&saltar=60', HD);
  await page.evaluate(() =>
    window.demo.edit((s) => {
      const give = (tile, owner, level = 0, mortgaged = false) =>
        Object.assign(s.deeds[tile], { owner, level, mortgaged });
      for (const [t, n] of [
        [6, 1],
        [8, 2],
        [9, 3],
        [11, 4],
        [13, 4],
        [14, 5],
      ])
        give(t, 'p0', n);
      for (const [t, n] of [
        [21, 5],
        [23, 3],
        [24, 4],
        [31, 2],
        [32, 1],
        [34, 4],
      ])
        give(t, 'p1', n);
      for (const t of [1, 3, 19, 29, 39, 37]) give(t, 'p2');
      for (const t of [5, 12, 26, 35]) give(t, 'p3', 0, true);
      s.pot = 1250;
      s.players.forEach((p) => {
        p.position = 20;
        p.inJail = false;
      });
    }),
  );
  await page.waitForTimeout(700);
  await shot(page, 'obras');
  await event(
    page,
    'obra',
    () => {
      const { stage, state } = window.demo;
      const { decks: _d, ...game } = structuredClone(state);
      game.deeds[24].level = 5;
      stage.push(game, [{ type: 'built', player: 'p1', tile: 24, level: 5, cost: 150, n: 9100 }], 1);
    },
    [200, 420, 900],
  );
};
/** Una tirada larga fotografiada cada pocos milisegundos: la ficha debe avanzar en todas. */
scripts.salto = async () => {
  const page = await open('auto=0&jugadores=2', HD);
  await event(
    page,
    'salto',
    () => {
      const { stage, state } = window.demo;
      const { decks: _d, ...game } = structuredClone(state);
      game.players[0].position = 14;
      stage.push(game, [{ type: 'moved', player: 'p0', from: 6, to: 14, steps: 8, n: 9200 }], 1);
    },
    [200, 500, 800, 1100, 1400, 1700],
  );
};
/** Fluidez con la partida en marcha: tiempo entre fotogramas durante 12 s. */
const measure = (query, size, name) => async () => {
  const page = await open(`${query}&jugadores=6&saltar=300&reparto=4`, size);
  const r = await page.evaluate(() => window.demo.measure());
  console.log(name, JSON.stringify(r));
  await page.close();
};
scripts.fluidez = async () => {
  // De uno en uno: en paralelo se robarían la CPU.
  await measure('', HD, '1080p')();
  await measure('calma', HD, '1080p en calma')();
  await measure('', { width: 3840, height: 2160 }, '2160p')();
};
const names = wanted.length > 0 ? wanted : Object.keys(scripts);
await Promise.all(names.map((n) => scripts[n]().catch((e) => console.log(`guion ${n}:`, e.message))));
await browser.close();
