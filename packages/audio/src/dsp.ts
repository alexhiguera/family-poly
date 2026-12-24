/** Síntesis pura sobre Float32Array: sin Web Audio, determinista y comprobable en Node. */

export const SAMPLE_RATE = 44100;
export type Signal = Float32Array<ArrayBuffer>;
type Curve = number | ((t: number) => number);

const TAU = Math.PI * 2;
const at = (c: Curve, t: number): number => (typeof c === 'number' ? c : c(t));

export const seconds = (s: number, rate = SAMPLE_RATE): Signal => new Float32Array(Math.ceil(s * rate));
export const midiToHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parcial senoidal amortiguado (resonador de dos polos). Empieza en cero: no produce clic. */
export function partial(out: Signal, start: number, freq: number, amp: number, t60: number): void {
  if (freq >= SAMPLE_RATE * 0.45) return;
  const from = Math.floor(start * SAMPLE_RATE);
  const end = Math.min(out.length, from + Math.ceil(t60 * 1.35 * SAMPLE_RATE));
  const r = 10 ** (-3 / (t60 * SAMPLE_RATE));
  const w = (TAU * freq) / SAMPLE_RATE;
  const k1 = 2 * r * Math.cos(w);
  const k2 = -r * r;
  let y1 = amp * r * Math.sin(w);
  let y2 = 0;
  for (let i = Math.max(0, from + 1); i < end; i++) {
    out[i] = out[i]! + y1;
    const y = k1 * y1 + k2 * y2;
    y2 = y1;
    y1 = y;
  }
}

/** Golpe modal: lista de [proporción, amplitud, caída T60]. */
export function modal(
  out: Signal,
  start: number,
  freq: number,
  amp: number,
  modes: readonly (readonly [number, number, number])[],
): void {
  for (const [ratio, gain, t60] of modes) partial(out, start, freq * ratio, amp * gain, t60);
}

/** Envolvente suave: ataque, sostenido y caída con coseno (sin esquinas). */
export function swell(t: number, dur: number, attack: number, release: number): number {
  if (t <= 0 || t >= dur) return 0;
  const a = t < attack ? 0.5 - 0.5 * Math.cos((Math.PI * t) / attack) : 1;
  const left = dur - t;
  const b = left < release ? 0.5 - 0.5 * Math.cos((Math.PI * left) / release) : 1;
  return a * b;
}

interface NoiseShape {
  /** Frecuencia central o de corte. */
  freq: Curve;
  q?: number;
  type?: 'low' | 'band' | 'high';
  attack?: number;
  /** Con `decay` cae exponencialmente; sin él, envolvente simétrica suave. */
  decay?: number;
  release?: number;
  seed?: number;
}

/** Ruido filtrado con un filtro de estado variable de corte móvil. */
export function noise(out: Signal, start: number, dur: number, amp: number, shape: NoiseShape): void {
  const rnd = random(shape.seed ?? 7);
  const from = Math.floor(start * SAMPLE_RATE);
  const n = Math.min(out.length - from, Math.floor(dur * SAMPLE_RATE));
  const damp = 1 / (shape.q ?? 0.8);
  const type = shape.type ?? 'band';
  let low = 0;
  let band = 0;
  let g = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    if (i % 32 === 0) g = Math.tan((Math.PI * Math.min(at(shape.freq, t), 18000)) / SAMPLE_RATE);
    const x = rnd() * 2 - 1;
    const high = (x - low - (g + damp) * band) / (1 + g * (g + damp));
    const b = g * high + band;
    band = g * high + b;
    const l = g * b + low;
    low = g * b + l;
    const y = type === 'low' ? l : type === 'high' ? high : b * damp;
    const env =
      swell(t, dur, shape.attack ?? 0.002, shape.release ?? Math.min(0.02, dur / 3)) *
      (shape.decay ? 10 ** ((-3 * t) / shape.decay) : 1);
    out[from + i] = out[from + i]! + y * env * amp;
  }
}

/** Ciclo de onda a partir de amplitudes armónicas; se limita para evitar aliasing. */
export function harmonicTable(freq: number, harmonics: readonly number[]): Signal {
  const size = 2048;
  const table = new Float32Array(size + 1);
  harmonics.forEach((a, h) => {
    if (a === 0 || freq * (h + 1) > SAMPLE_RATE * 0.4) return;
    for (let i = 0; i <= size; i++) table[i] = table[i]! + a * Math.sin((TAU * (h + 1) * i) / size);
  });
  return table;
}

/** Oscilador de tabla con frecuencia y amplitud variables. */
export function wave(
  out: Signal,
  start: number,
  dur: number,
  freq: Curve,
  amp: Curve,
  table: Signal,
  phase = 0,
): void {
  const from = Math.floor(start * SAMPLE_RATE);
  const n = Math.min(out.length - from, Math.floor(dur * SAMPLE_RATE));
  const size = table.length - 1;
  // Las curvas se evalúan cada 16 muestras y se interpolan: mucho más barato e inaudible.
  const block = 16;
  const span = block / SAMPLE_RATE;
  let p = phase;
  let f0 = at(freq, 0);
  let a0 = at(amp, 0);
  for (let start16 = 0; start16 < n; start16 += block) {
    const t1 = start16 / SAMPLE_RATE + span;
    const f1 = at(freq, t1);
    const a1 = at(amp, t1);
    const m = Math.min(block, n - start16);
    for (let j = 0; j < m; j++) {
      const mixT = j / block;
      const x = p * size;
      const k = Math.floor(x);
      const s = table[k]! + (table[k + 1]! - table[k]!) * (x - k);
      const i = from + start16 + j;
      out[i] = out[i]! + s * (a0 + (a1 - a0) * mixT);
      p += (f0 + (f1 - f0) * mixT) / SAMPLE_RATE;
      p -= Math.floor(p);
    }
    f0 = f1;
    a0 = a1;
  }
}

/** Cuerda pulsada (Karplus-Strong afinada con retardo fraccionario). */
export function pluck(freq: number, dur: number, bright: number, sustain: number, seed = 3): Signal {
  const out = seconds(dur);
  const period = SAMPLE_RATE / freq - 0.5;
  const n = Math.floor(period);
  const frac = period - n;
  const rnd = random(seed);
  const line = new Float32Array(n + 1);
  let lp = 0;
  for (let i = 0; i <= n; i++) {
    lp += bright * (rnd() * 2 - 1 - lp);
    line[i] = lp;
  }
  // Posición de pulsación cerca de 1/5 de la cuerda: timbre más redondo.
  const pick = Math.max(1, Math.round(n / 5));
  const excited = line.map((v, i) => v - line[(i + n + 1 - pick) % (n + 1)]!);
  let mean = 0;
  for (const v of excited) mean += v / excited.length;
  for (let i = 0; i <= n; i++) line[i] = excited[i]! - mean;
  const loss = 10 ** (-3 / (sustain * freq));
  let idx = 0;
  let prev = 0;
  for (let i = 0; i < out.length; i++) {
    const a = line[idx]!;
    const b = line[(idx + 1) % (n + 1)]!;
    const cur = b + (a - b) * frac;
    out[i] = cur;
    line[idx] = loss * 0.5 * (cur + prev);
    prev = cur;
    idx = (idx + 1) % (n + 1);
  }
  return out;
}

export function lowpass(buf: Signal, freq: number, rate = SAMPLE_RATE): Signal {
  const k = 1 - Math.exp((-TAU * freq) / rate);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += k * (buf[i]! - y);
    buf[i] = y;
  }
  return buf;
}

export function highpass(buf: Signal, freq: number, rate = SAMPLE_RATE): Signal {
  const k = 1 - Math.exp((-TAU * freq) / rate);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    y += k * (buf[i]! - y);
    buf[i] = buf[i]! - y;
  }
  return buf;
}

export function mix(out: Signal, src: Signal, start: number, gain: number): void {
  const from = Math.floor(start * SAMPLE_RATE);
  const n = Math.min(src.length, out.length - from);
  for (let i = 0; i < n; i++) out[from + i] = out[from + i]! + src[i]! * gain;
}

export function peakOf(buf: Signal): number {
  let p = 0;
  for (const v of buf) p = Math.max(p, Math.abs(v));
  return p;
}

/** Quita continua, normaliza al pico pedido y suaviza los extremos para que nunca haya chasquidos. */
export function finish(buf: Signal, peak: number, fadeOut = 0.03, fadeIn = 0.0008): Signal {
  highpass(buf, 25);
  const gain = peak / Math.max(1e-6, peakOf(buf));
  const a = Math.max(1, Math.floor(fadeIn * SAMPLE_RATE));
  const b = Math.min(buf.length, Math.floor(fadeOut * SAMPLE_RATE));
  for (let i = 0; i < buf.length; i++) {
    const left = buf.length - 1 - i;
    const f = Math.min(1, i / a) * (left < b ? 0.5 - 0.5 * Math.cos((Math.PI * left) / b) : 1);
    buf[i] = buf[i]! * gain * f;
  }
  return buf;
}

/** Convierte en bucle sin costura fundiendo la cola sobrante con el principio. */
export function seamless(buf: Signal, overlap: number): Signal {
  const n = buf.length - overlap;
  const out = buf.slice(0, n);
  for (let i = 0; i < overlap; i++) {
    const x = (i / overlap) * (Math.PI / 2);
    out[i] = buf[i]! * Math.sin(x) + buf[n + i]! * Math.cos(x);
  }
  return out;
}
