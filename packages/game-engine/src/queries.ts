/** Consultas puras compartidas por el motor y las interfaces. Las funciones `why*` devuelven el motivo por el que no se puede, o null. */
import {
  GROUPS,
  HOTEL_LEVEL,
  isOwnable,
  mortgageInterest,
  mortgageValue,
  OWNABLE_TILES,
  ownableAt,
  STATION_RENTS,
  STATION_TILES,
  tileAt,
  UTILITY_FACTORS,
  UTILITY_TILES,
} from './board.ts';
import { placeAt } from './maps.ts';
import type { Deed, Player, PlayerId, PublicState, TradeSide } from './types.ts';

export type View = PublicState;
export const MIN_BID = 10;

export function playerOf(s: Pick<View, 'players'>, id: PlayerId): Player {
  const p = s.players.find((x) => x.id === id);
  if (!p) throw new Error(`Jugador inexistente: ${id}`);
  return p;
}
export function deedOf(s: Pick<View, 'deeds'>, tile: number): Deed {
  const d = s.deeds[tile];
  if (!d) throw new Error(`La casilla ${tile} no tiene escritura`);
  return d;
}
export const activePlayers = (s: Pick<View, 'players'>): Player[] => s.players.filter((p) => !p.bankrupt);

export const tilesOf = (s: Pick<View, 'deeds'>, id: PlayerId): number[] =>
  OWNABLE_TILES.filter((t) => s.deeds[t]?.owner === id);

/** Casillas del mismo conjunto: grupo de color, transportes o servicios. */
export function siblings(tile: number): readonly number[] {
  const t = tileAt(tile);
  if (t.kind === 'street') return GROUPS[t.group].tiles;
  if (t.kind === 'station') return STATION_TILES;
  if (t.kind === 'utility') return UTILITY_TILES;
  return [];
}
export const ownsAll = (s: Pick<View, 'deeds'>, id: PlayerId, tile: number): boolean =>
  siblings(tile).every((t) => s.deeds[t]?.owner === id);

export const groupHasBuildings = (s: Pick<View, 'deeds'>, tile: number): boolean =>
  siblings(tile).some((t) => (s.deeds[t]?.level ?? 0) > 0);

export function rentOf(
  s: Pick<View, 'deeds'>,
  tile: number,
  diceSum: number,
  opts: { stationTimes?: number; utilityFactor?: number } = {},
): number {
  const t = ownableAt(tile);
  const deed = deedOf(s, tile);
  if (!deed.owner || deed.mortgaged) return 0;
  const owner = deed.owner;
  if (t.kind === 'street') {
    const base = t.rents[deed.level as 0 | 1 | 2 | 3 | 4 | 5];
    return deed.level === 0 && ownsAll(s, owner, tile) ? base * 2 : base;
  }
  const count = siblings(tile).filter((x) => s.deeds[x]?.owner === owner).length;
  if (t.kind === 'station') return STATION_RENTS[(count - 1) as 0 | 1 | 2 | 3] * (opts.stationTimes ?? 1);
  return diceSum * (opts.utilityFactor ?? UTILITY_FACTORS[(count - 1) as 0 | 1]);
}

export function netWorth(s: Pick<View, 'deeds' | 'players'>, id: PlayerId): number {
  let total = playerOf(s, id).cash;
  for (const n of tilesOf(s, id)) {
    const t = ownableAt(n);
    const d = deedOf(s, n);
    total += d.mortgaged ? mortgageValue(t) : t.price;
    if (t.kind === 'street') total += d.level * t.houseCost;
  }
  return total;
}

/** Efectivo máximo que se puede reunir vendiendo edificios e hipotecando todo. */
export function liquidationValue(s: Pick<View, 'deeds' | 'players'>, id: PlayerId): number {
  let total = playerOf(s, id).cash;
  for (const n of tilesOf(s, id)) {
    const t = ownableAt(n);
    const d = deedOf(s, n);
    if (!d.mortgaged) total += mortgageValue(t);
    if (t.kind === 'street') total += (d.level * t.houseCost) / 2;
  }
  return total;
}

export const debtOf = (s: Pick<View, 'debts'>, id: PlayerId): number =>
  s.debts.reduce((sum, d) => (d.debtor === id ? sum + d.amount : sum), 0);

export function unmortgageCost(s: Pick<View, 'deeds' | 'turn'>, tile: number): number {
  const t = ownableAt(tile);
  const waived = deedOf(s, tile).interestPaidTurn === s.turn.number;
  return mortgageValue(t) + (waived ? 0 : mortgageInterest(t));
}

/** Efectivo libre: el saldo menos la puja que encabeza. */
export function freeCash(s: Pick<View, 'players' | 'auction'>, id: PlayerId): number {
  const held = s.auction?.highBidder === id ? s.auction.highBid : 0;
  return playerOf(s, id).cash - held;
}

export function whyNotBuild(s: View, id: PlayerId, tile: number): string | null {
  const t = tileAt(tile);
  if (t.kind !== 'street') return 'Solo se construye en calles de color.';
  if (deedOf(s, tile).owner !== id) return 'Esa calle no es tuya.';
  if (!ownsAll(s, id, tile)) return 'Necesitas todas las calles del grupo.';
  if (siblings(tile).some((x) => deedOf(s, x).mortgaged)) return 'Hay una calle del grupo hipotecada.';
  const { level } = deedOf(s, tile);
  if (level >= HOTEL_LEVEL) return 'Ya hay un hotel.';
  if (s.config.rules.construccionUniforme && siblings(tile).some((x) => deedOf(s, x).level < level))
    return 'Construye primero en las otras calles del grupo.';
  if (level === HOTEL_LEVEL - 1 ? s.bank.hotels < 1 : s.bank.houses < 1)
    return level === HOTEL_LEVEL - 1 ? 'No quedan hoteles en la Banca.' : 'No quedan casas en la Banca.';
  if (debtOf(s, id) > 0) return 'Antes tienes que saldar tu deuda.';
  if (freeCash(s, id) < t.houseCost) return 'No tienes suficiente dinero.';
  return null;
}

export function whyNotSellBuilding(s: View, id: PlayerId, tile: number): string | null {
  const deed = isOwnable(tileAt(tile)) ? deedOf(s, tile) : null;
  if (deed?.owner !== id) return 'Esa calle no es tuya.';
  if (deed.level === 0) return 'No hay edificios que vender.';
  if (s.config.rules.construccionUniforme && siblings(tile).some((x) => deedOf(s, x).level > deed.level))
    return 'Vende primero en las calles más construidas del grupo.';
  if (deed.level === HOTEL_LEVEL && s.bank.houses < 4)
    return 'La Banca no tiene 4 casas para cambiar el hotel. Puedes vender todo el grupo.';
  return null;
}

export function whyNotMortgage(s: View, id: PlayerId, tile: number): string | null {
  const deed = isOwnable(tileAt(tile)) ? deedOf(s, tile) : null;
  if (deed?.owner !== id) return 'Esa propiedad no es tuya.';
  if (deed.mortgaged) return 'Ya está hipotecada.';
  if (tileAt(tile).kind === 'street' && groupHasBuildings(s, tile))
    return 'Vende antes todos los edificios del grupo.';
  return null;
}

export function whyNotUnmortgage(s: View, id: PlayerId, tile: number): string | null {
  const deed = isOwnable(tileAt(tile)) ? deedOf(s, tile) : null;
  if (deed?.owner !== id) return 'Esa propiedad no es tuya.';
  if (!deed.mortgaged) return 'No está hipotecada.';
  if (debtOf(s, id) > 0) return 'Antes tienes que saldar tu deuda.';
  if (freeCash(s, id) < unmortgageCost(s, tile)) return 'No tienes suficiente dinero.';
  return null;
}

export function whyNotTradeTile(s: View, id: PlayerId, tile: number): string | null {
  const deed = isOwnable(tileAt(tile)) ? deedOf(s, tile) : null;
  if (deed?.owner !== id) return `${placeAt(s.config.map, tile).name} ya no pertenece a quien la ofrece.`;
  if (tileAt(tile).kind === 'street' && groupHasBuildings(s, tile))
    return `Hay edificios en el grupo de ${placeAt(s.config.map, tile).name}.`;
  return null;
}

/** Interés que paga a la Banca quien recibe estas propiedades hipotecadas. */
export const mortgagedTransferFee = (s: Pick<View, 'deeds'>, tiles: readonly number[]): number =>
  tiles.reduce((sum, n) => (deedOf(s, n).mortgaged ? sum + mortgageInterest(ownableAt(n)) : sum), 0);

const isEmptySide = (side: TradeSide) => side.cash === 0 && side.tiles.length === 0 && side.jailCards === 0;

/** `checkCash` se aplica al proponer solo a quien ofrece y, al aceptar, a ambas partes. */
export function whyNotTrade(
  s: View,
  from: PlayerId,
  to: PlayerId,
  give: TradeSide,
  want: TradeSide,
  checkCash: 'none' | 'from' | 'both',
): string | null {
  if (from === to) return 'No puedes negociar contigo.';
  const a = s.players.find((p) => p.id === from);
  const b = s.players.find((p) => p.id === to);
  if (!a || !b || a.bankrupt || b.bankrupt) return 'Ese jugador ya no está en la partida.';
  if (isEmptySide(give) && isEmptySide(want)) return 'El trato está vacío.';
  for (const side of [give, want]) {
    if (new Set(side.tiles).size !== side.tiles.length) return 'Hay propiedades repetidas en el trato.';
    if (!Number.isInteger(side.cash) || side.cash < 0) return 'Importe no válido.';
    if (!Number.isInteger(side.jailCards) || side.jailCards < 0) return 'Número de cartas no válido.';
  }
  if (give.jailCards > a.jailCards.length || want.jailCards > b.jailCards.length)
    return 'Faltan cartas para salir del Calabozo.';
  for (const n of give.tiles) {
    const why = whyNotTradeTile(s, from, n);
    if (why) return why;
  }
  for (const n of want.tiles) {
    const why = whyNotTradeTile(s, to, n);
    if (why) return why;
  }
  if (checkCash === 'none') return null;
  const feeA = mortgagedTransferFee(s, want.tiles);
  const feeB = mortgagedTransferFee(s, give.tiles);
  if (freeCash(s, from) - give.cash + want.cash < feeA || freeCash(s, from) < give.cash)
    return `${a.name} no tiene suficiente dinero para este trato.`;
  if (checkCash === 'both' && (freeCash(s, to) - want.cash + give.cash < feeB || freeCash(s, to) < want.cash))
    return `${b.name} no tiene suficiente dinero para este trato.`;
  return null;
}

export const minBid = (s: Pick<View, 'auction'>): number =>
  s.auction ? Math.max(MIN_BID, s.auction.highBid + 1) : MIN_BID;

export function whyNotBid(s: View, id: PlayerId, amount: number): string | null {
  const a = s.auction;
  if (!a) return 'No hay ninguna subasta en marcha.';
  const p = playerOf(s, id);
  if (p.bankrupt) return 'Ya no participas en la partida.';
  if (a.passed.includes(id)) return 'Ya te has retirado de esta subasta.';
  if (a.highBidder === id) return 'Tu puja ya es la más alta.';
  if (!Number.isInteger(amount) || amount < minBid(s)) return `La puja mínima es de ${minBid(s)} €.`;
  if (amount > p.cash) return 'No tienes suficiente dinero.';
  return null;
}

export const canDeclareBankruptcy = (s: View, id: PlayerId): boolean =>
  debtOf(s, id) > 0 && liquidationValue(s, id) < debtOf(s, id);

export function ranking(
  s: Pick<View, 'deeds' | 'players'>,
): { player: PlayerId; place: number; worth: number }[] {
  const alive = s.players
    .filter((p) => !p.bankrupt)
    .map((p) => ({ player: p.id, worth: netWorth(s, p.id), cash: p.cash }))
    .sort((x, y) => y.worth - x.worth || y.cash - x.cash);
  const out = alive.map(({ player, worth }, i) => ({ player, worth, place: i + 1 }));
  const gone = s.players.filter((p) => p.bankrupt).sort((x, y) => (x.place ?? 99) - (y.place ?? 99));
  for (const p of gone) out.push({ player: p.id, worth: 0, place: p.place ?? out.length + 1 });
  return out;
}
