/** Miniatura que ilustra cada casilla (assets/thumbs/city). */
export const TILE_ART: Readonly<Record<number, string>> = {
  1: 'gabarra',
  3: 'bloque_2',
  4: 'ayuntamiento',
  5: 'estacion_abando',
  6: 'bloque_1',
  8: 'bloque_3',
  9: 'basilica',
  11: 'ensanche_3',
  12: 'central_electrica',
  13: 'boca_metro',
  14: 'universidad',
  15: 'tranvia_urbano',
  16: 'casco_2',
  18: 'casco_1',
  19: 'mercado_ribera',
  21: 'grua_roja',
  23: 'barco_ria',
  24: 'estadio',
  25: 'funicular_vagon',
  26: 'pasarela_blanca',
  27: 'chimenea_parque',
  28: 'deposito_agua',
  29: 'caserio',
  31: 'alhondiga',
  32: 'fuente',
  34: 'ensanche_1',
  35: 'estacion_concordia',
  37: 'museo_titanio',
  39: 'ensanche_2',
};
export const cityThumb = (name: string): string => `/thumbs/city/${name}.webp`;

/** Nombre partido en líneas equilibradas y tamaño de letra que cabe en `width`. */
export function fitName(name: string, width: number, maxLines: number, maxSize: number) {
  const words = name.split(' ');
  let best = { lines: [name], size: 0 };
  // Anchura media de Fredoka 600 respecto al cuerpo.
  const measure = (s: string) =>
    [...s].reduce(
      (w, c) =>
        w + (/[ilj.' ]/i.test(c) ? 0.32 : /[mwMW]/.test(c) ? 0.86 : /[A-ZÁÉÍÓÚÑ]/.test(c) ? 0.66 : 0.555),
      0,
    );
  const cuts = 2 ** (words.length - 1);
  for (let mask = 0; mask < cuts; mask++) {
    const lines: string[] = [words[0]!];
    for (let i = 1; i < words.length; i++) {
      if (mask & (1 << (i - 1))) lines.push(words[i]!);
      else lines[lines.length - 1] += ` ${words[i]}`;
    }
    if (lines.length > maxLines) continue;
    const size = Math.min(
      maxSize - (lines.length - 1) * 0.8,
      width / (Math.max(...lines.map(measure)) * 0.93),
    );
    if (size > best.size + 0.4) best = { lines, size };
  }
  return best;
}

interface Sprite {
  name: string;
  /** Centro horizontal y apoyo en el suelo, en unidades del tablero. */
  x: number;
  y: number;
  size: number;
}
const s = (name: string, x: number, y: number, size: number): Sprite => ({ name, x, y, size });

/** Ciudad del centro. Se ordena por profundidad al pintarla. */
export const CITY: readonly Sprite[] = [
  // Artxanda y sus laderas
  s('funicular_estacion', 402, 352, 78),
  s('caserio', 300, 366, 70),
  s('deposito_agua', 690, 350, 66),
  // Begoña y Santutxu
  s('basilica', 838, 412, 118),
  s('bloque_2', 942, 338, 92),
  s('bloque_1', 990, 366, 86),
  s('chimenea_parque', 740, 432, 84),
  // Deusto y la margen derecha
  s('universidad', 392, 520, 124),
  s('ayuntamiento', 640, 500, 122),
  s('bloque_3', 508, 470, 92),
  s('ensanche_3', 510, 566, 88),
  // Zorrotzaurre
  s('fabrica', 258, 696, 96),
  s('nave_industrial', 336, 660, 80),
  s('grua_roja', 372, 712, 100),
  // Puentes
  s('puente_rojo', 645, 634, 150),
  s('pasarela_blanca', 855, 536, 118),
  s('puente_piedra', 995, 448, 104),
  // Abandoibarra y Ensanche
  s('museo_titanio', 540, 806, 154),
  s('torre_cristal', 446, 872, 172),
  s('oficina_r3zon', 352, 902, 108),
  s('estadio', 268, 1020, 146),
  s('ensanche_1', 432, 1000, 104),
  s('alhondiga', 548, 992, 122),
  s('ensanche_2', 660, 1002, 104),
  s('estacion_concordia', 790, 672, 100),
  // Casco Viejo
  s('teatro', 912, 652, 116),
  s('casco_1', 974, 602, 80),
  s('casco_3', 1004, 664, 80),
  s('casco_2', 960, 718, 80),
  s('casco_4', 1004, 762, 78),
  s('mercado_ribera', 954, 832, 130),
  s('quiosco', 1004, 1040, 72),
  s('estacion_abando', 830, 1000, 122),
];
const TREES: readonly (readonly [string, number, number, number])[] = [
  ['pino', 214, 356, 46],
  ['pino', 240, 384, 50],
  ['pino', 470, 330, 42],
  ['pino', 500, 352, 48],
  ['pino', 748, 326, 42],
  ['pino', 780, 340, 44],
  ['pino', 880, 318, 40],
  ['arbol_1', 220, 450, 46],
  ['arbol_2', 258, 470, 44],
  ['arbol_1', 322, 446, 42],
  ['arbol_3', 470, 398, 40],
  ['arbol_1', 580, 402, 42],
  ['arbol_2', 700, 446, 40],
  ['arbol_1', 786, 452, 40],
  ['arbol_3', 716, 508, 38],
  ['arbol_1', 580, 540, 38],
  ['arbol_2', 446, 596, 38],
  ['arbol_1', 412, 612, 40],
  ['arbol_3', 640, 740, 40],
  ['arbol_3', 876, 742, 40],
  ['arbol_1', 640, 884, 42],
  ['arbol_1', 884, 880, 42],
  ['arbol_2', 1010, 884, 42],
  ['arbol_1', 1016, 968, 44],
  ['arbol_3', 920, 1016, 42],
  ['arbol_2', 226, 930, 42],
  ['arbol_1', 720, 1022, 40],
  ['arbusto', 700, 712, 26],
  ['arbusto', 830, 722, 26],
  ['parterre', 760, 724, 52],
];
const LAMPS: readonly (readonly [number, number])[] = [
  [650, 802],
  [872, 802],
  [700, 870],
  [822, 870],
  [500, 760],
  [902, 556],
];
export const GREENERY: readonly Sprite[] = [
  ...TREES.map(([name, x, y, size]) => s(name, x, y, size)),
  ...LAMPS.map(([x, y]) => s('farola', x, y, 54)),
];
