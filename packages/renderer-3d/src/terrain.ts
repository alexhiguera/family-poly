import { seededRng } from '@fp/game-engine';
import { BufferAttribute, Color, PlaneGeometry } from 'three';
import { HALF } from './layout.ts';
import type { Placement } from './placements.ts';
import type { Site } from './sites.ts';

const GROUND_Y = -0.33;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const hash = (x: number, y: number) => {
  const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
};
function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(0, 1, x - xi);
  const fy = smooth(0, 1, y - yi);
  const a = hash(xi, yi) + (hash(xi + 1, yi) - hash(xi, yi)) * fx;
  const b = hash(xi, yi + 1) + (hash(xi + 1, yi + 1) - hash(xi, yi + 1)) * fx;
  return a + (b - a) * fy;
}
const fbm = (x: number, y: number) =>
  valueNoise(x, y) * 0.55 + valueNoise(x * 2.1, y * 2.1) * 0.28 + valueNoise(x * 4.3, y * 4.3) * 0.17;

/** Altura de los montes que rodean la ciudad. El frente queda bajo para no tapar el tablero. */
export function heightAt(site: Site, x: number, z: number): number {
  const ring = Math.max(Math.abs(x), Math.abs(z));
  if (ring < HALF - 0.4) return -0.85;
  const river = site.river.distance(x, z);
  if (river < 0.12) return -0.85;
  const r = Math.hypot(x * 0.92, z);
  const front = 1 - smooth(-2, 9, z) * 0.93;
  const hills = smooth(9.5, 25, r) * (1.6 + fbm(x * 0.13 + 7, z * 0.13 + 3) * 6.4) * front * site.hills;
  const artxanda = site.funicular ? 2.6 * Math.exp(-((x - 7.4) ** 2 + (z + 11.5) ** 2) / 9) : 0;
  const valley = smooth(0.2, 6, river);
  const bank = smooth(0.12, 0.3, river);
  return -0.85 + (GROUND_Y + 0.85) * bank + (hills + artxanda) * valley;
}

export function terrainGeometry(site: Site, segments: number, snowy = false): PlaneGeometry {
  const geometry = new PlaneGeometry(84, 84, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position as BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const [low, mid, high, sand] = ['#8fbf62', '#5fa04a', '#3f7d45', '#d8c899'].map((c) => new Color(c)) as [
    Color,
    Color,
    Color,
    Color,
  ];
  const white = new Color('#e6eff5');
  const c = new Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = heightAt(site, x, z);
    pos.setY(i, y);
    const n = fbm(x * 0.6, z * 0.6);
    c.copy(low)
      .lerp(mid, smooth(0, 1.4, y + n * 0.9))
      .lerp(high, smooth(1.6, 5, y + n));
    if (snowy) c.lerp(white, 0.55 + 0.4 * smooth(0.25, 0.6, n));
    c.lerp(sand, y < -0.4 ? 0.9 : 0);
    c.offsetHSL(0, 0, (n - 0.5) * 0.07);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Barrios y arbolado de los alrededores, siempre iguales. */
export function scatterSurroundings(site: Site, density: number): Record<string, Placement[]> {
  const rng = seededRng(48);
  const f = () => rng.int(10_000) / 10_000;
  const out: Record<string, Placement[]> = {};
  const add = (name: string, p: Placement) => {
    out[name] ??= [];
    out[name].push(p);
  };
  const pick = (list: readonly string[]) => list[rng.int(list.length)]!;
  for (let gx = -19; gx <= 19; gx++)
    for (let gz = -19; gz <= 11; gz++) {
      const x = gx * 1.15 + (f() - 0.5) * 0.3;
      const z = gz * 1.15 + (f() - 0.5) * 0.3;
      const roll = f();
      const turn = (rng.int(4) * Math.PI) / 2;
      const ring = Math.max(Math.abs(x), Math.abs(z));
      if (ring < 7.3 || roll > density) continue;
      const river = site.river.distance(x, z);
      if (river < 0.55) continue;
      const y = heightAt(site, x, z);
      const inFront = z > 5.4;
      if (inFront) {
        if (z > 7.7 && f() < 0.92)
          add(pick(['arbol_1', 'arbol_2', 'arbusto']), { x, z, y, ry: turn, s: 0.85 });
        continue;
      }
      const urban = 1 - smooth(8.5, 15, Math.hypot(x, z));
      if (y < 1.1 && f() < 0.3 + urban * 0.6)
        add(pick(site.houses), { x, z, y: y - 0.03, ry: turn, s: 0.85 + f() * 0.25 });
      else if (f() < 0.12 && y > 0.4 && site.funicular)
        add('caserio', { x, z, y: y - 0.05, ry: (f() - 0.5) * 1.2 });
      else
        for (let k = 0; k < 3; k++) {
          const tx = x + (f() - 0.5) * 0.9;
          const tz = z + (f() - 0.5) * 0.9;
          if (site.river.distance(tx, tz) < 0.35) continue;
          add(y > 0.9 ? 'pino' : pick(['arbol_1', 'arbol_2', 'pino']), {
            x: tx,
            z: tz,
            y: heightAt(site, tx, tz) - 0.03,
            ry: f() * 6,
            s: 0.8 + f() * 0.8,
          });
        }
    }
  return out;
}
