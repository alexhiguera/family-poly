import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { type GameConfig, LONG_GAME, quickGame } from '@fp/game-engine';
import { TOKEN_IDS } from '@fp/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startServer } from '../src/server.ts';
import { TestClient, until } from './client.ts';

type Running = Awaited<ReturnType<typeof startServer>>;
let dir: string;
let server: Running;
let clients: TestClient[] = [];

const boot = async () => {
  server = await startServer({ port: 0, host: '127.0.0.1', dataDir: dir });
};
const connect = (headers?: Record<string, string>) => {
  const c = new TestClient(server.port, headers);
  clients.push(c);
  return c;
};
beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'fp-test-'));
  await boot();
});
afterEach(async () => {
  for (const c of clients) c.close();
  clients = [];
  await server.close();
  rmSync(dir, { recursive: true, force: true });
});

const NAMES = ['Ane', 'Beñat', 'Carla', 'Diego', 'Edurne', 'Fran'];

async function table(n: number, config: GameConfig = LONG_GAME) {
  const host = connect();
  await host.ask('host:create', { config });
  await until(() => host.last !== null);
  const { code } = host.room;
  const players: TestClient[] = [];
  for (let i = 0; i < n; i++) {
    const p = connect();
    p.me = await p.ask('player:join', { code, name: NAMES[i]! });
    await p.ask('player:seat', { token: TOKEN_IDS[i]!, ready: true });
    players.push(p);
  }
  return { host, players, code };
}
async function started(n: number, config?: GameConfig) {
  const t = await table(n, config);
  await t.host.ask('host:start', {});
  await until(() => t.players.every((p) => p.last?.room.game));
  const actor = () => t.players.find((p) => p.me!.playerId === t.host.game.phase.actor)!;
  const synced = async () => {
    const version = Math.max(...t.players.map((p) => p.game.version), t.host.game.version);
    await until(() => [t.host, ...t.players].every((p) => !p.socket.connected || p.game.version === version));
  };
  return { ...t, actor, synced };
}

describe('vestíbulo', () => {
  it.each([2, 3, 4, 5, 6])('%i jugadores se unen, eligen ficha y ven el mismo estado', async (n) => {
    const { host, players } = await started(n);
    for (const p of players) {
      expect(p.game).toEqual(host.game);
      expect(p.last).not.toHaveProperty('pins');
    }
    expect(Object.keys(host.last!.pins!)).toHaveLength(n);
  });

  it('impide fichas, colores y nombres repetidos, y un séptimo jugador', async () => {
    const { players, code } = await table(6);
    const [a, b] = players as [TestClient, TestClient];
    await expect(b.ask('player:seat', { token: TOKEN_IDS[0]! })).rejects.toThrow(/ficha/);
    const color = a.room.seats[0]!.color as 'coral';
    await expect(b.ask('player:seat', { color })).rejects.toThrow(/color/);
    await expect(b.ask('player:seat', { name: 'ANE' })).rejects.toThrow(/nombre/);
    await expect(connect().ask('player:join', { code, name: 'Gorka' })).rejects.toThrow(/completa/);
  });

  it('no empieza con una persona ni con alguien sin preparar', async () => {
    const { host, players } = await table(1);
    await expect(host.ask('host:start', {})).rejects.toThrow(/2 jugadores/);
    const p = connect();
    await p.ask('player:join', { code: host.room.code, name: 'Gorka' });
    await expect(host.ask('host:start', {})).rejects.toThrow(/sin preparar/);
    await expect(p.ask('player:seat', { ready: true })).rejects.toThrow(/ficha/);
    await host.ask('host:kick', { playerId: players[0]!.me!.playerId });
    await until(() => host.room.seats.length === 1);
  });
});

describe('autoridad y seguridad', () => {
  it('rechaza turnos ajenos, mensajes atrasados, datos inválidos y operaciones desconocidas', async () => {
    const { players, actor, synced } = await started(3);
    const current = actor();
    const other = players.find((p) => p !== current)!;
    await expect(other.act({ type: 'roll' })).rejects.toThrow(/rule/);
    await expect(current.act({ type: 'roll' }, 0)).rejects.toThrow(/stale/);
    await expect(current.act({ type: 'bid', amount: 1.5 })).rejects.toThrow(/invalid/);
    await expect(current.act({ type: 'build', tile: -1 })).rejects.toThrow(/invalid/);
    await expect(current.act({ type: 'timeUp' } as never)).rejects.toThrow(/invalid/);
    expect(await current.raw('constructor', {})).toMatchObject({ ok: false, code: 'invalid' });
    expect(await current.raw('game:action', null)).toMatchObject({ ok: false, code: 'invalid' });
    await current.act({ type: 'roll' });
    await synced();
    for (const p of players) expect(p.game.turn.lastDice).toEqual(current.game.turn.lastDice);
  });

  it('una petición repetida se confirma pero no se aplica dos veces', async () => {
    const { actor, synced } = await started(2);
    const p = actor();
    const { phaseSeq } = p.game;
    const id = 'peticion-repetida';
    const first = await p.act({ type: 'roll' }, phaseSeq, id);
    const again = await p.act({ type: 'roll' }, phaseSeq, id);
    expect([first.duplicate, again.duplicate]).toEqual([false, true]);
    await synced();
    expect(p.game.turn.rolls).toBe(1);
  });

  it('pulsaciones simultáneas producen una sola tirada', async () => {
    const { actor, synced } = await started(2);
    const p = actor();
    const { phaseSeq } = p.game;
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, () => p.act({ type: 'roll' }, phaseSeq)),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    await synced();
    expect(p.game.turn.rolls).toBe(1);
  });

  it('limita la frecuencia y rechaza webs ajenas', async () => {
    const c = connect();
    const replies = await Promise.all(Array.from({ length: 80 }, () => c.raw('host:list')));
    expect(replies.some((r) => !r.ok && r.code === 'rate')).toBe(true);
    const evil = connect({ origin: 'https://ejemplo.invalid' });
    await new Promise<void>((resolve, reject) => {
      evil.socket.on('connect_error', () => resolve());
      evil.socket.on('connect', () => reject(new Error('Se ha aceptado una web ajena')));
    });
  });
});

describe('reconexión y recuperación', () => {
  it('quien vuelve recupera saldo, posición y turno sin duplicar nada', async () => {
    const { players, host, actor, synced } = await started(2);
    const p = actor();
    await p.act({ type: 'roll' });
    await synced();
    const before = structuredClone(host.game.players);
    p.close();
    await until(() => host.room.seats.some((s) => !s.connected));
    const back = connect();
    const { gameId, playerId, secret } = p.me!;
    await back.ask('player:resume', { gameId, playerId, secret });
    await until(() => back.last !== null && host.room.seats.every((s) => s.connected));
    expect(back.game.players).toEqual(before);
    await expect(connect().ask('player:resume', { gameId, playerId, secret: 'falso' })).rejects.toThrow(
      /sesión/,
    );
    expect(players).toHaveLength(2);
  });

  it('otro móvil recupera el asiento con el PIN y se limita la fuerza bruta', async () => {
    const { host, players, code } = await started(2);
    const { playerId, pin } = players[0]!.me!;
    expect(host.last!.pins![playerId]).toBe(pin);
    const phone = connect();
    const wrong = pin === '0000' ? '0001' : '0000';
    await expect(phone.ask('player:claim', { code, playerId, pin: wrong })).rejects.toThrow(/PIN/);
    const c = await phone.ask('player:claim', { code, playerId, pin });
    expect(c.playerId).toBe(playerId);
    for (let i = 0; i < 8; i++)
      await phone.ask('player:claim', { code, playerId, pin: wrong }).catch(() => undefined);
    await expect(phone.ask('player:claim', { code, playerId, pin })).rejects.toThrow(/intentos/);
  });

  it('la partida sobrevive a un reinicio a mitad de turno', async () => {
    const { players, host, actor, synced } = await started(3);
    const p = actor();
    await p.act({ type: 'roll' });
    await synced();
    const before = structuredClone(host.game);
    const gameId = host.room.id;
    for (const c of clients) c.close();
    await server.close();
    await boot();
    const newHost = connect();
    const { games } = await newHost.ask('host:list', {});
    expect(games).toMatchObject([{ id: gameId, status: 'playing' }]);
    await newHost.ask('host:open', { gameId });
    await until(() => newHost.last !== null);
    expect(newHost.game).toEqual(before);
    expect(newHost.room.paused).toBe(true);
    const again = connect();
    await again.ask('player:resume', players[0]!.me! && pick(players[0]!.me!));
    await until(() => again.last !== null);
    expect(again.game).toEqual(before);
  });

  it('un reinicio no permite repetir una acción ya aplicada', async () => {
    const { actor, synced } = await started(2);
    const p = actor();
    const { phaseSeq } = p.game;
    await p.act({ type: 'roll' }, phaseSeq, 'antes-del-corte');
    await synced();
    for (const c of clients) c.close();
    await server.close();
    await boot();
    const back = connect();
    await back.ask('player:resume', pick(p.me!));
    await until(() => back.last !== null);
    if (back.room.paused) await back.ask('game:pause', { paused: false });
    expect(await back.act({ type: 'roll' }, phaseSeq, 'antes-del-corte')).toEqual({ duplicate: true });
  });

  it('si los datos principales se dañan se usa la última copia válida', async () => {
    const { host } = await started(2);
    const gameId = host.room.id;
    for (const c of clients) c.close();
    await server.close();
    const db = new DatabaseSync(join(dir, 'family-poly.sqlite'));
    db.prepare('UPDATE games SET data = ? WHERE id = ?').run('{"roto":', gameId);
    db.close();
    await boot();
    const again = connect();
    await again.ask('host:open', { gameId });
    await until(() => again.last !== null);
    expect(again.game.players).toHaveLength(2);
  });

  it('crea una copia diaria del archivo', async () => {
    await server.close();
    await boot();
    expect(readdirSync(join(dir, 'copias'))).toHaveLength(1);
  });
});

const pick = ({ gameId, playerId, secret }: { gameId: string; playerId: string; secret: string }) => ({
  gameId,
  playerId,
  secret,
});

describe('exportar, importar y borrar', () => {
  it('una copia importada es independiente y no contiene secretos', async () => {
    const { host, players } = await started(2);
    const gameId = host.room.id;
    const file = await host.ask('host:export', { gameId });
    expect(file.data).not.toContain('secrets');
    expect(file.data).not.toContain('"pin"');
    const { gameId: copy } = await host.ask('host:import', { data: file.data });
    expect(copy).not.toBe(gameId);
    await host.ask('host:open', { gameId: copy });
    await until(() => host.room.id === copy);
    expect(host.room.paused).toBe(true);
    expect(host.game.players).toEqual(players[0]!.game.players);
    await host.ask('host:delete', { gameId });
    expect((await host.ask('host:list', {})).games).toHaveLength(1);
  });

  it('las partidas anteriores a los mapas se abren en Bilbao', async () => {
    const { host } = await started(2, { ...LONG_GAME, map: 'londres' });
    expect(host.game.config.map).toBe('londres');
    const old = JSON.parse((await host.ask('host:export', { gameId: host.room.id })).data);
    delete old.room.config.map;
    delete old.room.game.config.map;
    const { gameId } = await host.ask('host:import', { data: JSON.stringify(old) });
    await host.ask('host:open', { gameId });
    await until(() => host.room.id === gameId);
    expect([host.room.config.map, host.game.config.map]).toEqual(['bilbao', 'bilbao']);
  });

  it('rechaza archivos manipulados', async () => {
    const { host } = await started(2);
    const { data } = await host.ask('host:export', { gameId: host.room.id });
    const rich = JSON.parse(data);
    rich.room.game.players[0].cash += 1000;
    for (const bad of ['', '{}', 'null', JSON.stringify(rich)])
      await expect(host.ask('host:import', { data: bad })).rejects.toThrow(/válida/);
  });
});

describe('temporizadores y pausa', () => {
  it('en pausa no se puede actuar', async () => {
    const { host, actor } = await started(2);
    const p = actor();
    await p.ask('game:pause', { paused: true });
    await expect(p.act({ type: 'roll' })).rejects.toThrow(/pausa/);
    await host.ask('game:pause', { paused: false });
    await p.act({ type: 'roll' });
  });

  it('el anfitrión puede saltar a quien no responde', async () => {
    const { host } = await started(2);
    await host.ask('host:skip', {});
    await until(() => host.game.turn.rolls === 1 || host.game.turn.number > 1);
  });

  it('una subasta se cierra sola aunque alguien se desconecte', async () => {
    const { host, players, actor, synced } = await started(3, { ...LONG_GAME, auctionSeconds: 5 });
    for (let i = 0; i < 60 && host.game.phase.name !== 'buy'; i++) {
      const p = actor();
      await p.act({ type: host.game.phase.name === 'roll' ? 'roll' : 'endTurn' });
      await synced();
    }
    await actor().act({ type: 'decline' });
    await synced();
    const tile = host.game.auction!.tile;
    const [bidder, gone] = players as [TestClient, TestClient];
    await bidder.act({ type: 'bid', amount: 10 });
    gone.close();
    await until(() => host.game.auction === null, 9000);
    expect(host.game.deeds[tile]!.owner).toBe(bidder.me!.playerId);
  });

  it('el modo rápido informa del tiempo y del límite', async () => {
    const { host } = await started(2, quickGame(30));
    expect(host.room.deadlineIn).toBeGreaterThan(40_000);
    expect(host.room.config.timeLimitMin).toBe(30);
  });
});
