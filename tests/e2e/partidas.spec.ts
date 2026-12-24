import { expect, test } from './mesa.ts';

for (const n of [2, 3, 4, 5, 6])
  test(`partida con ${n} móviles`, async ({ table }) => {
    await table.settings({ view: '2d', christmas: 'no', muted: true });
    await table.create();
    await table.join(n);
    await table.begin();
    await table.play(async () => (await table.round()) >= 3);
    await table.sameCash();
  });

test('partida rápida hasta la victoria', async ({ table }) => {
  await table.settings({ view: '2d', christmas: 'no', muted: true });
  await table.create(async (tv) => {
    await tv.getByRole('radio', { name: '1.000' }).click();
    await tv.getByRole('radio', { name: '4', exact: true }).click();
    await tv.getByRole('radio', { name: 'Caiga el primero' }).click();
  });
  await table.join(2);
  await table.begin();
  // Quien tiene el turno abandona: con dos jugadores, gana el otro.
  const loser = table.phones[0]!;
  await loser.page
    .getByRole('button', { name: /Menú|Opciones|Más/ })
    .first()
    .click();
  await loser.page
    .getByRole('button', { name: /Abandonar/ })
    .first()
    .click();
  await loser.page
    .getByRole('button', { name: /Abandonar|Sí/ })
    .last()
    .click();
  await expect(table.tv.getByRole('heading', { name: '¡Gana Beñat!' })).toBeVisible({ timeout: 20_000 });
  await expect(table.phones[1]!.page.getByRole('heading', { name: '¡Has ganado!' })).toBeVisible();
  await expect(table.tv.locator('.final li')).toHaveCount(2);
});
