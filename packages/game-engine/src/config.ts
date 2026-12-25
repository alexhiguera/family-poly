import type { GameConfig } from './types.ts';

const BASE_RULES: GameConfig['rules'] = {
  bote: false,
  subastas: true,
  dobleSalida: false,
  construccionUniforme: true,
  alquilerEnCalabozo: true,
};

export const LONG_GAME: GameConfig = {
  map: 'bilbao',
  mode: 'largo',
  initialCash: 1500,
  timeLimitMin: null,
  turnSeconds: null,
  auctionSeconds: 15,
  victory: 'ultimo',
  initialProperties: 0,
  jailMaxTurns: 3,
  rules: BASE_RULES,
};

/** Modo rápido: reparto inicial de propiedades, un solo intento en el Calabozo y final por patrimonio. */
export function quickGame(minutes: 30 | 45 | 60): GameConfig {
  return {
    ...LONG_GAME,
    mode: 'rapido',
    timeLimitMin: minutes,
    turnSeconds: minutes === 30 ? 45 : 60,
    auctionSeconds: 10,
    initialProperties: minutes === 30 ? 3 : 2,
    jailMaxTurns: 1,
    rules: { ...BASE_RULES },
  };
}
