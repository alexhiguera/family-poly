import { describe, expect, it } from 'vitest';
import { LONG_GAME, quickGame } from '../src/index.ts';
import { play } from './simulate.ts';

describe('partidas completas simuladas', () => {
  it.each([2, 4, 6])('modo rápido con %i jugadores acaba por tiempo o eliminación', (n) => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = play(seed, n, quickGame(([30, 45, 60] as const)[seed % 3]!));
      expect(s.result).not.toBeNull();
      const [first, second] = s.result!.ranking;
      expect(first!.worth).toBeGreaterThanOrEqual(second!.worth);
    }
  });

  it('la misma semilla produce la misma partida', () => {
    expect(play(42, 4, LONG_GAME)).toEqual(play(42, 4, LONG_GAME));
  });
});
