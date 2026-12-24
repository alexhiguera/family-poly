import { bridgeAt } from './layout.ts';

export interface Placement {
  x: number;
  z: number;
  ry?: number;
  s?: number;
  y?: number;
}
type Row = [number, number, number?, number?];
const at = (...rows: Row[]): Placement[] => rows.map(([x, z, ry = 0, s = 1]) => ({ x, z, ry, s }));
const Q = Math.PI / 2;

/** Ciudad interior: cada barrio queda detrás de su casilla y la fachada mira al televisor. */
export const CITY: Record<string, Placement[]> = {
  // Orilla sur y este: Ensanche, Abando, Abandoibarra
  fabrica: at([3.4, 3.5]),
  bloque_1: at([2.45, 3.52], [-2.72, 3.5], [-1.95, -2.12]),
  bloque_2: at([1.72, 3.5], [0.78, -2.05]),
  bloque_3: at([-0.98, 3.56, 0, 0.92], [-2.5, 2.62]),
  estacion_abando: at([0.42, 3.42]),
  basilica: at([-3.52, 3.42]),
  central_electrica: at([-3.5, 2.55, 0, 0.92]),
  boca_metro: at([-3.62, 1.92, Q], [3.62, -2.02, Q]),
  universidad: at([-3.36, 1.28, 0, 0.92]),
  quiosco: at([-2.02, 1.74, 0, 0.85]),
  teatro: at([1.02, 2.14, 0, 0.9]),
  museo_titanio: at([2.54, 0.98, Q, 0.85]),
  ensanche_1: at([2.62, 2.68], [3.66, -3.02, Q]),
  ensanche_2: at([3.52, 2.68], [1.18, -3.45, 0, 0.92]),
  ensanche_3: at([1.78, 2.72], [-0.5, -1.42, 0, 0.92]),
  oficina_r3zon: at([3.5, 1.42, 0, 0.92]),
  estacion_concordia: at([3.52, 0.55, 0, 0.92]),
  torre_cristal: at([3.55, -0.42]),
  oficina_2: at([2.78, -0.42]),
  alhondiga: at([3.3, -1.36, 0, 0.92]),
  fuente: at([3.08, -2.3], [-0.1, -0.42, 0, 0.8]),
  deposito_agua: at([3.66, -3.72, 0, 0.9]),
  // Orilla norte: Casco Viejo, Zorrotzaurre, San Mamés, Campo Volantín
  casco_1: at([-3.66, -1.92], [-2.62, -1.86], [-1.6, -1.42]),
  casco_2: at([-3.22, -1.92], [-2.62, -1.24], [-3.66, -0.84]),
  casco_3: at([-3.12, -1.3], [-2.05, -3.58], [-2.08, -1.42]),
  casco_4: at([-3.66, -1.38], [-3.14, -0.78], [-1.08, -1.42]),
  mercado_ribera: at([-3.18, -2.68]),
  nave_industrial: at([-3.5, -3.52]),
  grua_roja: at([-2.72, -3.44]),
  ayuntamiento: at([-1.5, -0.42, 0, 0.95]),
  estadio: at([-0.8, -3.12]),
  funicular_estacion: at([0.42, -3.42, 0, 0.92]),
  chimenea_parque: at([1.34, -2.5, 0, 0.9]),
  puente_piedra: [{ ...bridgeAt(-2.0, 0.7), y: -0.02 }],
  pasarela_blanca: [{ ...bridgeAt(0.85, 0.75), y: -0.02 }],
  puente_rojo: [{ ...bridgeAt(1.95, -1.4), y: -0.02, s: 0.9 }],
  terraza: at(
    [-1.62, 3.05],
    [-1.42, 3.12, 0.6],
    [0.72, 2.58],
    [0.5, 2.75, 1.1],
    [2.75, 1.98],
    [0.5, -0.32],
    [0.68, -0.12, 0.7],
  ),
  semaforo: at([-3.92, 3.92], [3.92, 3.92, -Q], [3.92, -2.55, Math.PI]),
  parterre: at([3.5, -2.45], [2.72, -2.02], [0.18, -0.75, 0.4], [-2.05, 2.05], [3.05, 1.92]),
};

/** Mobiliario repetido. */
export const TREES: Record<string, Placement[]> = {
  arbol_1: at(
    [-2.02, 3.62],
    [-1.72, 3.7, 1],
    [-3.0, 2.0, 2],
    [-3.0, 3.05, 1],
    [1.12, 3.68],
    [0.08, 2.86, 0, 0.8],
    [3.06, 2.22, 0, 0.85],
    [-0.4, -0.15],
    [0.32, -1.02, 1],
    [0.86, -1.35, 2],
    [1.12, -1.75],
    [-2.32, -2.55, 0, 0.8],
    [-1.75, -3.7, 0, 0.8],
    [2.85, -2.65, 1, 0.8],
    [0.92, -2.88, 1, 0.8],
    [3.88, 2.05, 0, 0.7],
  ),
  arbol_2: at(
    [-1.98, 2.62, 0, 0.8],
    [-1.98, 3.12, 0, 0.8],
    [0.98, 2.62, 0, 0.8],
    [1.34, 1.38, 0, 0.8],
    [3.05, 0.1, 0, 0.8],
    [2.42, -0.12, 0, 0.7],
    [2.62, -0.9, 0, 0.7],
    [-0.82, -0.3, 0, 0.8],
    [-2.42, -0.5, 0, 0.8],
    [-0.02, -1.98, 0, 0.8],
    [1.72, -3.62, 0, 0.8],
  ),
  arbol_3: at(
    [-2.4, 1.72],
    [0.26, 0.02, 0, 0.9],
    [0.62, -0.72, 0, 0.9],
    [-2.42, 2.08, 1, 0.85],
    [2.95, -2.5, 0, 0.75],
  ),
  arbusto: at(
    [-1.72, 1.7],
    [0.42, 1.66],
    [2.98, 0.42],
    [2.95, 1.62],
    [-0.52, 0.2],
    [0.12, 0.24],
    [-0.95, -2.2],
    [-0.3, -2.18],
    [1.62, -2.9],
  ),
  farola: at(
    [-1.78, 1.98],
    [0.38, 1.98],
    [-1.78, 2.98],
    [0.38, 2.98],
    [-2.7, 1.2],
    [-1.2, 1.78],
    [1.55, 1.5],
    [2.2, -0.75],
    [-3.95, 0.62],
    [-1.0, 0.36],
    [0.98, -0.12],
    [2.72, -3.0],
    [-0.02, 3.92, Q],
    [-3.95, -2.3],
    [3.95, 1.0],
  ),
  banco: at([-1.3, 1.92, Math.PI], [-0.2, 1.92, Math.PI], [-0.32, -0.78], [0.44, -0.52, Q], [-2.2, 1.5]),
  cartel_parking: [],
};

/** Plaza despejada donde ruedan los dados. */
export const PLAZA = { x: -0.7, z: 2.5, w: 2.2, d: 1.2 };
