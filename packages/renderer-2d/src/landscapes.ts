/** Paisaje 2D de cada ciudad: todo lo que cambia entre mapas aparte de los nombres. */
import type { MapId } from '@fp/game-engine';
import { type Point, sampleCurve, toPath } from './geometry.ts';

type Pair = readonly [number, number];
type Shades = readonly [from: string, to: string];

export interface Sprite {
  name: string;
  /** Centro horizontal y apoyo en el suelo, en unidades del tablero. */
  x: number;
  y: number;
  size: number;
}
const s = (name: string, x: number, y: number, size: number): Sprite => ({ name, x, y, size });

const BILBAO_CITY: readonly Sprite[] = [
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
const BILBAO_TREES: readonly (readonly [string, number, number, number])[] = [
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
const BILBAO_LAMPS: readonly (readonly [number, number])[] = [
  [650, 802],
  [872, 802],
  [700, 870],
  [822, 870],
  [500, 760],
  [902, 556],
];

const trees = (list: readonly (readonly [string, number, number, number])[]): Sprite[] =>
  list.map(([name, x, y, size]) => s(name, x, y, size));
const lamps = (list: readonly Pair[]): Sprite[] => list.map(([x, y]) => s('farola', x, y, 54));

export interface Traveller {
  name: string;
  line: readonly Point[];
  /** Segundos de recorrido y de descanso. */
  run: number;
  rest: number;
  offset: number;
  size: number;
  /** Corrección para que la miniatura pise la línea. */
  dy: number;
  layer: 'river' | 'street';
}

export interface Landscape {
  /** Fondo entre casillas y papel de sus caras. */
  base: string;
  paper: Shades;
  sky: Shades;
  /** De lejos a cerca; el último es el suelo de la ciudad. */
  relief: readonly { d: string; shades: Shades }[];
  /** Elipses de césped: centro y radios. */
  parks: readonly (readonly [number, number, number, number])[];
  blocks: readonly { d: string; fill: string }[];
  streets: readonly Point[][];
  river: readonly Point[];
  riverWidth: (t: number) => number;
  /** Avenida principal: separa los edificios de detrás de los de delante de sus vehículos. */
  avenue: readonly Point[];
  /** La avenida es una vía de tranvía sobre hierba. */
  tram: boolean;
  /** Edificios, árboles y farolas; se ordenan por profundidad al pintarlos. */
  sprites: readonly Sprite[];
  fleet: readonly Traveller[];
}

const hill = (points: readonly Pair[], base: number) =>
  `${toPath(sampleCurve(points, 10))}L${points.at(-1)![0]} ${base}L${points[0]![0]} ${base}Z`;
/** Perfil de azoteas a lo lejos: pares de anchura y altura del tejado. */
const skyline = (roofs: readonly Pair[], base: number) =>
  `M160 ${base}${roofs.map(([w, y]) => `V${y}h${w}`).join('')}V${base}Z`;

// ─── Bilbao ────────────────────────────────────────────────────────────────

/** Eje de la ría, de aguas arriba (derecha) a la desembocadura (izquierda). */
const BILBAO_RIVER = sampleCurve(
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
/** Carril del tranvía, paralelo a la ría por la margen izquierda. */
const BILBAO_TRAM = sampleCurve(
  [
    [1090, 500],
    [900, 590],
    [790, 640],
    [700, 690],
    [620, 780],
    [520, 846],
    [330, 912],
    [130, 1010],
  ],
  14,
);
const BILBAO_A = sampleCurve(
  [
    [846, 912],
    [780, 980],
    [716, 1056],
  ],
  10,
);
const BILBAO_B = sampleCurve(
  [
    [600, 905],
    [540, 970],
    [470, 1052],
  ],
  10,
);
const BILBAO_C = sampleCurve(
  [
    [1062, 556],
    [990, 622],
    [926, 700],
  ],
  10,
);

const BILBAO: Landscape = {
  base: '#0b303b',
  paper: ['#fffaf0', '#f8e8c4'],
  sky: ['#7cc7e6', '#ffeccb'],
  relief: [
    {
      d: hill(
        [
          [150, 262],
          [250, 226],
          [350, 252],
          [470, 214],
          [600, 246],
          [730, 210],
          [860, 250],
          [970, 226],
          [1070, 256],
        ],
        420,
      ),
      shades: ['#6ea6a8', '#8fc0a6'],
    },
    {
      d: hill(
        [
          [150, 300],
          [240, 268],
          [340, 288],
          [430, 262],
          [560, 298],
          [690, 272],
          [820, 300],
          [930, 270],
          [1070, 304],
        ],
        440,
      ),
      shades: ['#4f9a69', '#74b56b'],
    },
    {
      d: hill(
        [
          [150, 352],
          [280, 318],
          [420, 336],
          [560, 308],
          [700, 330],
          [850, 336],
          [980, 312],
          [1070, 330],
        ],
        520,
      ),
      shades: ['#63ad5c', '#8cc474'],
    },
    {
      d: hill(
        [
          [150, 430],
          [330, 380],
          [520, 400],
          [700, 366],
          [880, 392],
          [1070, 356],
        ],
        1070,
      ),
      shades: ['#8cc474', '#b9d98e'],
    },
  ],
  parks: [
    [740, 424, 92, 34],
    [270, 462, 96, 30],
    [1010, 1000, 92, 40],
    [560, 800, 120, 40],
  ],
  blocks: [
    { d: 'M890 640 1010 540 1070 560V880L930 850Q880 740 890 640Z', fill: '#efe3c2' },
    { d: 'M150 1010 300 880 640 940 900 900 960 1070H150Z', fill: '#efe3c2' },
    { d: 'M330 520 440 440 580 430 720 480 640 540 470 610Z', fill: '#efe3c2' },
    { d: 'M150 700 330 610 430 650 390 720 150 800Z', fill: '#dccfae' },
  ],
  streets: (
    [
      [
        [170, 940],
        [420, 1012],
        [700, 1050],
      ],
      [
        [600, 905],
        [470, 1048],
      ],
      [
        [860, 905],
        [720, 1050],
      ],
      [
        [700, 690],
        [690, 730],
      ],
      [
        [880, 860],
        [1060, 900],
      ],
      [
        [1056, 560],
        [930, 690],
        [900, 900],
        [980, 1050],
      ],
      [
        [170, 520],
        [330, 560],
        [560, 590],
      ],
      [
        [455, 380],
        [450, 500],
        [430, 640],
      ],
      [
        [590, 520],
        [770, 470],
        [1056, 390],
      ],
      [
        [300, 380],
        [455, 400],
        [640, 380],
        [860, 430],
      ],
      [
        [170, 730],
        [420, 640],
      ],
    ] as const
  ).map((points) => sampleCurve(points, 10)),
  river: BILBAO_RIVER,
  /** La ría se ensancha hacia el mar. */
  riverWidth: (t) => 62 + 46 * t,
  avenue: BILBAO_TRAM,
  tram: true,
  sprites: [...BILBAO_CITY, ...trees(BILBAO_TREES), ...lamps(BILBAO_LAMPS)],
  fleet: [
    {
      name: 'barco_ria',
      line: BILBAO_RIVER,
      run: 64,
      rest: 4,
      offset: 20,
      size: 78,
      dy: -16,
      layer: 'river',
    },
    { name: 'trainera', line: BILBAO_RIVER, run: 46, rest: 16, offset: 52, size: 72, dy: -4, layer: 'river' },
    { name: 'gabarra', line: BILBAO_RIVER, run: 92, rest: 10, offset: 74, size: 84, dy: -14, layer: 'river' },
    {
      name: 'tranvia_urbano',
      line: BILBAO_TRAM,
      run: 24,
      rest: 7,
      offset: 9,
      size: 92,
      dy: -16,
      layer: 'street',
    },
    { name: 'coche_2', line: BILBAO_A, run: 7, rest: 9, offset: 3, size: 30, dy: -7, layer: 'street' },
    { name: 'taxi', line: BILBAO_B, run: 7, rest: 13, offset: 0, size: 30, dy: -7, layer: 'street' },
    { name: 'autobus', line: BILBAO_C, run: 9, rest: 16, offset: 11, size: 42, dy: -9, layer: 'street' },
  ],
};

// ─── Nueva York ────────────────────────────────────────────────────────────

/** El Hudson baja por la izquierda y rodea la punta de Manhattan, donde se abre la bahía. */
const NY_RIVER = sampleCurve(
  [
    [420, 330],
    [392, 440],
    [372, 580],
    [338, 740],
    [330, 880],
    [440, 985],
    [620, 1012],
    [820, 1018],
    [1100, 1030],
  ],
  12,
);
const NY_AVENUE = sampleCurve(
  [
    [1080, 655],
    [930, 676],
    [760, 682],
    [610, 712],
    [560, 800],
    [470, 850],
    [410, 862],
  ],
  12,
);
const NY_FIFTH = sampleCurve(
  [
    [820, 500],
    [800, 590],
    [780, 680],
  ],
  10,
);
const NY_EAST = sampleCurve(
  [
    [1062, 520],
    [900, 560],
    [640, 560],
    [430, 590],
  ],
  10,
);

const NUEVA_YORK: Landscape = {
  base: '#16213f',
  paper: ['#fdfcf7', '#ece5d3'],
  sky: ['#6f9fe0', '#ffd2b0'],
  relief: [
    {
      d: skyline(
        [
          [40, 300],
          [34, 262],
          [28, 318],
          [44, 284],
          [30, 246],
          [36, 306],
          [48, 330],
          [26, 270],
          [30, 214],
          [34, 292],
          [40, 258],
          [30, 322],
          [38, 280],
          [24, 226],
          [44, 300],
          [36, 252],
          [30, 312],
          [40, 274],
          [28, 236],
          [46, 296],
          [32, 262],
          [40, 316],
          [30, 248],
          [44, 288],
          [54, 320],
        ],
        420,
      ),
      shades: ['#a9b6dc', '#dcc6cf'],
    },
    {
      d: skyline(
        [
          [54, 348],
          [30, 312],
          [46, 356],
          [36, 326],
          [60, 360],
          [28, 296],
          [40, 340],
          [52, 322],
          [30, 358],
          [44, 306],
          [58, 346],
          [32, 318],
          [48, 354],
          [30, 290],
          [50, 338],
          [42, 360],
          [34, 310],
          [56, 344],
          [30, 324],
          [90, 352],
        ],
        440,
      ),
      shades: ['#7f93bd', '#b7b3c4'],
    },
    {
      d: hill(
        [
          [150, 398],
          [400, 392],
          [700, 396],
          [1070, 392],
        ],
        1070,
      ),
      shades: ['#c3c6b8', '#d5d0bd'],
    },
  ],
  parks: [
    [640, 452, 168, 50],
    [230, 960, 90, 60],
  ],
  blocks: [{ d: 'M150 420 330 410 300 620 262 880 150 900Z', fill: '#c9d3a4' }],
  streets: [NY_FIFTH, NY_EAST],
  river: NY_RIVER,
  // La bahía ocupa la esquina de abajo a la izquierda y se estrecha hacia el East River.
  riverWidth: (t) => 58 + 118 * Math.exp(-(((t - 0.5) / 0.17) ** 2)),
  avenue: NY_AVENUE,
  tram: false,
  sprites: [
    // Orilla del Hudson
    s('ny_ladrillo_1', 226, 462, 92),
    s('ny_deposito', 306, 446, 66),
    s('ny_globo', 224, 690, 96),
    s('ny_ladrillo_2', 226, 790, 92),
    s('ny_coney', 226, 900, 128),
    s('ny_puente', 350, 700, 156),
    s('ny_libertad', 338, 962, 150),
    // Norte de Manhattan
    s('ny_museo', 850, 476, 104),
    s('ny_rasca_2', 492, 444, 116),
    s('ny_soho', 1000, 470, 100),
    s('fuente', 640, 470, 62),
    // Centro
    s('ny_chrysler', 500, 646, 208),
    s('ny_rasca_1', 590, 566, 146),
    s('ny_empire', 684, 672, 248),
    s('ny_rockefeller', 864, 640, 158),
    s('ny_onu', 994, 618, 134),
    s('ny_grand_central', 444, 762, 106),
    // Delante de la avenida
    s('ny_times', 968, 792, 128),
    s('ny_teatro', 1008, 872, 96),
    s('ny_flatiron', 538, 912, 126),
    s('ny_prisma', 466, 936, 178),
    s('ny_bolsa', 600, 956, 96),
    s('ny_arco', 690, 946, 72),
    s('ny_perritos', 846, 930, 52),
    s('ny_chinatown', 1014, 976, 84),
    ...trees([
      ['arbol_1', 500, 470, 44],
      ['arbol_2', 540, 440, 40],
      ['arbol_1', 562, 488, 46],
      ['arbol_3', 586, 430, 38],
      ['arbol_2', 700, 432, 40],
      ['arbol_1', 726, 482, 46],
      ['arbol_1', 764, 446, 42],
      ['arbol_3', 690, 496, 40],
      ['arbusto', 606, 500, 26],
      ['arbol_1', 206, 566, 42],
      ['arbol_2', 318, 520, 40],
      ['arbol_1', 296, 640, 42],
      ['arbol_3', 184, 980, 42],
      ['arbol_1', 214, 1012, 44],
      ['arbol_2', 744, 944, 38],
      ['arbol_1', 912, 922, 38],
    ]),
    ...lamps([
      [640, 916],
      [800, 936],
      [936, 700],
    ]),
  ],
  fleet: [
    { name: 'ny_ferry', line: NY_RIVER, run: 60, rest: 5, offset: 38, size: 84, dy: -14, layer: 'river' },
    { name: 'barco_ria', line: NY_RIVER, run: 78, rest: 9, offset: 8, size: 66, dy: -14, layer: 'river' },
    { name: 'ny_taxi', line: NY_AVENUE, run: 15, rest: 3, offset: 3, size: 38, dy: -8, layer: 'street' },
    { name: 'autobus', line: NY_AVENUE, run: 22, rest: 12, offset: 16, size: 46, dy: -9, layer: 'street' },
    { name: 'coche_3', line: NY_FIFTH, run: 8, rest: 9, offset: 6, size: 30, dy: -7, layer: 'street' },
    { name: 'taxi', line: NY_EAST, run: 16, rest: 8, offset: 0, size: 30, dy: -7, layer: 'street' },
  ],
};

// ─── Londres ───────────────────────────────────────────────────────────────

/** El Támesis cruza de lado a lado con sus dos grandes meandros. */
const LONDON_RIVER = sampleCurve(
  [
    [120, 770],
    [230, 716],
    [330, 730],
    [430, 690],
    [482, 600],
    [590, 548],
    [710, 578],
    [820, 624],
    [930, 602],
    [1000, 540],
    [1100, 520],
  ],
  12,
);
const LONDON_AVENUE = sampleCurve(
  [
    [1080, 700],
    [930, 700],
    [800, 672],
    [660, 672],
    [560, 730],
    [470, 810],
    [330, 850],
    [130, 860],
  ],
  12,
);
const LONDON_STRAND = sampleCurve(
  [
    [150, 620],
    [330, 610],
    [430, 540],
    [600, 480],
    [800, 510],
    [1070, 440],
  ],
  10,
);
const LONDON_SOUTH = sampleCurve(
  [
    [600, 905],
    [560, 980],
    [520, 1060],
  ],
  10,
);

const LONDRES: Landscape = {
  base: '#4a1626',
  paper: ['#fffbf3', '#f3e2cb'],
  sky: ['#a3bfd4', '#f4e9da'],
  relief: [
    {
      d: hill(
        [
          [150, 330],
          [300, 300],
          [480, 318],
          [680, 296],
          [880, 320],
          [1070, 302],
        ],
        420,
      ),
      shades: ['#a9c1b8', '#bccfb4'],
    },
    {
      d: skyline(
        [
          [40, 362],
          [18, 344],
          [52, 358],
          [30, 348],
          [14, 316],
          [60, 360],
          [36, 350],
          [48, 364],
          [20, 338],
          [56, 356],
          [12, 310],
          [44, 352],
          [62, 362],
          [28, 346],
          [50, 358],
          [16, 326],
          [58, 354],
          [34, 364],
          [46, 348],
          [22, 336],
          [60, 360],
          [40, 350],
          [54, 362],
        ],
        440,
      ),
      shades: ['#8b9a9c', '#a5ab9d'],
    },
    {
      d: hill(
        [
          [150, 392],
          [400, 380],
          [700, 388],
          [1070, 378],
        ],
        1070,
      ),
      shades: ['#8fbf77', '#aed48d'],
    },
  ],
  parks: [
    [286, 462, 110, 40],
    [330, 960, 130, 56],
    [990, 1010, 80, 40],
  ],
  blocks: [
    { d: 'M420 420 1070 400V500L960 540 820 570 600 500 440 560Z', fill: '#eadcc0' },
    { d: 'M150 590 300 580 420 560 380 660 150 700Z', fill: '#e4d5b8' },
    { d: 'M560 720 700 650 920 670 1070 600V960L900 940 620 960Z', fill: '#e8d8bd' },
  ],
  streets: [LONDON_STRAND, LONDON_SOUTH],
  river: LONDON_RIVER,
  riverWidth: () => 70,
  avenue: LONDON_AVENUE,
  tram: false,
  sprites: [
    // Orilla norte
    s('ldn_albert_hall', 224, 448, 88),
    s('quiosco', 330, 470, 56),
    s('ldn_notting', 432, 446, 90),
    s('ldn_kings', 548, 428, 100),
    s('ldn_pancras', 668, 442, 116),
    s('ldn_camden', 780, 428, 90),
    s('ldn_casas_1', 1000, 414, 86),
    s('ldn_buckingham', 340, 598, 124),
    s('ldn_parlamento', 446, 588, 150),
    s('ldn_columna', 538, 506, 92),
    s('ldn_mercado', 640, 520, 92),
    s('ldn_san_pablo', 754, 546, 142),
    s('ldn_pepino', 886, 500, 154),
    s('ldn_torre', 976, 510, 106),
    // Puentes
    s('puente_piedra', 402, 740, 104),
    s('ldn_tower_bridge', 894, 660, 176),
    // Orilla sur
    s('ldn_noria', 582, 694, 150),
    s('ldn_battersea', 232, 838, 116),
    s('ldn_globe', 700, 676, 88),
    s('ldn_shard', 1006, 838, 236),
    s('ldn_guardia', 560, 880, 64),
    s('ldn_piccadilly', 474, 934, 116),
    s('ldn_observatorio', 338, 980, 118),
    s('ldn_casas_2', 222, 1010, 104),
    s('ldn_pub', 622, 1000, 98),
    s('ldn_metro', 742, 1010, 92),
    s('ldn_cabina', 824, 976, 58),
    s('ldn_te', 892, 1012, 60),
    s('ldn_casas_1', 1006, 1034, 86),
    ...trees([
      ['arbol_1', 196, 494, 44],
      ['arbol_2', 254, 484, 42],
      ['arbol_1', 292, 446, 42],
      ['arbol_3', 372, 498, 40],
      ['arbol_2', 868, 412, 38],
      ['arbol_1', 916, 418, 40],
      ['arbol_1', 188, 670, 40],
      ['arbol_2', 632, 640, 34],
      ['arbol_1', 306, 806, 42],
      ['arbol_3', 376, 838, 40],
      ['arbol_1', 418, 1000, 44],
      ['arbol_2', 266, 906, 42],
      ['arbol_1', 398, 900, 42],
      ['arbol_1', 300, 1030, 44],
      ['arbol_2', 470, 1020, 42],
      ['arbol_3', 930, 860, 38],
      ['arbol_1', 938, 1032, 42],
      ['arbusto', 520, 946, 26],
    ]),
    ...lamps([
      [640, 910],
      [880, 912],
      [650, 690],
    ]),
  ],
  fleet: [
    {
      name: 'barco_ria',
      line: LONDON_RIVER,
      run: 70,
      rest: 5,
      offset: 30,
      size: 74,
      dy: -16,
      layer: 'river',
    },
    { name: 'gabarra', line: LONDON_RIVER, run: 96, rest: 8, offset: 76, size: 74, dy: -12, layer: 'river' },
    { name: 'ldn_bus', line: LONDON_AVENUE, run: 24, rest: 4, offset: 8, size: 54, dy: -14, layer: 'street' },
    { name: 'ldn_taxi', line: LONDON_AVENUE, run: 18, rest: 7, offset: 2, size: 36, dy: -8, layer: 'street' },
    { name: 'ldn_taxi', line: LONDON_SOUTH, run: 8, rest: 11, offset: 0, size: 34, dy: -8, layer: 'street' },
  ],
};

export const LANDSCAPES: Readonly<Record<MapId, Landscape>> = {
  bilbao: BILBAO,
  nuevayork: NUEVA_YORK,
  londres: LONDRES,
};
