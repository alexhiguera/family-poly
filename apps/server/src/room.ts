import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import {
  applyAction,
  applySystem,
  checkInvariants,
  createGame,
  type GameConfig,
  type GameEvent,
  type GameState,
  type PlayerAction,
  publicState,
  type Rng,
  RuleError,
  type SystemAction,
} from '@fp/game-engine';
import {
  BOT_NAMES,
  COLOR_IDS,
  type Credentials,
  configSchema,
  type ErrorCode,
  eventsDuration,
  type GameSummary,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PHASE_BOUND,
  type RequestData,
  type RoomStatus,
  type RoomView,
  TOKEN_IDS,
} from '@fp/shared';
import { z } from 'zod';
import { botAction } from './bot.ts';
import { gameStateSchema } from './stateSchema.ts';
import type { Store } from './store.ts';

/** Azar criptográfico: los dados no se pueden predecir desde los clientes. */
export const secureRng: Rng = { int: (max) => randomInt(max) };

export class RequestError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const seatSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(40),
  token: z.enum(TOKEN_IDS).nullable(),
  color: z.enum(COLOR_IDS),
  ready: z.boolean(),
  pin: z.string().regex(/^\d{4}$/),
  /** SHA-256 de los secretos de los dispositivos autorizados. */
  secrets: z.array(z.string().max(64)).max(8),
  bot: z.boolean().default(false),
});
type Seat = z.infer<typeof seatSchema>;

const roomSchema = z.object({
  id: z.string().min(1).max(64),
  code: z.string().regex(/^[A-Z]{4}$/),
  status: z.enum(['lobby', 'playing', 'finished']),
  paused: z.boolean(),
  config: configSchema,
  speed: z.number().min(0.5).max(4),
  seats: z.array(seatSchema).max(MAX_PLAYERS),
  game: gameStateSchema.nullable(),
  elapsedMs: z.number().min(0),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Últimas peticiones aplicadas, para no repetirlas tras una reconexión o un reinicio. */
  recent: z.array(z.string().max(140)).max(200),
});
export type RoomData = z.infer<typeof roomSchema>;

const RECENT_LIMIT = 120;
const AUTOSAVE_MS = 15_000;
const IDLE_PAUSE_MS = 12_000;
const RECONNECT_GRACE_MS = 45_000;
/** Pausa antes de cada jugada de un bot, para que se pueda seguir. */
const BOT_THINK_MS = 900;
const EXPORT_FORMAT = 'family-poly';

const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');
const newPin = () => String(randomInt(10_000)).padStart(4, '0');
/** Sin vocales ni letras confusas: códigos fáciles de dictar que no forman palabras. */
const CODE_LETTERS = 'BCDFGHJKLMNPRSTVXZ';
export const newCode = () =>
  Array.from({ length: 4 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');

/** Lee una sala guardada y comprueba que es coherente; lanza si no lo es. */
export function parseRoom(json: string): RoomData {
  const data = roomSchema.parse(JSON.parse(json));
  if (data.game) checkInvariants(data.game);
  if ((data.status === 'lobby') !== (data.game === null)) throw new Error('Estado de sala incoherente');
  return data;
}

/** Interpreta un archivo exportado y lo convierte en una partida nueva e independiente. */
export function parseExport(json: string): RoomData {
  const file = z.object({ format: z.literal(EXPORT_FORMAT), version: z.literal(1), room: z.unknown() });
  const { room } = file.parse(JSON.parse(json));
  const base = room as Record<string, unknown>;
  const seats = z.array(z.looseObject({})).max(MAX_PLAYERS).parse(base.seats);
  const now = Date.now();
  const data = parseRoom(
    JSON.stringify({
      ...base,
      id: randomUUID(),
      code: newCode(),
      createdAt: now,
      updatedAt: now,
      recent: [],
      seats: seats.map((s) => ({ ...s, pin: newPin(), secrets: [] })),
    }),
  );
  if (data.status === 'playing') data.paused = true;
  return data;
}

export interface RoomHooks {
  /** Se llama después de guardar cada cambio. */
  onChange(room: Room, events: GameEvent[]): void;
  now?: () => number;
  rng?: Rng;
}

/** Una partida viva: asientos, conexiones, temporizadores y persistencia. Es la única que modifica el estado. */
export class Room {
  private readonly connections = new Map<string, number>();
  /** Pantallas que están mirando la partida. */
  screens = 0;
  /** Momento en el que terminan las animaciones y los bots pueden pensar. */
  private settledAt: number;
  private deadline: number | null = null;
  private lastTick: number;
  private lastSave: number;
  private idleSince: number | null = null;
  private readonly now: () => number;
  private readonly rng: Rng;

  constructor(
    readonly data: RoomData,
    private readonly store: Store,
    private readonly hooks: RoomHooks,
  ) {
    this.now = hooks.now ?? Date.now;
    this.rng = hooks.rng ?? secureRng;
    this.lastTick = this.now();
    this.lastSave = this.now();
    this.settledAt = this.now();
    this.resetDeadline([]);
  }

  static create(config: GameConfig, code: string, store: Store, hooks: RoomHooks): Room {
    const now = (hooks.now ?? Date.now)();
    const room = new Room(
      {
        id: randomUUID(),
        code,
        status: 'lobby',
        paused: false,
        config,
        speed: 1,
        seats: [],
        game: null,
        elapsedMs: 0,
        createdAt: now,
        updatedAt: now,
        recent: [],
      },
      store,
      hooks,
    );
    room.save();
    return room;
  }

  // ── Vistas ──────────────────────────────────────────────────────────────

  view(): RoomView {
    const { data } = this;
    return {
      id: data.id,
      code: data.code,
      status: data.status,
      paused: data.paused,
      config: data.config,
      speed: data.speed,
      seats: data.seats.map(({ id, name, token, color, ready, bot }) => ({
        id,
        name,
        token,
        color,
        ready,
        bot,
        connected: bot || this.isConnected(id),
      })),
      game: data.game ? publicState(data.game) : null,
      elapsedMs: Math.round(data.elapsedMs),
      deadlineIn: this.deadline === null || data.paused ? null : Math.max(0, this.deadline - this.now()),
    };
  }

  pins(): Record<string, string> {
    return Object.fromEntries(this.data.seats.filter((s) => !s.bot).map((s) => [s.id, s.pin]));
  }

  private summary(): GameSummary {
    const { data } = this;
    return {
      id: data.id,
      code: data.code,
      status: data.status,
      map: data.config.map,
      mode: data.config.mode,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      elapsedMs: Math.round(data.elapsedMs),
      round: data.game?.turn.round ?? 0,
      players: data.seats.map(({ name, token, color }) => ({ name, token, color })),
      winner: data.seats.find((s) => s.id === data.game?.result?.winner)?.name ?? null,
    };
  }

  exportJson(): string {
    const { recent: _recent, seats, ...rest } = this.data;
    const clean = seats.map(({ secrets: _secrets, pin: _pin, ...seat }) => seat);
    return JSON.stringify({
      format: EXPORT_FORMAT,
      version: 1,
      exportedAt: new Date(this.now()).toISOString(),
      room: { ...rest, seats: clean },
    });
  }

  // ── Persistencia ────────────────────────────────────────────────────────

  private save(record?: { actor: string; action: PlayerAction | SystemAction }, snapshot = false) {
    const { data } = this;
    data.updatedAt = this.now();
    this.lastSave = data.updatedAt;
    this.store.save(
      {
        id: data.id,
        code: data.code,
        status: data.status,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
        data: JSON.stringify(data),
        summary: JSON.stringify(this.summary()),
      },
      record && data.game
        ? { version: data.game.version, actor: record.actor, action: JSON.stringify(record.action) }
        : undefined,
      snapshot,
    );
  }

  private changed(events: GameEvent[] = []) {
    this.hooks.onChange(this, events);
  }

  // ── Vestíbulo ───────────────────────────────────────────────────────────

  private requireLobby() {
    if (this.data.status !== 'lobby') throw new RequestError('forbidden', 'La partida ya ha empezado.');
  }

  private seat(playerId: string): Seat {
    const seat = this.data.seats.find((s) => s.id === playerId);
    if (!seat) throw new RequestError('not-found', 'Ese jugador no está en la partida.');
    return seat;
  }

  private assertNameFree(name: string, except?: string) {
    const key = name.toLocaleLowerCase('es');
    if (this.data.seats.some((s) => s.id !== except && s.name.toLocaleLowerCase('es') === key))
      throw new RequestError('invalid', 'Ya hay alguien con ese nombre.');
  }

  private grant(seat: Seat): Credentials {
    const secret = randomBytes(24).toString('base64url');
    seat.secrets = [...seat.secrets.slice(-4), hash(secret)];
    return { gameId: this.data.id, playerId: seat.id, secret, pin: seat.pin };
  }

  private addSeat(name: string, bot: boolean): Seat {
    this.requireLobby();
    const { seats } = this.data;
    if (seats.length >= MAX_PLAYERS) throw new RequestError('forbidden', 'La partida está completa.');
    this.assertNameFree(name);
    const tokens = TOKEN_IDS.filter((t) => !seats.some((s) => s.token === t));
    const seat: Seat = {
      id: randomUUID(),
      name,
      token: bot ? tokens[this.rng.int(tokens.length)]! : null,
      color: COLOR_IDS.find((c) => !seats.some((s) => s.color === c))!,
      ready: bot,
      pin: newPin(),
      secrets: [],
      bot,
    };
    seats.push(seat);
    return seat;
  }

  /** Sienta a un jugador que maneja el propio servidor. */
  addBot() {
    const name = BOT_NAMES.find((n) => !this.data.seats.some((s) => s.name === n));
    this.addSeat(name ?? 'Bot', true);
    this.save();
    this.changed();
  }

  join(name: string): Credentials {
    const seat = this.addSeat(name, false);
    const credentials = this.grant(seat);
    this.save();
    this.changed();
    return credentials;
  }

  resume(playerId: string, secret: string): Credentials {
    const seat = this.data.seats.find((s) => s.id === playerId);
    const given = Buffer.from(hash(secret));
    if (!seat?.secrets.some((h) => h.length === given.length && timingSafeEqual(Buffer.from(h), given)))
      throw new RequestError('forbidden', 'No se ha podido recuperar tu sesión.');
    return { gameId: this.data.id, playerId, secret, pin: seat.pin };
  }

  /** Recupera un asiento desde otro móvil con el PIN. */
  claim(playerId: string, pin: string): Credentials {
    const seat = this.seat(playerId);
    if (seat.bot || seat.pin !== pin) throw new RequestError('forbidden', 'El PIN no es correcto.');
    const credentials = this.grant(seat);
    this.save();
    return credentials;
  }

  updateSeat(playerId: string, change: RequestData<'player:seat'>) {
    this.requireLobby();
    const seat = this.seat(playerId);
    const taken = (key: 'token' | 'color', value: string) =>
      this.data.seats.some((s) => s.id !== playerId && s[key] === value);
    if (change.name !== undefined) this.assertNameFree(change.name, playerId);
    if (change.token && taken('token', change.token))
      throw new RequestError('invalid', 'Esa ficha ya la ha elegido otra persona.');
    if (change.color && taken('color', change.color))
      throw new RequestError('invalid', 'Ese color ya está elegido.');
    const token = change.token === undefined ? seat.token : change.token;
    if (change.ready && !token) throw new RequestError('invalid', 'Elige antes una ficha.');
    if (change.name !== undefined) seat.name = change.name;
    if (change.color) seat.color = change.color;
    seat.token = token;
    seat.ready = token !== null && (change.ready ?? seat.ready);
    this.save();
    this.changed();
  }

  removeSeat(playerId: string) {
    this.requireLobby();
    this.seat(playerId);
    this.data.seats = this.data.seats.filter((s) => s.id !== playerId);
    this.connections.delete(playerId);
    this.save();
    this.changed();
  }

  setConfig(config: GameConfig) {
    this.requireLobby();
    this.data.config = config;
    this.save();
    this.changed();
  }

  setSpeed(speed: number) {
    this.data.speed = speed;
    this.save();
    this.changed();
  }

  start() {
    this.requireLobby();
    const { seats } = this.data;
    if (seats.length < MIN_PLAYERS) throw new RequestError('invalid', 'Hacen falta al menos 2 jugadores.');
    if (!seats.every((s) => s.ready && s.token))
      throw new RequestError('invalid', 'Todavía hay jugadores sin preparar.');
    const { state, events } = createGame({
      id: this.data.id,
      seats: seats.map((s) => ({ id: s.id, name: s.name, token: s.token!, color: s.color })),
      config: this.data.config,
      rng: this.rng,
    });
    this.data.game = state;
    this.data.status = 'playing';
    this.data.elapsedMs = 0;
    this.lastTick = this.now();
    this.settle(events);
    this.resetDeadline(events);
    this.save(undefined, true);
    this.changed(events);
  }

  // ── Partida ─────────────────────────────────────────────────────────────

  act(playerId: string, req: RequestData<'game:action'>): { duplicate: boolean } {
    const key = `${playerId}:${req.actionId}`;
    if (this.data.recent.includes(key)) return { duplicate: true };
    const { game, paused, status } = this.data;
    if (!game || status !== 'playing') throw new RequestError('forbidden', 'La partida no está en marcha.');
    if (paused) throw new RequestError('paused', 'La partida está en pausa.');
    if (PHASE_BOUND.has(req.action.type) && req.phaseSeq !== game.phaseSeq)
      throw new RequestError('stale', 'La partida ya ha avanzado.');
    this.commit(() => applyAction(game, playerId, req.action, this.rng), playerId, req.action, key);
    return { duplicate: false };
  }

  /** Resuelve la decisión pendiente cuando se agota el tiempo o el anfitrión salta a alguien ausente. */
  skip() {
    const { game } = this.data;
    if (!game || this.data.status !== 'playing')
      throw new RequestError('forbidden', 'La partida no está en marcha.');
    this.system({ type: 'timeout' });
  }

  private system(action: SystemAction) {
    const { game } = this.data;
    if (game) this.commit(() => applySystem(game, action, this.rng), 'servidor', action);
  }

  private commit(
    run: () => { state: GameState; events: GameEvent[] },
    actor: string,
    action: PlayerAction | SystemAction,
    key?: string,
  ) {
    const previous = { game: this.data.game!, recent: this.data.recent, status: this.data.status };
    let result: { state: GameState; events: GameEvent[] };
    try {
      result = run();
    } catch (e) {
      if (e instanceof RuleError) throw new RequestError('rule', e.message);
      throw e;
    }
    const { state, events } = result;
    this.data.game = state;
    if (key) this.data.recent = [...previous.recent.slice(1 - RECENT_LIMIT), key];
    if (state.result) this.data.status = 'finished';
    try {
      this.save({ actor, action }, state.turn.round !== previous.game.turn.round);
    } catch (e) {
      // Si no se puede guardar, la acción no ha ocurrido.
      Object.assign(this.data, previous);
      throw e;
    }
    this.settle(events);
    if (state.phaseSeq !== previous.game.phaseSeq || events.some((e) => e.type === 'bid'))
      this.resetDeadline(events);
    this.changed(events);
  }

  private settle(events: GameEvent[]) {
    this.settledAt = Math.max(this.settledAt, this.now()) + eventsDuration(events, this.data.speed);
  }

  /** Juega el primer bot que tenga algo que decidir; como mucho una acción cada vez. */
  private playBots(now: number) {
    const { game, seats, speed } = this.data;
    if (!game || now < this.settledAt + BOT_THINK_MS / speed) return;
    for (const { id, bot } of seats) {
      const action = bot ? botAction(game, id, this.rng, now - this.settledAt) : null;
      if (!action) continue;
      try {
        this.commit(() => applyAction(game, id, action, this.rng), id, action);
      } catch (e) {
        if (!(e instanceof RequestError)) throw e;
        // No debería ocurrir; si ocurre, la partida sigue como si se le hubiera agotado el tiempo.
        console.error(`[bots] ${this.data.id}: ${action.type} no es válida:`, e.message);
        this.settledAt = now + 5000;
        if (game.phase.actor === id) this.system({ type: 'timeout' });
      }
      return;
    }
  }

  /** Si queda alguien en juego con móvil, la partida lo espera; si solo quedan bots, basta con una pantalla. */
  private abandoned(): boolean {
    if (this.connections.size > 0) return false;
    const { seats, game } = this.data;
    const people = seats.some((s) => !s.bot && !game?.players.find((p) => p.id === s.id)?.bankrupt);
    return people || this.screens === 0;
  }

  private resetDeadline(events: GameEvent[]) {
    const { game, config } = this.data;
    this.deadline = null;
    if (!game || game.result) return;
    const seconds = game.phase.name === 'auction' ? config.auctionSeconds : config.turnSeconds;
    // El tiempo empieza a contar cuando terminan las animaciones.
    if (seconds !== null)
      this.deadline = this.now() + eventsDuration(events, this.data.speed) + seconds * 1000;
  }

  setPaused(paused: boolean) {
    if (this.data.status !== 'playing') throw new RequestError('forbidden', 'La partida no está en marcha.');
    if (this.data.paused === paused) return;
    this.data.paused = paused;
    this.lastTick = this.now();
    this.idleSince = null;
    this.settledAt = this.now();
    if (!paused) this.resetDeadline([]);
    this.save();
    this.changed();
  }

  /** Reloj de la sala; el servidor lo llama varias veces por segundo. */
  tick() {
    const now = this.now();
    const delta = now - this.lastTick;
    this.lastTick = now;
    const { data } = this;
    if (data.status !== 'playing' || data.paused || !data.game) return;

    if (this.abandoned()) {
      this.idleSince ??= now;
      if (now - this.idleSince > IDLE_PAUSE_MS) return this.setPaused(true);
    } else this.idleSince = null;

    // Un salto grande significa que el equipo ha estado suspendido: ese tiempo no se ha jugado.
    if (delta > 0 && delta < 5000) data.elapsedMs += delta;
    else if (this.deadline !== null) this.deadline += delta;

    const { timeLimitMin } = data.config;
    if (timeLimitMin !== null && !data.game.timeUp && data.elapsedMs >= timeLimitMin * 60_000)
      return this.system({ type: 'timeUp' });
    if (this.deadline !== null && now >= this.deadline)
      return this.system({ type: data.game.phase.name === 'auction' ? 'closeAuction' : 'timeout' });
    this.playBots(now);
    if (now - this.lastSave > AUTOSAVE_MS) this.save();
  }

  // ── Conexiones ──────────────────────────────────────────────────────────

  isConnected(playerId: string): boolean {
    return (this.connections.get(playerId) ?? 0) > 0;
  }

  connect(playerId: string) {
    const count = this.connections.get(playerId) ?? 0;
    this.connections.set(playerId, count + 1);
    if (count === 0) this.changed();
  }

  disconnect(playerId: string) {
    const count = this.connections.get(playerId) ?? 0;
    if (count > 1) {
      this.connections.set(playerId, count - 1);
      return;
    }
    if (!this.connections.delete(playerId)) return;
    // Margen para volver si se corta justo cuando le tocaba decidir.
    if (this.deadline !== null && this.data.game?.phase.actor === playerId)
      this.deadline = Math.max(this.deadline, this.now() + RECONNECT_GRACE_MS);
    this.changed();
  }

  get status(): RoomStatus {
    return this.data.status;
  }

  /** Guarda lo pendiente (tiempo de juego) antes de descargar la sala. */
  flush() {
    this.save();
  }
}
