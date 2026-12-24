import { describe, expect, it } from 'vitest';
import { activePlayers, LONG_GAME } from '../src/index.ts';
import { play } from './simulate.ts';

describe('partidas completas simuladas', () => {
  it.each([2, 3, 4, 5, 6])('modo largo con %i jugadores hasta la victoria', (n) => {
    let finished = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = play(seed * 100 + n, n, {
        ...LONG_GAME,
        rules: { ...LONG_GAME.rules, bote: seed % 2 === 0 },
      });
      if (!s.result) continue;
      finished++;
      expect(s.result.reason).toBe('ultimo');
      expect(activePlayers(s)).toHaveLength(1);
      expect(s.result.ranking.map((r) => r.place)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    }
    expect(finished).toBeGreaterThanOrEqual(11);
  });
});
