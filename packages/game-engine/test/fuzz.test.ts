import { describe, expect, it } from 'vitest';
import {
  applyAction,
  createGame,
  LONG_GAME,
  minBid,
  type PlayerAction,
  RuleError,
  seededRng,
} from '../src/index.ts';

describe('robustez', () => {
  it('acciones aleatorias o maliciosas nunca corrompen el estado', () => {
    const rnd = seededRng(99);
    const rng = seededRng(100);
    const side = () => ({
      cash: rnd.int(3) * 50,
      tiles: rnd.int(2) ? [rnd.int(40)] : [],
      jailCards: rnd.int(8) === 0 ? 1 : 0,
    });
    for (let g = 0; g < 12; g++) {
      let s = createGame({
        id: 'fuzz',
        seats: [0, 1, 2, 3].map((i) => ({ id: `p${i}`, name: `J${i}`, token: `t${i}`, color: '' })),
        config: { ...LONG_GAME, initialProperties: 4, initialCash: 600 },
        rng,
      }).state;
      let accepted = 0;
      for (let i = 0; i < 2500 && !s.result; i++) {
        const tile = rnd.int(42) - 1;
        const id = s.trades[0]?.id ?? rnd.int(20);
        const options: PlayerAction[] = [
          { type: 'roll' },
          { type: 'roll' },
          { type: 'endTurn' },
          { type: 'endTurn' },
          { type: 'buy' },
          { type: 'decline' },
          { type: 'pass' },
          { type: 'bid', amount: minBid(s) + rnd.int(60) - 5 },
          { type: 'payJail' },
          { type: 'useJailCard' },
          { type: 'build', tile },
          { type: 'sellBuilding', tile },
          { type: 'sellGroup', tile },
          { type: 'mortgage', tile },
          { type: 'unmortgage', tile },
          { type: 'autoLiquidate' },
          { type: 'bankrupt' },
          { type: 'acceptTrade', id },
          { type: 'rejectTrade', id },
          { type: 'proposeTrade', to: `p${rnd.int(4)}`, give: side(), want: side() },
        ];
        try {
          s = applyAction(s, `p${rnd.int(4)}`, options[rnd.int(options.length)]!, rng).state;
          accepted++;
        } catch (e) {
          if (!(e instanceof RuleError)) throw e;
        }
      }
      expect(accepted).toBeGreaterThan(100);
    }
  });
});
