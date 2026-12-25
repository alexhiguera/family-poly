import type { DeckId } from './board.ts';

export type CardEffect =
  | { type: 'goto'; tile: number }
  | { type: 'gotoNearest'; kind: 'station' | 'utility' }
  | { type: 'back'; steps: number }
  | { type: 'jail' }
  | { type: 'jailCard' }
  | { type: 'receive'; amount: number }
  | { type: 'pay'; amount: number }
  | { type: 'payEach'; amount: number }
  | { type: 'collectEach'; amount: number }
  | { type: 'repairs'; house: number; hotel: number };

const SUERTE: readonly CardEffect[] = [
  { type: 'goto', tile: 0 },
  { type: 'goto', tile: 39 },
  { type: 'goto', tile: 24 },
  { type: 'goto', tile: 14 },
  { type: 'goto', tile: 5 },
  { type: 'gotoNearest', kind: 'station' },
  { type: 'gotoNearest', kind: 'station' },
  { type: 'gotoNearest', kind: 'utility' },
  { type: 'back', steps: 3 },
  { type: 'jail' },
  { type: 'jailCard' },
  { type: 'receive', amount: 50 },
  { type: 'receive', amount: 150 },
  { type: 'pay', amount: 15 },
  { type: 'repairs', house: 25, hotel: 100 },
  { type: 'payEach', amount: 50 },
];

const CUADRILLA: readonly CardEffect[] = [
  { type: 'goto', tile: 0 },
  { type: 'receive', amount: 200 },
  { type: 'jail' },
  { type: 'jailCard' },
  { type: 'collectEach', amount: 10 },
  { type: 'collectEach', amount: 50 },
  { type: 'receive', amount: 100 },
  { type: 'receive', amount: 10 },
  { type: 'receive', amount: 45 },
  { type: 'receive', amount: 100 },
  { type: 'receive', amount: 20 },
  { type: 'receive', amount: 100 },
  { type: 'pay', amount: 50 },
  { type: 'pay', amount: 50 },
  { type: 'pay', amount: 100 },
  { type: 'repairs', house: 40, hotel: 115 },
];

export const DECKS: Readonly<Record<DeckId, readonly CardEffect[]>> = {
  suerte: SUERTE,
  cuadrilla: CUADRILLA,
};
export const DECK_SIZE = 16;

export function cardAt(deck: DeckId, index: number): CardEffect {
  const card = DECKS[deck][index];
  if (!card) throw new Error(`Carta inexistente: ${deck}/${index}`);
  return card;
}
