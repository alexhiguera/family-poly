import { readFileSync } from 'node:fs';
import { expect, test } from './mesa.ts';

test.beforeEach(({ table }) => table.settings({ view: '2d', christmas: 'no', muted: true }));

test('un móvil recarga, pierde la red y vuelve a su sitio', async ({ table }) => {
  await table.create();
  await table.join(2);
  await table.begin();
  await table.play(async () => (await table.round()) >= 2);
  const { page, context } = table.phones[1]!;
  await page.reload();
  await table.sameCash();
  table.cut = true;
  await context.setOffline(true);
  // Cortar la red no cierra un WebSocket ya abierto; al recargar sí se queda fuera.
  await page.goto('about:blank');
  await expect(table.tv.locator('.player', { hasText: 'Beñat' }).getByText('sin conexión')).toBeVisible();
  await context.setOffline(false);
  await page.goto(`${table.server.url}/m`);
  const back = page.getByRole('button', { name: /Beñat/ });
  if (await back.isVisible({ timeout: 2500 }).catch(() => false)) await back.click();
  await expect(table.tv.getByText('sin conexión')).toHaveCount(0);
  table.cut = false;
  await table.sameCash();
});

test('otro móvil recupera el sitio con el PIN que enseña la tele', async ({ table }) => {
  await table.create();
  await table.join(2);
  await table.begin();
  await table.phones[0]!.context.close();
  await table.tv.getByRole('button', { name: 'Conectar móviles' }).click();
  const pin = (await table.tv.locator('.phones li', { hasText: 'Ane' }).locator('code').textContent())!;
  expect(pin).toMatch(/^\d{4}$/);
  await table.tv.getByRole('button', { name: 'Cerrar' }).click();
  const spare = await table.phone('Ane', 'iPhone 14');
  await spare.page.goto(`${table.server.url}/m/${table.code}`);
  await spare.page.getByRole('button', { name: /Ane/ }).click();
  await spare.page.getByLabel(/PIN|otro móvil/).fill(pin);
  await spare.page.getByRole('button', { name: 'Recuperar mi sitio' }).click();
  table.phones[0] = spare;
  await table.play(async () => (await table.round()) >= 2);
  await table.sameCash();
});

test('corte de luz del servidor: todo vuelve a donde estaba', async ({ table }) => {
  await table.create();
  await table.join(3);
  await table.begin();
  await table.play(async () => (await table.round()) >= 2);
  await table.sameCash();
  const before = await table.cash();
  table.cut = true;
  await table.server.kill();
  await expect(table.tv.getByText('Reconectando con el servidor')).toBeVisible();
  await table.server.start();
  await expect(table.tv.getByRole('heading', { name: 'Partida en pausa' })).toBeVisible();
  await expect(table.tv.getByText('3 de 3 móviles conectados')).toBeVisible({ timeout: 20_000 });
  table.cut = false;
  expect(await table.cash()).toEqual(before);
  await table.tv.locator('.pause-veil').getByRole('button', { name: 'Continuar' }).click();
  const round = await table.round();
  await table.play(async () => (await table.round()) > round);
  await table.sameCash();
});

test('guardar y salir, continuar, exportar, importar y borrar', async ({ table }) => {
  const { tv } = table;
  await table.create();
  await table.join(2);
  await table.begin();
  await table.play(async () => (await table.round()) >= 2);
  await table.sameCash();
  const before = await table.cash();
  await tv.getByRole('button', { name: 'Menú principal' }).click();
  await tv.getByRole('button', { name: 'Guardar y salir' }).click();
  await expect(table.phones[0]!.page.getByRole('heading', { name: 'Partida en pausa' })).toBeVisible();

  await tv.getByRole('button', { name: /Continuar partida/ }).click();
  await expect(tv.locator('.saves li')).toHaveCount(1);
  const [file] = await Promise.all([
    tv.waitForEvent('download'),
    tv.getByRole('button', { name: 'Exportar copia' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^family-poly-[A-Z]{4}-.*\.json$/);
  const path = await file.path();
  expect(readFileSync(path, 'utf8')).toContain('"players"');
  await tv.locator('input[type=file]').setInputFiles({
    name: 'copia.json',
    mimeType: 'application/json',
    buffer: readFileSync(path),
  });
  await expect(tv.locator('.saves li')).toHaveCount(2);
  await tv.getByRole('button', { name: 'Borrar partida' }).first().click();
  await tv.getByRole('button', { name: 'Borrar', exact: true }).click();
  await expect(tv.locator('.saves li')).toHaveCount(1);
  await tv.getByRole('button', { name: 'Continuar', exact: true }).click();
  await expect(tv.getByRole('heading', { name: 'Partida en pausa' })).toBeVisible();
  expect(await table.cash()).toEqual(before);
});

test('la pausa detiene la partida y otra pantalla puede mirar', async ({ table }) => {
  const { tv } = table;
  await table.create();
  await table.join(2);
  await table.begin();
  await tv.getByRole('button', { name: 'Pausa' }).click();
  await expect(table.phones[0]!.page.getByRole('heading', { name: 'Partida en pausa' })).toBeVisible();
  const second = await tv.context().newPage();
  table.watch(second, 'segunda pantalla');
  await second.goto(`${table.server.url}/pantalla/${table.code}`);
  await expect(second.locator('.player')).toHaveCount(2);
  await expect(second.getByRole('button', { name: 'Continuar' })).toHaveCount(0);
  await table.phones[0]!.page.getByRole('button', { name: 'Continuar' }).click();
  await expect(tv.locator('.pause-veil')).toHaveCount(0);
});
