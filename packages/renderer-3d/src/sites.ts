/** Todo lo que cambia en el 3D de una ciudad a otra: río, barrios, vehículos, relieve y colores. */
import type { MapId } from '@fp/game-engine';
import { makeRiver, type River, ROAD } from './layout.ts';
import { at, CITY, type Placement, TREES } from './placements.ts';

interface Boat {
  model: string;
  period: number;
  start: number;
  offset: number;
  s: number;
  dir: 1 | -1;
}

export interface Site {
  river: River;
  /** Edificios y mobiliario del interior, por modelo. */
  items: Readonly<Record<string, readonly Placement[]>>;
  /** Césped: centro, ancho y fondo. */
  lawns: readonly (readonly [number, number, number, number])[];
  /** Pasos de cebra: centro y si cruzan una calzada horizontal. */
  crosswalks: readonly (readonly [number, number, 0 | 1])[];
  tram: boolean;
  /** Monte de Artxanda con su funicular y caseríos. */
  funicular: boolean;
  baldosa: boolean;
  /** Altura de los montes del horizonte; 1 = los de Bilbao. */
  hills: number;
  cars: readonly string[];
  boats: readonly Boat[];
  /** Edificios de los barrios que rodean el tablero. */
  houses: readonly string[];
  /** Hitos fuera del tablero; sin `y` se apoyan en el terreno. */
  far: Readonly<Record<string, readonly Placement[]>>;
  frame: string;
  paper: readonly [string, string];
  paving: string;
  /** Sitio del árbol de Navidad. */
  tree: readonly [number, number];
}

const Q = Math.PI / 2;
const bridge = (river: River, x: number, z: number, s = 1): Placement => ({
  ...river.bridgeAt(x, z),
  y: -0.02,
  s,
});

// ─── Bilbao ────────────────────────────────────────────────────────────────

/** Entra por la izquierda, dibuja un meandro y sale por arriba. */
const RIA = makeRiver([
  [-34, -5],
  [-20, -2.2],
  [-11, -0.5],
  [-7.2, -0.05],
  [-4.6, 0],
  [-2.7, 0.42],
  [-0.9, 1.12],
  [0.75, 0.85],
  [1.6, -0.45],
  [2.2, -2.2],
  [2.85, -4.4],
  [3.2, -7],
  [4.6, -11],
  [8, -17],
  [12, -26],
]);

const BILBAO: Site = {
  river: RIA,
  items: {
    ...CITY,
    ...TREES,
    puente_piedra: [bridge(RIA, -2.0, 0.7)],
    pasarela_blanca: [bridge(RIA, 0.85, 0.75)],
    puente_rojo: [bridge(RIA, 1.95, -1.4, 0.9)],
  },
  lawns: [
    [-1.9, 3.66, 0.62, 0.42],
    [-3.0, 2.5, 0.28, 1.4],
    [0.32, -0.4, 1.25, 1.35],
    [1.34, -2.5, 0.95, 1.1],
    [-2.25, 1.88, 0.75, 0.62],
    [0.92, -1.62, 0.7, 0.34],
    [-0.9, -2.2, 0.9, 0.24],
    [2.98, -2.4, 1.3, 0.85],
    [1.5, 3.68, 0.2, 0.3],
    [3.1, 1.85, 0.4, 0.5],
    [2.6, -0.95, 0.4, 0.3],
  ],
  crosswalks: [
    [0, ROAD, 1],
    [-ROAD, 1.6, 0],
    [ROAD, 1.0, 0],
    [-1.6, -ROAD, 1],
    [2.1, ROAD, 1],
    [ROAD, -2.7, 0],
  ],
  tram: true,
  funicular: true,
  baldosa: true,
  hills: 1,
  cars: ['coche_1', 'taxi', 'autobus', 'coche_2', 'coche_3', 'coche_1', 'coche_2', 'taxi'],
  boats: [
    { model: 'barco_ria', period: 150, start: 0.42, offset: 0.13, s: 0.78, dir: 1 },
    { model: 'gabarra', period: 210, start: 0.15, offset: -0.18, s: 0.7, dir: -1 },
    { model: 'trainera', period: 120, start: 0.66, offset: 0.02, s: 0.72, dir: 1 },
  ],
  houses: ['bloque_1', 'bloque_2', 'bloque_3', 'ensanche_1', 'ensanche_3', 'casco_1', 'casco_2', 'casco_4'],
  far: {
    puente_colgante: [{ ...RIA.bridgeAt(-8.4, -0.2), y: -0.32, s: 1.1 }],
    caserio: [
      { x: 8.2, z: -11.6, ry: 0.3 },
      { x: 6.5, z: -12, ry: -0.4 },
    ],
  },
  frame: '#1c5a6b',
  paper: ['#fffaf0', '#fff6e0'],
  paving: '#d8cfb9',
  tree: [-1.25, -0.12],
};

// ─── Mobiliario de las ciudades nuevas ─────────────────────────────────────

/** Arbolado de un parque: reparto regular sin azar, siempre el mismo. */
function grove(...parks: [x: number, z: number, w: number, d: number, count: number][]) {
  const trees: Record<string, Placement[]> = { arbol_1: [], arbol_2: [], arbol_3: [], arbusto: [] };
  const names = ['arbol_1', 'arbol_2', 'arbol_1', 'arbol_3', 'arbusto'];
  for (const [x, z, w, d, count] of parks)
    for (let i = 0; i < count; i++)
      trees[names[i % names.length]!]!.push({
        x: x + (((i * 0.7548777 + 0.3) % 1) - 0.5) * (w - 0.2),
        z: z + (((i * 0.5698403 + 0.6) % 1) - 0.5) * (d - 0.2),
        ry: i * 1.7,
        s: 0.75 + (i % 4) * 0.08,
      });
  return trees;
}
const SEMAFOROS = at([-3.92, 3.92], [3.92, 3.92, -Q], [3.92, -2.55, Math.PI]);
const PLAZA_LAMPS = at([-1.8, 1.98], [0.4, 1.98], [-1.8, 3.02], [0.4, 3.02]);
const PLAZA_BENCHES = at([-1.3, 1.92, Math.PI], [-0.2, 1.92, Math.PI]);

// ─── Nueva York ────────────────────────────────────────────────────────────

/** El East River baja entre Manhattan y Brooklyn y se abre a la bahía por la derecha. */
const EAST_RIVER = makeRiver([
  [9, -34],
  [6, -20],
  [3.4, -11.5],
  [2.6, -7.2],
  [2.45, -4.6],
  [2.42, -2.9],
  [2.3, -1.6],
  [2.3, -0.4],
  [2.7, 0.75],
  [3.6, 1.3],
  [4.7, 1.4],
  [7.2, 1.5],
  [11, 2.6],
  [20, 6],
  [34, 10],
]);

const NUEVA_YORK: Site = {
  river: EAST_RIVER,
  items: {
    // Primera línea: Wall Street, Chinatown y el sur de la isla
    ny_bolsa: at([-3.55, 3.55]),
    ny_chinatown: at([-2.75, 3.5]),
    ny_perritos: at([-1.95, 3.6, 0, 0.8]),
    ny_libertad: at([3.2, 3.05, 0, 1.3]),
    ny_coney: at([1.98, 3.6]),
    ny_teatro: at([1.42, 2.6]),
    ny_times: at([0.86, 2.55]),
    ny_oculus: at([-3.3, 2.62]),
    ny_flatiron: at([-2.32, 2.45, 0, 0.85]),
    // Centro
    ny_grand_central: at([-3.38, 1.4]),
    ny_prisma: at([-2.55, 1.35]),
    ny_rockefeller: at([-0.7, 1.2]),
    ny_onu: at([1.4, 1.2]),
    ny_empire: at([-1.55, 0.35]),
    ny_chrysler: at([0.55, 0.3]),
    ny_arco: at([0.4, 1.28, 0, 0.75]),
    // Norte
    ny_museo: at([-2.4, -2.0]),
    fuente: at([-0.45, -2.76]),
    // Brooklyn y Queens
    ny_globo: at([3.48, -0.55, 0, 0.95]),
    ny_deposito: at([3.35, 0.12, 0, 0.9]),
    ny_teleferico: at([3.42, -2.35, 0, 0.95]),
    ny_puente: [bridge(EAST_RIVER, 2.3, -1.45)],
    puente_rojo: [bridge(EAST_RIVER, 2.42, -3.4, 0.88)],
    // Manzanas
    ny_rasca_1: at([-2.4, 0.4], [-3.6, -0.55], [1.28, 0.3], [-0.55, -0.62], [-3.55, -2.5], [0.15, -3.62]),
    ny_rasca_2: at([-3.5, 0.45], [-2.35, -0.6], [0.95, -0.6], [-3.5, -3.55], [-1.2, -3.6], [1.3, -3.6]),
    ny_ladrillo_1: at([-0.35, 3.62], [-2.98, -0.55], [-3.5, -1.55], [-2.75, -3.55], [3.6, -2.94]),
    ny_ladrillo_2: at([0.35, 3.62], [-2.95, 0.42], [-2.75, -1.25], [0.72, -3.6], [1.55, -0.55], [3.6, -1.9]),
    ny_soho: at([1.0, 3.6], [0.2, -0.6], [-1.35, -0.6], [-1.95, -3.58], [-0.5, -3.6], [3.55, -1.1, 0, 0.8]),
    ...grove(
      [-0.35, -2.1, 3.1, 1.9, 34],
      [3.2, 2.2, 1.2, 0.3, 5],
      [3.2, 3.75, 1.2, 0.3, 5],
      [2.45, 2.85, 0.3, 0.9, 4],
      [1.85, 2.9, 0.3, 0.4, 2],
      [-2.1, 0.92, 1.3, 0.2, 5],
      [0.95, 0.8, 0.9, 0.2, 4],
      [-0.6, 1.64, 1.1, 0.2, 4],
      [-3.3, 2.03, 1.0, 0.2, 4],
      [1.5, -2.2, 0.2, 1.4, 5],
    ),
    farola: [
      ...PLAZA_LAMPS,
      ...at([-1.75, -1.15], [1.1, -1.15], [1.1, -3.1], [2.45, 2.3], [-3.86, 1.95], [1.85, 1.75]),
    ],
    banco: [...PLAZA_BENCHES, ...at([-0.85, -2.76, Q], [-0.05, -2.76, -Q])],
    terraza: at([0.62, 3.08], [0.68, 2.05, 0.6], [-0.1, 0.55], [0.05, 0.78, 1]),
    semaforo: SEMAFOROS,
  },
  lawns: [
    [-0.35, -2.1, 3.1, 1.95],
    [3.05, 2.95, 1.6, 1.8],
    [0.4, 1.28, 0.6, 0.62],
  ],
  crosswalks: [
    [-0.7, ROAD, 1],
    [-ROAD, 1.0, 0],
    [-ROAD, -1.05, 0],
    [-1.6, -ROAD, 1],
    [1.4, ROAD, 1],
    [ROAD, -1.5, 0],
  ],
  tram: false,
  funicular: false,
  baldosa: false,
  hills: 0.08,
  cars: ['ny_taxi', 'coche_1', 'ny_taxi', 'autobus', 'ny_taxi', 'coche_3', 'ny_taxi', 'coche_2'],
  boats: [
    { model: 'ny_ferry', period: 140, start: 0.5, offset: 0.14, s: 0.9, dir: 1 },
    { model: 'gabarra', period: 210, start: 0.2, offset: -0.18, s: 0.7, dir: -1 },
    { model: 'ny_ferry', period: 170, start: 0.78, offset: 0.12, s: 0.9, dir: -1 },
  ],
  houses: [
    'ny_rasca_1',
    'ny_rasca_2',
    'ny_ladrillo_1',
    'ny_ladrillo_2',
    'ny_soho',
    'ny_rasca_1',
    'ny_rasca_2',
    'ny_deposito',
  ],
  far: {
    ny_puente: [{ ...EAST_RIVER.bridgeAt(8.6, 1.9), y: -0.32, s: 1.3 }],
    ny_prisma: [
      { x: -8, z: -8.2, s: 1.2 },
      { x: 0.6, z: -9, s: 1.15 },
    ],
    ny_chrysler: [{ x: -4.2, z: -8.6, s: 1.15 }],
  },
  frame: '#23304f',
  paper: ['#fdfdfb', '#eceff5'],
  paving: '#cfccc4',
  tree: [-1.62, 1.4],
};

// ─── Londres ───────────────────────────────────────────────────────────────

/** El Támesis cruza de izquierda a derecha con dos meandros. */
const THAMES = makeRiver([
  [-34, -8],
  [-20, -4.4],
  [-11, -1.4],
  [-7.2, -0.6],
  [-4.6, -0.45],
  [-3.2, -0.25],
  [-1.9, 0.6],
  [-0.6, 0.98],
  [0.6, 0.4],
  [1.5, -0.7],
  [2.6, -1.1],
  [3.6, -0.9],
  [4.7, -0.8],
  [7.2, -0.7],
  [11, -0.2],
  [20, 2],
  [34, 6],
]);

const LONDRES: Site = {
  river: THAMES,
  items: {
    // Orilla norte, junto al río
    ldn_buckingham: at([-3.3, -1.55]),
    ldn_parlamento: at([-2.05, -0.62]),
    ldn_columna: at([-0.95, -0.15, 0, 0.9]),
    ldn_san_pablo: at([-0.32, -0.95, 0, 0.95]),
    ldn_pepino: at([1.0, -1.75]),
    ldn_torre: at([1.98, -2.2, 0, 0.95]),
    ldn_piccadilly: at([-1.05, -1.2, 0, 0.95]),
    // Orilla norte, segunda línea
    ldn_albert_hall: at([-3.4, -2.6]),
    quiosco: at([-2.15, -1.75, 0, 0.8]),
    ldn_mercado: at([-1.3, -2.55]),
    ldn_metro: at([-0.45, -2.6], [1.62, 3.62]),
    ldn_kings: at([-1.6, -3.5]),
    ldn_pancras: at([-0.6, -3.55]),
    ldn_camden: at([0.32, -3.55]),
    // Orilla sur
    ldn_noria: at([-3.12, 1.3, 0, 1.05]),
    ldn_shard: at([2.32, 0.55]),
    ldn_globe: at([1.12, 1.5, 0, 0.95]),
    ldn_battersea: at([-3.45, 2.62]),
    ldn_observatorio: at([3.3, 2.5, 0, 1.05]),
    ldn_cabina: at([0.72, 2.45, 0, 0.75], [-1.95, 1.75, 0, 0.6]),
    ldn_guardia: at([-3.3, -0.98, 0, 0.5]),
    ldn_tower_bridge: [bridge(THAMES, 1.05, -0.15)],
    puente_piedra: [bridge(THAMES, 3.25, -0.95, 0.9)],
    // Manzanas
    ldn_casas_1: at(
      [-0.95, 3.62],
      [1.42, 2.55],
      [3.0, 0.4, 0, 0.9],
      [3.45, -2.05],
      [1.05, -2.85],
      [-2.55, 2.62],
      [1.12, -3.58],
    ),
    ldn_casas_2: at([-2.72, 3.6], [2.3, 3.6], [3.62, 0.4], [-2.55, -2.65], [2.4, -3.55], [2.05, 1.5]),
    ldn_notting: at([-0.25, 3.62], [-3.55, -3.55], [2.75, 1.4], [0.35, -2.65], [3.05, -3.55]),
    ldn_pub: at([-1.98, 3.58], [3.4, 1.4, 0, 0.95], [-2.8, -3.52], [1.78, -3.52], [3.0, -2.85]),
    ...grove(
      [-2.5, -1.75, 0.3, 0.8, 4],
      [-1.8, -1.75, 0.3, 0.8, 4],
      [3.2, 3.55, 0.85, 0.5, 7],
      [2.25, 2.86, 0.7, 0.3, 4],
      [-3.45, 3.55, 0.7, 0.5, 7],
      [-3.5, 1.75, 0.65, 0.45, 5],
      [-0.7, 1.66, 1.8, 0.2, 6],
      [3.3, 0.95, 1.0, 0.2, 5],
      [-0.35, -2.05, 1.0, 0.4, 5],
      [0.5, -2.2, 0.3, 0.5, 3],
      [2.3, -2.95, 0.7, 0.3, 4],
      [-2.75, -2.15, 0.5, 0.3, 3],
      [1.55, -1.75, 0.2, 0.5, 2],
    ),
    farola: [
      ...PLAZA_LAMPS,
      ...at(
        [-1.5, 0.05],
        [-0.4, 0.22],
        [-2.05, 1.35],
        [2.4, 0.95],
        [-1.55, -2.0],
        [0.45, -1.4],
        [2.75, -1.75],
      ),
    ],
    banco: [...PLAZA_BENCHES, ...at([-2.4, -1.4])],
    terraza: at([1.75, 1.05], [1.62, 1.95, 1], [0.6, 3.1], [-1.95, 2.95], [-0.3, 0.1]),
    semaforo: SEMAFOROS,
  },
  lawns: [
    [-2.15, -1.75, 0.95, 0.85],
    [3.2, 3.55, 0.95, 0.6],
    [3.3, 2.5, 1.1, 1.0],
    [2.25, 2.45, 0.7, 1.0],
    [-3.45, 3.55, 0.8, 0.6],
    [-3.5, 1.75, 0.75, 0.55],
    [-3.3, -1.12, 1.0, 0.24],
  ],
  crosswalks: [
    [-0.7, ROAD, 1],
    [-ROAD, 1.2, 0],
    [ROAD, 0.9, 0],
    [-2.2, -ROAD, 1],
    [1.95, ROAD, 1],
    [ROAD, -2.7, 0],
  ],
  tram: false,
  funicular: false,
  baldosa: false,
  hills: 0.32,
  cars: ['ldn_bus', 'ldn_taxi', 'coche_1', 'ldn_taxi', 'ldn_bus', 'coche_2', 'ldn_taxi', 'coche_3'],
  boats: [
    { model: 'barco_ria', period: 150, start: 0.42, offset: 0.13, s: 0.78, dir: 1 },
    { model: 'gabarra', period: 210, start: 0.15, offset: -0.18, s: 0.7, dir: -1 },
    { model: 'trainera', period: 120, start: 0.66, offset: 0.02, s: 0.72, dir: 1 },
  ],
  houses: [
    'ldn_casas_1',
    'ldn_casas_2',
    'ldn_notting',
    'ldn_pub',
    'ldn_casas_1',
    'ldn_casas_2',
    'ldn_casas_1',
    'ldn_metro',
  ],
  far: {
    ldn_barrera: [{ ...THAMES.bridgeAt(8.2, -0.6), y: -0.34, s: 1.6 }],
    ldn_battersea: [{ x: -8.2, z: 1.2, s: 1.1 }],
  },
  frame: '#5c1a2c',
  paper: ['#fffaf1', '#f8e8d2'],
  paving: '#d6cdbd',
  tree: [2.25, 2.4],
};

export const SITES: Readonly<Record<MapId, Site>> = {
  bilbao: BILBAO,
  nuevayork: NUEVA_YORK,
  londres: LONDRES,
};
