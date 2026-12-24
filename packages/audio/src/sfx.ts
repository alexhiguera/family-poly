/** Recetas de los efectos. Cada una devuelve una señal mono lista para reproducir. */
import {
  finish,
  harmonicTable,
  midiToHz,
  modal,
  noise,
  partial,
  random,
  type Signal,
  seconds,
  swell,
  wave,
} from './dsp.ts';
import { brass, mallet, malletRun, reed, strum, WOOD_MODES } from './instruments.ts';

export const SFX_IDS = [
  'dadosAgitar',
  'dadoRebote',
  'pasoFicha',
  'compra',
  'cobro',
  'pago',
  'monedas',
  'construir',
  'hotel',
  'hipoteca',
  'subastaInicio',
  'subastaPuja',
  'subastaFin',
  'notificacion',
  'turno',
  'carta',
  'calabozo',
  'libre',
  'trato',
  'error',
  'bancarrota',
  'bote',
  'victoria',
  'clic',
  'tranvia',
  'salida',
] as const;
export type SfxId = (typeof SFX_IDS)[number];

const COIN_MODES = [
  [1, 1, 0.32],
  [1.51, 0.55, 0.24],
  [2.37, 0.4, 0.16],
  [3.1, 0.18, 0.09],
] as const;

function coin(out: Signal, t: number, freq: number, amp: number): void {
  modal(out, t, freq, amp, COIN_MODES);
}

function coinShower(
  out: Signal,
  start: number,
  count: number,
  span: number,
  amp: number,
  seed: number,
): void {
  const rnd = random(seed);
  for (let i = 0; i < count; i++) {
    const x = i / count;
    const t = start + span * x + rnd() * 0.035;
    coin(out, t, 2300 + rnd() * 2300, amp * (0.45 + 0.55 * rnd()) * (1 - 0.35 * x));
  }
}

/** Dado de resina contra otro dado o la mesa. */
function clack(out: Signal, t: number, freq: number, amp: number): void {
  modal(out, t, freq, amp, [
    [1, 1, 0.045],
    [1.83, 0.6, 0.03],
    [2.9, 0.35, 0.02],
  ]);
  noise(out, t, 0.012, amp * 0.5, { freq: 3800, decay: 0.012, seed: Math.round(freq) });
}

function thump(out: Signal, t: number, freq: number, amp: number, t60 = 0.16): void {
  partial(out, t, freq, amp, t60);
  partial(out, t, freq * 1.9, amp * 0.4, t60 * 0.5);
}

function gavel(out: Signal, t: number, amp: number): void {
  modal(out, t, 460, amp, WOOD_MODES);
  thump(out, t, 130, amp * 0.8, 0.18);
  noise(out, t, 0.02, amp * 0.5, { freq: 1800, decay: 0.02 });
}

function hammer(out: Signal, t: number, freq: number, amp: number): void {
  modal(out, t, freq, amp * 0.5, [
    [1, 1, 0.14],
    [2.4, 0.5, 0.08],
    [4.1, 0.25, 0.05],
  ]);
  modal(out, t, 330, amp * 0.8, WOOD_MODES);
}

const paper = (out: Signal, t: number, dur: number, amp: number, up = true): void =>
  noise(out, t, dur, amp, {
    freq: (x) => (up ? 1500 + (5200 * x) / dur : 6000 - (4200 * x) / dur),
    q: 0.9,
    attack: dur * 0.35,
    release: dur * 0.5,
    seed: 17,
  });

function bell(out: Signal, t: number, freq: number, amp: number): void {
  modal(out, t, freq, amp, [
    [0.5, 0.25, 1.5],
    [1, 1, 1.3],
    [1.19, 0.35, 0.9],
    [2.0, 0.5, 0.7],
    [2.74, 0.3, 0.45],
    [4.07, 0.16, 0.22],
  ]);
}

function make(dur: number, peak: number, draw: (out: Signal) => void, fade = 0.12): () => Signal {
  return () => {
    const out = seconds(dur);
    draw(out);
    return finish(out, peak, fade);
  };
}

const RECIPES: Record<SfxId, () => Signal> = {
  dadosAgitar: make(0.95, 0.6, (o) => {
    const rnd = random(42);
    for (let i = 0; i < 17; i++) {
      const t = 0.02 + i * 0.05 + rnd() * 0.022;
      clack(o, t, 1500 + rnd() * 1300, 0.45 + 0.55 * rnd());
      thump(o, t, 260 + rnd() * 90, 0.2, 0.06);
    }
  }),
  dadoRebote: make(0.24, 0.7, (o) => {
    clack(o, 0, 1720, 1);
    thump(o, 0, 175, 0.9, 0.11);
  }),
  pasoFicha: make(0.5, 0.42, (o) => {
    modal(o, 0, 1180, 0.7, [
      [1, 1, 0.38],
      [2.32, 0.5, 0.24],
      [3.87, 0.3, 0.14],
      [5.6, 0.14, 0.07],
    ]);
    modal(o, 0, 420, 0.7, WOOD_MODES);
  }),
  compra: make(1.5, 0.62, (o) => {
    noise(o, 0, 0.07, 0.5, { freq: 2100, decay: 0.07 });
    thump(o, 0.0, 150, 0.8, 0.14);
    clack(o, 0.075, 1250, 0.5);
    bell(o, 0.13, 1976, 0.42);
    bell(o, 0.13, 2637, 0.3);
    malletRun(o, 0.16, [72, 76, 79, 84], 0.065, 0.42);
    coinShower(o, 0.34, 7, 0.4, 0.16, 4);
  }),
  cobro: make(1.05, 0.55, (o) => {
    malletRun(o, 0, [76, 83], 0.09, 0.6);
    coinShower(o, 0.05, 7, 0.42, 0.24, 8);
  }),
  pago: make(0.75, 0.5, (o) => {
    paper(o, 0, 0.2, 0.5);
    paper(o, 0.13, 0.2, 0.4);
    malletRun(o, 0.08, [71, 66], 0.11, 0.5, 0.35);
  }),
  monedas: make(1.5, 0.55, (o) => coinShower(o, 0, 17, 0.95, 0.5, 12)),
  construir: make(0.95, 0.65, (o) => {
    hammer(o, 0, 1240, 0.75);
    hammer(o, 0.17, 1300, 0.85);
    hammer(o, 0.34, 1390, 1);
    malletRun(o, 0.42, [79, 84], 0.07, 0.35, 0.4);
  }),
  hotel: make(2.1, 0.66, (o) => {
    [0, 0.14, 0.28, 0.42].forEach((t, i) => {
      hammer(o, t, 1200 + i * 70, 0.7);
    });
    for (const n of [60, 64, 67, 72]) brass(o, 0.6, 0.95, midiToHz(n), 0.16);
    malletRun(o, 0.6, [72, 76, 79, 84, 88], 0.06, 0.34, 0.8);
  }),
  hipoteca: make(1, 0.58, (o) => {
    paper(o, 0, 0.24, 0.45, false);
    thump(o, 0.25, 120, 1, 0.2);
    noise(o, 0.25, 0.03, 0.6, { freq: 1300, decay: 0.03 });
    strum(o, 0.34, [64, 60, 57], 0.1, 0.4);
  }),
  subastaInicio: make(1.5, 0.66, (o) => {
    gavel(o, 0, 0.9);
    gavel(o, 0.19, 1);
    bell(o, 0.44, 1318, 0.4);
  }),
  subastaPuja: make(0.5, 0.52, (o) => {
    modal(o, 0, 780, 0.7, WOOD_MODES);
    mallet(o, 0.03, midiToHz(81), 0.55, 0.22);
  }),
  subastaFin: make(1.05, 0.72, (o) => {
    gavel(o, 0, 0.6);
    gavel(o, 0.21, 0.7);
    gavel(o, 0.52, 1.15);
  }),
  notificacion: make(0.95, 0.48, (o) => malletRun(o, 0, [79, 86], 0.1, 0.6, 0.45)),
  turno: make(1.4, 0.55, (o) => malletRun(o, 0, [67, 72, 76, 79], 0.105, 0.55, 0.65)),
  carta: make(0.36, 0.5, (o) => {
    paper(o, 0, 0.2, 0.8);
    noise(o, 0.185, 0.03, 0.9, { freq: 2900, q: 1.4, decay: 0.03 });
    thump(o, 0.185, 310, 0.35, 0.05);
  }),
  calabozo: make(1.8, 0.68, (o) => {
    noise(o, 0, 0.3, 0.16, { freq: (t) => 700 + 1500 * t, q: 5, attack: 0.12, release: 0.05 });
    modal(o, 0.3, 172, 1, [
      [1, 1, 1.1],
      [1.47, 0.8, 0.9],
      [2.09, 0.7, 0.75],
      [2.56, 0.5, 0.6],
      [3.93, 0.4, 0.4],
      [6.1, 0.25, 0.22],
    ]);
    thump(o, 0.3, 74, 1, 0.3);
    clack(o, 0.62, 1050, 0.55);
    clack(o, 0.7, 820, 0.6);
  }),
  libre: make(1.35, 0.56, (o) => {
    clack(o, 0, 980, 0.6);
    clack(o, 0.09, 1350, 0.6);
    malletRun(o, 0.2, [67, 71, 74, 79, 83], 0.07, 0.5, 0.55);
  }),
  trato: make(1.6, 0.6, (o) => {
    strum(o, 0, [55, 62, 67, 71, 74], 0.028, 0.5);
    malletRun(o, 0.24, [79, 83], 0.12, 0.3, 0.5);
  }),
  error: make(0.42, 0.5, (o) => {
    modal(o, 0, 233, 1, WOOD_MODES);
    modal(o, 0.13, 196, 1, WOOD_MODES);
  }),
  bancarrota: make(2.5, 0.42, (o) => {
    [58, 57, 56].forEach((n, i) => {
      brass(o, i * 0.38, 0.33, midiToHz(n), 0.6);
    });
    const f = midiToHz(55);
    brass(o, 1.14, 1.25, (t) => f * (1 + 0.017 * Math.sin(t * 34) * Math.min(1, t * 3)) * 2 ** (-t / 9), 0.6);
  }),
  bote: make(2.6, 0.66, (o) => {
    malletRun(o, 0, [60, 64, 67, 72, 76, 79, 84, 88], 0.075, 0.42, 0.7);
    coinShower(o, 0.15, 30, 1.6, 0.34, 77);
    for (const n of [67, 72, 76]) brass(o, 0.62, 0.9, midiToHz(n), 0.13);
  }),
  victoria: make(
    4.2,
    0.62,
    (o) => {
      const hits: [number, number, number[]][] = [
        [0, 0.2, [62, 66, 69]],
        [0.22, 0.2, [62, 66, 69]],
        [0.44, 0.2, [64, 67, 71]],
        [0.66, 0.5, [66, 69, 74]],
        [1.2, 0.26, [67, 71, 74]],
        [1.5, 1.8, [66, 69, 74, 78]],
      ];
      for (const [t, d, notes] of hits) {
        for (const n of notes) {
          brass(o, t, d, midiToHz(n), 0.2);
          reed(o, t, d, midiToHz(n), 0.07);
        }
        thump(o, t, 98, 0.35, 0.25);
      }
      for (let i = 0; i < 12; i++) modal(o, 0.88 + i * 0.05, i % 3 ? 520 : 390, 0.14 + i * 0.012, WOOD_MODES);
      malletRun(o, 1.5, [74, 78, 81, 86, 90], 0.08, 0.3, 1);
      coinShower(o, 1.7, 16, 1.3, 0.12, 5);
    },
    0.5,
  ),
  clic: make(
    0.12,
    0.34,
    (o) =>
      modal(o, 0, 920, 1, [
        [1, 1, 0.06],
        [2.5, 0.35, 0.03],
      ]),
    0.03,
  ),
  tranvia: make(
    2.1,
    0.5,
    (o) => {
      bell(o, 0, 1108, 0.8);
      bell(o, 0.33, 1108, 1);
    },
    0.5,
  ),
  salida: make(1.5, 0.58, (o) => {
    malletRun(o, 0, [67, 69, 71, 74, 76, 79, 83, 86], 0.05, 0.42, 0.55);
    coinShower(o, 0.42, 6, 0.35, 0.18, 31);
  }),
};

export const renderSfx = (id: SfxId): Signal => RECIPES[id]();

/** Graznido de gaviota lejana: dos o tres llamadas descendentes. */
export function renderGull(variant: number): Signal {
  const out = seconds(1.7);
  const rnd = random(900 + variant);
  const calls = 2 + (variant % 2);
  const base = 1050 + rnd() * 250;
  const table = harmonicTable(base * 1.5, [1, 0.7, 0.45, 0.25, 0.12]);
  for (let c = 0; c < calls; c++) {
    const dur = 0.3 + rnd() * 0.14 - c * 0.03;
    wave(
      out,
      c * 0.48,
      dur,
      (t) =>
        base * (1 + 0.42 * Math.sin((Math.PI * Math.min(1, (t / dur) * 1.25)) / 1.15) - 0.25 * (t / dur)),
      (t) => swell(t, dur, 0.05, 0.14) * (0.85 + 0.15 * Math.sin(t * 190)) * (1 - c * 0.2),
      table,
    );
  }
  return finish(out, 0.5, 0.1);
}
