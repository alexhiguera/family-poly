import { type ChildProcess, fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type Browser,
  type BrowserContext,
  test as base,
  devices,
  expect,
  type Page,
} from '@playwright/test';

/** El servidor compilado, en un proceso aparte que se puede matar y volver a levantar. */
export class Server {
  private child: ChildProcess | null = null;
  readonly data = mkdtempSync(join(tmpdir(), 'fp-e2e-'));
  constructor(readonly port: number) {}
  get url() {
    return `http://127.0.0.1:${this.port}`;
  }
  async start() {
    const child = fork('test-results/dist/server.mjs', {
      env: { ...process.env, PORT: String(this.port), FAMILY_POLY_DATA: this.data },
      stdio: 'ignore',
    });
    this.child = child;
    await new Promise<void>((resolve, reject) => {
      child.once('message', (m) => {
        if ((m as { port: number }).port === this.port) resolve();
        else reject(new Error(`Puerto ${this.port} ocupado`));
      });
      child.once('exit', (code) => reject(new Error(`El servidor terminó con ${code}`)));
    });
  }
  /** Corte de luz: sin avisar ni cerrar nada. */
  async kill() {
    const child = this.child;
    if (!child || child.exitCode !== null) return;
    const gone = new Promise((r) => child.once('exit', r));
    child.kill('SIGKILL');
    await gone;
  }
  async dispose() {
    await this.kill();
    rmSync(this.data, { recursive: true, force: true });
  }
}

export interface Phone {
  name: string;
  page: Page;
  context: BrowserContext;
}
const NAMES = ['Ane', 'Beñat', 'Carla', 'Diego', 'Edurne', 'Fran'];
const TOKENS = ['Zorro', 'Pulpo', 'Faro', 'Búho', 'Cohete', 'Ballena'];
const PHONES = ['Pixel 7', 'iPhone 14', 'Galaxy S9+', 'iPhone SE', 'Pixel 5', 'iPhone 14 Pro Max'];

function noWebGl() {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    kind: string,
    ...rest: never[]
  ) {
    return kind.startsWith('webgl')
      ? null
      : (original as (...a: unknown[]) => unknown).call(this, kind, ...rest);
  } as typeof original;
}

export class Table {
  readonly problems: string[] = [];
  /** Durante un corte provocado el navegador anota conexiones rechazadas. */
  cut = false;
  /** Sin WebGL, ni en la tele ni en los móviles. */
  flat = false;
  code = '';
  phones: Phone[] = [];
  constructor(
    readonly browser: Browser,
    readonly server: Server,
    readonly tv: Page,
  ) {
    this.watch(tv, 'tele');
  }

  watch(page: Page, who: string) {
    page.setDefaultTimeout(15_000);
    page.on('pageerror', (e) => this.problems.push(`${who}: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      if (this.cut && /WebSocket|ERR_|Failed to load/.test(m.text())) return;
      this.problems.push(`${who}: ${m.text()}`);
    });
    // El juego no puede pedir nada fuera de la red local.
    page.on('request', (r) => {
      const { protocol, host } = new URL(r.url());
      if (/^(http|ws)/.test(protocol) && host !== `127.0.0.1:${this.server.port}`)
        this.problems.push(`${who} pide algo externo: ${r.url()}`);
    });
  }

  async settings(values: { view: '2d' | '3d'; [k: string]: unknown }) {
    // Sin GPU, el fondo 3D del menú frena toda la batería: solo se dibuja en la prueba del 3D.
    if (values.view === '2d') {
      this.flat = true;
      await this.tv.addInitScript(noWebGl);
    }
    await this.tv.addInitScript((v) => {
      if (!localStorage.getItem('fp:ajustes')) localStorage.setItem('fp:ajustes', JSON.stringify(v));
    }, values);
  }

  async create(choose?: (tv: Page) => Promise<void>) {
    const { tv } = this;
    await tv.goto(this.server.url);
    await tv.getByRole('button', { name: 'Nueva partida' }).click();
    await choose?.(tv);
    await tv.getByRole('button', { name: 'Crear la sala' }).click();
    this.code = (await tv.locator('.join-code b').textContent())!;
  }

  async phone(name: string, device: string): Promise<Phone> {
    const { defaultBrowserType: _, ...options } = devices[device]!;
    const context = await this.browser.newContext({ ...options, locale: 'es-ES' });
    const page = await context.newPage();
    if (this.flat) await page.addInitScript(noWebGl);
    this.watch(page, name);
    return { name, page, context };
  }

  async join(n: number) {
    this.phones = await Promise.all(NAMES.slice(0, n).map((name, i) => this.phone(name, PHONES[i]!)));
    // Uno detrás de otro, para que el color y el orden de asiento sean siempre los mismos.
    for (const [i, { page, name }] of this.phones.entries()) {
      await page.goto(`${this.server.url}/m/${this.code}`);
      await page.getByPlaceholder('Tu nombre').fill(name);
      await page.getByRole('button', { name: 'Entrar a jugar' }).click();
      await page.getByRole('button', { name: TOKENS[i]! }).click();
      await page.getByRole('button', { name: 'Listo', exact: true }).click();
    }
    await expect(this.tv.locator('.seats .ready')).toHaveCount(n);
  }

  async bots(n: number) {
    for (let i = 1; i <= n; i++) {
      await this.tv.getByRole('button', { name: 'Añadir bot' }).click();
      await expect(this.tv.getByText('Juega el ordenador')).toHaveCount(i);
    }
  }

  async begin(players = this.phones.length) {
    await this.tv.getByRole('button', { name: '¡Empezar!' }).click();
    await expect(this.tv.locator('.player')).toHaveCount(players);
    // Animaciones a la máxima velocidad: ×1 → ×1,5 → ×2,5.
    const speed = this.tv.getByRole('button', { name: /Velocidad/ });
    await speed.click();
    await expect(speed).toHaveText('×1,5');
    await speed.click();
    await expect(speed).toHaveText('×2,5');
  }

  /** Pulsa en los móviles lo que toque en cada momento, como haría una familia. */
  async play(until: () => Promise<boolean>) {
    // Por orden de preferencia.
    const wanted = [
      'Lanzar los dados',
      'Probar con dobles',
      'Comprar por',
      'Retirarme',
      'Reunir automáticamente',
      'Terminar turno',
      'A subasta',
    ];
    let last = '';
    let since = Date.now();
    while (!(await until())) {
      const now = await this.tv.locator('.side').innerText();
      if (now !== last) {
        last = now;
        since = Date.now();
      } else if (Date.now() - since > 25_000) throw new Error('La partida no avanza');
      await Promise.all(
        this.phones.map(async ({ page }) => {
          const label = await page.evaluate((order) => {
            const all = [...document.querySelectorAll('button')].filter((b) => !b.disabled);
            const names = all.map((b) => b.getAttribute('aria-label') ?? b.textContent.trim());
            for (const o of order) {
              const found = names.find((n) => n.startsWith(o));
              if (found) return found;
            }
            return null;
          }, wanted);
          if (label)
            await page
              .getByRole('button', { name: label })
              .first()
              .click({ timeout: 600 })
              .catch(() => undefined);
        }),
      );
      await this.tv.waitForTimeout(40);
    }
  }

  async round(): Promise<number> {
    return Number(/\d+/.exec((await this.tv.locator('.clock').textContent()) ?? '')?.[0] ?? 0);
  }

  /** Saldos que se ven en la tele, por nombre. */
  async cash(): Promise<Record<string, string>> {
    return this.tv
      .locator('.player')
      .evaluateAll((list) =>
        Object.fromEntries(
          list.map((el) => [
            el.querySelector('h2')!.textContent,
            el.querySelector('.money')?.textContent?.replace(/\D/g, '') ?? '0',
          ]),
        ),
      );
  }

  /** Cuando todo se ha posado, cada móvil enseña el mismo saldo que la tele. */
  async sameCash() {
    await expect
      .poll(async () => {
        const tv = await this.cash();
        const wrong: string[] = [];
        for (const { name, page } of this.phones) {
          const text = (await page.locator('.money').first().textContent())?.replace(/\D/g, '') ?? '0';
          if (text !== tv[name]) wrong.push(`${name}: móvil ${text}, tele ${tv[name]}`);
        }
        return wrong.join('; ');
      })
      .toBe('');
  }
}

let next = 0;
export const test = base.extend<{ table: Table }>({
  table: async ({ browser }, use, info) => {
    const server = new Server(4850 + info.parallelIndex * 20 + (next++ % 20));
    await server.start();
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, locale: 'es-ES' });
    const table = new Table(browser, server, await context.newPage());
    await use(table);
    expect(table.problems).toEqual([]);
    await Promise.all([context.close(), ...table.phones.map((p) => p.context.close())]);
    await server.dispose();
  },
});
export { expect };
