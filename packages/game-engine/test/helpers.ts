import {
  applyAction,
  createGame,
  type GameConfig,
  type GameState,
  LONG_GAME,
  type PlayerAction,
  type Rng,
  seededRng,
} from '../src/index.ts';

export const IDS = ['ane', 'beñat', 'carla', 'diego', 'edurne', 'fran'];

/** Dados guionizados; el resto del azar es determinista. */
export class ScriptedRng implements Rng {
  private readonly queue: number[] = [];
  private readonly fallback = seededRng(7);
  dice(...values: number[]) {
    this.queue.push(...values);
    return this;
  }
  int(max: number) {
    if (max === 6 && this.queue.length > 0) return this.queue.shift()! - 1;
    return this.fallback.int(max);
  }
}

export class Table {
  rng = new ScriptedRng();
  s: GameState;
  constructor(count = 2, config: Partial<GameConfig> = {}, rules: Partial<GameConfig['rules']> = {}) {
    // Los primeros dados deciden el orden: Ane siempre empieza.
    this.rng.dice(6, 6, ...Array.from({ length: count - 1 }, () => [1, 1]).flat());
    this.s = createGame({
      id: 'test',
      seats: IDS.slice(0, count).map((id, i) => ({ id, name: id, token: `t${i}`, color: `c${i}` })),
      config: { ...LONG_GAME, ...config, rules: { ...LONG_GAME.rules, ...rules } },
      rng: this.rng,
    }).state;
  }
  do(actor: string, action: PlayerAction | PlayerAction['type']) {
    const a = (typeof action === 'string' ? { type: action } : action) as PlayerAction;
    const out = applyAction(this.s, actor, a, this.rng);
    this.s = out.state;
    return out.events;
  }
  roll(actor: string, a: number, b: number) {
    this.rng.dice(a, b);
    return this.do(actor, 'roll');
  }
  p(id: string) {
    return this.s.players.find((x) => x.id === id)!;
  }
  /** Ajusta el saldo manteniendo cuadrada la Banca. */
  cash(id: string, amount: number) {
    this.s.bank.net += amount - this.p(id).cash;
    this.p(id).cash = amount;
    return this;
  }
  own(id: string, ...tiles: number[]) {
    for (const t of tiles) this.s.deeds[t]!.owner = id;
    return this;
  }
  level(level: number, ...tiles: number[]) {
    for (const t of tiles) {
      const d = this.s.deeds[t]!;
      if (d.level === 5) this.s.bank.hotels++;
      else this.s.bank.houses += d.level;
      d.level = level;
      if (level === 5) this.s.bank.hotels--;
      else this.s.bank.houses -= level;
    }
    return this;
  }
  at(id: string, position: number) {
    this.p(id).position = position;
    return this;
  }
  /** Coloca una carta concreta arriba del mazo. */
  topCard(deck: 'suerte' | 'cuadrilla', index: number) {
    this.s.decks[deck] = [index, ...this.s.decks[deck].filter((i) => i !== index)];
    return this;
  }
}
