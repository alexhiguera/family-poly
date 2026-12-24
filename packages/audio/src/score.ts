/** Partituras originales de Family Poly, escritas como datos. */
import { random } from './dsp.ts';
import type { InstrumentId } from './instruments.ts';

export type MusicTheme = 'menu' | 'partida' | 'victoria';
export const BEATS_PER_BAR = 4;

export interface Note {
  /** Posición en pulsos desde el inicio del bucle. */
  beat: number;
  dur: number;
  midi: number;
  vel: number;
  inst: InstrumentId;
  pan: number;
}
export interface Song {
  id: MusicTheme;
  bpm: number;
  bars: number;
  /** Fracción de pulso donde cae el contratiempo: 0,5 recto; 0,66 swing. */
  swing: number;
  notes: Note[];
}

const PITCH: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function parsePitch(text: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(text);
  if (!m) throw new Error(`Nota no válida: ${text}`);
  return PITCH[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (Number(m[3]) + 1) * 12;
}

export interface MelodyNote {
  beat: number;
  dur: number;
  midi: number;
}

/** «C5:1.5 r:.5 | D5:4»: cada compás debe sumar exactamente 4 pulsos. */
export function parseMelody(text: string): { notes: MelodyNote[]; bars: number } {
  const notes: MelodyNote[] = [];
  const bars = text.split('|');
  bars.forEach((bar, b) => {
    let beat = 0;
    for (const token of bar.trim().split(/\s+/)) {
      const [name, len] = token.split(':');
      const dur = Number(len);
      if (!name || !(dur > 0)) throw new Error(`Figura no válida en el compás ${b + 1}: ${token}`);
      if (name !== 'r') notes.push({ beat: b * BEATS_PER_BAR + beat, dur, midi: parsePitch(name) });
      beat += dur;
    }
    if (Math.abs(beat - BEATS_PER_BAR) > 1e-9) throw new Error(`El compás ${b + 1} suma ${beat} pulsos`);
  });
  return { notes, bars: bars.length };
}

const QUALITY: Record<string, readonly number[]> = {
  '': [0, 4, 7],
  '6': [0, 4, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m: [0, 3, 7],
  m6: [0, 3, 7, 9],
  m7: [0, 3, 7, 10],
  sus: [0, 5, 7, 10],
  m7b5: [0, 3, 6, 10],
};

export function parseChord(name: string): { root: number; tones: number[]; fifth: number } {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  const shape = m && QUALITY[m[2]!];
  if (!m || !shape) throw new Error(`Acorde no válido: ${name}`);
  const root = parsePitch(`${m[1]}0`) % 12;
  return { root, tones: shape.map((s) => (root + s) % 12), fifth: shape[2]! };
}

/** Disposición cerrada dentro de una octava desde `low`: enlaza los acordes con poco movimiento. */
export const voicing = (tones: readonly number[], low: number): number[] =>
  tones.map((pc) => low + ((((pc - low) % 12) + 12) % 12)).sort((a, b) => a - b);

class Writer {
  readonly notes: Note[] = [];
  bar = 0;
  private readonly rnd = random(2024);

  add(inst: InstrumentId, beat: number, dur: number, midi: number, vel: number, pan = 0): void {
    const human = 1 + (this.rnd() - 0.5) * 0.16;
    this.notes.push({ inst, beat: this.bar * BEATS_PER_BAR + beat, dur, midi, vel: vel * human, pan });
  }
  melody(inst: InstrumentId, text: string, vel: number, pan = 0, shift = 0): void {
    for (const n of parseMelody(text).notes) this.add(inst, n.beat, n.dur, n.midi + shift, vel, pan);
  }
  /** Recorre «Fmaj7 | Gm7 C7»: uno o dos acordes por compás. */
  chords(
    text: string,
    each: (chord: ReturnType<typeof parseChord>, beat: number, len: number, i: number) => void,
  ): void {
    text.split('|').forEach((bar, b) => {
      const names = bar.trim().split(/\s+/);
      const len = BEATS_PER_BAR / names.length;
      names.forEach((name, i) => {
        each(parseChord(name), b * BEATS_PER_BAR + i * len, len, b);
      });
    });
  }
  drums(inst: InstrumentId, bars: number, pattern: string | string[], vel: number, pan = 0): void {
    const cycle = typeof pattern === 'string' ? [pattern] : pattern;
    const step = BEATS_PER_BAR / cycle[0]!.length;
    for (let b = 0; b < bars; b++)
      [...cycle[b % cycle.length]!].forEach((c, i) => {
        if (c !== '.')
          this.add(inst, b * BEATS_PER_BAR + i * step, step, 60, vel * (c === 'X' ? 1 : 0.6), pan);
      });
  }
}

/** Fundamental entre re1 y do#2: grave, pero audible en los altavoces de un televisor. */
const bassNote = (pc: number): number => 38 + ((pc - 38 + 48) % 12);

/** Diálogo de dos txalapartaris sobre tablones afinados: golpes a pares que se responden. */
function txalaparta(w: Writer, bars: number, planks: readonly number[], vel: number): void {
  const hands = ['X.x.', 'X.xx', '..X.', 'xx.x', 'X..x', '.xX.', 'xxX.', 'X.xx'];
  const rnd = random(1515);
  for (let b = 0; b < bars; b++)
    for (let beat = 0; beat < BEATS_PER_BAR; beat++) {
      const cell = hands[(b * 3 + beat * (b % 2 ? 5 : 1)) % hands.length]!;
      const side = beat % 2 ? 0.45 : -0.45;
      [...cell].forEach((c, i) => {
        if (c === '.') return;
        const plank = planks[Math.floor(rnd() * planks.length)]!;
        w.add('madera', b * BEATS_PER_BAR + beat + i / 4, 0.25, plank, vel * (c === 'X' ? 1 : 0.62), side);
      });
    }
}

/** Menú: bossa cálida en fa con guiño de txalaparta. AABA + puente de percusión (40 compases). */
function menu(): Song {
  const w = new Writer();
  const A = 'Fmaj7 | D7 | Gm7 | C7 | Am7 | D7 | Gm7 C7 | F6';
  const B = 'Bbmaj7 | Bbm6 | Am7 | D7 | Gm7 | G7 | Gm7 | C7';
  const C = 'Fmaj7 | Gm7 | Fmaj7 | Gm7 | Fmaj7 | Gm7 | Bbmaj7 | C7';
  const a1 =
    'r:.5 C5:.5 A4:1 C5:.5 E5:1.5 | D5:1 C5:.5 F#4:1.5 A4:1 | Bb4:1.5 D5:.5 F5:1 D5:1 | E5:1.5 D5:.5 Bb4:2 | r:.5 C5:.5 G5:1 E5:.5 C5:1.5 | A4:1 F#5:1 E5:.5 D5:.5 C5:1 | Bb4:.5 C5:.5 D5:1 E5:1 G5:1 | F5:2.5 r:1.5';
  const a2 =
    'r:.5 C5:.5 F5:1 E5:.5 C5:1.5 | F#5:1 E5:.5 D5:.5 A4:2 | Bb4:.5 C5:.5 D5:1 F5:1.5 D5:.5 | C5:1 Bb4:.5 G4:.5 E5:2 | G5:1.5 E5:.5 C5:1 A4:1 | D5:.5 E5:.5 F#5:1 A5:2 | G5:1 F5:1 E5:.5 D5:.5 Bb4:1 | A4:1 C5:1 F4:2';
  const b1 =
    'D5:2 F5:1 A5:1 | G5:1.5 F5:.5 Db5:2 | C5:2 E5:1 G5:1 | F#5:1.5 E5:.5 C5:2 | Bb4:1 D5:1 G5:2 | F5:1.5 D5:.5 B4:2 | Bb4:.5 C5:.5 D5:.5 F5:.5 A5:1 G5:1 | E5:1 G5:.5 E5:.5 C5:2';
  const c1 =
    'r:4 | r:2 D5:.5 F5:.5 G5:1 | A5:3 r:1 | r:2 G5:.5 F5:.5 D5:1 | C5:3 r:1 | r:2 Bb4:.5 D5:.5 F5:1 | A5:1 G5:.5 F5:.5 D5:2 | E5:3 r:1';

  const groove = (chords: string, full: boolean) => {
    w.chords(chords, (ch, beat, len, bar) => {
      const v = voicing(ch.tones, 53);
      const hits = len === 4 ? (bar % 2 ? [0.5, 2, 3.5] : [0, 1.5, 3]) : [0, 1.5];
      hits.forEach((h, i) => {
        v.forEach((m, k) => {
          w.add('guitarra', beat + h + k * 0.012, 1, m, (i ? 0.2 : 0.25) * (full ? 1 : 0.75), -0.3);
        });
      });
      const root = bassNote(ch.root);
      w.add('bajo', beat, len === 4 ? 1.4 : 1.3, root, 0.52);
      if (len === 4) {
        w.add('bajo', beat + 1.5, 0.5, root + ch.fifth, 0.34);
        w.add('bajo', beat + 2, 1.4, root + ch.fifth, 0.46);
        w.add('bajo', beat + 3.5, 0.5, root, 0.34);
      }
    });
    w.drums('shaker', 8, full ? 'x.Xxx.Xx' : 'x.X.x.X.', 0.17, 0.35);
    if (full) w.drums('aro', 8, ['X..X..X.', '..X..X..'], 0.13, 0.2);
    w.drums('bombo', 8, 'X..xX..x', 0.24);
  };

  groove(A, false);
  w.melody('vibrafono', a1, 0.42, 0.12);
  w.bar = 8;
  groove(A, true);
  w.melody('silbo', a2, 0.24, 0.1);
  w.melody(
    'vibrafono',
    'r:3 E4:1 | r:4 | r:3 F4:1 | r:4 | r:3 G4:1 | r:4 | r:4 | r:2 A4:.5 C5:.5 F5:1',
    0.26,
    0.25,
  );
  w.bar = 16;
  groove(B, true);
  w.melody('vibrafono', b1, 0.42, 0.12);
  w.chords(B, (ch, beat) => {
    for (const m of voicing(ch.tones, 60).slice(0, 3)) w.add('colchon', beat, 4, m, 0.085, -0.1);
  });
  w.bar = 24;
  groove(A, true);
  w.melody('vibrafono', a1, 0.38, 0.12);
  w.melody('silbo', a1, 0.13, -0.15, 12);
  w.bar = 32;
  w.chords(C, (ch, beat) => {
    voicing(ch.tones, 53).forEach((m, k) => {
      w.add('guitarra', beat + k * 0.03, 3, m, 0.23, -0.3);
    });
    w.add('bajo', beat, 2.6, bassNote(ch.root), 0.48);
    w.add('bajo', beat + 3, 0.9, bassNote(ch.root) + ch.fifth, 0.34);
  });
  txalaparta(w, 8, [65, 67, 72, 74], 0.3);
  w.melody('silbo', c1, 0.2, 0.15);
  return { id: 'menu', bpm: 108, bars: 40, swing: 0.55, notes: w.notes };
}

/** Partida: fondo tranquilo en sol, con mucho aire para no cansar en partidas largas (48 compases). */
function partida(): Song {
  const w = new Writer();
  const A = 'Gmaj7 | Em7 | Cmaj7 | Dsus | Bm7 | Em7 | Am7 | D7';
  const B = 'Cmaj7 | Bm7 | Am7 | Gmaj7 | Cmaj7 | C#m7b5 | Am7 | D7';
  const base = (chords: string, arp: readonly number[], pad: number) =>
    w.chords(chords, (ch, beat, _len, bar) => {
      const v = voicing(ch.tones, 55);
      arp.forEach((k, i) => {
        if (k >= 0)
          w.add('guitarra', beat + i * 0.5, 1.5, v[(k + (bar % 2)) % v.length]!, i ? 0.2 : 0.26, -0.25);
      });
      w.add('bajo', beat, 2.4, bassNote(ch.root), 0.4);
      if (bar % 2) w.add('bajo', beat + 3, 0.9, bassNote(ch.root) + ch.fifth, 0.26);
      if (pad) for (const m of v.slice(0, 3)) w.add('colchon', beat, 4, m, pad, 0.15);
    });

  base(A, [0, 2, 1, 3, -1, 2, 1, -1], 0.07);
  w.bar = 8;
  base(A, [0, 2, 1, 3, -1, 2, 1, -1], 0.07);
  w.melody(
    'vibrafono',
    'B4:1.5 D5:2.5 | r:4 | G4:1 B4:1 E5:2 | r:4 | r:1 D5:1 F#5:2 | E5:1 B4:3 | C5:1.5 E5:.5 A5:2 | r:4',
    0.27,
    0.2,
  );
  w.drums('shaker', 8, 'x.x.x.x.', 0.08, 0.4);
  w.bar = 16;
  base(B, [0, -1, 1, 2, -1, 3, -1, 1], 0.09);
  w.melody(
    'silbo',
    'E5:3 D5:1 | D5:2 F#5:2 | E5:2.5 C5:1.5 | B4:4 | G5:3 E5:1 | G5:2 E5:2 | C5:1 E5:1 G5:2 | F#5:3 r:1',
    0.13,
    0.1,
  );
  w.bar = 24;
  base(A, [0, 2, 1, 3, -1, 2, 1, -1], 0.07);
  w.melody(
    'vibrafono',
    'D5:1 B4:1 G4:2 | r:2 E5:2 | E5:1.5 D5:.5 C5:2 | r:4 | F#5:1 D5:1 B4:2 | r:2 G4:1 B4:1 | A4:1 C5:1 E5:2 | D5:1 F#5:3',
    0.27,
    0.2,
  );
  w.drums('shaker', 8, 'x.x.x.x.', 0.08, 0.4);
  w.drums('aro', 8, '......x...x.....', 0.07, 0.25);
  w.bar = 32;
  // Respiro: colchón, bajo y maderas muy suaves.
  w.chords('Em7 | Em7 | Cmaj7 | Cmaj7 | Am7 | Am7 | Dsus | D7', (ch, beat) => {
    for (const m of voicing(ch.tones, 55).slice(0, 3)) w.add('colchon', beat, 4, m, 0.1, 0);
    w.add('bajo', beat, 3, bassNote(ch.root), 0.36);
  });
  w.drums('madera', 8, 'X..x..x...x.x...', 0.09, -0.35);
  w.melody(
    'vibrafono',
    'r:4 | r:2 G5:2 | r:4 | r:2 E5:1 G5:1 | r:4 | r:2 C5:1 E5:1 | r:4 | A4:1 C5:1 F#5:2',
    0.22,
    0.25,
  );
  w.bar = 40;
  base(B, [0, -1, 1, 2, -1, 3, -1, 1], 0.08);
  w.melody(
    'vibrafono',
    'G4:1 B4:1 E5:2 | r:4 | A4:1 C5:1 E5:2 | D5:4 | r:1 E5:1 G5:2 | r:4 | E5:1 C5:1 A4:2 | r:4',
    0.25,
    0.2,
  );
  w.drums('shaker', 8, 'x.x.x.x.', 0.08, 0.4);
  return { id: 'partida', bpm: 84, bars: 48, swing: 0.53, notes: w.notes };
}

/** Victoria: romería a la trikitixa con pandero, en re. AABB + txalaparta (40 compases). */
function victoria(): Song {
  const w = new Writer();
  const A = 'D | D | A7 | D | G | D | A7 | D';
  const B = 'G | D | A7 | D | Bm | G | A7 | D';
  const a =
    'F#5:.5 G5:.5 A5:.5 F#5:.5 D5:1 A4:1 | D5:.5 E5:.5 F#5:.5 G5:.5 A5:1 D6:1 | C#6:.5 B5:.5 A5:.5 G5:.5 E5:1 G5:1 | F#5:.5 E5:.5 D5:.5 E5:.5 F#5:2 | G5:.5 A5:.5 B5:.5 G5:.5 D5:1 B5:1 | A5:.5 G5:.5 F#5:.5 G5:.5 A5:1 F#5:1 | E5:.5 F#5:.5 G5:.5 E5:.5 C#5:1 E5:1 | D5:1 F#5:.5 A5:.5 D6:1 r:1';
  const b =
    'B5:1 D6:1 B5:.5 A5:.5 G5:1 | A5:1 F#5:.5 G5:.5 A5:2 | G5:.5 F#5:.5 E5:1 C#5:.5 E5:.5 G5:1 | F#5:1 D5:1 A4:2 | B4:.5 C#5:.5 D5:1 F#5:1 B5:1 | D6:.5 B5:.5 G5:1 B5:1 D6:1 | E6:1 C#6:.5 A5:.5 G5:.5 F#5:.5 E5:1 | D5:.5 F#5:.5 A5:.5 F#5:.5 D5:1 r:1';
  const oompah = (chords: string) =>
    w.chords(chords, (ch, beat) => {
      const root = bassNote(ch.root);
      w.add('bajo', beat, 0.8, root, 0.55);
      w.add('bajo', beat + 2, 0.8, root + ch.fifth - (root + ch.fifth > 52 ? 12 : 0), 0.48);
      for (const m of voicing(ch.tones, 57)) {
        w.add('acordeon', beat + 1, 0.42, m, 0.1, -0.2);
        w.add('acordeon', beat + 3, 0.42, m, 0.1, -0.2);
        w.add('guitarra', beat + 1, 0.4, m, 0.15, -0.35);
        w.add('guitarra', beat + 3, 0.4, m, 0.15, -0.35);
      }
    });
  const beat = (pandero: string) => {
    w.drums('pandero', 8, pandero, 0.24, 0.3);
    w.drums('bombo', 8, 'X.x.X.x.', 0.3);
  };
  oompah(A);
  beat('X.x.X.xx');
  w.melody('acordeon', a, 0.24, 0.05);
  w.bar = 8;
  oompah(A);
  beat('X.xxX.xx');
  w.melody('acordeon', a, 0.22, 0.05);
  w.melody('silbo', a, 0.12, 0.2, 12);
  w.bar = 16;
  oompah(B);
  beat('X.x.X.xx');
  w.melody('acordeon', b, 0.24, 0.05);
  w.bar = 24;
  oompah(B);
  beat('X.xxX.xx');
  w.melody('acordeon', b, 0.22, 0.05);
  w.melody('vibrafono', b, 0.2, 0.25);
  w.bar = 32;
  w.chords('D | D | G | D | D | G | A7 | A7', (ch, at) => {
    w.add('bajo', at, 1.6, bassNote(ch.root), 0.5);
    for (const m of voicing(ch.tones, 57)) w.add('acordeon', at, 3.4, m, 0.07, -0.1);
  });
  txalaparta(w, 8, [62, 66, 69, 74], 0.34);
  w.drums('pandero', 8, 'X...x...', 0.18, 0.3);
  w.melody(
    'silbo',
    'r:4 | D5:1 F#5:1 A5:2 | B5:1.5 A5:.5 G5:2 | F#5:3 r:1 | r:4 | B5:1 D6:1 B5:2 | A5:1 G5:.5 F#5:.5 E5:2 | C#5:1 E5:1 A5:2',
    0.18,
    0.15,
  );
  return { id: 'victoria', bpm: 126, bars: 40, swing: 0.5, notes: w.notes };
}

const BUILDERS: Record<MusicTheme, () => Song> = { menu, partida, victoria };
export const buildSong = (theme: MusicTheme): Song => BUILDERS[theme]();
