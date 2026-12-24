/** Planificación pura: convierte partituras en segundos y entrega ventanas de notas en bucle. */
import { BEATS_PER_BAR, type Note, type Song } from './score.ts';

export interface TimedNote extends Note {
  /** Segundos desde el inicio del bucle. */
  time: number;
  length: number;
}
export interface Timeline {
  duration: number;
  notes: TimedNote[];
}

/** Desplaza los contratiempos según el swing sin alterar los pulsos. */
export function swingBeat(beat: number, swing: number): number {
  const whole = Math.floor(beat);
  const x = beat - whole;
  return whole + (x < 0.5 ? x * 2 * swing : swing + (x - 0.5) * 2 * (1 - swing));
}

export function toTimeline(song: Song): Timeline {
  const spb = 60 / song.bpm;
  const notes = song.notes
    .map((n) => ({ ...n, time: swingBeat(n.beat, song.swing) * spb, length: n.dur * spb }))
    .sort((a, b) => a.time - b.time);
  return { duration: song.bars * BEATS_PER_BAR * spb, notes };
}

function firstAtOrAfter(notes: readonly TimedNote[], time: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid]!.time < time) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Notas cuyo inicio cae en [from, to), con `at` en el mismo reloj que `origin`. */
export function notesInWindow(
  line: Timeline,
  origin: number,
  from: number,
  to: number,
): { note: TimedNote; at: number }[] {
  const out: { note: TimedNote; at: number }[] = [];
  const start = Math.max(from, origin);
  if (to <= start) return out;
  for (let k = Math.floor((start - origin) / line.duration); origin + k * line.duration < to; k++) {
    const base = origin + k * line.duration;
    for (let i = firstAtOrAfter(line.notes, start - base); i < line.notes.length; i++) {
      const note = line.notes[i]!;
      if (base + note.time >= to) break;
      out.push({ note, at: base + note.time });
    }
  }
  return out;
}

/**
 * Ejecuta trabajos en trozos cortos para no congelar la animación. Devuelve su cancelación.
 * Siempre termina de forma asíncrona, para que quien llama pueda guardar antes la cancelación.
 */
export function inSlices(jobs: (() => void)[], done?: () => void): () => void {
  const step = () => {
    const until = performance.now() + 5;
    while (jobs.length && performance.now() < until) jobs.shift()!();
    if (jobs.length) timer = setTimeout(step, 12);
    else done?.();
  };
  let timer = setTimeout(step, 0);
  return () => clearTimeout(timer);
}
