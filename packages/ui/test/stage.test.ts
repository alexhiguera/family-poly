import { LONG_GAME, type PublicState, publicState, quickGame } from '@fp/game-engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { play } from '../../game-engine/test/simulate.ts';
import { applyVisual } from '../src/visual.ts';

/** Lo que se ve en el tablero y en los paneles. */
const seen = (g: PublicState) => ({
  pot: g.pot,
  players: g.players.map(({ id, cash, position, inJail, bankrupt }) => ({
    id,
    cash,
    position,
    inJail,
    bankrupt,
  })),
  deeds: Object.entries(g.deeds).map(([n, d]) => [n, d.owner, d.level, d.mortgaged]),
  trades: g.trades.map((t) => t.id).sort(),
});

describe('lo que se anima coincide con lo que ha pasado', () => {
  it.each([
    [2, LONG_GAME],
    [4, { ...LONG_GAME, rules: { ...LONG_GAME.rules, bote: true, dobleSalida: true } }],
    [6, quickGame(30)],
  ])('partidas de %i: los eventos, uno a uno, llevan al mismo estado que el motor', (n, config) => {
    let steps = 0;
    for (let seed = 1; seed <= 6; seed++)
      play(seed * 31 + n, n, config, (before, after, events) => {
        if (!before) return;
        const shown = events.reduce(applyVisual, publicState(before));
        // Una oferta nueva solo se conoce con el estado del servidor.
        const target = publicState(after);
        const known = new Set(before.trades.map((t) => t.id));
        target.trades = target.trades.filter((t) => known.has(t.id));
        expect(seen(shown), JSON.stringify(events)).toEqual(seen(target));
        steps++;
      });
    expect(steps).toBeGreaterThan(500);
  });
});

describe('director de escena', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', { hidden: false });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('reproduce en orden y acaba en el estado del servidor; con la pestaña oculta salta al final', async () => {
    const { stage, useStage } = await import('../src/stage.ts');
    const steps: [PublicState, Parameters<typeof stage.push>[1]][] = [];
    play(7, 3, quickGame(30), (_b, after, events) => steps.push([publicState(after), events]));
    const heard: string[] = [];
    const off = stage.onEvent((e) => heard.push(e.type));
    const some = steps.slice(0, 6);
    for (const [game, events] of some) {
      stage.push(game, events, 2.5);
      vi.runAllTimers();
      expect(useStage.getState()).toMatchObject({ busy: false, current: null });
      expect(useStage.getState().game).toEqual(game);
    }
    expect(heard).toEqual(some.flatMap(([, events]) => events.map((e) => e.type)));
    // Varias tandas seguidas, sin esperar a que termine la animación anterior.
    for (const [game, events] of steps.slice(6, 9)) stage.push(game, events, 1);
    vi.runAllTimers();
    expect(useStage.getState().game).toEqual(steps[8]![0]);
    vi.stubGlobal('document', { hidden: true });
    stage.push(steps[9]![0], steps[9]![1], 1);
    expect(useStage.getState()).toMatchObject({ busy: false, current: null, game: steps[9]![0] });
    off();
    stage.reset();
    expect(useStage.getState().game).toBeNull();
  });
});
