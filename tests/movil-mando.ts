/**
 * Recorrido completo del mando móvil con navegadores emulados y dados guionizados.
 * Uso: npx tsx tests/movil-mando.ts [carpeta de capturas]
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type GameState, LONG_GAME, seededRng } from '@fp/game-engine';
import { type BrowserContext, chromium, devices, type Page, webkit } from '@playwright/test';
import { build } from 'vite';
import { startServer } from '../apps/server/src/server.ts';
import { TestClient, until } from '../apps/server/test/client.ts';

const root = join(import.meta.dirname, '..');
const out = process.argv[2] ?? join(tmpdir(), 'fp-movil');
mkdirSync(out, { recursive: true });

const clientDir = join(tmpdir(), `fp-movil-web-${process.pid}`);
await build({
  root,
  configFile: join(root, 'vite.config.ts'),
  logLevel: 'error',
  build: { outDir: clientDir, rollupOptions: { input: join(root, 'apps/mobile/index.html') } },
});
for (const dir of ['thumbs', 'models']) symlinkSync(join(root, 'assets', dir), join(clientDir, dir));

const problems: string[] = [];

interface Phone {
  name: string;
  page: Page;
  context: BrowserContext;
  /** Con el servidor apagado a propósito, el navegador anota conexiones rechazadas. */
  offline?: boolean;
}
const [safari, chrome] = await Promise.all([webkit.launch(), chromium.launch()]);
const { defaultBrowserType: _a, ...iphone } = devices['iPhone 14']!;
const { defaultBrowserType: _b, ...pixel } = devices['Pixel 7']!;
const small = { ...pixel, viewport: { width: 320, height: 568 }, screen: { width: 320, height: 568 } };
const wide = { ...pixel, viewport: { width: 800, height: 360 }, screen: { width: 800, height: 360 } };

async function phone(browser: typeof chrome, options: object, name: string): Promise<Phone> {
  const context = await browser.newContext({ ...options, locale: 'es-ES' });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const self: Phone = { name, page, context };
  page.on('console', (m) => {
    if (self.offline && /WebSocket|ERR_CONNECTION|Could not connect/i.test(m.text())) return;
    // Lo provoca hacer capturas de un lienzo 3D sin tarjeta gráfica.
    if (m.text().includes('GPU stall due to ReadPixels')) return;
    if (m.type() === 'error' || m.type() === 'warning') problems.push(`[consola ${name}] ${m.text()}`);
  });
  page.on('pageerror', (e) => problems.push(`[error ${name}] ${e.message}`));
  return self;
}

/** Captura y comprueba desbordes y tamaños de pulsación. */
async function shot({ page, name }: Phone, label: string) {
  await page.waitForTimeout(300);
  const issues = await page.evaluate(() => {
    const found: string[] = [];
    const width = innerWidth;
    if (document.documentElement.scrollWidth > width)
      found.push(`página de ${document.documentElement.scrollWidth}px`);
    for (const el of document.querySelectorAll<HTMLElement>(
      'button, input, h1, h2, h3, p, .money, .deed, li',
    )) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || el.closest('.confetti, .sr-only')) continue;
      const text = `${el.tagName} «${(el.getAttribute('aria-label') ?? el.textContent ?? '').slice(0, 30)}»`;
      if (r.right > width + 1 || r.left < -1) found.push(`fuera de la pantalla: ${text}`);
      if (
        el.scrollWidth > el.clientWidth + 2 &&
        getComputedStyle(el).overflow === 'visible' &&
        el.matches('button')
      )
        found.push(`texto desbordado: ${text}`);
      if (el.matches('button:not(.cell)') && (r.height < 43 || r.width < 43))
        found.push(`botón pequeño: ${text} ${r.width | 0}×${r.height | 0}`);
    }
    return found;
  });
  for (const i of issues) problems.push(`[${label} ${name}] ${i}`);
  await page.screenshot({ path: join(out, `${label}-${name}.png`) });
}
const all = (list: Phone[], label: string) => Promise.all(list.map((p) => shot(p, label)));
const t0 = Date.now();
const step = (text: string) => console.log(`· ${((Date.now() - t0) / 1000).toFixed(1)} s ${text}`);

const PORT = Number(process.env.PORT ?? 4801);
const DEVICES = {
  iphone: () => phone(safari, iphone, 'iphone'),
  android: () => phone(chrome, pixel, 'android'),
  mini: () => phone(chrome, small, 'mini'),
  apaisado: () => phone(chrome, wide, 'apaisado'),
};
const names = ['Ane', 'Beñat', 'Maximiliana', 'Diego'];
const tokens = ['Zorro', 'Pulpo', 'Gorro de explorador', 'Faro'];

/** Servidor propio, con los dados que se le vayan dictando, y una partida recién creada. */
async function table(port: number, dataDir: string | null = null) {
  const queue: number[] = [];
  const random = seededRng(5);
  const rng = {
    int: (max: number) => (max === 6 && queue.length > 0 ? queue.shift()! - 1 : random.int(max)),
  };
  const options = { port, host: '127.0.0.1', dataDir, clientDir, rng };
  const server = await startServer(options);
  const host = new TestClient(server.port);
  await host.ask('host:create', {
    config: { ...LONG_GAME, turnSeconds: 90, auctionSeconds: 60, rules: { ...LONG_GAME.rules, bote: true } },
  });
  await until(() => host.last !== null);
  const { code, id } = host.room;
  /** Retoca la partida manteniendo cuadrada la Banca y la vuelve a difundir. */
  const edit = (fn: (g: GameState) => void) => {
    const g = server.rooms.get(id).data.game!;
    const cash = () => g.players.reduce((n, p) => n + p.cash, g.pot);
    const before = cash();
    fn(g);
    g.bank.net += cash() - before;
    g.version++;
    void host.ask('host:speed', { speed: 2.5 });
  };
  const start = async () => {
    // Orden de salida: primero quien se sentó primero; el resto de seises los gasta el barajado.
    queue.push(6, 6, ...Array(10).fill(1));
    await host.ask('host:start', {});
    queue.length = 0;
  };
  const bots = (list: [string, string][]) =>
    Promise.all(
      list.map(async ([name, token]) => {
        const c = new TestClient(server.port);
        c.me = await c.ask('player:join', { code, name });
        await c.ask('player:seat', { token: token as 'faro', ready: true });
        return c;
      }),
    );
  return { options, server, host, code, id, queue, edit, start, bots, url: `http://127.0.0.1:${port}/m` };
}
/** Entra por el enlace del QR, elige ficha y se marca listo. */
async function sit(p: Phone, url: string, code: string, i: number) {
  await p.page.goto(`${url}/${code}`);
  await p.page.getByPlaceholder('Tu nombre').fill(names[i]!);
  await p.page.getByRole('button', { name: 'Entrar a jugar' }).click();
  await choose(p, i);
}
async function choose(p: Phone, i: number) {
  await p.page.getByRole('button', { name: tokens[i]! }).click();
  await p.page.getByRole('button', { name: 'Listo', exact: true }).click();
  await p.page.getByRole('button', { name: 'Aún no' }).waitFor();
}
const tab = (p: Phone, name: string) => p.page.getByRole('navigation').getByRole('button', { name }).click();
const press = (p: Phone, name: string | RegExp) =>
  p.page.getByRole('button', { name }).click({ timeout: 15000 });
/** Propiedades ya repartidas para probar obras, hipotecas, tratos y deudas. */
function deal(g: GameState) {
  for (const t of [1, 3, 5, 15, 12, 37, 39]) g.deeds[t]!.owner = g.players[0]!.id;
  for (const t of [16, 18, 19, 25]) g.deeds[t]!.owner = g.players[1]!.id;
  for (const t of [1, 3]) {
    g.deeds[t]!.level = 2;
    g.bank.houses -= 2;
  }
  g.deeds[15]!.mortgaged = true;
  g.deeds[25]!.mortgaged = true;
}

/** Entrada, vestíbulo, turno, compra, subasta, carta, propiedades, mapa, tratos, cuentas, menú y pausa. */
async function main() {
  const { server, host, code, queue, edit, start, bots, url } = await table(PORT);
  const phones = await Promise.all([DEVICES.iphone(), DEVICES.android(), DEVICES.mini(), DEVICES.apaisado()]);
  const [ip, an, mi, ap] = phones as [Phone, Phone, Phone, Phone];

  step('entrada');
  await Promise.all(phones.map((p) => p.page.goto(url)));
  await all(phones, '01-codigo');
  await ip.page.getByLabel(/Código/).fill('zzzz');
  await ip.page.getByRole('button', { name: 'Continuar' }).click();
  await ip.page.getByText('No hay ninguna partida').waitFor();
  await shot(ip, '02-codigo-malo');
  for (const [i, p] of phones.entries()) {
    if (i % 2) await p.page.goto(`${url}/${code}`);
    else {
      await p.page.getByLabel(/Código/).fill(code.toLowerCase());
      await p.page.getByRole('button', { name: 'Continuar' }).click();
    }
    await p.page.getByPlaceholder('Tu nombre').fill(names[i]!);
    if (i < 2) await shot(p, '03-nombre');
    await p.page.getByRole('button', { name: 'Entrar a jugar' }).click();
    await p.page.getByRole('heading', { name: 'Tu ficha' }).waitFor();
  }
  await all([ip, mi], '04-vestibulo-vacio');
  await Promise.all(phones.map(choose));
  const extra = await bots([
    ['Edurne', 'ballena'],
    ['Fran', 'cohete'],
  ]);
  await ip.page.getByText('¡Todo listo!').waitFor();
  await all(phones, '05-vestibulo');

  step('inicio y dados');
  await host.ask('host:speed', { speed: 1 });
  await start();
  queue.push(1, 2);
  await ip.page.getByRole('button', { name: 'Lanzar los dados' }).waitFor({ timeout: 15000 });
  await Promise.all(phones.map((p) => p.page.locator('.tray[data-listo]').waitFor()));
  await all(phones, '06-turno');
  await ip.page.getByRole('button', { name: 'Lanzar los dados' }).dblclick();
  await ip.page.getByText('Lanzas los dados…').waitFor();
  await Promise.all([shot(ip, '07-dados'), shot(an, '07-dados')]);
  const faces = async (p: Phone) =>
    p.page
      .locator('.tray')
      .evaluate((t) =>
        [...t.querySelectorAll('[role=img]')]
          .map((x) => x.getAttribute('aria-label')!.replace(/[^0-9]/g, ''))
          .join(''),
      );
  const [seenA, seenB] = await Promise.all([faces(ip), faces(an)]);
  if (seenA !== '12' || seenA !== seenB) problems.push(`dados distintos: ${seenA} / ${seenB}`);
  await host.ask('host:speed', { speed: 2.5 });

  step('compra y subasta');
  await ip.page.getByRole('button', { name: /Comprar por/ }).waitFor();
  await shot(ip, '08-comprar');
  const size = ip.page.viewportSize()!;
  await ip.page.setViewportSize({ width: 320, height: 568 });
  await shot(ip, '08-comprar-320');
  await ip.page.setViewportSize(size);
  await ip.page.getByRole('button', { name: /Comprar por/ }).click();
  await ip.page.getByRole('button', { name: 'Terminar turno' }).waitFor();
  await shot(ip, '09-terminar');
  await ip.page.getByRole('button', { name: 'Terminar turno' }).click();
  queue.push(4, 2);
  // Esta tirada se hace con el dedo: arrastrar los dados y soltarlos.
  await an.page.getByText('Arrastra los dados y suéltalos').waitFor();
  const tray = (await an.page.locator('.tray canvas').boundingBox())!;
  const [x, y] = [tray.x + tray.width * 0.25, tray.y + tray.height * 0.6];
  await an.page.mouse.click(x, y);
  await an.page.waitForTimeout(400);
  if (!(await an.page.getByRole('button', { name: 'Lanzar los dados' }).isVisible()))
    problems.push('un toque sin arrastrar ha lanzado los dados');
  await an.page.mouse.move(x, y);
  await an.page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await an.page.mouse.move(x + tray.width * 0.05 * i, y - tray.height * 0.02 * i);
    if (i === 8) await an.page.screenshot({ path: join(out, '09-arrastre-android.png') });
  }
  await an.page.mouse.up();
  await an.page.getByText('Lanzas los dados…').waitFor();
  await an.page.screenshot({ path: join(out, '09-vuelo-android.png') });
  await an.page.getByRole('button', { name: 'A subasta' }).click();
  await ip.page.getByRole('button', { name: 'Retirarme' }).waitFor();
  await all(phones, '10-subasta');
  await ip.page.getByLabel('Otra cantidad').fill('5');
  await shot(ip, '11-puja-baja');
  await ip.page.getByLabel('Otra cantidad').fill('37');
  await ip.page.getByRole('button', { name: 'Pujar' }).click();
  await mi.page.getByText('Gana Ane').waitFor();
  await all([ip, mi, ap], '12-subasta-puja');
  for (const p of [an, mi, ap]) await p.page.getByRole('button', { name: 'Retirarme' }).click();
  for (const c of extra) await c.act({ type: 'pass' });
  await an.page.getByRole('button', { name: 'Terminar turno' }).click();

  step('carta y propiedades');
  edit((g) => {
    deal(g);
    g.decks.suerte = [...g.decks.suerte.filter((i) => i !== 9), 9];
    g.decks.suerte = [11, ...g.decks.suerte.filter((i) => i !== 11)];
    g.players[2]!.position = 4;
  });
  queue.push(1, 2);
  await host.ask('host:speed', { speed: 1 });
  await mi.page.getByRole('button', { name: 'Lanzar los dados' }).click();
  await mi.page.getByRole('heading', { name: 'Buenas inversiones' }).waitFor();
  await all([ip, mi, ap], '13-carta');
  await mi.page.locator('.cash-pop').waitFor();
  await mi.page.screenshot({ path: join(out, '14-cobro-mini.png') });
  await host.ask('host:speed', { speed: 2.5 });
  await mi.page.getByRole('button', { name: 'Terminar turno' }).waitFor();
  await tab(ip, 'Bienes');
  await tab(mi, 'Bienes');
  await all([ip, mi], '15-bienes');
  const property = (p: Phone, name: string) => p.page.locator('.group').getByRole('button', { name });
  await property(ip, 'Zorrotza').click();
  await shot(ip, '16-operar');
  await ip.page.getByRole('button', { name: /Construir casa/ }).click();
  await ip.page.getByText('Construido.').waitFor();
  // Al construir se ve el tablero del móvil, con la casilla señalada.
  await ip.page.locator('.cell.built').waitFor();
  await ip.page.waitForTimeout(3000);
  await shot(ip, '17-construido');
  if (!(await ip.page.locator('.map').isVisible())) problems.push('tras construir no se queda en el mapa');
  await tab(ip, 'Bienes');
  await property(ip, 'Tranvía de la Ría').click();
  await shot(ip, '18-hipotecada');
  await ip.page.getByRole('button', { name: /Levantar hipoteca/ }).click();
  await ip.page.getByText('Hipoteca levantada.').waitFor();
  await ip.page.getByRole('button', { name: 'Cerrar' }).click();

  step('mapa, tratos y cuentas');
  for (const p of phones) await tab(p, 'Mapa');
  await all(phones, '19-mapa');
  await mi.page.getByRole('button', { name: /^Gran Vía/ }).click();
  await shot(mi, '20-casilla');
  const swipe = async (dx: number, name: string) => {
    await mi.page.waitForTimeout(300);
    await mi.page.mouse.move(160, 300);
    await mi.page.mouse.down();
    await mi.page.mouse.move(160 + dx / 2, 304, { steps: 4 });
    await mi.page.mouse.move(160 + dx, 306, { steps: 4 });
    await mi.page.mouse.up();
    await mi.page.getByRole('dialog', { name }).waitFor();
  };
  await swipe(-110, 'Salida');
  await swipe(110, 'Gran Vía');
  await swipe(110, 'Ronda de Pintxos');
  await mi.page.getByRole('button', { name: 'Cerrar' }).click();
  await mi.page.getByRole('button', { name: /^Aparcamiento/ }).click();
  await shot(mi, '20-aparcamiento');
  await mi.page.getByRole('button', { name: 'Cerrar' }).click();
  for (const p of phones) await tab(p, 'Tratos');
  await all([ip, mi], '21-tratos');
  await ip.page.locator('.partners').getByRole('button', { name: /Beñat/ }).click();
  await shot(ip, '22-trato-vacio');
  await ip.page.getByLabel('Dinero: Tú das').fill('150');
  await ip.page.getByRole('button', { name: 'Estación de Abando' }).click();
  await ip.page.getByRole('button', { name: /Funicular de Artxanda/ }).click();
  await shot(ip, '23-trato');
  await ip.page.getByRole('button', { name: 'Enviar oferta' }).click();
  await an.page.getByRole('heading', { name: 'Ane te propone' }).waitFor();
  await all([ip, an], '24-oferta');
  await tab(an, 'Jugar');
  await shot(an, '25-aviso-oferta');
  await an.page.getByRole('button', { name: /Te han propuesto un trato/ }).click();
  await an.page.getByRole('button', { name: 'Proponer otra cosa' }).click();
  await shot(an, '26-contraoferta');
  await an.page.getByRole('button', { name: 'Enviar oferta' }).click();
  await ip.page.getByRole('button', { name: 'Aceptar' }).click();
  await ip.page.getByText('¡Trato hecho!').waitFor();
  await tab(ip, 'Cuentas');
  await shot(ip, '27-cuentas');
  await tab(ap, 'Cuentas');
  await ap.page.getByRole('button', { name: 'De todos' }).click();
  await shot(ap, '28-cuentas-todos');

  step('menú y pausa');
  await mi.page.getByRole('button', { name: 'Menú', exact: true }).click();
  await shot(mi, '29-menu');
  await mi.page.getByRole('button', { name: 'Clasificación' }).click();
  await shot(mi, '30-clasificacion');
  await mi.page.getByRole('button', { name: 'Volver al menú' }).click();
  await mi.page.getByRole('button', { name: 'Reglas rápidas' }).click();
  await shot(mi, '31-reglas');
  await mi.page.getByRole('button', { name: 'Volver al menú' }).click();
  await mi.page.getByRole('button', { name: 'Pausar para todos' }).click();
  await ip.page.getByRole('heading', { name: 'Partida en pausa' }).waitFor();
  await all([ip, ap], '32-pausa');
  await ip.page.getByRole('button', { name: 'Continuar' }).click();

  await Promise.all(phones.map((p) => p.context.close()));
  await server.close();
}

/** Recarga, PIN, calabozo, deuda, bancarrota, abandonos, final y expulsión. */
async function endings() {
  const { server, host, code, id, queue, edit, start, bots, url } = await table(PORT + 1);
  const [ip, an, mi, ap] = await Promise.all([
    DEVICES.iphone(),
    DEVICES.android(),
    DEVICES.mini(),
    DEVICES.apaisado(),
  ]);
  // El orden de llegada decide el asiento.
  for (const [i, p] of [ip, an, mi, ap].entries()) await sit(p, url, code, i);
  const extra = await bots([
    ['Edurne', 'ballena'],
    ['Fran', 'cohete'],
  ]);
  await start();
  edit((g) => {
    deal(g);
    for (const p of g.players.slice(1, 3)) p.position = 7;
  });
  for (const p of [ip, an, mi]) {
    await p.page.getByRole('button', { name: 'Lanzar los dados' }).waitFor({ timeout: 15000 });
    queue.length = 0;
    queue.push(1, 2);
    await press(p, 'Lanzar los dados');
    await p.page.getByRole('button', { name: 'Terminar turno' }).waitFor({ timeout: 15000 });
    if (p !== mi) await press(p, 'Terminar turno');
  }

  step('recarga y PIN');
  const before = await mi.page.locator('.bar .money').textContent();
  await mi.page.reload();
  await mi.page.getByRole('navigation').waitFor();
  if ((await mi.page.locator('.bar .money').textContent()) !== before)
    problems.push('el saldo cambia al recargar');
  const other = await phone(chrome, pixel, 'otro');
  await other.page.goto(`${url}/${code}`);
  await other.page.getByRole('heading', { name: 'La partida ya ha empezado' }).waitFor();
  await shot(other, '33-recuperar');
  await other.page.getByRole('button', { name: /Diego/ }).click();
  await other.page.getByLabel(/Está en tu otro móvil/).fill('12');
  await shot(other, '34-pin');
  await other.page.getByLabel(/Está en tu otro móvil/).fill(host.last!.pins![host.room.seats[3]!.id]!);
  await other.page.getByRole('button', { name: 'Recuperar mi sitio' }).click();
  await other.page.getByRole('navigation').waitFor();
  await other.context.close();

  step('calabozo');
  edit((g) => Object.assign(g.players[3]!, { position: 10, inJail: true, jailTurns: 0 }));
  await mi.page.getByRole('button', { name: 'Terminar turno' }).click();
  await ap.page.getByRole('heading', { name: 'Estás en el Calabozo' }).waitFor();
  await shot(ap, '35-calabozo');
  queue.push(1, 2);
  await ap.page.getByRole('button', { name: 'Probar con dobles' }).click();
  await ap.page.getByRole('button', { name: 'Terminar turno' }).click();
  for (const c of extra) {
    const mine = () => c.game.phase.actor === c.me!.playerId;
    await until(mine);
    queue.push(5, 5, 5, 5);
    edit((g) =>
      Object.assign(g.players.find((p) => p.id === c.me!.playerId)!, { position: 30, inJail: false }),
    );
    while (mine() && c.game.phase.name !== 'manage') {
      await c.act({ type: c.game.phase.name === 'roll' ? 'roll' : 'decline' });
      queue.length = 0;
      queue.push(6, 4);
      for (const x of [...extra]) if (c.game.auction) await x.act({ type: 'pass' }).catch(() => undefined);
      if (c.game.auction) await server.rooms.get(id).skip();
    }
    if (mine()) await c.act({ type: 'endTurn' });
  }

  step('deuda');
  edit((g) => {
    Object.assign(g.players[0]!, { position: 1, cash: 40 });
    g.pot = 320;
  });
  queue.length = 0;
  queue.push(1, 2);
  await ip.page.getByRole('button', { name: 'Lanzar los dados' }).click({ timeout: 15000 });
  await ip.page.getByRole('heading', { name: 'No te llega el dinero' }).waitFor();
  await Promise.all([shot(ip, '36-deuda'), shot(an, '36-espera')]);
  await ip.page.getByRole('button', { name: 'Reunir automáticamente' }).click();
  await ip.page.getByRole('button', { name: 'Terminar turno' }).click();

  step('bancarrota');
  edit((g) => {
    for (const t of [37, 39]) {
      g.deeds[t]!.level = 4;
      g.bank.houses -= 4;
    }
    for (const t of [16, 18, 19, 25]) Object.assign(g.deeds[t]!, { owner: null, mortgaged: false });
    Object.assign(g.players[1]!, { position: 34, cash: 60 });
  });
  queue.push(1, 2);
  await an.page.getByRole('button', { name: 'Lanzar los dados' }).click();
  await an.page.getByRole('button', { name: 'Declararme en bancarrota' }).click();
  await shot(an, '37-bancarrota');
  await an.page.getByRole('button', { name: 'Sí, estoy en bancarrota' }).click();
  await an.page.getByRole('heading', { name: 'Has quedado fuera' }).waitFor();
  await shot(an, '38-fuera');

  step('abandonos y final');
  for (const c of extra) await c.act({ type: 'resign' });
  await ap.page.getByRole('button', { name: 'Menú', exact: true }).click();
  await ap.page.getByRole('button', { name: 'Abandonar la partida' }).click();
  await shot(ap, '39-abandonar');
  await ap.page.getByRole('button', { name: 'Sí, abandonar' }).click();
  for (let i = 0; i < 40 && server.rooms.get(id).data.game!.auction; i++) server.rooms.get(id).skip();
  await mi.page.getByRole('button', { name: 'Menú', exact: true }).click();
  await mi.page.getByRole('button', { name: 'Abandonar la partida' }).click();
  await mi.page.getByRole('button', { name: 'Sí, abandonar' }).click();
  await ip.page.getByRole('heading', { name: '¡Has ganado!' }).waitFor({ timeout: 15000 });
  await all([ip, mi, ap], '40-final');

  step('expulsión');
  await host.ask('host:delete', { gameId: id });
  await ip.page.getByText('Ya no estás en esa partida').waitFor();
  await shot(ip, '41-expulsado');
  await Promise.all([ip, an, mi, ap].map((p) => p.context.close()));
  await server.close();
}

/** El servidor se apaga a media partida y vuelve: el mando avisa y recupera su sitio solo. */
async function outage() {
  const dataDir = mkdtempSync(join(tmpdir(), 'fp-movil-datos-'));
  const { options, server, code, start, bots, url } = await table(PORT + 2, dataDir);
  const ip = await DEVICES.iphone();
  await sit(ip, url, code, 0);
  await bots([['Fran', 'cohete']]);
  await start();
  await ip.page.getByRole('button', { name: 'Lanzar los dados' }).waitFor({ timeout: 15000 });
  step('corte del servidor');
  ip.offline = true;
  await server.close();
  await ip.page.getByText('Reconectando…').waitFor();
  await shot(ip, '42-reconectando');
  await ip.page.getByText('Comprueba que usas la misma wifi').waitFor({ timeout: 12000 });
  await shot(ip, '43-sin-conexion');
  const again = await startServer(options);
  await ip.page.getByText('Reconectando…').waitFor({ state: 'detached', timeout: 15000 });
  ip.offline = false;
  await ip.page.getByRole('navigation').waitFor();
  await shot(ip, '44-de-vuelta');
  step('reconectado');
  await ip.context.close();
  await again.close();
  rmSync(dataDir, { recursive: true, force: true });
}

const results = await Promise.allSettled([main(), endings(), outage()]);
for (const [i, r] of results.entries())
  if (r.status === 'rejected')
    problems.push(
      `[guion ${['partida', 'finales', 'corte'][i]}] ${String(r.reason?.stack ?? r.reason).slice(0, 900)}`,
    );
if (results.some((r) => r.status === 'rejected'))
  for (const [i, c] of [...safari.contexts(), ...chrome.contexts()].entries())
    for (const p of c.pages())
      await p
        .screenshot({ path: join(out, `fallo-${i}-${p.viewportSize()?.width}.png`) })
        .catch(() => undefined);
await Promise.all([safari.close(), chrome.close()]);
console.log(
  problems.length
    ? `\n${problems.length} problemas:\n${[...new Set(problems)].join('\n')}`
    : '\nSin problemas',
);
console.log(`Capturas en ${out}`);
process.exit(problems.length ? 1 : 0);
