import { type GameEvent, MAP_IDS, type MapId, type PlayerAction, type PublicState } from '@fp/game-engine';
import { z } from 'zod';
import { COLOR_IDS, TOKEN_IDS } from './catalog.ts';
import { ANIMATION_SPEEDS } from './timing.ts';

const id = z.string().min(1).max(64);
const tile = z.int().min(0).max(39);
const cash = z.int().min(0).max(1_000_000);

const tradeSide = z.strictObject({
  cash,
  tiles: z.array(tile).max(28),
  jailCards: z.int().min(0).max(2),
});

const simple = <T extends string>(type: T) => z.strictObject({ type: z.literal(type) });
const onTile = <T extends string>(type: T) => z.strictObject({ type: z.literal(type), tile });
const onTrade = <T extends string>(type: T) => z.strictObject({ type: z.literal(type), id: z.int().min(0) });

export const playerActionSchema = z.discriminatedUnion('type', [
  simple('roll'),
  simple('payJail'),
  simple('useJailCard'),
  simple('buy'),
  simple('decline'),
  simple('pass'),
  simple('autoLiquidate'),
  simple('bankrupt'),
  simple('resign'),
  simple('endTurn'),
  z.strictObject({ type: z.literal('bid'), amount: cash }),
  onTile('build'),
  onTile('sellBuilding'),
  onTile('sellGroup'),
  onTile('mortgage'),
  onTile('unmortgage'),
  z.strictObject({ type: z.literal('proposeTrade'), to: id, give: tradeSide, want: tradeSide }),
  onTrade('acceptTrade'),
  onTrade('rejectTrade'),
  onTrade('cancelTrade'),
]) satisfies z.ZodType<PlayerAction>;

export const configSchema = z.strictObject({
  /** Las partidas guardadas antes de haber varios mapas no lo traen: son de Bilbao. */
  map: z.enum(MAP_IDS).default('bilbao'),
  mode: z.enum(['largo', 'rapido']),
  initialCash: z.int().min(500).max(10_000),
  timeLimitMin: z.int().min(5).max(600).nullable(),
  turnSeconds: z.int().min(15).max(600).nullable(),
  auctionSeconds: z.int().min(5).max(60),
  victory: z.enum(['ultimo', 'primera-bancarrota']),
  initialProperties: z.int().min(0).max(4),
  jailMaxTurns: z.int().min(1).max(3),
  rules: z.strictObject({
    bote: z.boolean(),
    subastas: z.boolean(),
    dobleSalida: z.boolean(),
    construccionUniforme: z.boolean(),
    alquilerEnCalabozo: z.boolean(),
  }),
});

export const playerNameSchema = z
  .string()
  .trim()
  .min(1, 'Escribe tu nombre.')
  .max(14, 'Como mucho 14 letras.')
  .regex(/^[\p{L}\p{N} .'’·-]+$/u, 'Usa solo letras, números y espacios.');

export const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{4}$/, 'El código tiene 4 letras.');

const speed = z.literal([...ANIMATION_SPEEDS]);
const none = z.strictObject({});
const byGame = z.strictObject({ gameId: id });

/** Todas las peticiones cliente → servidor. */
export const requests = {
  'host:list': none,
  'host:create': z.strictObject({ config: configSchema }),
  'host:open': byGame,
  'host:close': none,
  'host:delete': byGame,
  'host:export': byGame,
  'host:import': z.strictObject({ data: z.string().max(3_000_000) }),
  'host:config': z.strictObject({ config: configSchema }),
  'host:start': none,
  'host:bot': none,
  'host:kick': z.strictObject({ playerId: id }),
  'host:skip': none,
  'host:speed': z.strictObject({ speed }),
  'screen:watch': z.strictObject({ code: codeSchema }),
  'player:peek': z.strictObject({ code: codeSchema }),
  'player:join': z.strictObject({ code: codeSchema, name: playerNameSchema }),
  'player:resume': z.strictObject({ gameId: id, playerId: id, secret: z.string().max(128) }),
  'player:claim': z.strictObject({ code: codeSchema, playerId: id, pin: z.string().regex(/^\d{4}$/) }),
  'player:seat': z.strictObject({
    name: playerNameSchema.optional(),
    token: z.enum(TOKEN_IDS).nullable().optional(),
    color: z.enum(COLOR_IDS).optional(),
    ready: z.boolean().optional(),
  }),
  'player:leave': none,
  'game:pause': z.strictObject({ paused: z.boolean() }),
  'game:action': z.strictObject({
    /** Identificador único de la petición: repetirla no repite su efecto. */
    actionId: z.string().min(8).max(64),
    phaseSeq: z.int().min(0),
    action: playerActionSchema,
  }),
} as const;
export type Op = keyof typeof requests;
export type RequestData<K extends Op> = z.input<(typeof requests)[K]>;

export interface GameSummary {
  id: string;
  code: string;
  status: RoomStatus;
  map: MapId;
  mode: 'largo' | 'rapido';
  createdAt: number;
  updatedAt: number;
  elapsedMs: number;
  round: number;
  players: { name: string; token: string | null; color: string }[];
  winner: string | null;
}
export interface Credentials {
  gameId: string;
  playerId: string;
  secret: string;
  pin: string;
}
export interface PeekResult {
  gameId: string;
  status: RoomStatus;
  seats: SeatView[];
}
export interface Responses {
  'host:list': { games: GameSummary[] };
  'host:create': { gameId: string };
  'host:open': { gameId: string };
  'host:close': null;
  'host:delete': null;
  'host:export': { filename: string; data: string };
  'host:import': { gameId: string };
  'host:config': null;
  'host:start': null;
  'host:bot': null;
  'host:kick': null;
  'host:skip': null;
  'host:speed': null;
  'screen:watch': { gameId: string };
  'player:peek': PeekResult;
  'player:join': Credentials;
  'player:resume': Credentials;
  'player:claim': Credentials;
  'player:seat': null;
  'player:leave': null;
  'game:pause': null;
  'game:action': { duplicate: boolean };
}
export type ErrorCode =
  'invalid' | 'forbidden' | 'not-found' | 'rule' | 'stale' | 'paused' | 'rate' | 'internal';
export type Reply<K extends Op = Op> =
  { ok: true; data: Responses[K] } | { ok: false; code: ErrorCode; message: string };

export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface SeatView {
  id: string;
  name: string;
  token: string | null;
  color: string;
  ready: boolean;
  /** Lo juega el servidor: no tiene móvil ni PIN. */
  bot: boolean;
  connected: boolean;
}

export interface RoomView {
  id: string;
  code: string;
  status: RoomStatus;
  paused: boolean;
  /** Pausa automática porque no queda ningún móvil conectado. */
  config: z.output<typeof configSchema>;
  seats: SeatView[];
  speed: number;
  game: PublicState | null;
  /** Tiempo de juego efectivo, sin pausas. */
  elapsedMs: number;
  /** Milisegundos que quedan para decidir; null sin temporizador. */
  deadlineIn: number | null;
}

/** Servidor → cliente. `seq` crece con cada difusión: lo atrasado se descarta. */
export interface SyncMessage {
  seq: number;
  room: RoomView;
  events: GameEvent[];
  /** PIN de recuperación por jugador; solo se envía al anfitrión. */
  pins?: Record<string, string>;
}

export interface ServerInfo {
  addresses: { address: string; name: string }[];
  port: number;
  version: string;
  wsl: boolean;
  isHost: boolean;
}

/** Acciones ligadas a la decisión pendiente: se rechazan si la partida ya ha avanzado. */
export const PHASE_BOUND: ReadonlySet<PlayerAction['type']> = new Set([
  'roll',
  'payJail',
  'useJailCard',
  'buy',
  'decline',
  'bid',
  'pass',
  'autoLiquidate',
  'bankrupt',
  'endTurn',
]);
