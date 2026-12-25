import { existsSync } from 'node:fs';
import { join } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { GameEvent, Rng } from '@fp/game-engine';
import {
  type Op,
  type Reply,
  type RequestData,
  type Responses,
  requests,
  type ServerInfo,
  type SyncMessage,
} from '@fp/shared';
import Fastify from 'fastify';
import { Server, type Socket } from 'socket.io';
import { z } from 'zod';
import { isLocalAddress, isWsl, lanAddresses } from './net.ts';
import { RequestError, type Room } from './room.ts';
import { Rooms } from './rooms.ts';
import { Store } from './store.ts';

export interface ServerOptions {
  port: number;
  host?: string;
  /** Carpeta de datos; null = solo en memoria (pruebas). */
  dataDir: string | null;
  /** Carpeta con la web compilada. */
  clientDir?: string;
  version?: string;
  rng?: Rng;
}

interface Session {
  isHost: boolean;
  room: Room | null;
  playerId: string | null;
  tokens: number;
  refilledAt: number;
}

const RATE_PER_SECOND = 15;
const RATE_BURST = 45;
const PIN_ATTEMPTS = 8;
const PIN_WINDOW_MS = 60_000;

export async function startServer(options: ServerOptions) {
  const store = new Store(options.dataDir);
  store.backup();
  const hostKey = store.meta('host-key', () => crypto.randomUUID());
  const app = Fastify({ logger: false, bodyLimit: 1024 });
  const io = new Server(app.server, {
    serveClient: false,
    maxHttpBufferSize: 4_000_000,
    pingInterval: 8000,
    pingTimeout: 7000,
    // Una web ajena abierta en el navegador no puede hablar con el juego.
    allowRequest: (req, done) => {
      const { origin, host } = req.headers;
      done(null, !origin || sameHost(origin, host));
    },
  });
  const sessions = new Map<Socket, Session>();
  const pinFailures = new Map<string, { count: number; since: number }>();
  let seq = 0;

  const rooms = new Rooms(store, {
    onChange: (room, events) => broadcast(room, events),
    ...(options.rng ? { rng: options.rng } : {}),
  });

  function message(room: Room, events: GameEvent[], host: boolean): SyncMessage {
    return { seq, room: room.view(), events, ...(host ? { pins: room.pins() } : {}) };
  }

  function broadcast(room: Room, events: GameEvent[]) {
    seq++;
    for (const [socket, session] of sessions) {
      if (session.room !== room) continue;
      // Quien ha sido retirado de la sala antes de empezar deja de recibirla.
      if (session.playerId && !room.data.seats.some((s) => s.id === session.playerId)) {
        session.room = null;
        session.playerId = null;
        socket.emit('removed');
        continue;
      }
      socket.emit('sync', message(room, events, session.isHost && !session.playerId));
    }
  }

  function leave(session: Session) {
    const { room, playerId } = session;
    session.room = null;
    session.playerId = null;
    if (room && playerId) room.disconnect(playerId);
    else if (room) room.screens--;
  }

  function enter(socket: Socket, session: Session, room: Room, playerId: string | null) {
    if (session.room !== room || session.playerId !== playerId) {
      leave(session);
      session.room = room;
      session.playerId = playerId;
      if (playerId) room.connect(playerId);
      else room.screens++;
    }
    socket.emit('sync', message(room, [], session.isHost && !playerId));
  }

  const needRoom = (s: Session): Room => {
    if (!s.room) throw new RequestError('not-found', 'No estás en ninguna partida.');
    return s.room;
  };
  const needPlayer = (s: Session): [Room, string] => {
    if (!s.playerId) throw new RequestError('forbidden', 'No participas en esta partida.');
    return [needRoom(s), s.playerId];
  };

  function guardPin(address: string) {
    const now = Date.now();
    const entry = pinFailures.get(address);
    if (entry && now - entry.since > PIN_WINDOW_MS) pinFailures.delete(address);
    else if (entry && entry.count >= PIN_ATTEMPTS)
      throw new RequestError('rate', 'Demasiados intentos. Espera un minuto.');
  }

  const handlers: {
    [K in Op]: (data: z.output<(typeof requests)[K]>, session: Session, socket: Socket) => Responses[K];
  } = {
    'host:list': () => ({ games: rooms.list() }),
    'host:create': ({ config }, session, socket) => {
      const room = rooms.create(config);
      enter(socket, session, room, null);
      return { gameId: room.data.id };
    },
    'host:open': ({ gameId }, session, socket) => {
      enter(socket, session, rooms.get(gameId), null);
      return { gameId };
    },
    'host:close': (_data, session) => {
      const { room } = session;
      leave(session);
      if (room?.status === 'playing') room.setPaused(true);
      return null;
    },
    'host:delete': ({ gameId }) => {
      for (const [socket, session] of sessions) {
        if (session.room?.data.id !== gameId) continue;
        session.room = null;
        session.playerId = null;
        socket.emit('removed');
      }
      rooms.delete(gameId);
      return null;
    },
    'host:export': ({ gameId }) => {
      const room = rooms.get(gameId);
      const day = new Date(room.data.createdAt).toISOString().slice(0, 10);
      return { filename: `family-poly-${room.data.code}-${day}.json`, data: room.exportJson() };
    },
    'host:import': ({ data }) => ({ gameId: rooms.import(data).data.id }),
    'host:config': ({ config }, session) => {
      needRoom(session).setConfig(config);
      return null;
    },
    'host:start': (_data, session) => {
      needRoom(session).start();
      return null;
    },
    'host:bot': (_data, session) => {
      needRoom(session).addBot();
      return null;
    },
    'host:kick': ({ playerId }, session) => {
      needRoom(session).removeSeat(playerId);
      return null;
    },
    'host:skip': (_data, session) => {
      needRoom(session).skip();
      return null;
    },
    'host:speed': ({ speed }, session) => {
      needRoom(session).setSpeed(speed);
      return null;
    },
    'screen:watch': ({ code }, session, socket) => {
      const room = rooms.byCode(code);
      enter(socket, session, room, null);
      return { gameId: room.data.id };
    },
    'player:peek': ({ code }) => {
      const { id, status, seats } = rooms.byCode(code).view();
      return { gameId: id, status, seats };
    },
    'player:join': ({ code, name }, session, socket) => {
      const room = rooms.byCode(code);
      const credentials = room.join(name);
      enter(socket, session, room, credentials.playerId);
      return credentials;
    },
    'player:resume': ({ gameId, playerId, secret }, session, socket) => {
      const room = rooms.get(gameId);
      const credentials = room.resume(playerId, secret);
      enter(socket, session, room, playerId);
      return credentials;
    },
    'player:claim': ({ code, playerId, pin }, session, socket) => {
      const { address } = socket.handshake;
      guardPin(address);
      const room = rooms.byCode(code);
      try {
        const credentials = room.claim(playerId, pin);
        enter(socket, session, room, playerId);
        return credentials;
      } catch (e) {
        const entry = pinFailures.get(address);
        pinFailures.set(address, { count: (entry?.count ?? 0) + 1, since: entry?.since ?? Date.now() });
        throw e;
      }
    },
    'player:seat': (data, session) => {
      const [room, playerId] = needPlayer(session);
      room.updateSeat(playerId, data);
      return null;
    },
    'player:leave': (_data, session) => {
      const [room, playerId] = needPlayer(session);
      session.room = null;
      session.playerId = null;
      room.removeSeat(playerId);
      return null;
    },
    'game:pause': ({ paused }, session) => {
      const room = needRoom(session);
      if (!session.isHost && !session.playerId)
        throw new RequestError('forbidden', 'Esta pantalla solo puede mirar.');
      room.setPaused(paused);
      return null;
    },
    'game:action': (data, session) => {
      const [room, playerId] = needPlayer(session);
      return room.act(playerId, data);
    },
  };

  function handle(socket: Socket, session: Session, op: unknown, data: unknown): Reply {
    const now = Date.now();
    session.tokens = Math.min(
      RATE_BURST,
      session.tokens + ((now - session.refilledAt) / 1000) * RATE_PER_SECOND,
    );
    session.refilledAt = now;
    if (session.tokens < 1) return { ok: false, code: 'rate', message: 'Demasiadas peticiones seguidas.' };
    session.tokens--;
    try {
      if (typeof op !== 'string' || !Object.hasOwn(requests, op))
        throw new RequestError('invalid', 'Petición desconocida.');
      const key = op as Op;
      if (key.startsWith('host:') && !session.isHost)
        throw new RequestError('forbidden', 'Solo puede hacerlo la pantalla anfitriona.');
      const parsed = requests[key].parse(data ?? {}) as RequestData<Op>;
      const run = handlers[key] as (d: unknown, s: Session, k: Socket) => Responses[Op];
      return { ok: true, data: run(parsed, session, socket) };
    } catch (e) {
      if (e instanceof RequestError) return { ok: false, code: e.code, message: e.message };
      if (e instanceof z.ZodError)
        return { ok: false, code: 'invalid', message: e.issues[0]?.message ?? 'Datos no válidos.' };
      console.error(`[servidor] error interno en ${String(op)}:`, e);
      return {
        ok: false,
        code: 'internal',
        message: 'Ha ocurrido un error inesperado. No se ha perdido nada.',
      };
    }
  }

  io.on('connection', (socket) => {
    const session: Session = {
      isHost: isLocalAddress(socket.handshake.address) || socket.handshake.auth.key === hostKey,
      room: null,
      playerId: null,
      tokens: RATE_BURST,
      refilledAt: Date.now(),
    };
    sessions.set(socket, session);
    socket.on('request', (op: unknown, data: unknown, ack: unknown) => {
      const reply = handle(socket, session, op, data);
      if (typeof ack === 'function') ack(reply);
    });
    socket.on('disconnect', () => {
      sessions.delete(socket);
      leave(session);
    });
  });

  const clientDir = options.clientDir;
  if (clientDir && existsSync(clientDir)) {
    await app.register(fastifyStatic, {
      root: clientDir,
      index: false,
      setHeaders: (res, path) => {
        const immutable = /[\\/]assets[\\/]/.test(path);
        res.header('cache-control', immutable ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    const page = (file: string) => (_req: unknown, reply: { sendFile(path: string): unknown }) =>
      reply.sendFile(join('apps', file, 'index.html').replaceAll('\\', '/'));
    app.get('/', page('host'));
    app.get('/pantalla/:code', page('host'));
    app.get('/m', page('mobile'));
    app.get('/m/:code', page('mobile'));
  }
  app.get('/api/info', (req): ServerInfo => {
    const { port } = app.server.address() as { port: number };
    return {
      addresses: lanAddresses(),
      port,
      version: options.version ?? 'dev',
      wsl: isWsl(),
      isHost: isLocalAddress(req.socket.remoteAddress),
    };
  });

  await app.listen({ port: options.port, host: options.host ?? '0.0.0.0' });
  const clock = setInterval(() => rooms.tick(), 200);
  const { port } = app.server.address() as { port: number };

  return {
    port,
    hostKey,
    rooms,
    store,
    async close() {
      clearInterval(clock);
      rooms.flush();
      await io.close();
      await app.close();
      store.close();
    },
  };
}

function sameHost(origin: string, host: string | undefined): boolean {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
