import { describe, expect, it } from 'vitest';
import { renderCity, renderWater } from '../src/ambience.ts';
import { midiToHz, peakOf, pluck, SAMPLE_RATE } from '../src/dsp.ts';
import { createAudio } from '../src/index.ts';
import { softClipCurve } from '../src/mixer.ts';
import { inSlices, notesInWindow, swingBeat, toTimeline } from '../src/scheduler.ts';
import { buildSong, type MusicTheme, parseChord, parseMelody, parsePitch, voicing } from '../src/score.ts';
import { renderSfx, SFX_IDS } from '../src/sfx.ts';

const THEMES: MusicTheme[] = ['menu', 'partida', 'victoria'];

describe('notación', () => {
  it('interpreta notas, acordes y melodías', () => {
    expect(parsePitch('A4')).toBe(69);
    expect(parsePitch('Bb3')).toBe(58);
    expect(parseChord('F#m7b5').tones).toEqual([6, 9, 0, 4]);
    expect(parseMelody('C5:1.5 r:.5 D5:2').notes).toEqual([
      { beat: 0, dur: 1.5, midi: 72 },
      { beat: 2, dur: 2, midi: 74 },
    ]);
    expect(voicing([5, 9, 0, 4], 53)).toEqual([53, 57, 60, 64]);
  });
  it('rechaza compases que no cuadran', () => {
    expect(() => parseMelody('C5:3')).toThrow(/suma 3/);
    expect(() => parsePitch('H2')).toThrow();
    expect(() => parseChord('Cxyz')).toThrow();
  });
});

describe.each(THEMES)('partitura «%s»', (theme) => {
  const song = buildSong(theme);
  it('dura al menos 32 compases y todas las notas caben en el bucle', () => {
    expect(song.bars).toBeGreaterThanOrEqual(32);
    for (const n of song.notes) {
      expect(n.beat).toBeGreaterThanOrEqual(0);
      expect(n.beat).toBeLessThan(song.bars * 4);
      expect(n.midi).toBeGreaterThanOrEqual(36);
      expect(n.midi).toBeLessThanOrEqual(103);
      expect(n.vel).toBeGreaterThan(0);
      expect(n.vel).toBeLessThan(0.7);
    }
  });
  it('no deja compases vacíos ni acumula demasiadas voces', () => {
    const line = toTimeline(song);
    for (let bar = 0; bar < song.bars; bar++) {
      expect(song.notes.some((n) => Math.floor(n.beat / 4) === bar)).toBe(true);
    }
    for (let t = 0; t < line.duration; t += 0.5) {
      const attacks = line.notes.filter((n) => n.time >= t && n.time < t + 0.5).length;
      expect(attacks).toBeLessThan(30);
    }
  });
  it('varía entre secciones', () => {
    const section = (b: number) =>
      JSON.stringify(
        song.notes
          .filter((n) => n.beat >= b * 32 && n.beat < (b + 1) * 32)
          .map((n) => [n.inst, Math.round((n.beat - b * 32) * 100), n.midi]),
      );
    const all = Array.from({ length: song.bars / 8 }, (_, i) => section(i));
    expect(new Set(all).size).toBe(all.length);
  });
});

describe('planificador', () => {
  const line = toTimeline(buildSong('menu'));
  it('ventanas consecutivas cubren cada nota una sola vez, también al dar la vuelta', () => {
    const origin = 5;
    const loops = 2;
    let cursor = 0;
    let count = 0;
    let last = 0;
    while (cursor < origin + line.duration * loops) {
      const next = Math.min(cursor + 0.037 + (count % 7) * 0.05, origin + line.duration * loops);
      for (const { at } of notesInWindow(line, origin, cursor, next)) {
        expect(at).toBeGreaterThanOrEqual(cursor);
        expect(at).toBeLessThan(next);
        expect(at).toBeGreaterThanOrEqual(last);
        last = at;
        count++;
      }
      cursor = next;
    }
    expect(count).toBe(line.notes.length * loops);
  });
  it('no entrega nada antes del origen ni en ventanas vacías', () => {
    expect(notesInWindow(line, 10, 0, 10)).toEqual([]);
    expect(notesInWindow(line, 0, 4, 4)).toEqual([]);
  });
  it('el swing solo mueve los contratiempos', () => {
    expect(swingBeat(3, 0.6)).toBe(3);
    expect(swingBeat(3.5, 0.6)).toBeCloseTo(3.6);
    expect(swingBeat(3.75, 0.5)).toBeCloseTo(3.75);
  });
});

describe('síntesis', () => {
  it.each(SFX_IDS)('efecto %s: sin NaN, sin saturar y con extremos en silencio', (id) => {
    const s = renderSfx(id);
    expect(s.every(Number.isFinite)).toBe(true);
    const peak = peakOf(s);
    expect(peak).toBeGreaterThan(0.25);
    expect(peak).toBeLessThan(0.8);
    expect(Math.abs(s[0]!)).toBeLessThan(0.002);
    expect(Math.abs(s.at(-1)!)).toBeLessThan(0.002);
  });
  it('la cuerda pulsada está afinada', () => {
    for (const midi of [40, 57, 76]) {
      const f = midiToHz(midi);
      const s = pluck(f, 1, 0.4, 2);
      // Autocorrelación con interpolación parabólica alrededor del periodo esperado.
      const corr = (lag: number) => {
        let c = 0;
        for (let i = 8000; i < 30000; i++) c += s[i]! * s[i + lag]!;
        return c;
      };
      const p0 = Math.round(SAMPLE_RATE / f);
      let best = p0;
      for (let l = p0 - 3; l <= p0 + 3; l++) if (corr(l) > corr(best)) best = l;
      const [a, b, c] = [corr(best - 1), corr(best), corr(best + 1)];
      const period = best + (0.5 * (a - c)) / (a - 2 * b + c);
      expect(Math.abs(1200 * Math.log2(SAMPLE_RATE / period / f))).toBeLessThan(6); // centésimas
    }
  });
  it('los lechos de ambiente se repiten sin salto', () => {
    for (const bed of [renderCity(1, 4), renderWater(3, 4)]) {
      let step = 0;
      for (let i = 1; i < bed.length; i++) step = Math.max(step, Math.abs(bed[i]! - bed[i - 1]!));
      expect(Math.abs(bed[0]! - bed.at(-1)!)).toBeLessThanOrEqual(step);
      expect(peakOf(bed)).toBeLessThanOrEqual(0.51);
    }
  });
  it('el limitador final nunca llega a 1', () => {
    const c = softClipCurve();
    expect(peakOf(c)).toBeLessThan(1);
    expect(c[(c.length - 1) / 2]).toBe(0);
  });
});

it('sin Web Audio la API es inofensiva', async () => {
  const audio = createAudio({ musica: 0.2 });
  audio.startMusic('menu');
  audio.startAmbience();
  audio.play('clic');
  expect(await audio.unlock()).toBe(false);
  expect(audio.getVolumes().musica).toBe(0.2);
  audio.stopMusic();
  audio.stopAmbience();
  audio.dispose();
});

it('los trabajos troceados terminan siempre de forma asíncrona y se pueden cancelar', async () => {
  const seen: string[] = [];
  inSlices([() => seen.push('a'), () => seen.push('b')], () => seen.push('fin'));
  inSlices([], () => seen.push('vacío'));
  inSlices([() => seen.push('cancelado')])();
  expect(seen).toEqual([]); // regresión: con todo en caché se perdía la función de parada
  await new Promise((done) => setTimeout(done, 40));
  expect(seen).toEqual(['a', 'b', 'fin', 'vacío']);
});
