import { type GameConfig, type GameEvent, LONG_GAME, quickGame, seededRng } from '@fp/game-engine';
import { TOKEN_IDS } from '@fp/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Room } from '../src/room.ts';
import { Rooms } from '../src/rooms.ts';
import { Store } from '../src/store.ts';

let now = 0;
let events: GameEvent[] = [];
let rooms: Rooms;
let errors: ReturnType<typeof vi.spyOn>;

function setup(seed: number, config: GameConfig, bots: number): Room {
  now = 1_000_000;
  events = [];
  rooms = new Rooms(new Store(null), {
    onChange: (_room, list) => events.push(...list),
    now: () => now,
    rng: seededRng(seed),
  });
  const room = rooms.create(config);
  for (let i = 0; i < bots; i++) room.addBot();
  room.screens = 1;
  return room;
}
function run(ms: number, stop: () => boolean = () => false) {
  for (const end = now + ms; now < end && !stop(); ) {
    now += 1000;
    rooms.tick();
  }
}
const HOUR = 3_600_000;

beforeEach(() => {
  errors = vi.spyOn(console, 'error');
});
afterEach(() => {
  // Una jugada rechazada por el motor se anota aquí: no debe haber ninguna.
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
});

describe('partidas de bots', () => {
  it.each([2, 3, 4, 5, 6])('%i bots terminan partidas rápidas sin jugadas ilegales', (n) => {
    for (let seed = 1; seed <= 4; seed++) {
      const room = setup(seed * 100 + n, quickGame(30), n);
      room.start();
      run(HOUR, () => room.status === 'finished');
      expect(room.status).toBe('finished');
    }
  });

  it('en partida larga compran, pujan, construyen, negocian y quiebran', () => {
    const seen = new Set<string>();
    let finished = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const room = setup(seed, LONG_GAME, 4);
      room.start();
      run(24 * HOUR, () => room.status === 'finished');
      if (room.status === 'finished') finished++;
      for (const e of events) seen.add(e.type === 'tradeClosed' ? e.how : e.type);
    }
    for (const type of ['bought', 'bid', 'built', 'tradeProposed', 'aceptado', 'bankrupt', 'unmortgaged'])
      expect(seen).toContain(type);
    expect(finished).toBe(6);
  });
});

describe('bots en la sala', () => {
  it('entran listos, con nombre, ficha y color propios, y se pueden quitar', () => {
    const room = setup(1, LONG_GAME, 6);
    const { seats } = room.view();
    for (const key of ['name', 'token', 'color'] as const)
      expect(new Set(seats.map((s) => s[key])).size).toBe(6);
    expect(seats.every((s) => s.bot && s.ready && s.connected)).toBe(true);
    expect(() => room.addBot()).toThrow(/completa/);
    room.removeSeat(seats[0]!.id);
    room.addBot();
    expect(new Set(room.view().seats.map((s) => s.name)).size).toBe(6);
  });

  it('no tienen PIN y nadie puede ocupar su sitio', () => {
    const room = setup(1, LONG_GAME, 1);
    const [bot] = room.data.seats;
    expect(room.pins()).toEqual({});
    expect(() => room.claim(bot!.id, bot!.pin)).toThrow(/PIN/);
  });

  it('siguen siendo bots tras exportar e importar', () => {
    const room = setup(1, LONG_GAME, 2);
    room.start();
    const copy = rooms.import(room.exportJson());
    expect(copy.view().seats.map((s) => s.bot)).toEqual([true, true]);
  });
});

describe('una persona con bots', () => {
  function withPerson(seed = 3) {
    const room = setup(seed, LONG_GAME, 2);
    const me = room.join('Ane').playerId;
    const token = TOKEN_IDS.find((t) => !room.data.seats.some((s) => s.token === t))!;
    room.updateSeat(me, { token, ready: true });
    room.connect(me);
    room.start();
    return { room, me, game: () => room.data.game! };
  }
  let n = 0;
  const act = (room: Room, me: string, action: Parameters<Room['act']>[1]['action']) =>
    room.act(me, { actionId: `prueba-${n++}`, phaseSeq: room.data.game!.phaseSeq, action });

  it('los bots juegan lo suyo y esperan a la persona cuando le toca', () => {
    const { room, me, game } = withPerson();
    run(10 * 60_000, () => game().phase.actor === me);
    expect(game().phase.actor).toBe(me);
    run(60_000);
    expect(game().phase).toMatchObject({ name: 'roll', actor: me });
    act(room, me, { type: 'roll' });
  });

  it('contestan a los tratos: rechazan un abuso y aceptan un regalo', () => {
    const { room, me, game } = withPerson();
    run(10 * 60_000, () => game().phase.actor === me);
    const bot = room.data.seats[0]!.id;
    const none = { cash: 0, tiles: [], jailCards: 0 };
    for (const [give, want, how] of [
      [none, { ...none, cash: 300 }, 'rechazado'],
      [{ ...none, cash: 100 }, none, 'aceptado'],
    ] as const) {
      act(room, me, {
        type: 'proposeTrade',
        to: bot,
        give: { ...give, tiles: [] },
        want: { ...want, tiles: [] },
      });
      run(5000);
      expect(game().trades).toHaveLength(0);
      expect(events.findLast((e) => e.type === 'tradeClosed')).toMatchObject({ how });
    }
  });

  it('se pausa si se va la persona, pero sigue si ya está en bancarrota y alguien mira', () => {
    const { room, me } = withPerson();
    room.disconnect(me);
    run(20_000);
    expect(room.data.paused).toBe(true);
    room.connect(me);
    room.setPaused(false);
    act(room, me, { type: 'resign' });
    room.disconnect(me);
    run(20_000);
    expect(room.data.paused).toBe(false);
    room.screens = 0;
    run(20_000);
    expect(room.data.paused).toBe(true);
  });
});
