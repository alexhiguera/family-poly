import { BOARD_SIZE } from '@fp/game-engine';
import { CatmullRomCurve3, Vector3 } from 'three';

/** Medidas del tablero en unidades de casilla. */
export const CORNER = 1.6;
export const SIDE = 9 + CORNER * 2;
export const HALF = SIDE / 2;
/** Mitad del interior, donde está la ciudad. */
export const INNER = HALF - CORNER;
/** Eje de la calzada que rodea la ciudad. */
export const ROAD = 4.17;
export const WATER_Y = -0.3;

export type Side = 'abajo' | 'izquierda' | 'arriba' | 'derecha';
export interface TilePose {
  x: number;
  z: number;
  /** Ancho y fondo en ejes del mundo. */
  w: number;
  d: number;
  side: Side;
  corner: boolean;
  /** Dirección hacia fuera del tablero. */
  out: [number, number];
}

const RING = HALF - CORNER / 2;

export function tilePose(id: number): TilePose {
  const n = ((id % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  const along = n % 10;
  const corner = along === 0;
  // Distancia desde la esquina en la que empieza el lado.
  const offset = corner ? 0 : CORNER / 2 + along - 0.5;
  const w = corner ? CORNER : 1;
  if (n < 10) return { x: RING - offset, z: RING, w, d: CORNER, side: 'abajo', corner, out: [0, 1] };
  if (n < 20) return { x: -RING, z: RING - offset, w: CORNER, d: w, side: 'izquierda', corner, out: [-1, 0] };
  if (n < 30) return { x: -RING + offset, z: -RING, w, d: CORNER, side: 'arriba', corner, out: [0, -1] };
  return { x: RING, z: -RING + offset, w: CORNER, d: w, side: 'derecha', corner, out: [1, 0] };
}

/** Punto de una casilla en coordenadas propias: `u` a lo largo del lado, `v` hacia fuera (−0,8 a 0,8). */
export function onTile(id: number, u: number, v: number): [number, number] {
  const { x, z, out } = tilePose(id);
  const [ox, oz] = out;
  return [x + ox * v + oz * u, z + oz * v - ox * u];
}

/** Sitio de cada ficha según cuántas comparten casilla. */
export function tokenSlot(
  tile: number,
  index: number,
  count: number,
  inJail: boolean,
): { x: number; z: number; scale: number } {
  if (tile === 10) {
    // La celda es el cuadrante interior; las visitas pasan por el pasillo exterior.
    const { x, z } = tilePose(10);
    if (inJail) {
      const col = (index % 3) - 1;
      const row = Math.floor(index / 3);
      return { x: x + 0.3 + col * 0.34, z: z - 0.05 + row * 0.38, scale: 0.72 };
    }
    return { x: x - 0.62, z: z - 0.55 + index * 0.24, scale: 0.66 };
  }
  const { x, z, corner } = tilePose(tile);
  if (count === 1) return { x, z: z + 0.05, scale: 1 };
  const scale = count === 2 ? 0.86 : 0.7;
  const spread = corner ? 1.45 : 1;
  if (count === 2)
    return { x: x + (index ? 0.23 : -0.23) * spread, z: z + (index ? 0.18 : -0.12) * spread, scale };
  const col = index % 2 ? 0.23 : -0.23;
  const row = Math.floor(index / 2);
  return { x: x + col * spread, z: z + (row * 0.4 - 0.3) * spread, scale };
}

// ─── El río ────────────────────────────────────────────────────────────────

const RIVER_HALF = 0.48;

export interface RiverSample {
  x: number;
  z: number;
  /** Normal hacia la orilla derecha según baja el agua. */
  nx: number;
  nz: number;
  half: number;
}
/** Paso del río por un cuadrado centrado: punto, dirección hacia fuera y ancho a lo largo del borde. */
export interface Crossing {
  x: number;
  z: number;
  out: [number, number];
  width: number;
}
export interface River {
  samples: readonly RiverSample[];
  distance(x: number, z: number): number;
  /** Posición y ángulo para un puente que cruce el río a la altura de este punto. */
  bridgeAt(x: number, z: number): { x: number; z: number; ry: number };
  /** Entrada y salida del cuadrado de semilado `r`. */
  crossings(r: number): [Crossing, Crossing];
}

const SAMPLES = 420;
/** El cauce entra una vez en el tablero y sale una vez; fuera se ensancha. */
export function makeRiver(points: readonly (readonly [number, number])[]): River {
  const curve = new CatmullRomCurve3(
    points.map(([x, z]) => new Vector3(x, 0, z)),
    false,
    'centripetal',
  );
  const samples = Array.from({ length: SAMPLES + 1 }, (_, i): RiverSample => {
    const u = i / SAMPLES;
    const p = curve.getPointAt(u);
    const t = curve.getTangentAt(u);
    const outside = Math.max(0, Math.max(Math.abs(p.x), Math.abs(p.z)) - 6.2);
    return { x: p.x, z: p.z, nx: -t.z, nz: t.x, half: RIVER_HALF + Math.min(2.2, outside * 0.12) };
  });
  const distance = (x: number, z: number) => {
    let best = Number.POSITIVE_INFINITY;
    for (const s of samples) best = Math.min(best, Math.hypot(s.x - x, s.z - z) - s.half);
    return best;
  };
  const bridgeAt = (x: number, z: number) => {
    let best = samples[0]!;
    for (const s of samples) if (Math.hypot(s.x - x, s.z - z) < Math.hypot(best.x - x, best.z - z)) best = s;
    return { x: best.x, z: best.z, ry: Math.atan2(-best.nz, best.nx) };
  };
  const cross = (s: RiverSample, r: number): Crossing => {
    const onX = Math.abs(s.x) > Math.abs(s.z);
    const out: [number, number] = onX ? [Math.sign(s.x), 0] : [0, Math.sign(s.z)];
    return {
      x: onX ? out[0] * r : s.x,
      z: onX ? s.z : out[1] * r,
      out,
      width: (s.half * 2) / Math.abs(onX ? s.nz : s.nx),
    };
  };
  const crossings = (r: number): [Crossing, Crossing] => {
    const inside = samples.filter((s) => Math.max(Math.abs(s.x), Math.abs(s.z)) <= r);
    return [cross(inside[0]!, r), cross(inside.at(-1)!, r)];
  };
  return { samples, distance, bridgeAt, crossings };
}

// ─── Saltos de ficha ───────────────────────────────────────────────────────

export interface Hop {
  /** Casilla de origen del salto en curso y avance dentro de él. */
  index: number;
  t: number;
  done: boolean;
}
/** Parte de la animación dedicada a saltar; el resto es el asentamiento final. */
export const hopPhase = (progress: number, steps: number): Hop => {
  const n = Math.abs(steps);
  const share = 0.92;
  const at = Math.min(1, progress / share) * n;
  const index = Math.min(n - 1, Math.floor(at));
  return { index, t: Math.min(1, at - index), done: at >= n };
};
/** Instantes (0-1) en los que la ficha toca el suelo, para sincronizar el sonido. */
export const landings = (steps: number): number[] => {
  const n = Math.abs(steps);
  return Array.from({ length: n }, (_, i) => ((i + 1) / n) * 0.92);
};
