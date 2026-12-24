import type { PlayerAction } from '@fp/game-engine';
import type { ErrorCode, Op, Reply, RequestData, Responses, RoomView, SyncMessage } from '@fp/shared';
import { io, type Socket } from 'socket.io-client';
import { create } from 'zustand';
import { stage } from './stage.ts';

export interface NetState {
  connected: boolean;
  /** Ha habido conexión alguna vez: distingue «conectando» de «reconectando». */
  seen: boolean;
  room: RoomView | null;
  pins: Record<string, string>;
  /** Momento local (performance.now) en que vence la decisión pendiente. */
  deadlineAt: number | null;
  /** Referencia para calcular el tiempo de juego entre mensajes. */
  elapsedBase: { ms: number; at: number };
  /** El anfitrión ha retirado a este jugador o ha borrado la partida. */
  removed: boolean;
}

export const useNet = create<NetState>(() => ({
  connected: false,
  seen: false,
  room: null,
  pins: {},
  deadlineAt: null,
  elapsedBase: { ms: 0, at: 0 },
  removed: false,
}));

export class ApiError extends Error {
  constructor(
    readonly code: ErrorCode | 'offline',
    message: string,
  ) {
    super(message);
  }
}

let socket: Socket | null = null;
let lastSeq = -1;
let rejoin: (() => Promise<unknown>) | null = null;
let ready = false;
const waiting = new Set<() => void>();
const TIMEOUT_MS = 6000;

function setReady(value: boolean) {
  ready = value;
  if (value) {
    for (const resolve of waiting) resolve();
    waiting.clear();
  }
}

const whenReady = (): Promise<void> =>
  ready
    ? Promise.resolve()
    : new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(done);
          reject(new ApiError('offline', 'No hay conexión con el juego. Comprueba la wifi.'));
        }, TIMEOUT_MS);
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        waiting.add(done);
      });

/** Qué hacer al (re)conectar para volver a la sala. */
export const setRejoin = (fn: (() => Promise<unknown>) | null): void => {
  rejoin = fn;
};

export function connect(key?: string): void {
  if (socket) return;
  socket = io({
    transports: ['websocket', 'polling'],
    auth: key ? { key } : {},
    reconnectionDelay: 400,
    reconnectionDelayMax: 2500,
  });
  socket.on('connect', async () => {
    lastSeq = -1;
    try {
      await rejoin?.();
    } catch (e) {
      console.warn('No se ha podido volver a la sala:', e);
    }
    useNet.setState({ connected: true, seen: true });
    setReady(true);
  });
  socket.on('disconnect', () => {
    setReady(false);
    useNet.setState({ connected: false });
  });
  socket.on('sync', receive);
  socket.on('removed', () => {
    stage.reset();
    useNet.setState({ room: null, removed: true });
  });
  // Al volver de segundo plano los móviles tardan en darse cuenta del corte: se comprueba enseguida.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && socket && !socket.connected) socket.connect();
  });
}

function receive(message: SyncMessage) {
  if (message.seq < lastSeq) return;
  lastSeq = message.seq;
  const { room, events, pins } = message;
  const changedRoom = useNet.getState().room?.id !== room.id;
  const now = performance.now();
  useNet.setState((s) => ({
    room,
    pins: pins ?? s.pins,
    deadlineAt: room.deadlineIn === null ? null : now + room.deadlineIn,
    elapsedBase: { ms: room.elapsedMs, at: now },
    removed: false,
  }));
  if (changedRoom) stage.reset();
  if (room.game) stage.push(room.game, events, room.speed);
}

async function send<K extends Op>(op: K, data: RequestData<K>): Promise<Responses[K]> {
  if (!socket) throw new ApiError('offline', 'Sin conexión.');
  let reply: Reply<K>;
  try {
    reply = await socket.timeout(TIMEOUT_MS).emitWithAck('request', op, data);
  } catch {
    throw new ApiError('offline', 'El juego no responde. Comprueba la wifi.');
  }
  if (!reply.ok) throw new ApiError(reply.code, reply.message);
  return reply.data;
}

/** Para usar dentro de `setRejoin`, cuando la sesión aún no está lista. */
export const requestNow = send;

export async function request<K extends Op>(op: K, data: RequestData<K>): Promise<Responses[K]> {
  await whenReady();
  return send(op, data);
}

const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Envía una acción de juego. Si la red falla se reintenta con el mismo identificador: nunca se aplica dos veces. */
export async function act(action: PlayerAction): Promise<void> {
  const game = useNet.getState().room?.game;
  if (!game) throw new ApiError('not-found', 'No hay ninguna partida en marcha.');
  const data = { actionId: newId(), phaseSeq: game.phaseSeq, action };
  for (let attempt = 1; ; attempt++) {
    try {
      await request('game:action', data);
      return;
    } catch (e) {
      if (!(e instanceof ApiError) || e.code !== 'offline' || attempt === 3) throw e;
    }
  }
}

export function leaveRoom(): void {
  rejoin = null;
  stage.reset();
  useNet.setState({ room: null, deadlineAt: null, removed: false });
}
