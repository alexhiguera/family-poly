import {
  BANK_HOTELS,
  BANK_HOUSES,
  BOARD_SIZE,
  type DeckId,
  GO_SALARY,
  HOTEL_LEVEL,
  JAIL_FINE,
  JAIL_TILE,
  mortgageValue,
  OWNABLE_TILES,
  ownableAt,
  tileAt,
} from './board.ts';
import { cardAt, DECK_SIZE } from './cards.ts';
import {
  activePlayers,
  canDeclareBankruptcy,
  debtOf,
  deedOf,
  freeCash,
  mortgagedTransferFee,
  netWorth,
  playerOf,
  ranking,
  rentOf,
  siblings,
  tilesOf,
  unmortgageCost,
  whyNotBid,
  whyNotBuild,
  whyNotMortgage,
  whyNotSellBuilding,
  whyNotTrade,
  whyNotUnmortgage,
} from './queries.ts';
import {
  type Dice,
  type EventBody,
  type GameConfig,
  type GameEvent,
  type GameOverReason,
  type GameState,
  type MoneyReason,
  type PhaseName,
  type Player,
  type PlayerAction,
  type PlayerId,
  type PublicState,
  type Purse,
  type Rng,
  RuleError,
  type Seat,
  type SystemAction,
  type TradeSide,
} from './types.ts';

const LEDGER_LIMIT = 400;
const LOG_LIMIT = 200;
const MAX_TRADES_PER_PLAYER = 3;

/** Contexto de una acción: borrador mutable del estado más los eventos que genera. */
interface Ctx {
  s: GameState;
  rng: Rng;
  events: GameEvent[];
}

export interface Outcome {
  state: GameState;
  events: GameEvent[];
}

const fail = (message: string): never => {
  throw new RuleError(message);
};
const check = (why: string | null): void => {
  if (why) fail(why);
};

function emit(c: Ctx, body: EventBody): void {
  const event = { ...body, n: ++c.s.eventSeq } as GameEvent;
  c.events.push(event);
  c.s.log.push(event);
  if (c.s.log.length > LOG_LIMIT) c.s.log.splice(0, c.s.log.length - LOG_LIMIT);
}

const rollDice = (rng: Rng): Dice => [rng.int(6) + 1, rng.int(6) + 1];

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.int(i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

// ─── Dinero ────────────────────────────────────────────────────────────────

/** Único punto por el que se mueve dinero. */
function pay(
  c: Ctx,
  from: Purse,
  to: Purse,
  amount: number,
  reason: MoneyReason,
  tile: number | null = null,
) {
  if (amount === 0 || from === to) return;
  if (!Number.isInteger(amount) || amount < 0) throw new Error(`Importe inválido: ${amount}`);
  const { s } = c;
  if (from === 'banco') s.bank.net += amount;
  else if (from === 'bote') s.pot -= amount;
  else playerOf(s, from).cash -= amount;
  if (to === 'banco') s.bank.net -= amount;
  else if (to === 'bote') s.pot += amount;
  else playerOf(s, to).cash += amount;
  if (reason === 'alquiler') {
    const payer = playerOf(s, from).stats;
    const receiver = playerOf(s, to).stats;
    payer.rentPaid += amount;
    receiver.rentReceived += amount;
    receiver.biggestRent = Math.max(receiver.biggestRent, amount);
  }
  emit(c, { type: 'money', from, to, amount, reason, tile });
  s.ledger.push({ n: s.eventSeq, turn: s.turn.number, from, to, amount, reason, tile });
  if (s.ledger.length > LEDGER_LIMIT) s.ledger.splice(0, s.ledger.length - LEDGER_LIMIT);
}

/** Pago obligatorio: si no hay saldo suficiente se convierte en deuda pendiente. */
function charge(
  c: Ctx,
  debtor: PlayerId,
  creditor: Purse,
  amount: number,
  reason: MoneyReason,
  tile: number | null = null,
) {
  if (amount <= 0) return;
  const { s } = c;
  if (playerOf(s, debtor).cash >= amount && debtOf(s, debtor) === 0) {
    pay(c, debtor, creditor, amount, reason, tile);
    return;
  }
  s.debts.push({ id: s.nextId++, debtor, creditor, amount, reason, tile });
  emit(c, { type: 'debt', player: debtor, creditor, amount });
}

/** Impuestos, multas y pagos de cartas a la Banca van al bote si la regla está activa. */
const fineSink = (s: GameState): Purse => (s.config.rules.bote ? 'bote' : 'banco');

function settleDebts(c: Ctx) {
  const { s } = c;
  const blocked = new Set<PlayerId>();
  for (const debt of [...s.debts]) {
    if (blocked.has(debt.debtor)) continue;
    if (freeCash(s, debt.debtor) >= debt.amount) {
      s.debts = s.debts.filter((d) => d.id !== debt.id);
      pay(c, debt.debtor, debt.creditor, debt.amount, debt.reason, debt.tile);
    } else blocked.add(debt.debtor);
  }
}

// ─── Movimiento y casillas ─────────────────────────────────────────────────

interface LandOptions {
  stationTimes?: number;
  utilityFactor?: number;
}

function moveBy(c: Ctx, p: Player, steps: number, opts: LandOptions = {}) {
  const from = p.position;
  const target = from + steps;
  p.position = ((target % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  emit(c, { type: 'moved', player: p.id, from, to: p.position, steps });
  if (steps > 0 && target >= BOARD_SIZE) {
    p.stats.laps++;
    const exact = p.position === 0 && c.s.config.rules.dobleSalida;
    pay(c, 'banco', p.id, exact ? GO_SALARY * 2 : GO_SALARY, 'salida', 0);
  }
  land(c, p, opts);
}

const stepsTo = (from: number, to: number): number => (to - from + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;

function land(c: Ctx, p: Player, opts: LandOptions) {
  const { s } = c;
  const tile = tileAt(p.position);
  emit(c, { type: 'landed', player: p.id, tile: tile.id });
  switch (tile.kind) {
    case 'street':
    case 'station':
    case 'utility': {
      const { owner } = deedOf(s, tile.id);
      if (!owner) {
        s.turn.pendingBuy = tile.id;
        return;
      }
      if (owner === p.id) return;
      if (playerOf(s, owner).inJail && !s.config.rules.alquilerEnCalabozo) return;
      const dice = s.turn.lastDice;
      charge(c, p.id, owner, rentOf(s, tile.id, dice ? dice[0] + dice[1] : 0, opts), 'alquiler', tile.id);
      return;
    }
    case 'tax':
      charge(c, p.id, fineSink(s), tile.amount, 'impuesto', tile.id);
      return;
    case 'card':
      drawCard(c, p, tile.deck);
      return;
    case 'gotojail':
      sendToJail(c, p, 'casilla');
      return;
    case 'parking':
      if (s.config.rules.bote && s.pot > 0) {
        const amount = s.pot;
        pay(c, 'bote', p.id, amount, 'bote', tile.id);
        emit(c, { type: 'potCollected', player: p.id, amount });
      }
      return;
    case 'go':
    case 'jail':
      return;
  }
}

function sendToJail(c: Ctx, p: Player, reason: 'casilla' | 'carta' | 'dobles') {
  p.position = JAIL_TILE;
  p.inJail = true;
  p.jailTurns = 0;
  p.stats.jailVisits++;
  c.s.turn.mustRoll = false;
  c.s.turn.pendingBuy = null;
  c.s.turn.over = true;
  emit(c, { type: 'jailed', player: p.id, reason });
}

function drawCard(c: Ctx, p: Player, deck: DeckId) {
  const { s } = c;
  const index = s.decks[deck].shift();
  if (index === undefined) throw new Error(`Mazo vacío: ${deck}`);
  const { effect } = cardAt(deck, index);
  if (effect.type !== 'jailCard') s.decks[deck].push(index);
  emit(c, { type: 'cardDrawn', player: p.id, deck, card: index });
  const others = activePlayers(s).filter((o) => o.id !== p.id);
  switch (effect.type) {
    case 'goto':
      moveBy(c, p, stepsTo(p.position, effect.tile));
      return;
    case 'gotoNearest': {
      let steps = 1;
      while (tileAt((p.position + steps) % BOARD_SIZE).kind !== effect.kind) steps++;
      moveBy(c, p, steps, effect.kind === 'station' ? { stationTimes: 2 } : { utilityFactor: 10 });
      return;
    }
    case 'back':
      moveBy(c, p, -effect.steps);
      return;
    case 'jail':
      sendToJail(c, p, 'carta');
      return;
    case 'jailCard':
      p.jailCards.push(deck);
      return;
    case 'receive':
      pay(c, 'banco', p.id, effect.amount, 'carta');
      return;
    case 'pay':
      charge(c, p.id, fineSink(s), effect.amount, 'carta');
      return;
    case 'payEach':
      for (const o of others) charge(c, p.id, o.id, effect.amount, 'carta');
      return;
    case 'collectEach':
      for (const o of others) charge(c, o.id, p.id, effect.amount, 'carta');
      return;
    case 'repairs': {
      let total = 0;
      for (const n of tilesOf(s, p.id)) {
        const { level } = deedOf(s, n);
        total += level === HOTEL_LEVEL ? effect.hotel : level * effect.house;
      }
      charge(c, p.id, fineSink(s), total, 'carta');
      return;
    }
  }
}

/** Devuelve a su mazo una carta de «libre del Calabozo». */
function returnJailCard(s: GameState, deck: DeckId) {
  const held = Array.from({ length: DECK_SIZE }, (_, i) => i).find(
    (i) => cardAt(deck, i).effect.type === 'jailCard' && !s.decks[deck].includes(i),
  );
  if (held === undefined) throw new Error(`No falta ninguna carta en ${deck}`);
  s.decks[deck].push(held);
}

function free(c: Ctx, p: Player, how: 'multa' | 'carta' | 'dobles') {
  p.inJail = false;
  p.jailTurns = 0;
  emit(c, { type: 'freed', player: p.id, how });
}

function roll(c: Ctx, p: Player) {
  const { s, rng } = c;
  const dice = rollDice(rng);
  const double = dice[0] === dice[1];
  const sum = dice[0] + dice[1];
  s.turn.lastDice = dice;
  s.turn.rolls++;
  s.turn.mustRoll = false;
  if (double) p.stats.doubles++;
  emit(c, { type: 'diceRolled', player: p.id, dice, double, inJail: p.inJail });

  if (p.inJail) {
    if (double) {
      free(c, p, 'dobles');
      moveBy(c, p, sum);
      return;
    }
    p.jailTurns++;
    if (p.jailTurns < s.config.jailMaxTurns) {
      emit(c, { type: 'jailStay', player: p.id, attempts: p.jailTurns });
      return;
    }
    // Último intento fallido: paga la multa y avanza con esta misma tirada.
    charge(c, p.id, fineSink(s), JAIL_FINE, 'multa');
    free(c, p, 'multa');
    s.turn.pendingMove = sum;
    return;
  }

  if (double) {
    s.turn.doubles++;
    if (s.turn.doubles === 3) {
      sendToJail(c, p, 'dobles');
      return;
    }
    s.turn.mustRoll = true;
  }
  moveBy(c, p, sum);
}

// ─── Edificios ─────────────────────────────────────────────────────────────

function build(c: Ctx, p: Player, tile: number) {
  const { s } = c;
  check(whyNotBuild(s, p.id, tile));
  const t = ownableAt(tile);
  if (t.kind !== 'street') return;
  const deed = deedOf(s, tile);
  deed.level++;
  if (deed.level === HOTEL_LEVEL) {
    s.bank.hotels--;
    s.bank.houses += 4;
  } else s.bank.houses--;
  pay(c, p.id, 'banco', t.houseCost, 'construccion', tile);
  emit(c, { type: 'built', player: p.id, tile, level: deed.level });
}

function sellBuilding(c: Ctx, p: Player, tile: number) {
  const { s } = c;
  check(whyNotSellBuilding(s, p.id, tile));
  const t = ownableAt(tile);
  if (t.kind !== 'street') return;
  const deed = deedOf(s, tile);
  if (deed.level === HOTEL_LEVEL) {
    s.bank.hotels++;
    s.bank.houses -= 4;
  } else s.bank.houses++;
  deed.level--;
  pay(c, 'banco', p.id, t.houseCost / 2, 'venta', tile);
  emit(c, { type: 'buildingSold', player: p.id, tile, level: deed.level });
}

/** Vende de golpe todos los edificios del grupo; evita bloqueos si la Banca se queda sin casas. */
function sellGroup(c: Ctx, p: Player, tile: number) {
  const { s } = c;
  const t = ownableAt(tile);
  if (t.kind !== 'street') return fail('Solo hay edificios en calles de color.');
  const built = siblings(tile).filter((n) => deedOf(s, n).owner === p.id && deedOf(s, n).level > 0);
  if (built.length === 0) fail('No hay edificios que vender en ese grupo.');
  for (const n of built) {
    const deed = deedOf(s, n);
    const refund = (deed.level * t.houseCost) / 2;
    if (deed.level === HOTEL_LEVEL) s.bank.hotels++;
    else s.bank.houses += deed.level;
    deed.level = 0;
    pay(c, 'banco', p.id, refund, 'venta', n);
    emit(c, { type: 'buildingSold', player: p.id, tile: n, level: 0 });
  }
}

function mortgage(c: Ctx, p: Player, tile: number) {
  check(whyNotMortgage(c.s, p.id, tile));
  deedOf(c.s, tile).mortgaged = true;
  pay(c, 'banco', p.id, mortgageValue(ownableAt(tile)), 'hipoteca', tile);
  emit(c, { type: 'mortgaged', player: p.id, tile });
}

function unmortgage(c: Ctx, p: Player, tile: number) {
  check(whyNotUnmortgage(c.s, p.id, tile));
  const cost = unmortgageCost(c.s, tile);
  const deed = deedOf(c.s, tile);
  deed.mortgaged = false;
  deed.interestPaidTurn = null;
  pay(c, p.id, 'banco', cost, 'deshipoteca', tile);
  emit(c, { type: 'unmortgaged', player: p.id, tile });
}

/** Reúne el dinero justo: primero hipoteca lo suelto, luego vende edificios y al final hipoteca el resto. */
function autoLiquidate(c: Ctx, p: Player) {
  const { s } = c;
  const need = debtOf(s, p.id);
  if (need === 0) fail('No tienes ninguna deuda.');
  const enough = () => freeCash(s, p.id) >= need;
  const mortgageable = () =>
    tilesOf(s, p.id)
      .filter((n) => whyNotMortgage(s, p.id, n) === null)
      .sort((a, b) => ownableAt(a).price - ownableAt(b).price);
  const inFullGroup = (n: number) =>
    tileAt(n).kind === 'street' && siblings(n).every((x) => deedOf(s, x).owner === p.id);

  for (const n of mortgageable().filter((x) => !inFullGroup(x))) {
    if (enough()) return;
    mortgage(c, p, n);
  }
  while (!enough()) {
    const built = tilesOf(s, p.id).filter((n) => deedOf(s, n).level > 0);
    if (built.length === 0) break;
    const sellable = built.find((n) => whyNotSellBuilding(s, p.id, n) === null);
    if (sellable !== undefined) sellBuilding(c, p, sellable);
    else sellGroup(c, p, built[0]!);
  }
  for (const n of mortgageable()) {
    if (enough()) return;
    mortgage(c, p, n);
  }
}

// ─── Transferencias, tratos y bancarrota ───────────────────────────────────

function transferDeeds(c: Ctx, tiles: readonly number[], to: PlayerId) {
  const { s } = c;
  const fee = mortgagedTransferFee(s, tiles);
  for (const n of tiles) {
    const deed = deedOf(s, n);
    deed.owner = to;
    deed.interestPaidTurn = deed.mortgaged ? s.turn.number : null;
  }
  charge(c, to, 'banco', fee, 'interes');
}

function moveJailCards(from: Player, to: Player, count: number) {
  to.jailCards.push(...from.jailCards.splice(0, count));
}

function acceptTrade(c: Ctx, p: Player, id: number) {
  const { s } = c;
  const trade = s.trades.find((t) => t.id === id);
  if (!trade || trade.to !== p.id) return fail('Ese trato ya no está disponible.');
  check(whyNotTrade(s, trade.from, trade.to, trade.give, trade.want, 'both'));
  const from = playerOf(s, trade.from);
  s.trades = s.trades.filter((t) => t.id !== id);
  pay(c, from.id, p.id, trade.give.cash, 'trato');
  pay(c, p.id, from.id, trade.want.cash, 'trato');
  transferDeeds(c, trade.give.tiles, p.id);
  transferDeeds(c, trade.want.tiles, from.id);
  moveJailCards(from, p, trade.give.jailCards);
  moveJailCards(p, from, trade.want.jailCards);
  from.stats.trades++;
  p.stats.trades++;
  emit(c, { type: 'tradeClosed', id, from: from.id, to: p.id, how: 'aceptado' });
}

function proposeTrade(c: Ctx, p: Player, to: PlayerId, give: TradeSide, want: TradeSide) {
  const { s } = c;
  check(whyNotTrade(s, p.id, to, give, want, 'from'));
  if (debtOf(s, p.id) > 0 && want.cash < give.cash)
    fail('Mientras tengas una deuda, el trato debe darte dinero.');
  if (s.trades.filter((t) => t.from === p.id).length >= MAX_TRADES_PER_PLAYER)
    fail('Tienes demasiadas ofertas abiertas. Retira alguna.');
  const trade = { id: s.nextId++, from: p.id, to, give, want };
  s.trades.push(trade);
  emit(c, { type: 'tradeProposed', trade });
}

/** Retira las ofertas que han dejado de ser posibles. */
function pruneTrades(c: Ctx) {
  const { s } = c;
  for (const t of [...s.trades]) {
    const why = whyNotTrade(s, t.from, t.to, t.give, t.want, 'none');
    if (why) {
      s.trades = s.trades.filter((x) => x.id !== t.id);
      emit(c, { type: 'tradeClosed', id: t.id, from: t.from, to: t.to, how: 'retirado' });
    }
  }
}

function eliminate(c: Ctx, p: Player, creditor: Purse, resigned: boolean) {
  const { s } = c;
  const place = activePlayers(s).length;
  const heir = creditor !== 'banco' && creditor !== 'bote' ? playerOf(s, creditor) : null;
  // Si encabezaba la subasta, esta se repite sin su puja.
  if (s.auction?.highBidder === p.id)
    s.auction = { tile: s.auction.tile, highBid: 0, highBidder: null, passed: [], bids: [] };
  for (const n of tilesOf(s, p.id)) if (deedOf(s, n).level > 0) sellGroup(c, p, n);
  const tiles = tilesOf(s, p.id);
  s.debts = s.debts
    .filter((d) => d.debtor !== p.id)
    .map((d) => (d.creditor === p.id ? { ...d, creditor: heir?.id ?? ('banco' as const) } : d))
    .filter((d) => d.debtor !== d.creditor);
  p.bankrupt = true;
  p.place = place;
  p.inJail = false;
  pay(c, p.id, heir?.id ?? 'banco', p.cash, 'bancarrota');
  if (heir) {
    moveJailCards(p, heir, p.jailCards.length);
    transferDeeds(c, tiles, heir.id);
  } else {
    for (const deck of p.jailCards.splice(0)) returnJailCard(s, deck);
    for (const n of tiles) {
      Object.assign(deedOf(s, n), { owner: null, level: 0, mortgaged: false, interestPaidTurn: null });
    }
    if (s.config.rules.subastas) s.auctionQueue.push(...tiles);
  }
  emit(c, { type: 'bankrupt', player: p.id, creditor: heir?.id ?? 'banco', resigned });
  if (s.turn.playerId === p.id) {
    Object.assign(s.turn, { over: true, mustRoll: false, pendingBuy: null, pendingMove: null });
  }
  closeAuctionIfDecided(c);
}

// ─── Subastas ──────────────────────────────────────────────────────────────

function closeAuction(c: Ctx) {
  const { s } = c;
  const a = s.auction;
  if (!a) return fail('No hay ninguna subasta en marcha.');
  s.auction = null;
  if (a.highBidder) {
    pay(c, a.highBidder, 'banco', a.highBid, 'subasta', a.tile);
    deedOf(s, a.tile).owner = a.highBidder;
    playerOf(s, a.highBidder).stats.auctionsWon++;
  }
  emit(c, { type: 'auctionEnded', tile: a.tile, winner: a.highBidder, amount: a.highBid });
}

function closeAuctionIfDecided(c: Ctx) {
  const a = c.s.auction;
  if (!a) return;
  const undecided = activePlayers(c.s).filter((p) => p.id !== a.highBidder && !a.passed.includes(p.id));
  if (undecided.length === 0) closeAuction(c);
}

// ─── Flujo de la partida ───────────────────────────────────────────────────

function recordHistory(s: GameState) {
  s.history.push({
    round: s.turn.round,
    worth: Object.fromEntries(s.players.map((p) => [p.id, p.bankrupt ? 0 : netWorth(s, p.id)])),
  });
  // Conserva la forma de la curva sin crecer sin límite en partidas largas.
  if (s.history.length > 240) s.history = s.history.filter((_, i) => i % 2 === 0);
}

function finish(c: Ctx, reason: GameOverReason) {
  const { s } = c;
  recordHistory(s);
  const table = ranking(s);
  for (const r of table) playerOf(s, r.player).place = r.place;
  const winner = table[0]!.player;
  Object.assign(s, {
    result: { winner, reason, ranking: table },
    auction: null,
    auctionQueue: [],
    trades: [],
    debts: [],
  });
  emit(c, { type: 'gameOver', winner, reason });
}

function nextTurn(c: Ctx) {
  const { s } = c;
  const count = s.players.length;
  let index = s.players.findIndex((p) => p.id === s.turn.playerId);
  let { round } = s.turn;
  do {
    index = (index + 1) % count;
    if (index === 0) {
      round++;
      s.turn.round = round;
      recordHistory(s);
    }
  } while (s.players[index]!.bankrupt);
  startTurn(c, s.players[index]!.id, s.turn.number + 1, round);
}

function startTurn(c: Ctx, playerId: PlayerId, number: number, round: number) {
  c.s.turn = {
    number,
    round,
    playerId,
    mustRoll: true,
    rolls: 0,
    doubles: 0,
    lastDice: c.s.turn.lastDice,
    pendingBuy: null,
    pendingMove: null,
    over: false,
  };
  emit(c, { type: 'turnStarted', player: playerId, turn: number });
}

/** Resuelve todo lo automático y fija la siguiente decisión pendiente. Es la máquina de estados del juego. */
function advance(c: Ctx) {
  const { s } = c;
  for (let guard = 0; guard < 200; guard++) {
    settleDebts(c);
    if (s.result) return setPhase(s, 'over', null);
    const alive = activePlayers(s);
    if (alive.length <= 1) {
      finish(c, 'ultimo');
      continue;
    }
    if (s.config.victory === 'primera-bancarrota' && alive.length < s.players.length) {
      finish(c, 'primera-bancarrota');
      continue;
    }
    if (s.debts.length > 0) return setPhase(s, 'debt', s.debts[0]!.debtor);
    if (!s.auction && s.auctionQueue.length > 0) {
      const tile = s.auctionQueue.shift()!;
      s.auction = { tile, highBid: 0, highBidder: null, passed: [], bids: [] };
      emit(c, { type: 'auctionStarted', tile });
    }
    if (s.auction) return setPhase(s, 'auction', null);
    if (s.turn.over) {
      if (s.timeUp) finish(c, 'tiempo');
      else nextTurn(c);
      continue;
    }
    const current = playerOf(s, s.turn.playerId);
    if (s.turn.pendingMove !== null) {
      const steps = s.turn.pendingMove;
      s.turn.pendingMove = null;
      moveBy(c, current, steps);
      continue;
    }
    if (s.turn.pendingBuy !== null) return setPhase(s, 'buy', current.id);
    return setPhase(s, s.turn.mustRoll ? 'roll' : 'manage', current.id);
  }
  throw new Error('La máquina de estados no converge');
}

function setPhase(s: GameState, name: PhaseName, actor: PlayerId | null) {
  s.phase = { name, actor };
  const detail = name === 'debt' ? s.debts[0]!.id : name === 'auction' ? s.auction!.tile : s.turn.pendingBuy;
  const key = [name, actor, s.turn.number, s.turn.rolls, detail].join('|');
  if (key !== s.phaseKey) {
    s.phaseKey = key;
    s.phaseSeq++;
  }
}

// ─── API ───────────────────────────────────────────────────────────────────

export function createGame(input: {
  id: string;
  seats: readonly Seat[];
  config: GameConfig;
  rng: Rng;
}): Outcome {
  const { id, seats, config, rng } = input;
  if (seats.length < 2 || seats.length > 6) fail('Se necesitan entre 2 y 6 jugadores.');
  if (new Set(seats.map((x) => x.token)).size !== seats.length) fail('Hay fichas repetidas.');

  // Sorteo de salida: empieza la tirada más alta; los empates vuelven a tirar.
  const rolls: { player: PlayerId; dice: Dice }[] = [];
  let contenders = seats.map((x) => x.id);
  while (contenders.length > 1) {
    const round = contenders.map((player) => ({ player, dice: rollDice(rng) }));
    rolls.push(...round);
    const best = Math.max(...round.map((r) => r.dice[0] + r.dice[1]));
    contenders = round.filter((r) => r.dice[0] + r.dice[1] === best).map((r) => r.player);
  }
  const first = seats.findIndex((x) => x.id === contenders[0]);
  const ordered = [...seats.slice(first), ...seats.slice(0, first)];
  const deckOrder = Array.from({ length: DECK_SIZE }, (_, i) => i);

  const s: GameState = {
    schema: 1,
    id,
    config: structuredClone(config),
    version: 1,
    phaseSeq: 0,
    phaseKey: '',
    eventSeq: 0,
    players: ordered.map((seat) => ({
      id: seat.id,
      name: seat.name,
      token: seat.token,
      color: seat.color,
      cash: 0,
      position: 0,
      inJail: false,
      jailTurns: 0,
      jailCards: [],
      bankrupt: false,
      place: null,
      stats: {
        laps: 0,
        rentPaid: 0,
        rentReceived: 0,
        biggestRent: 0,
        jailVisits: 0,
        doubles: 0,
        auctionsWon: 0,
        trades: 0,
      },
    })),
    turn: {
      number: 0,
      round: 1,
      playerId: ordered[0]!.id,
      mustRoll: true,
      rolls: 0,
      doubles: 0,
      lastDice: null,
      pendingBuy: null,
      pendingMove: null,
      over: false,
    },
    phase: { name: 'roll', actor: null },
    deeds: Object.fromEntries(
      OWNABLE_TILES.map((n) => [n, { owner: null, level: 0, mortgaged: false, interestPaidTurn: null }]),
    ),
    bank: { houses: BANK_HOUSES, hotels: BANK_HOTELS, net: 0 },
    pot: 0,
    decks: { suerte: shuffle(deckOrder, rng), cuadrilla: shuffle(deckOrder, rng) },
    debts: [],
    auction: null,
    auctionQueue: [],
    trades: [],
    nextId: 1,
    timeUp: false,
    result: null,
    ledger: [],
    history: [],
    log: [],
  };
  const c: Ctx = { s, rng, events: [] };
  emit(c, { type: 'gameStarted', order: s.players.map((p) => p.id), rolls });
  for (const p of s.players) pay(c, 'banco', p.id, config.initialCash, 'inicio');
  if (config.initialProperties > 0) {
    const pool = shuffle(OWNABLE_TILES, rng);
    for (const p of s.players) {
      const tiles = pool.splice(0, config.initialProperties);
      for (const n of tiles) deedOf(s, n).owner = p.id;
      emit(c, { type: 'dealt', player: p.id, tiles });
    }
  }
  recordHistory(s);
  startTurn(c, s.players[0]!.id, 1, 1);
  advance(c);
  checkInvariants(s);
  return { state: s, events: c.events };
}

/** Aplica una acción sobre una copia. Lanza RuleError si no es legal; el estado de entrada nunca cambia. */
export function applyAction(state: GameState, actor: PlayerId, action: PlayerAction, rng: Rng): Outcome {
  return run(state, rng, (c) => {
    const p = c.s.players.find((x) => x.id === actor);
    if (!p) return fail('No participas en esta partida.');
    if (p.bankrupt) return fail('Ya no participas en la partida.');
    checkTiles(action);
    playerAction(c, p, action);
  });
}

/** Ninguna acción puede referirse a una casilla que no tenga escritura. */
function checkTiles(action: PlayerAction) {
  const tiles =
    action.type === 'proposeTrade'
      ? [...action.give.tiles, ...action.want.tiles]
      : 'tile' in action
        ? [action.tile]
        : [];
  if (!tiles.every((n) => OWNABLE_TILES.includes(n))) fail('Esa casilla no es una propiedad.');
}

/** Acciones del servidor: temporizadores y final por tiempo. */
export function applySystem(state: GameState, action: SystemAction, rng: Rng): Outcome {
  return run(state, rng, (c) => {
    if (action.type === 'closeAuction') closeAuction(c);
    else if (action.type === 'timeUp') {
      if (!c.s.timeUp) {
        c.s.timeUp = true;
        emit(c, { type: 'timeUp' });
      }
    } else timeout(c);
  });
}

function run(state: GameState, rng: Rng, fn: (c: Ctx) => void): Outcome {
  if (state.result) fail('La partida ha terminado.');
  const c: Ctx = { s: structuredClone(state), rng, events: [] };
  fn(c);
  advance(c);
  pruneTrades(c);
  c.s.version++;
  checkInvariants(c.s);
  return { state: c.s, events: c.events };
}

function timeout(c: Ctx) {
  const { s } = c;
  if (s.phase.name === 'auction') return closeAuction(c);
  const p = playerOf(s, s.phase.actor!);
  switch (s.phase.name) {
    case 'roll':
      return playerAction(c, p, { type: 'roll' });
    case 'buy':
      return playerAction(c, p, { type: 'decline' });
    case 'manage':
      return playerAction(c, p, { type: 'endTurn' });
    case 'debt':
      return playerAction(c, p, { type: canDeclareBankruptcy(s, p.id) ? 'bankrupt' : 'autoLiquidate' });
    case 'over':
      return;
  }
}

function playerAction(c: Ctx, p: Player, action: PlayerAction) {
  const { s } = c;
  const requirePhase = (name: PhaseName) => {
    if (s.phase.name !== name || (s.phase.actor !== null && s.phase.actor !== p.id))
      fail('Ahora no puedes hacer eso.');
  };
  switch (action.type) {
    case 'roll':
      requirePhase('roll');
      return roll(c, p);
    case 'payJail':
      requirePhase('roll');
      if (!p.inJail) fail('No estás en el Calabozo.');
      if (p.cash < JAIL_FINE) fail('No tienes suficiente dinero para la multa.');
      pay(c, p.id, fineSink(s), JAIL_FINE, 'multa');
      return free(c, p, 'multa');
    case 'useJailCard': {
      requirePhase('roll');
      if (!p.inJail) fail('No estás en el Calabozo.');
      const deck = p.jailCards.shift();
      if (!deck) return fail('No tienes ninguna carta para salir.');
      returnJailCard(s, deck);
      return free(c, p, 'carta');
    }
    case 'buy': {
      requirePhase('buy');
      const t = ownableAt(s.turn.pendingBuy!);
      if (p.cash < t.price) fail('No tienes suficiente dinero.');
      s.turn.pendingBuy = null;
      deedOf(s, t.id).owner = p.id;
      pay(c, p.id, 'banco', t.price, 'compra', t.id);
      return emit(c, { type: 'bought', player: p.id, tile: t.id, price: t.price });
    }
    case 'decline': {
      requirePhase('buy');
      const tile = s.turn.pendingBuy!;
      s.turn.pendingBuy = null;
      emit(c, { type: 'declined', player: p.id, tile });
      if (s.config.rules.subastas) s.auctionQueue.push(tile);
      return;
    }
    case 'bid': {
      check(whyNotBid(s, p.id, action.amount));
      const a = s.auction!;
      a.highBid = action.amount;
      a.highBidder = p.id;
      a.bids = [...a.bids.slice(-11), { player: p.id, amount: action.amount }];
      emit(c, { type: 'bid', player: p.id, amount: action.amount });
      return closeAuctionIfDecided(c);
    }
    case 'pass': {
      const a = s.auction;
      if (!a) return fail('No hay ninguna subasta en marcha.');
      if (a.highBidder === p.id) fail('Tu puja es la más alta: no puedes retirarte.');
      if (a.passed.includes(p.id)) fail('Ya te has retirado.');
      a.passed.push(p.id);
      emit(c, { type: 'auctionPassed', player: p.id });
      return closeAuctionIfDecided(c);
    }
    case 'build':
      return build(c, p, action.tile);
    case 'sellBuilding':
      return sellBuilding(c, p, action.tile);
    case 'sellGroup':
      return sellGroup(c, p, action.tile);
    case 'mortgage':
      return mortgage(c, p, action.tile);
    case 'unmortgage':
      return unmortgage(c, p, action.tile);
    case 'proposeTrade':
      return proposeTrade(c, p, action.to, action.give, action.want);
    case 'acceptTrade':
      return acceptTrade(c, p, action.id);
    case 'rejectTrade':
    case 'cancelTrade': {
      const mine = action.type === 'rejectTrade' ? 'to' : 'from';
      const trade = s.trades.find((t) => t.id === action.id && t[mine] === p.id);
      if (!trade) return fail('Ese trato ya no está disponible.');
      s.trades = s.trades.filter((t) => t.id !== action.id);
      const how = action.type === 'rejectTrade' ? 'rechazado' : 'retirado';
      return emit(c, { type: 'tradeClosed', id: trade.id, from: trade.from, to: trade.to, how });
    }
    case 'autoLiquidate':
      return autoLiquidate(c, p);
    case 'bankrupt': {
      if (!canDeclareBankruptcy(s, p.id)) fail('Todavía puedes reunir el dinero.');
      return eliminate(c, p, s.debts.find((d) => d.debtor === p.id)!.creditor, false);
    }
    case 'resign':
      return eliminate(c, p, s.debts.find((d) => d.debtor === p.id)?.creditor ?? 'banco', true);
    case 'endTurn':
      requirePhase('manage');
      s.turn.over = true;
      return;
  }
}

/** Comprueba la coherencia económica. Un fallo aquí es un error del motor, nunca del jugador. */
export function checkInvariants(s: GameState): void {
  const bad = (m: string): never => {
    throw new Error(`Estado incoherente (v${s.version}): ${m}`);
  };
  let total = s.pot;
  for (const p of s.players) {
    if (!Number.isInteger(p.cash) || p.cash < 0) bad(`saldo de ${p.name}: ${p.cash}`);
    if (p.bankrupt && (p.cash !== 0 || p.jailCards.length > 0))
      bad(`${p.name} conserva bienes tras la bancarrota`);
    if (!Number.isInteger(p.position) || p.position < 0 || p.position >= BOARD_SIZE) bad('posición');
    total += p.cash;
  }
  if (total !== s.bank.net) bad(`circulan ${total} pero la Banca ha emitido ${s.bank.net}`);
  if (!Number.isInteger(s.pot) || s.pot < 0) bad(`bote ${s.pot}`);

  let houses = s.bank.houses;
  let hotels = s.bank.hotels;
  for (const n of OWNABLE_TILES) {
    const d = deedOf(s, n);
    if (d.owner && !s.players.some((p) => p.id === d.owner && !p.bankrupt)) bad(`dueño inexistente en ${n}`);
    if (!Number.isInteger(d.level) || d.level < 0 || d.level > HOTEL_LEVEL) bad(`nivel ${d.level} en ${n}`);
    if (d.level > 0 && !siblings(n).every((x) => deedOf(s, x).owner === d.owner && !deedOf(s, x).mortgaged))
      bad(`edificios sin grupo completo en ${n}`);
    if (d.level === HOTEL_LEVEL) hotels++;
    else houses += d.level;
  }
  if (houses !== BANK_HOUSES || hotels !== BANK_HOTELS || s.bank.houses < 0 || s.bank.hotels < 0)
    bad(`edificios ${houses}/${hotels}`);

  for (const deck of ['suerte', 'cuadrilla'] as const) {
    const held = s.players.reduce((k, p) => k + p.jailCards.filter((d) => d === deck).length, 0);
    if (s.decks[deck].length + held !== DECK_SIZE || new Set(s.decks[deck]).size !== s.decks[deck].length)
      bad(`mazo ${deck}`);
  }
  if (s.auction?.highBidder && playerOf(s, s.auction.highBidder).cash < s.auction.highBid)
    bad('puja sin fondos');
}

export function publicState(s: GameState): PublicState {
  const { decks: _decks, phaseKey: _phaseKey, ...rest } = s;
  return { ...rest, ledger: s.ledger.slice(-80), log: s.log.slice(-40) };
}
