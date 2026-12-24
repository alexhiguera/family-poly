/** Instrumentos: cada uno sintetiza una muestra por nota base y se reafina ±1 semitono al tocar. */
import {
  finish,
  harmonicTable,
  lowpass,
  midiToHz,
  mix,
  modal,
  noise,
  partial,
  pluck,
  type Signal,
  seconds,
  swell,
  wave,
} from './dsp.ts';

export type PitchedId = 'guitarra' | 'bajo' | 'vibrafono' | 'silbo' | 'acordeon' | 'colchon' | 'madera';
export type DrumId = 'bombo' | 'escobilla' | 'shaker' | 'aro' | 'pandero';
export type InstrumentId = PitchedId | DrumId;

/** Tonos sostenidos: se cortan con la duración de la nota; el resto suena hasta apagarse. */
export const SUSTAINED: ReadonlySet<InstrumentId> = new Set(['silbo', 'acordeon', 'colchon', 'bajo']);
export const DRUMS: ReadonlySet<InstrumentId> = new Set(['bombo', 'escobilla', 'shaker', 'aro', 'pandero']);

const STEP = 3;
/** Nota de la muestra que cubre `midi` (rejilla cada 3 semitonos). */
export const sampleNote = (id: InstrumentId, midi: number): number =>
  DRUMS.has(id) ? 60 : Math.round(midi / STEP) * STEP;

export const WOOD_MODES = [
  [1, 1, 0.22],
  [2.76, 0.45, 0.1],
  [5.4, 0.22, 0.05],
  [8.9, 0.08, 0.025],
] as const;

export function mallet(out: Signal, start: number, freq: number, amp: number, ring = 1): void {
  modal(out, start, freq, amp, [
    [1, 1, 1.9 * ring],
    [3.98, 0.22, 0.7 * ring],
    [9.2, 0.07, 0.16 * ring],
  ]);
}

export function reed(out: Signal, start: number, dur: number, freq: number, amp: number): void {
  const table = harmonicTable(freq, [1, 0.62, 0.5, 0.3, 0.26, 0.15, 0.12, 0.07, 0.05, 0.03]);
  const env = (t: number) => amp * swell(t, dur, 0.035, 0.07) * (0.94 + 0.06 * Math.sin(t * 5.5));
  wave(out, start, dur, freq * 0.9982, env, table);
  wave(out, start, dur, freq * 1.0021, (t) => env(t) * 0.8, table, 0.37);
}

export function whistle(out: Signal, start: number, dur: number, freq: number, amp: number): void {
  const table = harmonicTable(freq, [1, 0.16, 0.09, 0.02]);
  wave(
    out,
    start,
    dur,
    (t) => freq * (1 + 0.0045 * Math.min(1, t * 2.5) * Math.sin(t * 33) - 0.012 * Math.exp(-t * 45)),
    (t) => amp * swell(t, dur, 0.045, 0.09) * (1 - 0.12 * Math.min(1, t)),
    table,
  );
  noise(out, start, dur, amp * 0.1, { freq: Math.min(freq * 2, 9000), q: 1.4, attack: 0.02, release: 0.08 });
}

export function brass(
  out: Signal,
  start: number,
  dur: number,
  freq: number | ((t: number) => number),
  amp: number,
): void {
  const f0 = typeof freq === 'number' ? freq : freq(0);
  const dark = harmonicTable(f0, [1, 0.55, 0.28, 0.12, 0.05]);
  const bright = harmonicTable(f0, [0, 0.25, 0.4, 0.38, 0.3, 0.22, 0.15, 0.1, 0.07]);
  const env = (t: number) => amp * swell(t, dur, 0.04, Math.min(0.12, dur / 2));
  wave(out, start, dur, freq, env, dark);
  wave(out, start, dur, freq, (t) => env(t) * (0.35 + 0.5 * Math.exp(-t * 7)), bright);
}

const PITCHED: Record<PitchedId, (freq: number) => Signal> = {
  guitarra: (f) => {
    const out = lowpass(pluck(f, 2.2, 0.42, 2.6), 5200);
    partial(out, 0, 105, 0.12, 0.12); // caja
    return finish(out, 0.8, 0.5, 0.0015);
  },
  bajo: (f) => {
    const out = lowpass(pluck(f, 1.9, 0.16, 2.2, 11), 1500);
    partial(out, 0, f, 0.35, 1.3);
    noise(out, 0, 0.03, 0.05, { freq: 900, decay: 0.03 });
    return finish(out, 0.8, 0.4, 0.003);
  },
  vibrafono: (f) => {
    const out = seconds(2.6);
    mallet(out, 0, f, 1);
    for (let i = 0; i < out.length; i++) out[i] = out[i]! * (1 - 0.14 * (1 - Math.cos((i / 44100) * 30)));
    return finish(out, 0.8, 0.6);
  },
  silbo: (f) => {
    const out = seconds(3.2);
    whistle(out, 0, 3.2, f, 1);
    return finish(out, 0.8, 0.1);
  },
  acordeon: (f) => {
    const out = seconds(2.8);
    reed(out, 0, 2.8, f, 1);
    return finish(lowpass(out, 5200), 0.8, 0.1);
  },
  colchon: (f) => {
    const out = seconds(5.4);
    const table = harmonicTable(f, [1, 0.42, 0.16, 0.09, 0.03]);
    const env = (t: number) => swell(t, 5.4, 0.7, 1.4);
    [0.9975, 1, 1.0027].forEach((d, i) => {
      wave(out, 0, 5.4, f * d, env, table, i * 0.31);
    });
    return finish(lowpass(out, 1600), 0.8, 0.3);
  },
  madera: (f) => {
    const out = seconds(0.5);
    modal(out, 0, f, 1, WOOD_MODES);
    noise(out, 0, 0.012, 0.35, { freq: 2600, decay: 0.012 });
    return finish(out, 0.85, 0.15);
  },
};

const DRUM_VOICES: Record<DrumId, () => Signal> = {
  bombo: () => {
    const out = seconds(0.4);
    const sine = harmonicTable(60, [1]);
    wave(
      out,
      0,
      0.4,
      (t) => 52 + 60 * Math.exp(-t * 38),
      (t) => swell(t, 0.4, 0.003, 0.1) * Math.exp(-t * 11),
      sine,
    );
    return finish(out, 0.85, 0.1);
  },
  escobilla: () => {
    const out = seconds(0.32);
    noise(out, 0, 0.3, 1, { freq: 5200, q: 0.6, attack: 0.012, decay: 0.34, seed: 21 });
    return finish(out, 0.6, 0.08);
  },
  shaker: () => {
    const out = seconds(0.12);
    noise(out, 0, 0.11, 1, { freq: 7200, q: 0.9, attack: 0.018, decay: 0.12, seed: 5 });
    return finish(out, 0.5, 0.04);
  },
  aro: () => {
    const out = seconds(0.16);
    modal(out, 0, 1680, 1, [
      [1, 1, 0.07],
      [1.62, 0.5, 0.05],
      [0.31, 0.5, 0.06],
    ]);
    return finish(out, 0.7, 0.05);
  },
  pandero: () => {
    const out = seconds(0.4);
    partial(out, 0, 210, 0.7, 0.16);
    noise(out, 0, 0.36, 0.25, { freq: 8200, q: 1.1, decay: 0.3, seed: 9 });
    [6100, 7350, 8800, 9900].forEach((f, i) => {
      partial(out, 0.004 * i, f, 0.12, 0.2);
    });
    return finish(out, 0.7, 0.1);
  },
};

export function renderInstrument(id: InstrumentId, note: number): Signal {
  return id in DRUM_VOICES ? DRUM_VOICES[id as DrumId]() : PITCHED[id as PitchedId](midiToHz(note));
}

/** Acorde o arpegio corto con baquetas, para efectos. */
export function malletRun(
  out: Signal,
  start: number,
  notes: readonly number[],
  gap: number,
  amp: number,
  ring = 0.6,
): void {
  notes.forEach((n, i) => {
    mallet(out, start + i * gap, midiToHz(n), amp, ring);
  });
}

export function strum(out: Signal, start: number, notes: readonly number[], gap: number, amp: number): void {
  notes.forEach((n, i) => {
    mix(out, lowpass(pluck(midiToHz(n), 1.4, 0.5, 1.6, 30 + i), 5000), start + i * gap, amp);
  });
}
