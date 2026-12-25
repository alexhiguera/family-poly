/** Geometría del tablero 2D en unidades propias: casilla de 100, esquina de 160, lado de 1220. */
export const SIZE = 1220;
export const CORNER = 160;
export const CELL = 100;

export type Side = 'bottom' | 'left' | 'top' | 'right' | 'corner';
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Point {
  x: number;
  y: number;
}

/** Salida abajo a la derecha; se avanza en sentido horario. */
export function tileRect(id: number): Rect {
  const far = SIZE - CORNER;
  const step = (id % 10) - 1;
  switch (Math.floor(id / 10)) {
    case 0:
      return id === 0
        ? { x: far, y: far, w: CORNER, h: CORNER }
        : { x: far - id * CELL, y: far, w: CELL, h: CORNER };
    case 1:
      return id === 10
        ? { x: 0, y: far, w: CORNER, h: CORNER }
        : { x: 0, y: far - (step + 1) * CELL, w: CORNER, h: CELL };
    case 2:
      return id === 20
        ? { x: 0, y: 0, w: CORNER, h: CORNER }
        : { x: CORNER + step * CELL, y: 0, w: CELL, h: CORNER };
    default:
      return id === 30
        ? { x: far, y: 0, w: CORNER, h: CORNER }
        : { x: far, y: CORNER + step * CELL, w: CORNER, h: CELL };
  }
}

const percent = (n: number) => `${(n / SIZE) * 100}%`;
/** Posición CSS de una casilla dentro del tablero. */
export function tileBox(id: number) {
  const r = tileRect(id);
  return { left: percent(r.x), top: percent(r.y), width: percent(r.w), height: percent(r.h) };
}

export function sideOf(id: number): Side {
  if (id % 10 === 0) return 'corner';
  return (['bottom', 'left', 'top', 'right'] as const)[Math.floor(id / 10)]!;
}

/** Giro de cada lado: el pie de la casilla mira hacia fuera, como en un tablero de mesa. */
export const tileAngle = (id: number): number => [0, 90, 180, -90][Math.floor(id / 10)]!;
/** Lleva a su sitio una casilla dibujada en vertical, con la franja arriba y 100 (o 160) × 160. */
export function tileFrame(id: number): string {
  const c = center(tileRect(id));
  return `translate(${c.x} ${c.y}) rotate(${tileAngle(id)}) translate(${id % 10 === 0 ? -CORNER / 2 : -CELL / 2} ${-CORNER / 2})`;
}

export const center = (r: Rect): Point => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Punto donde se apoya la primera ficha de una casilla. */
export function tileAnchor(id: number): Point {
  const r = tileRect(id);
  const c = center(r);
  switch (sideOf(id)) {
    case 'bottom':
      return { x: c.x, y: r.y + 70 };
    case 'top':
      return { x: c.x, y: r.y + 90 };
    case 'left':
      return { x: r.x + 90, y: c.y };
    case 'right':
      return { x: r.x + 70, y: c.y };
    case 'corner':
      return id === 0 || id === 20 ? { x: c.x, y: c.y + (id === 0 ? 14 : 4) } : c;
  }
}

/** Celda interior del Calabozo; los visitantes se quedan en la acera. */
export const CELL_CENTER: Point = { x: 99, y: SIZE - CORNER + 66 };
const VISITORS: readonly Point[] = [
  { x: 26, y: 1194 },
  { x: 62, y: 1194 },
  { x: 98, y: 1194 },
  { x: 134, y: 1194 },
  { x: 24, y: 1154 },
  { x: 24, y: 1114 },
];

const SPREAD: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [
    [-22, 0],
    [22, 0],
  ],
  3: [
    [-23, -14],
    [23, -14],
    [0, 20],
  ],
  4: [
    [-23, -20],
    [23, -20],
    [-23, 20],
    [23, 20],
  ],
  5: [
    [-25, -28],
    [25, -28],
    [0, 0],
    [-25, 28],
    [25, 28],
  ],
  6: [
    [-24, -36],
    [24, -36],
    [-24, 0],
    [24, 0],
    [-24, 36],
    [24, 36],
  ],
};

/** Sitio y tamaño de la ficha `index` de `count` que comparten casilla. */
export function slot(tile: number, index: number, count: number, jailed: boolean): Point & { scale: number } {
  if (tile === 10 && !jailed) return { ...(VISITORS[index] ?? VISITORS[0]!), scale: 0.72 };
  const base = tile === 10 ? CELL_CENTER : tileAnchor(tile);
  const [dx, dy] = (SPREAD[Math.min(6, Math.max(1, count))] ?? SPREAD[1]!)[index] ?? [0, 0];
  const side = sideOf(tile);
  if (side === 'corner' && tile !== 10) return cornerSlot(base, index, count);
  const flat = side === 'left' || side === 'right';
  const [ox, oy] = flat ? [dy * 1.25, dx * 0.8] : [dx, dy];
  const scale = count === 1 ? (flat ? 0.9 : 1) : count === 2 ? 0.84 : 0.72;
  return { x: base.x + ox, y: base.y + oy, scale };
}

/** En las esquinas, una o dos filas que dejan leer el rótulo de arriba y el de abajo. */
function cornerSlot(base: Point, index: number, count: number): Point & { scale: number } {
  const perRow = count <= 3 ? count : Math.ceil(count / 2);
  const inRow = Math.min(perRow, count - (index >= perRow ? perRow : 0));
  const row = index >= perRow ? 1 : 0;
  const scale = count === 1 ? 1.1 : count === 2 ? 1 : count === 3 ? 0.84 : 0.68;
  const gap = count === 2 ? 68 : 49;
  return {
    x: base.x + ((index % perRow) - (inRow - 1) / 2) * gap,
    y: base.y + (count > 3 ? row * 38 - 27 : 0),
    scale,
  };
}

/** Eje de la ría, de aguas arriba (derecha) a la desembocadura (izquierda). */
export const RIVER: readonly Point[] = sampleCurve(
  [
    [1095, 372],
    [985, 402],
    [890, 470],
    [800, 520],
    [690, 552],
    [600, 612],
    [520, 700],
    [400, 762],
    [270, 806],
    [125, 870],
  ],
  12,
);
/** La ría se ensancha hacia el mar. */
export const riverWidth = (t: number): number => 62 + 46 * t;

export function sampleCurve(points: readonly (readonly [number, number])[], per: number): Point[] {
  const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const out: Point[] = [];
  for (let i = 0; i < points.length - 1; i++)
    for (let j = 0; j < per; j++) out.push(catmull(at(i - 1), at(i), at(i + 1), at(i + 2), j / per));
  const last = at(points.length - 1);
  out.push({ x: last[0], y: last[1] });
  return out;
}
type P = readonly [number, number];
function catmull(a: P, b: P, c: P, d: P, t: number): Point {
  const f = (k: 0 | 1) =>
    0.5 *
    (2 * b[k] +
      (c[k] - a[k]) * t +
      (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
      (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
  return { x: f(0), y: f(1) };
}

/** Contorno de una cinta de anchura variable alrededor de una línea. */
export function ribbon(line: readonly Point[], width: (t: number) => number): Point[] {
  const left: Point[] = [];
  const right: Point[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / length;
    const ny = (b.x - a.x) / length;
    const half = width(i / (line.length - 1)) / 2;
    left.push({ x: p.x + nx * half, y: p.y + ny * half });
    right.push({ x: p.x - nx * half, y: p.y - ny * half });
  });
  return [...left, ...right.reverse()];
}
export const toPath = (points: readonly Point[], close = false): string =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`;

/** Punto a distancia proporcional `t` (0-1) de una polilínea. */
export function along(line: readonly Point[], t: number): Point {
  const lengths = line.slice(1).map((p, i) => Math.hypot(p.x - line[i]!.x, p.y - line[i]!.y));
  let left = lengths.reduce((a, b) => a + b, 0) * Math.max(0, Math.min(1, t));
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i]!;
    if (left <= l || i === lengths.length - 1) {
      const f = l === 0 ? 0 : left / l;
      const a = line[i]!;
      const b = line[i + 1]!;
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    left -= l;
  }
  return line[0]!;
}

/** Plaza central donde ruedan los dados. */
export const PLAZA: Point = { x: 760, y: 800 };
/** Mazos sobre el tablero. */
export const DECK_SPOTS = { suerte: { x: 250, y: 548 }, cuadrilla: { x: 962, y: 930 } } as const;
