import { describe, expect, it } from 'vitest';
import { throwDice } from '../src/Dice.tsx';
import { topFace } from '../src/dicePhysics.ts';
import { landings, tilePose } from '../src/layout.ts';

describe('dados 3D', () => {
  it('siempre muestran el resultado del servidor', () => {
    for (let a = 1; a <= 6; a++)
      for (let b = 1; b <= 6; b++) {
        const { frames } = throwDice(a * 7 + b, [a, b] as never);
        expect(frames.map((f) => topFace(f.at(-1)!.q))).toEqual([a, b]);
      }
  });
  it('se asientan pronto y sin solaparse', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [a, b] = throwDice(seed, [1, 6]).frames;
      expect(a.length).toBeLessThanOrEqual(181);
      const [p, q] = [a.at(-1)!.p, b.at(-1)!.p];
      expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(0.5);
    }
  });
});

describe('recorrido', () => {
  it('las casillas contiguas se tocan', () => {
    for (let i = 0; i < 40; i++) {
      const [a, b] = [tilePose(i), tilePose(i + 1)];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1.7);
    }
  });
  it('hay un aterrizaje por casilla recorrida', () => {
    expect(landings(7)).toHaveLength(7);
    expect(landings(-3)).toHaveLength(3);
  });
});
