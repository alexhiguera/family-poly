import type { DeckId } from './board.ts';
import type { MapId } from './maps.ts';

export type PlayerId = string;
export type Dice = readonly [number, number];
/** Sumideros y fuentes de dinero que no son jugadores. */
export type Purse = PlayerId | 'banco' | 'bote';

export interface GameRules {
  /** Impuestos y multas alimentan un fondo que cobra quien cae en el Aparcamiento. */
  bote: boolean;
  /** Si alguien no compra una propiedad libre, sale a subasta. */
  subastas: boolean;
  /** Caer justo en la Salida paga el doble. */
  dobleSalida: boolean;
  /** Las casas se reparten de manera uniforme en el grupo. */
  construccionUniforme: boolean;
  /** Se cobran alquileres estando en el Calabozo. */
  alquilerEnCalabozo: boolean;
}

export interface GameConfig {
  /** Ciudad del tablero: solo cambia nombres, textos y decorado. */
  map: MapId;
  mode: 'largo' | 'rapido';
  initialCash: number;
  /** Minutos de juego efectivo; null = sin límite. */
  timeLimitMin: number | null;
  /** Segundos por decisión; null = sin temporizador. */
  turnSeconds: number | null;
  auctionSeconds: number;
  victory: 'ultimo' | 'primera-bancarrota';
  /** Propiedades repartidas al azar a cada jugador al empezar. */
  initialProperties: number;
  /** Intentos de sacar dobles antes de pagar la multa obligatoria. */
  jailMaxTurns: number;
  rules: GameRules;
}

export interface Seat {
  id: PlayerId;
  name: string;
  token: string;
  color: string;
}

export interface PlayerStats {
  laps: number;
  rentPaid: number;
  rentReceived: number;
  biggestRent: number;
  jailVisits: number;
  doubles: number;
  auctionsWon: number;
  trades: number;
}

export interface Player extends Seat {
  cash: number;
  position: number;
  inJail: boolean;
  jailTurns: number;
  jailCards: DeckId[];
  bankrupt: boolean;
  /** Puesto final: 1 = victoria. */
  place: number | null;
  stats: PlayerStats;
}

export interface Deed {
  owner: PlayerId | null;
  /** 0-4 casas, 5 = hotel. */
  level: number;
  mortgaged: boolean;
  /** Turno en el que ya se pagó el 10 % al recibirla hipotecada. */
  interestPaidTurn: number | null;
}

export type DebtReason = MoneyReason;
export interface Debt {
  id: number;
  debtor: PlayerId;
  creditor: Purse;
  amount: number;
  reason: DebtReason;
  tile: number | null;
}

export interface Auction {
  tile: number;
  highBid: number;
  highBidder: PlayerId | null;
  passed: PlayerId[];
  bids: { player: PlayerId; amount: number }[];
}

export interface TradeSide {
  cash: number;
  tiles: number[];
  jailCards: number;
}
export interface Trade {
  id: number;
  from: PlayerId;
  to: PlayerId;
  give: TradeSide;
  want: TradeSide;
}

export type PhaseName = 'roll' | 'buy' | 'auction' | 'debt' | 'manage' | 'over';
export interface Phase {
  name: PhaseName;
  /** Quién debe decidir; null en subastas y al terminar. */
  actor: PlayerId | null;
}

export interface TurnState {
  number: number;
  round: number;
  playerId: PlayerId;
  mustRoll: boolean;
  rolls: number;
  doubles: number;
  lastDice: Dice | null;
  pendingBuy: number | null;
  pendingMove: number | null;
  over: boolean;
}

export type MoneyReason =
  | 'inicio'
  | 'salida'
  | 'compra'
  | 'subasta'
  | 'alquiler'
  | 'impuesto'
  | 'multa'
  | 'carta'
  | 'construccion'
  | 'venta'
  | 'hipoteca'
  | 'deshipoteca'
  | 'interes'
  | 'trato'
  | 'bote'
  | 'bancarrota';

export interface LedgerEntry {
  n: number;
  turn: number;
  from: Purse;
  to: Purse;
  amount: number;
  reason: MoneyReason;
  tile: number | null;
}

export type EventBody =
  | { type: 'gameStarted'; order: PlayerId[]; rolls: { player: PlayerId; dice: Dice }[] }
  | { type: 'dealt'; player: PlayerId; tiles: number[] }
  | { type: 'turnStarted'; player: PlayerId; turn: number }
  | { type: 'diceRolled'; player: PlayerId; dice: Dice; double: boolean; inJail: boolean }
  | { type: 'moved'; player: PlayerId; from: number; to: number; steps: number }
  | { type: 'landed'; player: PlayerId; tile: number }
  | { type: 'money'; from: Purse; to: Purse; amount: number; reason: MoneyReason; tile: number | null }
  | { type: 'bought'; player: PlayerId; tile: number; price: number }
  | { type: 'declined'; player: PlayerId; tile: number }
  | { type: 'cardDrawn'; player: PlayerId; deck: DeckId; card: number }
  | { type: 'jailed'; player: PlayerId; reason: 'casilla' | 'carta' | 'dobles' }
  | { type: 'freed'; player: PlayerId; how: 'multa' | 'carta' | 'dobles' }
  | { type: 'jailStay'; player: PlayerId; attempts: number }
  | { type: 'built'; player: PlayerId; tile: number; level: number }
  | { type: 'buildingSold'; player: PlayerId; tile: number; level: number }
  | { type: 'mortgaged'; player: PlayerId; tile: number }
  | { type: 'unmortgaged'; player: PlayerId; tile: number }
  | { type: 'auctionStarted'; tile: number }
  | { type: 'bid'; player: PlayerId; amount: number }
  | { type: 'auctionPassed'; player: PlayerId }
  | { type: 'auctionEnded'; tile: number; winner: PlayerId | null; amount: number }
  | { type: 'tradeProposed'; trade: Trade }
  | {
      type: 'tradeClosed';
      id: number;
      from: PlayerId;
      to: PlayerId;
      how: 'aceptado' | 'rechazado' | 'retirado';
    }
  | { type: 'debt'; player: PlayerId; creditor: Purse; amount: number }
  | { type: 'potCollected'; player: PlayerId; amount: number }
  | { type: 'bankrupt'; player: PlayerId; creditor: Purse; resigned: boolean }
  | { type: 'timeUp' }
  | { type: 'gameOver'; winner: PlayerId; reason: GameOverReason };

export type GameEvent = EventBody & { n: number };
export type GameOverReason = 'ultimo' | 'primera-bancarrota' | 'tiempo';

export interface RankingEntry {
  player: PlayerId;
  place: number;
  worth: number;
}
export interface GameResult {
  winner: PlayerId;
  reason: GameOverReason;
  ranking: RankingEntry[];
}

export interface GameState {
  schema: 1;
  id: string;
  config: GameConfig;
  /** Aumenta con cada acción aceptada. */
  version: number;
  /** Aumenta cada vez que cambia la decisión pendiente; protege de mensajes repetidos o atrasados. */
  phaseSeq: number;
  phaseKey: string;
  eventSeq: number;
  /** En orden de turno. */
  players: Player[];
  turn: TurnState;
  phase: Phase;
  deeds: Record<number, Deed>;
  bank: { houses: number; hotels: number; net: number };
  pot: number;
  decks: Record<DeckId, number[]>;
  debts: Debt[];
  auction: Auction | null;
  auctionQueue: number[];
  trades: Trade[];
  nextId: number;
  timeUp: boolean;
  result: GameResult | null;
  ledger: LedgerEntry[];
  history: { round: number; worth: Record<PlayerId, number> }[];
  log: GameEvent[];
}

/** Lo que ve cualquier cliente: todo salvo el orden de los mazos. */
export type PublicState = Omit<GameState, 'decks' | 'phaseKey'>;

export type PlayerAction =
  | { type: 'roll' }
  | { type: 'payJail' }
  | { type: 'useJailCard' }
  | { type: 'buy' }
  | { type: 'decline' }
  | { type: 'bid'; amount: number }
  | { type: 'pass' }
  | { type: 'build'; tile: number }
  | { type: 'sellBuilding'; tile: number }
  | { type: 'sellGroup'; tile: number }
  | { type: 'mortgage'; tile: number }
  | { type: 'unmortgage'; tile: number }
  | { type: 'proposeTrade'; to: PlayerId; give: TradeSide; want: TradeSide }
  | { type: 'acceptTrade'; id: number }
  | { type: 'rejectTrade'; id: number }
  | { type: 'cancelTrade'; id: number }
  | { type: 'autoLiquidate' }
  | { type: 'bankrupt' }
  | { type: 'resign' }
  | { type: 'endTurn' };

/** Acciones que solo puede lanzar el servidor. */
export type SystemAction = { type: 'timeout' } | { type: 'closeAuction' } | { type: 'timeUp' };

export interface Rng {
  /** Entero uniforme en [0, max). */
  int(max: number): number;
}

export class RuleError extends Error {
  override readonly name = 'RuleError';
}
