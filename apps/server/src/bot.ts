import {
  canDeclareBankruptcy,
  freeCash,
  JAIL_FINE,
  minBid,
  mortgagedTransferFee,
  OWNABLE_TILES,
  ownableAt,
  type PlayerAction,
  type PublicState,
  playerOf,
  type Rng,
  siblings,
  type Trade,
  type TradeSide,
  tilesOf,
  unmortgageCost,
  whyNotBid,
  whyNotBuild,
  whyNotTrade,
  whyNotUnmortgage,
} from '@fp/game-engine';

/** Lo que espera un bot a que contesten su oferta antes de retirarla y seguir. */
export const TRADE_PATIENCE_MS = 20_000;
/** Colchón que procura no gastar en construir ni en pujar. */
const RESERVE = 150;

/**
 * Decide la jugada de un bot, o null si ahora no le toca hacer nada. Solo ve el estado público, igual que
 * cualquier jugador, y lo que devuelve pasa por las mismas reglas que la petición de un móvil.
 */
export function botAction(s: PublicState, id: string, rng: Rng, waitedMs: number): PlayerAction | null {
  const me = playerOf(s, id);
  if (s.result || me.bankrupt) return null;
  const offer = s.trades.find((t) => t.to === id);
  if (offer) return { type: accepts(s, offer) ? 'acceptTrade' : 'rejectTrade', id: offer.id };
  if (s.auction) return bid(s, id, rng);
  if (s.phase.actor !== id) return null;
  switch (s.phase.name) {
    case 'roll': {
      if (!me.inJail) return { type: 'roll' };
      if (me.jailCards.length > 0) return { type: 'useJailCard' };
      // Con sitios por comprar interesa salir; después, el Calabozo es un buen refugio.
      const free = OWNABLE_TILES.some((t) => !s.deeds[t]!.owner);
      return { type: free && me.cash >= JAIL_FINE + RESERVE ? 'payJail' : 'roll' };
    }
    case 'buy': {
      const tile = s.turn.pendingBuy!;
      const left = me.cash - ownableAt(tile).price;
      return { type: left >= (completes(s, id, tile) ? 0 : 50) ? 'buy' : 'decline' };
    }
    case 'debt':
      return { type: canDeclareBankruptcy(s, id) ? 'bankrupt' : 'autoLiquidate' };
    case 'manage':
      return manage(s, id, rng, waitedMs);
    default:
      return null;
  }
}

function manage(s: PublicState, id: string, rng: Rng, waitedMs: number): PlayerAction | null {
  const open = s.trades.find((t) => t.from === id);
  if (open) return waitedMs < TRADE_PATIENCE_MS ? null : { type: 'cancelTrade', id: open.id };
  const { cash } = playerOf(s, id);
  const mine = tilesOf(s, id).reverse();
  const site = mine.find((t) => {
    const tile = ownableAt(t);
    return tile.kind === 'street' && cash - tile.houseCost >= RESERVE && whyNotBuild(s, id, t) === null;
  });
  if (site !== undefined) return { type: 'build', tile: site };
  const lift = mine.find(
    (t) => whyNotUnmortgage(s, id, t) === null && cash - unmortgageCost(s, t) >= 2 * RESERVE,
  );
  if (lift !== undefined) return { type: 'unmortgage', tile: lift };
  const started = s.log.findLastIndex((e) => e.type === 'turnStarted');
  const asked = s.log.slice(started + 1).some((e) => e.type === 'tradeProposed' && e.trade.from === id);
  return (!asked && rng.int(3) === 0 && propose(s, id, rng)) || { type: 'endTurn' };
}

const completes = (s: PublicState, id: string, tile: number): boolean =>
  siblings(tile).every((t) => t === tile || s.deeds[t]!.owner === id);

// ─── Subastas ──────────────────────────────────────────────────────────────

function bid(s: PublicState, id: string, rng: Rng): PlayerAction | null {
  const { tile, highBidder, passed } = s.auction!;
  if (highBidder === id || passed.includes(id)) return null;
  // Tope fijo durante toda la subasta, distinto para cada bot y casilla: del 60 % al 110 % del precio.
  const mood = (tile * 7 + s.turn.number * 3 + s.players.findIndex((p) => p.id === id) * 5) % 6;
  const wanted = completes(s, id, tile);
  const worth = ownableAt(tile).price * (wanted ? 1.6 : 0.6 + mood / 10);
  const limit = Math.floor(Math.min(worth, freeCash(s, id) - (wanted ? 0 : RESERVE)));
  const min = minBid(s);
  if (min > limit) return { type: 'pass' };
  const amount = Math.min(limit, min + rng.int(20));
  return whyNotBid(s, id, amount) === null ? { type: 'bid', amount } : { type: 'pass' };
}

// ─── Tratos ────────────────────────────────────────────────────────────────

/** Valor de unas propiedades en las mismas manos: juntas valen más y el grupo completo, el doble. */
function holding(s: PublicState, tiles: readonly number[]): number {
  return tiles.reduce((sum, n) => {
    const t = ownableAt(n);
    const group = siblings(n);
    const owned = group.filter((x) => tiles.includes(x)).length;
    const factor = owned < group.length ? 1 + 0.15 * (owned - 1) : t.kind === 'street' ? 2 : 1.5;
    return sum + t.price * (s.deeds[n]!.mortgaged ? 0.5 : 1) * factor;
  }, 0);
}

function gain(s: PublicState, id: string, gets: TradeSide, gives: TradeSide): number {
  const before = tilesOf(s, id);
  const after = [...before.filter((t) => !gives.tiles.includes(t)), ...gets.tiles];
  return (
    holding(s, after) -
    holding(s, before) +
    (gets.cash - gives.cash) +
    40 * (gets.jailCards - gives.jailCards) -
    mortgagedTransferFee(s, gets.tiles)
  );
}

/** Acepta lo que le conviene, salvo que convenga muchísimo más a la otra parte. */
const fair = (mine: number, theirs: number): boolean => mine >= 10 && mine >= 0.3 * theirs;

function accepts(s: PublicState, { from, to, give, want }: Trade): boolean {
  if (whyNotTrade(s, from, to, give, want, 'both') !== null) return false;
  return fair(gain(s, to, give, want), gain(s, from, want, give));
}

/** Ofrece dinero por la calle que le falta para completar un grupo. */
function propose(s: PublicState, id: string, rng: Rng): PlayerAction | null {
  const spare = freeCash(s, id) - RESERVE;
  for (const tile of OWNABLE_TILES) {
    const to = s.deeds[tile]!.owner;
    if (!to || to === id || !completes(s, id, tile)) continue;
    const cash = Math.min(spare, Math.round((ownableAt(tile).price * (15 + rng.int(8))) / 100) * 10);
    if (cash <= 0) continue;
    const give = { cash, tiles: [], jailCards: 0 };
    const want = { cash: 0, tiles: [tile], jailCards: 0 };
    if (whyNotTrade(s, id, to, give, want, 'from') === null && gain(s, id, want, give) >= 10)
      return { type: 'proposeTrade', to, give, want };
  }
  return null;
}
