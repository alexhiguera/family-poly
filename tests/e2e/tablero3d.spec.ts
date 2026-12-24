import { expect, test } from './mesa.ts';

test('cambiar entre 3D y 2D a mitad de partida no pierde nada', async ({ table }) => {
  // Aquí el 3D se dibuja por software: se prueba que funciona, no su velocidad.
  await table.settings({ view: '3d', quality: 'bajo', autoQuality: false, christmas: 'si', muted: true });
  await table.tv.setViewportSize({ width: 960, height: 540 });
  const { tv } = table;
  await table.create();
  await table.join(2);
  await table.begin();
  await expect(tv.locator('canvas')).toBeVisible();
  await expect(tv.locator('.loading')).toHaveCount(0, { timeout: 60_000 });
  await table.play(async () => (await table.round()) >= 2);
  await table.sameCash();
  const before = await table.cash();
  await tv.getByRole('button', { name: 'Ver en 2D' }).click();
  await expect(tv.locator('.b2-token')).toHaveCount(2);
  expect(await table.cash()).toEqual(before);
  await tv.getByRole('button', { name: 'Ver en 3D' }).click();
  await expect(tv.locator('.loading')).toHaveCount(0, { timeout: 60_000 });
  expect(await table.cash()).toEqual(before);
});
