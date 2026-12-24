import {
  activePlayers,
  applyAction,
  applySystem,
  canDeclareBankruptcy,
  createGame,
  type GameConfig,
  type GameEvent,
  type GameState,
  minBid,
  ownableAt,
  type PlayerAction,
  playerOf,
  seededRng,
  siblings,
  tilesOf,
  whyNotBuild,
  whyNotTrade,
  whyNotUnmortgage,
} from '../src/index.ts';

/** Política sencilla para pruebas: compra, construye, puja, negocia e hipoteca con algo de azar. */
function decide(s: GameState, rnd: ReturnType<typeof seededRng>): [string, PlayerAction] {
  if (s.phase.name === 'auction') {
    const a = s.auction!;
    const p = activePlayers(s).find((x) => x.id !== a.highBidder && !a.passed.includes(x.id))!;
    const limit = Math.min(p.cash, ownableAt(a.tile).price * (0.5 + rnd.int(8) / 10));
    const bid = minBid(s) + rnd.int(25);
    return [p.id, bid <= limit ? { type: 'bid', amount: bid } : { type: 'pass' }];
  }
  const id = s.phase.actor!;
  const p = playerOf(s, id);
  const incoming = s.trades[0];
  if (incoming) {
    const ok = whyNotTrade(s, incoming.from, incoming.to, incoming.give, incoming.want, 'both') === null;
    return [incoming.to, { type: ok && rnd.int(3) > 0 ? 'acceptTrade' : 'rejectTrade', id: incoming.id }];
  }
  switch (s.phase.name) {
    case 'roll':
      if (p.inJail && p.jailCards.length > 0) return [id, { type: 'useJailCard' }];
      if (p.inJail && p.cash > 300 && rnd.int(2) === 0) return [id, { type: 'payJail' }];
      return [id, { type: 'roll' }];
    case 'buy':
      return [id, { type: p.cash >= ownableAt(s.turn.pendingBuy!).price + rnd.int(80) ? 'buy' : 'decline' }];
    case 'debt':
      return [id, { type: canDeclareBankruptcy(s, id) ? 'bankrupt' : 'autoLiquidate' }];
    default: {
      const mine = tilesOf(s, id);
      const site = mine.find((t) => whyNotBuild(s, id, t) === null);
      if (site !== undefined && p.cash > 150) return [id, { type: 'build', tile: site }];
      const lift = mine.find((t) => whyNotUnmortgage(s, id, t) === null);
      if (lift !== undefined && p.cash > 600) return [id, { type: 'unmortgage', tile: lift }];
      if (rnd.int(4) === 0) {
        for (const t of mine) {
          const target = siblings(t).find((x) => s.deeds[x]!.owner && s.deeds[x]!.owner !== id);
          if (target === undefined) continue;
          const to = s.deeds[target]!.owner!;
          const give = {
            cash: Math.min(p.cash, ownableAt(target).price + rnd.int(150)),
            tiles: [],
            jailCards: 0,
          };
          const want = { cash: 0, tiles: [target], jailCards: 0 };
          if (whyNotTrade(s, id, to, give, want, 'from') === null)
            return [id, { type: 'proposeTrade', to, give, want }];
        }
      }
      return [id, { type: 'endTurn' }];
    }
  }
}

export function play(
  seed: number,
  players: number,
  config: GameConfig,
  onStep?: (before: GameState | null, after: GameState, events: GameEvent[]) => void,
  maxActions = 30_000,
): GameState {
  const rng = seededRng(seed);
  const rnd = seededRng(seed ^ 0x5eed);
  const created = createGame({
    id: `sim-${seed}`,
    seats: Array.from({ length: players }, (_, i) => ({
      id: `p${i}`,
      name: `J${i}`,
      token: `t${i}`,
      color: '',
    })),
    config,
    rng,
  });
  let { state } = created;
  onStep?.(null, state, created.events);
  for (let i = 0; i < maxActions && !state.result; i++) {
    const before = state;
    let result: ReturnType<typeof applyAction>;
    if (config.timeLimitMin && i === 400) result = applySystem(state, { type: 'timeUp' }, rng);
    else result = applyAction(state, ...decide(state, rnd), rng);
    state = result.state;
    onStep?.(before, state, result.events);
  }
  return state;
}
