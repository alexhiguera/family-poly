import { expect, test } from './mesa.ts';

test('un móvil contra tres bots', async ({ table }) => {
  await table.settings({ view: '2d', christmas: 'no', muted: true });
  await table.create();
  await table.join(1);
  await table.bots(3);
  // Uno de más se puede quitar.
  await table.tv
    .getByRole('button', { name: /^Quitar a Bot/ })
    .last()
    .click();
  await expect(table.tv.getByText('Juega el ordenador')).toHaveCount(2);
  await table.begin(3);
  await table.play(async () => (await table.round()) >= 4);
  await table.sameCash();
});

test('la tele sola, con cuatro bots', async ({ table }) => {
  await table.settings({ view: '2d', christmas: 'no', muted: true });
  await table.create();
  await table.bots(4);
  await table.begin(4);
  await table.play(async () => (await table.round()) >= 3);
  await expect(table.tv.getByText('Partida en pausa')).toHaveCount(0);
});
