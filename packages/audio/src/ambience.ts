/** Lechos de ambiente: bucles sin costura de ciudad lejana y agua de la ría, a 22 kHz para ahorrar memoria. */
import { highpass, lowpass, peakOf, random, type Signal, seamless } from './dsp.ts';

export const BED_RATE = 22050;

function scaled(buf: Signal, peak: number): Signal {
  const g = peak / Math.max(1e-6, peakOf(buf));
  for (let i = 0; i < buf.length; i++) buf[i] = buf[i]! * g;
  return buf;
}

/** Rumor urbano: ruido marrón con oleadas lentas de tráfico lejano. */
export function renderCity(seed: number, dur = 13): Signal {
  const overlap = BED_RATE * 2;
  const buf = new Float32Array(Math.floor(dur * BED_RATE) + overlap);
  const rnd = random(seed);
  const p1 = rnd() * 6;
  const p2 = rnd() * 6;
  for (let i = 0; i < buf.length; i++) {
    const t = i / BED_RATE;
    buf[i] = (rnd() * 2 - 1) * (0.75 + 0.15 * Math.sin(t * 0.7 + p1) + 0.1 * Math.sin(t * 1.9 + p2));
  }
  lowpass(lowpass(buf, 210, BED_RATE), 420, BED_RATE);
  highpass(buf, 45, BED_RATE);
  return scaled(seamless(buf, overlap), 0.5);
}

/** Agua contra el muelle: chapoteos suaves superpuestos. */
export function renderWater(seed: number, dur = 17): Signal {
  const overlap = BED_RATE * 2;
  const buf = new Float32Array(Math.floor(dur * BED_RATE) + overlap);
  const rnd = random(seed);
  let level = 0.3;
  let target = 0.3;
  for (let i = 0; i < buf.length; i++) {
    if (i % 5200 === 0) target = 0.15 + 0.85 * rnd() ** 2;
    level += (target - level) * 0.00022;
    buf[i] = (rnd() * 2 - 1) * level;
  }
  lowpass(lowpass(buf, 1300, BED_RATE), 2200, BED_RATE);
  highpass(highpass(buf, 320, BED_RATE), 260, BED_RATE);
  // Burbujas: senos cortos con tono ascendente.
  for (let b = 0; b < dur * 5; b++) {
    const from = Math.floor(rnd() * (buf.length - 4000));
    const f = 380 + rnd() * 620;
    const n = 900 + Math.floor(rnd() * 1500);
    const a = 0.03 + 0.05 * rnd();
    let phase = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      phase += (f * (1 + 0.5 * x)) / BED_RATE;
      buf[from + i] = buf[from + i]! + a * Math.sin(phase * 2 * Math.PI) * Math.sin(Math.PI * x) ** 2;
    }
  }
  return scaled(seamless(buf, overlap), 0.5);
}

/** Respuesta de sala cálida para la reverberación por convolución. */
export function renderImpulse(rate: number, dur: number, seed: number): Signal {
  const buf = new Float32Array(Math.floor(rate * dur));
  const rnd = random(seed);
  let y = 0;
  for (let i = 0; i < buf.length; i++) {
    const t = i / rate;
    const cutoff = (0.62 * Math.exp(-t * 1.9) + 0.06) * (44100 / rate); // la cola se oscurece
    y += cutoff * (rnd() * 2 - 1 - y);
    const predelay = Math.min(1, Math.max(0, (t - 0.008) / 0.012));
    buf[i] = y * predelay * 10 ** ((-3 * t) / dur) * (1 - i / buf.length);
  }
  let energy = 0;
  for (const v of buf) energy += v * v;
  const g = 1 / Math.sqrt(energy);
  for (let i = 0; i < buf.length; i++) buf[i] = buf[i]! * g;
  return buf;
}
