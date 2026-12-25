import { describe, expect, it } from 'vitest';
import {
  applyAction,
  applySystem,
  BOARD,
  checkInvariants,
  createGame,
  DECKS,
  LONG_GAME,
  MAP_IDS,
  MAPS,
  netWorth,
  OWNABLE_TILES,
  publicState,
  quickGame,
  RuleError,
  rentOf,
  seededRng,
} from '../src/index.ts';
import { IDS, Table } from './helpers.ts';

const none = { cash: 0, tiles: [], jailCards: 0 };
const cardIndex = (deck: 'suerte' | 'cuadrilla', title: string) => {
  const i = MAPS.bilbao.decks[deck].cards.findIndex(([t]) => t === title);
  if (i < 0) throw new Error(title);
  return i;
};

describe('preparación', () => {
  it('el tablero tiene 40 casillas correlativas y 28 propiedades', () => {
    expect(BOARD.map((t) => t.id)).toEqual(Array.from({ length: 40 }, (_, i) => i));
    expect(OWNABLE_TILES).toHaveLength(28);
    expect(DECKS.suerte).toHaveLength(16);
    expect(DECKS.cuadrilla).toHaveLength(16);
  });

  it.each(MAP_IDS)('%s nombra las 40 casillas y sus cartas dicen a dónde llevan', (map) => {
    const { places, decks } = MAPS[map];
    expect(places).toHaveLength(40);
    for (const deck of ['suerte', 'cuadrilla'] as const) {
      expect(decks[deck].cards).toHaveLength(DECKS[deck].length);
      DECKS[deck].forEach((effect, i) => {
        const [, text] = decks[deck].cards[i]!;
        if (effect.type === 'goto')
          expect(text).toContain(places[effect.tile]![0].replace(/^(Estación de|Plaza) /, ''));
        if ('amount' in effect) expect(text).toContain(`${effect.amount} €`);
        if (effect.type === 'repairs')
          expect(text).toMatch(`${effect.house} € por cada casa y ${effect.hotel} €`);
        if (effect.type === 'jail') expect(text).toContain('Calabozo');
      });
    }
    for (const tile of BOARD) {
      if (tile.kind === 'card') expect(places[tile.id]![0]).toBe(decks[tile.deck].name);
      if (tile.kind === 'tax') expect(places[tile.id]![1].toLowerCase()).toContain(`paga ${tile.amount} €`);
    }
  });

  it.each([2, 3, 4, 5, 6])('crea partidas de %i jugadores con 1.500 €', (n) => {
    const t = new Table(n);
    expect(t.s.players.map((p) => p.cash)).toEqual(Array(n).fill(1500));
    expect(t.s.phase).toEqual({ name: 'roll', actor: 'ane' });
  });

  it('rechaza menos de 2, más de 6 o fichas repetidas', () => {
    const seat = (i: number, token = `t${i}`) => ({ id: `p${i}`, name: 'x', token, color: 'c' });
    const make = (seats: ReturnType<typeof seat>[]) =>
      createGame({ id: 'x', seats, config: LONG_GAME, rng: seededRng(1) });
    expect(() => make([seat(1)])).toThrow(RuleError);
    expect(() => make([1, 2, 3, 4, 5, 6, 7].map((i) => seat(i)))).toThrow(RuleError);
    expect(() => make([seat(1, 'a'), seat(2, 'a')])).toThrow(RuleError);
  });

  it('empieza la tirada más alta y los empates se repiten', () => {
    const t = new Table(3);
    t.rng.dice(2, 2, 3, 3, 3, 3, 1, 1, 5, 5);
    const { state } = createGame({
      id: 'x',
      seats: IDS.slice(0, 3).map((id, i) => ({ id, name: id, token: `${i}`, color: '' })),
      config: LONG_GAME,
      rng: t.rng,
    });
    expect(state.players.map((p) => p.id)).toEqual(['carla', 'ane', 'beñat']);
  });

  it('la vista pública no revela el orden de los mazos', () => {
    expect(publicState(new Table().s)).not.toHaveProperty('decks');
  });
});

describe('turnos, dados y movimiento', () => {
  it('avanza la suma de los dados y ofrece comprar', () => {
    const t = new Table();
    t.roll('ane', 1, 2);
    expect(t.p('ane').position).toBe(3);
    expect(t.s.phase).toEqual({ name: 'buy', actor: 'ane' });
    t.do('ane', 'buy');
    expect(t.p('ane').cash).toBe(1440);
    expect(t.s.deeds[3]!.owner).toBe('ane');
    expect(t.s.phase.name).toBe('manage');
    t.do('ane', 'endTurn');
    expect(t.s.phase).toEqual({ name: 'roll', actor: 'beñat' });
  });

  it('nadie puede actuar fuera de su turno ni tirar dos veces', () => {
    const t = new Table();
    expect(() => t.do('beñat', 'roll')).toThrow(RuleError);
    t.roll('ane', 4, 6);
    expect(() => t.do('ane', 'roll')).toThrow(RuleError);
    expect(() => t.do('intruso', 'roll')).toThrow(RuleError);
  });

  it('una acción ilegal no altera el estado', () => {
    const t = new Table();
    const before = structuredClone(t.s);
    expect(() => applyAction(t.s, 'ane', { type: 'buy' }, t.rng)).toThrow(RuleError);
    expect(t.s).toEqual(before);
  });

  it('con dobles se repite y al tercero se va al Calabozo', () => {
    const t = new Table();
    t.roll('ane', 5, 5);
    expect(t.s.phase).toEqual({ name: 'roll', actor: 'ane' });
    t.roll('ane', 5, 5);
    expect(t.p('ane').position).toBe(20);
    t.roll('ane', 1, 1);
    expect(t.p('ane')).toMatchObject({ position: 10, inJail: true });
    expect(t.s.phase).toEqual({ name: 'roll', actor: 'beñat' });
  });

  it('cobra 200 € al pasar por la Salida y el doble si cae justo con la regla activa', () => {
    const t = new Table().at('ane', 38);
    t.roll('ane', 6, 6);
    expect(t.p('ane').cash).toBe(1700);
    const u = new Table(2, {}, { dobleSalida: true }).at('ane', 35);
    u.roll('ane', 2, 3);
    expect(u.p('ane').cash).toBe(1900);
  });
});

describe('alquileres', () => {
  it('calle suelta, grupo completo, casas y hotel', () => {
    const t = new Table().own('ane', 37);
    expect(rentOf(t.s, 37, 7)).toBe(35);
    t.own('ane', 39);
    expect(rentOf(t.s, 37, 7)).toBe(70);
    t.level(1, 37);
    expect(rentOf(t.s, 37, 7)).toBe(175);
    expect(rentOf(t.s, 39, 7)).toBe(100);
    t.level(5, 39);
    expect(rentOf(t.s, 39, 7)).toBe(2000);
  });

  it('transportes y servicios dependen de cuántos se tengan', () => {
    const t = new Table().own('ane', 5);
    expect(rentOf(t.s, 5, 7)).toBe(25);
    t.own('ane', 15, 25, 35);
    expect(rentOf(t.s, 5, 7)).toBe(200);
    t.own('ane', 12);
    expect(rentOf(t.s, 12, 7)).toBe(28);
    t.own('ane', 28);
    expect(rentOf(t.s, 12, 7)).toBe(70);
  });

  it('se paga al caer; una hipotecada no cobra pero mantiene el aumento del grupo', () => {
    const t = new Table().own('beñat', 37, 39);
    t.s.deeds[37]!.mortgaged = true;
    expect(rentOf(t.s, 37, 5)).toBe(0);
    t.at('ane', 34).roll('ane', 2, 3);
    expect(t.p('ane').cash).toBe(1400);
    expect(t.p('beñat').cash).toBe(1600);
  });

  it('en el Calabozo se cobra salvo que la regla lo impida', () => {
    for (const [regla, saldo] of [
      [true, 1498],
      [false, 1500],
    ] as const) {
      const t = new Table(2, {}, { alquilerEnCalabozo: regla }).own('beñat', 1);
      t.p('beñat').inJail = true;
      t.p('beñat').position = 10;
      t.at('ane', 38).p('ane').cash = 1500;
      t.roll('ane', 1, 2);
      expect(t.p('ane').cash).toBe(saldo + 200);
    }
  });
});

describe('Calabozo', () => {
  const jailed = () => {
    const t = new Table().at('ane', 28);
    t.rng.dice(1, 1);
    t.do('ane', 'roll'); // cae en «Al Calabozo»
    expect(t.p('ane')).toMatchObject({ inJail: true, position: 10, cash: 1500 });
    expect(t.s.turn.playerId).toBe('beñat');
    t.roll('beñat', 4, 6);
    t.do('beñat', 'endTurn');
    return t;
  };

  it('pagar la multa permite tirar con normalidad', () => {
    const t = jailed();
    t.do('ane', 'payJail');
    expect(t.p('ane').cash).toBe(1450);
    t.roll('ane', 5, 5);
    expect(t.p('ane').position).toBe(20);
    expect(t.s.phase.name).toBe('roll'); // dobles normales: repite
  });

  it('salir con dobles mueve la ficha pero no da otra tirada', () => {
    const t = jailed();
    t.roll('ane', 5, 5);
    expect(t.p('ane')).toMatchObject({ inJail: false, position: 20 });
    expect(t.s.phase.name).toBe('manage');
  });

  it('al tercer intento fallido paga 50 € y avanza', () => {
    const t = jailed();
    for (let i = 0; i < 2; i++) {
      t.roll('ane', 4, 6);
      expect(t.p('ane').inJail).toBe(true);
      t.do('ane', 'endTurn');
      t.at('beñat', 10).roll('beñat', 4, 6);
      t.do('beñat', 'endTurn');
    }
    t.roll('ane', 4, 6);
    expect(t.p('ane')).toMatchObject({ inJail: false, position: 20, cash: 1450 });
  });

  it('sin dinero para la multa obligatoria queda en deuda y el avance espera', () => {
    const t = jailed();
    t.cash('ane', 10).own('ane', 1);
    t.p('ane').jailTurns = 2;
    t.roll('ane', 4, 6);
    expect(t.s.phase).toEqual({ name: 'debt', actor: 'ane' });
    expect(t.p('ane').position).toBe(10);
    t.own('ane', 5).do('ane', 'autoLiquidate');
    expect(t.p('ane').position).toBe(20);
  });

  it('la carta de salida vuelve al fondo del mazo', () => {
    const t = jailed();
    const jail = cardIndex('suerte', 'Conoces a alguien');
    t.s.decks.suerte = t.s.decks.suerte.filter((i) => i !== jail);
    t.p('ane').jailCards.push('suerte');
    t.do('ane', 'useJailCard');
    expect(t.s.decks.suerte.at(-1)).toBe(jail);
    expect(t.p('ane').inJail).toBe(false);
  });
});

describe('cartas', () => {
  const draw = (t: Table, deck: 'suerte' | 'cuadrilla', title: string) => {
    t.topCard(deck, cardIndex(deck, title));
    const tile = deck === 'suerte' ? 7 : 2;
    t.at('ane', tile - 3 + (tile === 2 ? 40 : 0));
    return t.roll('ane', 1, 2);
  };

  it('ir a un sitio pasando por la Salida cobra la paga', () => {
    const t = new Table();
    t.topCard('suerte', cardIndex('suerte', 'Llegan los primos')).at('ane', 4);
    t.roll('ane', 1, 2);
    expect(t.p('ane')).toMatchObject({ position: 5, cash: 1700 });
  });

  it('el transporte más cercano cobra doble y el servicio, diez veces los dados', () => {
    const t = new Table().own('beñat', 15);
    draw(t, 'suerte', '¡Que se escapa!');
    expect(t.p('ane')).toMatchObject({ position: 15, cash: 1450 });
    const u = new Table().own('beñat', 12);
    draw(u, 'suerte', 'Se ha ido la luz');
    expect(u.p('ane').cash).toBe(1470);
  });

  it('retroceder tres casillas resuelve la casilla de llegada', () => {
    const t = new Table();
    draw(t, 'suerte', 'Te dejaste el paraguas');
    expect(t.p('ane')).toMatchObject({ position: 4, cash: 1300 });
  });

  it('cobrar a cada jugador crea deudas a quien no llega', () => {
    const t = new Table(3).cash('carla', 5).own('carla', 1);
    draw(t, 'cuadrilla', '¡Zorionak!');
    expect(t.s.phase).toEqual({ name: 'debt', actor: 'carla' });
    t.do('carla', { type: 'mortgage', tile: 1 });
    expect(t.p('carla').cash).toBe(25);
    expect(t.s.phase).toEqual({ name: 'manage', actor: 'ane' });
    expect(t.p('ane').cash).toBe(1720);
  });

  it('las reparaciones cuentan casas y hoteles', () => {
    const t = new Table().own('ane', 1, 3).level(4, 1).level(5, 3);
    draw(t, 'suerte', 'Humedades');
    expect(t.p('ane').cash).toBe(1300);
  });

  it('las 32 cartas se resuelven sin romper la coherencia', () => {
    for (const deck of ['suerte', 'cuadrilla'] as const)
      for (const [title] of MAPS.bilbao.decks[deck].cards) {
        const t = new Table(4);
        draw(t, deck, title);
        checkInvariants(t.s);
      }
  });
});

describe('subastas', () => {
  const auction = (n = 3) => {
    const t = new Table(n);
    t.roll('ane', 1, 2);
    t.do('ane', 'decline');
    expect(t.s.phase).toEqual({ name: 'auction', actor: null });
    return t;
  };

  it('puede pujar cualquiera, también quien no quiso comprar', () => {
    const t = auction();
    expect(() => t.do('ane', { type: 'bid', amount: 9 })).toThrow(/mínima/);
    t.do('ane', { type: 'bid', amount: 10 });
    expect(() => t.do('carla', { type: 'bid', amount: 10 })).toThrow(RuleError);
    t.do('carla', { type: 'bid', amount: 11 });
    t.do('beñat', 'pass');
    t.do('ane', 'pass');
    expect(t.s.deeds[3]!.owner).toBe('carla');
    expect(t.p('carla').cash).toBe(1489);
    expect(t.s.phase).toEqual({ name: 'manage', actor: 'ane' });
  });

  it('sin pujas la propiedad sigue libre', () => {
    const t = auction();
    for (const id of ['ane', 'beñat', 'carla']) t.do(id, 'pass');
    expect(t.s.deeds[3]!.owner).toBeNull();
  });

  it('el tiempo cierra la subasta a favor de la puja más alta', () => {
    const t = auction();
    t.do('beñat', { type: 'bid', amount: 50 });
    t.s = applySystem(t.s, { type: 'closeAuction' }, t.rng).state;
    expect(t.s.deeds[3]!.owner).toBe('beñat');
  });

  it('no se puede gastar el dinero comprometido en una puja', () => {
    const t = auction().own('beñat', 37, 39);
    t.do('beñat', { type: 'bid', amount: 1400 });
    expect(() => t.do('beñat', { type: 'build', tile: 37 })).toThrow(/dinero/);
    expect(() => t.do('beñat', 'pass')).toThrow(RuleError);
  });

  it('si abandona quien encabeza, la subasta se repite', () => {
    const t = auction();
    t.do('beñat', { type: 'bid', amount: 100 });
    t.do('beñat', 'resign');
    expect(t.s.auction).toMatchObject({ highBid: 0, highBidder: null });
  });

  it('con la regla desactivada no hay subasta', () => {
    const t = new Table(2, {}, { subastas: false });
    t.roll('ane', 1, 2);
    t.do('ane', 'decline');
    expect(t.s.phase.name).toBe('manage');
  });
});

describe('construcción e hipotecas', () => {
  it('exige grupo completo y reparto uniforme', () => {
    const t = new Table().own('ane', 1);
    expect(() => t.do('ane', { type: 'build', tile: 1 })).toThrow(/todas las calles/);
    t.own('ane', 3).do('ane', { type: 'build', tile: 1 });
    expect(() => t.do('ane', { type: 'build', tile: 1 })).toThrow(/primero/);
    t.do('ane', { type: 'build', tile: 3 });
    t.do('ane', { type: 'build', tile: 1 });
    expect(t.p('ane').cash).toBe(1350);
    expect(t.s.bank.houses).toBe(29);
  });

  it('el hotel devuelve 4 casas y al venderlo hacen falta', () => {
    const t = new Table().own('ane', 1, 3).level(4, 1, 3);
    t.do('ane', { type: 'build', tile: 1 });
    expect(t.s.bank).toMatchObject({ houses: 28, hotels: 11 });
    t.do('ane', { type: 'sellBuilding', tile: 1 });
    expect(t.s.bank).toMatchObject({ houses: 24, hotels: 12 });
    expect(t.p('ane').cash).toBe(1475);
  });

  it('sin casas en la Banca se puede liquidar el grupo entero', () => {
    const t = new Table().own('ane', 1, 3).level(5, 1, 3);
    t.own('beñat', 6, 8, 9, 11, 13, 14, 16, 18, 19).level(4, 6, 8, 9, 11, 13, 14, 16);
    t.level(3, 18).level(1, 19);
    expect(t.s.bank.houses).toBe(0);
    expect(() => t.do('ane', { type: 'sellBuilding', tile: 1 })).toThrow(/4 casas/);
    t.do('ane', { type: 'sellGroup', tile: 1 });
    expect(t.p('ane').cash).toBe(1750);
    expect(() => t.do('beñat', { type: 'build', tile: 19 })).toThrow(/No quedan casas/);
  });

  it('hipotecar da la mitad y levantarla cuesta un 10 % más', () => {
    const t = new Table().own('ane', 39);
    t.do('ane', { type: 'mortgage', tile: 39 });
    expect(t.p('ane').cash).toBe(1700);
    expect(netWorth(t.s, 'ane')).toBe(1900);
    t.do('ane', { type: 'unmortgage', tile: 39 });
    expect(t.p('ane').cash).toBe(1480);
  });

  it('no se hipoteca con edificios ni se construye con hipotecas en el grupo', () => {
    const t = new Table().own('ane', 1, 3).level(1, 1);
    expect(() => t.do('ane', { type: 'mortgage', tile: 3 })).toThrow(/edificios/);
    const u = new Table().own('ane', 1, 3);
    u.do('ane', { type: 'mortgage', tile: 3 });
    expect(() => u.do('ane', { type: 'build', tile: 1 })).toThrow(/hipotecada/);
  });
});

describe('tratos', () => {
  it('intercambia dinero, propiedades y cartas', () => {
    const t = new Table().own('ane', 1).own('beñat', 3);
    t.do('ane', {
      type: 'proposeTrade',
      to: 'beñat',
      give: { ...none, cash: 100, tiles: [1] },
      want: { ...none, tiles: [3] },
    });
    const { id } = t.s.trades[0]!;
    expect(() => t.do('ane', { type: 'acceptTrade', id })).toThrow(RuleError);
    t.do('beñat', { type: 'acceptTrade', id });
    expect(t.s.deeds[1]!.owner).toBe('beñat');
    expect(t.s.deeds[3]!.owner).toBe('ane');
    expect(t.p('ane').cash).toBe(1400);
    expect(() => t.do('beñat', { type: 'acceptTrade', id })).toThrow(/ya no está/);
  });

  it('quien recibe una hipotecada paga el 10 % y ese turno la levanta sin recargo', () => {
    const t = new Table().own('ane', 39);
    t.do('ane', { type: 'mortgage', tile: 39 });
    t.do('ane', {
      type: 'proposeTrade',
      to: 'beñat',
      give: { ...none, tiles: [39] },
      want: { ...none, cash: 100 },
    });
    t.do('beñat', { type: 'acceptTrade', id: t.s.trades[0]!.id });
    expect(t.p('beñat').cash).toBe(1380);
    t.do('beñat', { type: 'unmortgage', tile: 39 });
    expect(t.p('beñat').cash).toBe(1180);
  });

  it.each([
    ['vacío', { ...none }, { ...none }],
    ['sin fondos', { ...none, cash: 9999 }, { ...none, tiles: [3] }],
    ['propiedad ajena', { ...none, tiles: [3] }, { ...none, cash: 1 }],
    ['importe negativo', { ...none, cash: -5 }, { ...none, tiles: [3] }],
    ['importe decimal', { ...none, cash: 1.5 }, { ...none, tiles: [3] }],
    ['repetidas', { ...none, tiles: [1, 1] }, { ...none }],
    ['cartas inexistentes', { ...none, jailCards: 1 }, { ...none }],
    ['casilla no comprable', { ...none, tiles: [0] }, { ...none }],
  ])('rechaza el trato %s', (_n, give, want) => {
    const t = new Table().own('ane', 1).own('beñat', 3);
    expect(() => t.do('ane', { type: 'proposeTrade', to: 'beñat', give, want })).toThrow(RuleError);
  });

  it('no admite calles con edificios y retira ofertas imposibles', () => {
    const t = new Table(3).own('ane', 1, 3, 5);
    t.do('ane', {
      type: 'proposeTrade',
      to: 'beñat',
      give: { ...none, tiles: [5] },
      want: { ...none, cash: 10 },
    });
    t.do('ane', {
      type: 'proposeTrade',
      to: 'carla',
      give: { ...none, tiles: [5] },
      want: { ...none, cash: 20 },
    });
    t.do('carla', { type: 'acceptTrade', id: t.s.trades[1]!.id });
    expect(t.s.trades).toHaveLength(0);
    t.do('ane', { type: 'build', tile: 1 });
    expect(() =>
      t.do('ane', { type: 'proposeTrade', to: 'beñat', give: { ...none, tiles: [3] }, want: none }),
    ).toThrow(/edificios/);
  });
});

describe('deudas, bancarrota y final', () => {
  it('sin liquidez se entra en deuda y se paga en cuanto hay saldo', () => {
    const t = new Table().cash('ane', 20).own('ane', 5).own('beñat', 39, 37);
    t.at('ane', 34).roll('ane', 2, 3);
    expect(t.s.phase).toEqual({ name: 'debt', actor: 'ane' });
    expect(() => t.do('ane', 'bankrupt')).toThrow(/reunir/);
    expect(() => t.do('ane', 'endTurn')).toThrow(RuleError);
    t.do('ane', { type: 'mortgage', tile: 5 });
    expect(t.p('ane').cash).toBe(20);
    expect(t.s.phase.name).toBe('manage');
  });

  it('la bancarrota ante un jugador le entrega todo', () => {
    const t = new Table(3).cash('ane', 100).own('ane', 5).own('beñat', 39, 37).level(5, 39);
    t.level(4, 37);
    t.do('ane', { type: 'mortgage', tile: 5 });
    t.at('ane', 34).roll('ane', 2, 3);
    t.do('ane', 'bankrupt');
    expect(t.p('ane')).toMatchObject({ bankrupt: true, cash: 0, place: 3 });
    expect(t.s.deeds[5]).toMatchObject({ owner: 'beñat', mortgaged: true });
    expect(t.p('beñat').cash).toBe(1500 + 200 - 10);
    expect(t.s.phase).toEqual({ name: 'roll', actor: 'beñat' });
  });

  it('la bancarrota ante la Banca saca todo a subasta sin hipotecas', () => {
    const t = new Table(3).cash('ane', 0).own('ane', 1, 6);
    t.do('ane', { type: 'mortgage', tile: 1 });
    t.do('ane', { type: 'mortgage', tile: 6 });
    t.cash('ane', 0).at('ane', 1);
    t.roll('ane', 1, 2);
    expect(t.s.phase).toEqual({ name: 'debt', actor: 'ane' });
    t.do('ane', 'bankrupt');
    expect(t.s.auction?.tile).toBe(1);
    expect(t.s.deeds[1]).toMatchObject({ owner: null, mortgaged: false });
    t.do('beñat', { type: 'bid', amount: 30 });
    t.do('carla', 'pass');
    expect(t.s.deeds[1]!.owner).toBe('beñat');
    expect(t.s.auction?.tile).toBe(6);
  });

  it('gana el último que queda', () => {
    const t = new Table(2);
    t.do('beñat', 'resign');
    expect(t.s.result).toMatchObject({ winner: 'ane', reason: 'ultimo' });
    expect(t.s.phase.name).toBe('over');
    expect(() => t.do('ane', 'roll')).toThrow(/terminado/);
  });

  it('puede acabar en la primera bancarrota por patrimonio', () => {
    const t = new Table(3, { victory: 'primera-bancarrota' }).own('carla', 39);
    t.do('ane', 'resign');
    expect(t.s.result).toMatchObject({ winner: 'carla', reason: 'primera-bancarrota' });
  });

  it('al agotarse el tiempo termina el turno en curso y gana el mayor patrimonio', () => {
    const t = new Table(2, quickGame(30));
    t.own('beñat', 39, 37, 34);
    t.s = applySystem(t.s, { type: 'timeUp' }, t.rng).state;
    expect(t.s.result).toBeNull();
    t.at('ane', 10);
    t.roll('ane', 4, 6);
    t.do('ane', 'endTurn');
    expect(t.s.result).toMatchObject({ winner: 'beñat', reason: 'tiempo' });
  });

  it('el modo rápido reparte propiedades distintas', () => {
    const t = new Table(6, quickGame(30));
    const owned = OWNABLE_TILES.filter((n) => t.s.deeds[n]!.owner);
    expect(owned).toHaveLength(18);
    expect(t.s.players.every((p) => p.cash === 1500)).toBe(true);
  });
});

describe('bote del Aparcamiento', () => {
  it('recoge impuestos y multas, y se vacía al cobrarlo', () => {
    const t = new Table(2, {}, { bote: true });
    t.at('ane', 1).roll('ane', 1, 2);
    expect(t.s.pot).toBe(200);
    t.do('ane', 'endTurn');
    t.at('beñat', 17).roll('beñat', 1, 2);
    expect(t.p('beñat').cash).toBe(1700);
    expect(t.s.pot).toBe(0);
  });
  it('desactivado, el dinero va a la Banca', () => {
    const t = new Table();
    t.at('ane', 1).roll('ane', 1, 2);
    expect(t.s.pot).toBe(0);
    t.do('ane', 'endTurn');
    t.at('beñat', 17).roll('beñat', 1, 2);
    expect(t.p('beñat').cash).toBe(1500);
  });
});

describe('máquina de estados', () => {
  it('phaseSeq cambia en cada decisión nueva, incluso al repetir por dobles', () => {
    const t = new Table();
    const seen = [t.s.phaseSeq];
    t.roll('ane', 5, 5);
    seen.push(t.s.phaseSeq);
    t.roll('ane', 5, 5);
    seen.push(t.s.phaseSeq);
    expect(new Set(seen).size).toBe(3);
  });
  it('el tiempo agotado resuelve cualquier fase', () => {
    const t = new Table(3);
    for (let i = 0; i < 400 && !t.s.result; i++) t.s = applySystem(t.s, { type: 'timeout' }, t.rng).state;
    expect(t.s.version).toBeGreaterThan(300);
  });
});
