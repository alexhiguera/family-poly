/**
 * Jugadores simulados SOLO para pruebas: se conectan por la red como un móvil y juegan solos.
 * Uso: npx tsx tests/lib/jugadores.ts CODIGO [n] [pausa ms] [--sin-iniciar]
 */
import { randomInt } from 'node:crypto';
import {
  canDeclareBankruptcy,
  minBid,
  ownableAt,
  type PlayerAction,
  type PublicState,
  playerOf,
  siblings,
  tilesOf,
  whyNotBuild,
  whyNotTrade,
} from '@fp/game-engine';
import { TestClient } from '../../apps/server/test/client.ts';

const NAMES = ['Ane', 'Beñat', 'Carla', 'Diego', 'Edurne', 'Fran'];
const TOKENS = ['zorro', 'pulpo', 'barco', 'buho', 'cohete', 'ballena'] as const;

export function decide(s: PublicState, me: string): PlayerAction | null {
  const p = playerOf(s, me);
  if (p.bankrupt || s.result) return null;
  const offer = s.trades.find((t) => t.to === me);
  if (offer) return { type: randomInt(3) ? 'acceptTrade' : 'rejectTrade', id: offer.id };
  if (s.phase.name === 'auction') {
    const a = s.auction!;
    if (a.highBidder === me || a.passed.includes(me)) return null;
    const bid = minBid(s) + randomInt(25);
    return bid <= Math.min(p.cash, ownableAt(a.tile).price * 0.9)
      ? { type: 'bid', amount: bid }
      : { type: 'pass' };
  }
  if (s.phase.actor !== me) return null;
  switch (s.phase.name) {
    case 'roll':
      if (p.inJail && p.jailCards.length > 0) return { type: 'useJailCard' };
      return p.inJail && p.cash > 400 ? { type: 'payJail' } : { type: 'roll' };
    case 'buy':
      return { type: p.cash >= ownableAt(s.turn.pendingBuy!).price && randomInt(5) > 0 ? 'buy' : 'decline' };
    case 'debt':
      return { type: canDeclareBankruptcy(s, me) ? 'bankrupt' : 'autoLiquidate' };
    case 'manage': {
      const mine = tilesOf(s, me);
      const site = mine.find((t) => whyNotBuild(s, me, t) === null);
      if (site !== undefined && p.cash > 200) return { type: 'build', tile: site };
      if (s.trades.some((t) => t.from === me)) return null;
      if (randomInt(3) === 0)
        for (const t of mine) {
          const target = siblings(t).find((x) => s.deeds[x]!.owner && s.deeds[x]!.owner !== me);
          if (target === undefined) continue;
          const to = s.deeds[target]!.owner!;
          const give = {
            cash: Math.min(p.cash, ownableAt(target).price + randomInt(150)),
            tiles: [],
            jailCards: 0,
          };
          const want = { cash: 0, tiles: [target], jailCards: 0 };
          if (whyNotTrade(s, me, to, give, want, 'from') === null)
            return { type: 'proposeTrade', to, give, want };
        }
      return { type: 'endTurn' };
    }
    default:
      return null;
  }
}

export async function joinPlayers(port: number, code: string, n: number): Promise<TestClient[]> {
  const clients: TestClient[] = [];
  for (let i = 0; i < n; i++) {
    const c = new TestClient(port);
    c.me = await c.ask('player:join', { code, name: NAMES[i]! });
    await c.ask('player:seat', { token: TOKENS[i]!, ready: true });
    clients.push(c);
  }
  return clients;
}

/** Cada jugador decide con un pequeño margen, como haría una persona rápida. */
export function autoplay(clients: TestClient[], pause: number): () => void {
  let stopped = false;
  for (const c of clients)
    void (async () => {
      while (!stopped) {
        await new Promise((r) => setTimeout(r, pause + randomInt(Math.max(1, pause))));
        const room = c.last?.room;
        if (!room?.game || room.paused || room.status !== 'playing') continue;
        const action = decide(room.game, c.me!.playerId);
        if (action) await c.act(action).catch(() => undefined);
      }
    })();
  return () => {
    stopped = true;
  };
}

if (process.argv[1]?.endsWith('jugadores.ts')) {
  const [code, n = '4', pause = '1500'] = process.argv.slice(2);
  const port = Number(process.env.PORT ?? 4777);
  const clients = await joinPlayers(port, code!, Number(n));
  console.log(`${clients.length} jugadores en la sala ${code}`);
  autoplay(clients, Number(pause));
}
