import { BOARD_SIZE, type GameEvent, type PublicState } from '@fp/game-engine';
import type { PlayingEvent } from '@fp/ui';
import { type Point, slot, tileAnchor } from './geometry.ts';

export interface Pose extends Point {
  scale: number;
  /** Altura sobre el tablero. */
  lift: number;
  tilt: number;
  squash: number;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const flat = (p: Point & { scale: number }): Pose => ({ ...p, lift: 0, tilt: 0, squash: 0 });

/**
 * Calcula dónde está cada ficha en cada instante. Función del tiempo real: a cualquier frecuencia de
 * fotogramas la ficha recorre el mismo camino en el mismo tiempo.
 */
export class TokenMotion {
  readonly poses = new Map<string, Pose>();
  private origin: { n: number; pose: Pose } | null = null;
  private last = 0;
  reduced = false;

  /** Posición visible de un jugador, para lanzar monedas desde ella. */
  where(id: string): Point | null {
    return this.poses.get(id) ?? null;
  }

  update(now: number, game: PublicState, current: PlayingEvent | null, speed: number) {
    const dt = this.last === 0 ? 1 : Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    const mover =
      current && (current.event.type === 'moved' || current.event.type === 'jailed') ? current : null;
    const moverId = mover ? (mover.event as { player: string }).player : null;
    const goal = mover?.event.type === 'moved' ? mover.event.to : null;

    const alive = game.players.filter((p) => !p.bankrupt);
    const cell = (p: (typeof alive)[number]) => {
      const position = p.id === moverId && goal !== null ? goal : p.position;
      return { position, jailed: position === 10 && p.inJail };
    };
    for (const p of alive) {
      const mine = cell(p);
      const mates = alive.filter((o) => {
        const c = cell(o);
        return c.position === mine.position && c.jailed === mine.jailed;
      });
      const target = flat(slot(mine.position, mates.indexOf(p), mates.length, mine.jailed));
      const pose = this.poses.get(p.id);
      if (!pose) {
        this.poses.set(p.id, target);
        continue;
      }
      if (mover && p.id === moverId) {
        if (this.origin?.n !== mover.event.n) this.origin = { n: mover.event.n, pose: { ...pose } };
        const t = clamp01((now - mover.start) / mover.duration);
        const next =
          mover.event.type === 'moved'
            ? this.hop(mover.event, t, mover.duration * speed, this.origin.pose, target)
            : this.arrest(t, this.origin.pose, target);
        this.poses.set(p.id, next);
        continue;
      }
      // Reposo: se acerca con suavidad a su sitio cuando cambian los vecinos.
      const k = 1 - Math.exp(-dt * 10 * speed);
      const idle =
        p.id === game.turn.playerId && !this.reduced && !current ? Math.abs(Math.sin(now / 420)) * 5 : 0;
      this.poses.set(p.id, {
        x: mix(pose.x, target.x, k),
        y: mix(pose.y, target.y, k),
        scale: mix(pose.scale, target.scale, k),
        lift: mix(pose.lift, idle, k),
        tilt: mix(pose.tilt, 0, k),
        squash: mix(pose.squash, 0, k),
      });
    }
    for (const id of this.poses.keys()) if (!alive.some((p) => p.id === id)) this.poses.delete(id);
  }

  /** Saltos encadenados de casilla en casilla, con salida y llegada suaves. */
  private hop(
    e: Extract<GameEvent, { type: 'moved' }>,
    t: number,
    totalMs: number,
    from: Pose,
    to: Pose,
  ): Pose {
    const count = Math.max(1, Math.abs(e.steps));
    const dir = Math.sign(e.steps) || 1;
    const lead = 110 / totalMs;
    const p = clamp01((t - lead) / (1 - lead * 2));
    const travelled = mix(p, smooth(p), 0.4) * count;
    const i = Math.min(count - 1, Math.floor(travelled));
    const f = clamp01(travelled - i);
    const at = (step: number): Point => {
      if (step === 0) return from;
      if (step === count) return to;
      const tile = (((e.from + dir * step) % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
      return tile === 10 ? { x: 62, y: 1190 } : tileAnchor(tile);
    };
    const a = at(i);
    const b = at(i + 1);
    const g = mix(f, smooth(f), 0.55);
    const height = this.reduced ? 0 : 20 + 26 / Math.sqrt(count);
    const arc = Math.sin(Math.PI * f);
    const travelling = this.reduced ? 0 : Math.min(1, p * 8, (1 - p) * 8);
    return {
      x: mix(a.x, b.x, g),
      y: mix(a.y, b.y, g),
      scale: mix(mix(from.scale, 1.06, Math.min(1, p * 5)), to.scale, smooth(clamp01((p - 0.85) / 0.15))),
      lift: arc * height,
      tilt: travelling * Math.sin(Math.PI * 2 * f) * 5 * Math.sign(b.x - a.x || 1),
      squash: this.reduced ? 0 : (1 - arc) ** 4 * 0.1 * (p > 0 && p < 1 ? 1 : 0),
    };
  }

  /** Tiembla, sale volando en parábola y cae dentro de la celda. */
  private arrest(t: number, from: Pose, to: Pose): Pose {
    if (this.reduced) return { ...to, x: mix(from.x, to.x, smooth(t)), y: mix(from.y, to.y, smooth(t)) };
    const shake = t < 0.2 ? Math.sin(t * 190) * 5 * smooth(t / 0.2) : 0;
    const f = smooth(clamp01((t - 0.2) / 0.55));
    const drop = clamp01((t - 0.75) / 0.25);
    const bounce = drop > 0 ? Math.abs(Math.sin(drop * Math.PI * 2)) * (1 - drop) * 26 : 0;
    const arc = Math.sin(Math.PI * f);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    return {
      x: mix(from.x, to.x, f) + shake,
      y: mix(from.y, to.y, f),
      scale: mix(from.scale, to.scale, f) * (1 + arc * 0.7),
      lift: arc * Math.min(240, 60 + distance * 0.25) + bounce,
      tilt: f * 720,
      squash: 0,
    };
  }
}

/** Ejecuta `fn` en cada fotograma mientras el componente esté montado. */
export function startLoop(fn: (now: number) => void): () => void {
  let raf = requestAnimationFrame(function step() {
    raf = requestAnimationFrame(step);
    // `performance.now()` comparte reloj con el director, a diferencia del instante de rAF.
    fn(performance.now());
  });
  return () => cancelAnimationFrame(raf);
}
