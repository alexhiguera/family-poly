import type { GameEvent } from '@fp/game-engine';

/** Duración de cada animación. Televisor y móviles usan la misma tabla para ir acompasados. */
export const DICE_MS = 2600;
export const CARD_MS = 4200;

export const moveDuration = (steps: number): number => {
  const n = Math.abs(steps);
  return 350 + n * Math.max(95, 270 - n * 7);
};

export function eventDuration(e: GameEvent): number {
  switch (e.type) {
    case 'gameStarted':
      return 4200;
    case 'dealt':
      return 700;
    case 'turnStarted':
      return 1100;
    case 'diceRolled':
      return DICE_MS;
    case 'moved':
      return moveDuration(e.steps);
    case 'landed':
      return 350;
    case 'money':
      return e.reason === 'inicio' ? 0 : 750;
    case 'bought':
      return 1900;
    case 'cardDrawn':
      return CARD_MS;
    case 'jailed':
      return 2400;
    case 'freed':
      return 1200;
    case 'jailStay':
      return 900;
    case 'built':
      return 1300;
    case 'buildingSold':
      return 500;
    case 'mortgaged':
    case 'unmortgaged':
      return 700;
    case 'auctionStarted':
      return 1500;
    case 'auctionEnded':
      return 2000;
    case 'tradeClosed':
      return e.how === 'aceptado' ? 1800 : 0;
    case 'potCollected':
      return 2200;
    case 'debt':
      return 900;
    case 'bankrupt':
      return 2800;
    case 'timeUp':
      return 2200;
    case 'gameOver':
      return 1500;
    case 'declined':
    case 'bid':
    case 'auctionPassed':
    case 'tradeProposed':
      return 0;
  }
}

export const ANIMATION_SPEEDS = [1, 1.5, 2.5] as const;
export type AnimationSpeed = (typeof ANIMATION_SPEEDS)[number];

export const eventsDuration = (events: readonly GameEvent[], speed: number): number =>
  events.reduce((sum, e) => sum + eventDuration(e), 0) / speed;
