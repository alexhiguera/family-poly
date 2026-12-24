/** Grafo de mezcla y reproducción de muestras. Funciona igual en AudioContext y OfflineAudioContext. */
import { BED_RATE, renderCity, renderImpulse, renderWater } from './ambience.ts';
import { SAMPLE_RATE, type Signal } from './dsp.ts';
import { DRUMS, type InstrumentId, renderInstrument, SUSTAINED, sampleNote } from './instruments.ts';
import type { TimedNote } from './scheduler.ts';
import type { Song } from './score.ts';
import { renderGull, renderSfx, SFX_IDS, type SfxId } from './sfx.ts';

export interface Volumes {
  general: number;
  musica: number;
  efectos: number;
  ambiente: number;
}
export const DEFAULT_VOLUMES: Volumes = { general: 0.8, musica: 0.5, efectos: 0.8, ambiente: 0.4 };

export interface PlayOptions {
  /** 0-1 (por defecto 1). */
  volume?: number;
  /** Multiplicador de altura (por defecto 1). */
  pitch?: number;
  /** Segundos de espera. */
  delay?: number;
  /** -1 izquierda, 1 derecha. */
  pan?: number;
}

export const MAX_SFX_VOICES = 20;
/** Efectos repetitivos que pueden omitirse si se alcanza el límite de voces. */
const EXPENDABLE: ReadonlySet<SfxId> = new Set(['clic', 'pasoFicha', 'dadoRebote']);
const REVERB_SEND = { efectos: 0.16, musica: 0.2, ambiente: 0.3 };
type Bus = keyof typeof REVERB_SEND;

export interface MusicChannel {
  gain: GainNode;
  panners: Map<number, StereoPannerNode>;
}

interface Voice {
  gain: GainNode;
  source: AudioBufferSourceNode;
}

/** Curva transparente hasta 0,8 que satura con suavidad y nunca alcanza 1. */
export function softClipCurve(size = 4097): Signal {
  const curve = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    const a = Math.abs(x) * 2;
    curve[i] = Math.sign(x) * (a < 0.8 ? a : 0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18));
  }
  return curve;
}

/** Estéreo barato: el canal derecho es el mismo bucle desfasado medio ciclo. */
function widen(loop: Signal): Signal[] {
  const half = loop.length >> 1;
  const right = new Float32Array(loop.length);
  right.set(loop.subarray(half));
  right.set(loop.subarray(0, half), loop.length - half);
  return [loop, right];
}

export class Mixer {
  readonly ctx: BaseAudioContext;
  private readonly master: GainNode;
  private readonly buses: Record<Bus, GainNode>;
  private readonly cache = new Map<string, AudioBuffer>();
  private readonly voices = new Set<Voice>();

  constructor(ctx: BaseAudioContext) {
    this.ctx = ctx;
    const clip = new WaveShaperNode(ctx, { curve: softClipCurve() });
    const half = new GainNode(ctx, { gain: 0.5 });
    // El compresor aplica ganancia de compensación (~+3,4 dB): se descuenta a la salida.
    const limiter = new DynamicsCompressorNode(ctx, {
      threshold: -6,
      knee: 4,
      ratio: 20,
      attack: 0.002,
      release: 0.16,
    });
    const trim = new GainNode(ctx, { gain: 0.68 });
    this.master = new GainNode(ctx, { gain: 1 });
    this.master.connect(limiter).connect(trim).connect(half).connect(clip).connect(ctx.destination);

    // ConvolverNode rechaza búferes con una frecuencia distinta a la del contexto.
    const rate = ctx.sampleRate;
    const impulse = ctx.createBuffer(2, Math.floor(rate * 1.7), rate);
    impulse.copyToChannel(renderImpulse(rate, 1.7, 1), 0);
    impulse.copyToChannel(renderImpulse(rate, 1.7, 2), 1);
    const reverb = new ConvolverNode(ctx, { buffer: impulse, disableNormalization: true });
    reverb.connect(this.master);

    const bus = (id: Bus): GainNode => {
      const node = new GainNode(ctx, { gain: 1 });
      const send = new GainNode(ctx, { gain: REVERB_SEND[id] });
      node.connect(this.master);
      node.connect(send).connect(reverb);
      return node;
    };
    this.buses = { efectos: bus('efectos'), musica: bus('musica'), ambiente: bus('ambiente') };
  }

  get activeVoices(): number {
    return this.voices.size;
  }

  setVolumes(v: Volumes, muted: boolean, smooth = 0.04): void {
    const set = (node: GainNode, value: number) => {
      const target = Math.min(1, Math.max(0, value)) ** 2; // curva perceptiva
      if (smooth > 0) node.gain.setTargetAtTime(target, this.ctx.currentTime, smooth);
      else node.gain.value = target;
    };
    set(this.master, muted ? 0 : v.general);
    set(this.buses.musica, v.musica);
    set(this.buses.efectos, v.efectos);
    set(this.buses.ambiente, v.ambiente);
  }

  private buffer(key: string, rate: number, render: () => Signal[]): AudioBuffer {
    let buf = this.cache.get(key);
    if (!buf) {
      const channels = render();
      buf = this.ctx.createBuffer(channels.length, channels[0]!.length, rate);
      channels.forEach((c, i) => {
        buf!.copyToChannel(c, i);
      });
      this.cache.set(key, buf);
    }
    return buf;
  }

  sfxBuffer(id: SfxId): AudioBuffer {
    return this.buffer(`sfx:${id}`, SAMPLE_RATE, () => [renderSfx(id)]);
  }
  instrumentBuffer(inst: InstrumentId, midi: number): AudioBuffer {
    const base = sampleNote(inst, midi);
    return this.buffer(`${inst}:${base}`, SAMPLE_RATE, () => [renderInstrument(inst, base)]);
  }
  private cityBuffer(): AudioBuffer {
    return this.buffer('ciudad', BED_RATE, () => widen(renderCity(1)));
  }
  private waterBuffer(): AudioBuffer {
    return this.buffer('agua', BED_RATE, () => widen(renderWater(3)));
  }
  bedJobs(): (() => void)[] {
    return [() => this.cityBuffer(), () => this.waterBuffer()];
  }
  sfxJobs(): (() => void)[] {
    return SFX_IDS.map((id) => () => this.sfxBuffer(id));
  }
  /** Trabajos de síntesis pendientes para una canción, para repartirlos en trozos cortos. */
  songJobs(song: Song): (() => void)[] {
    const jobs = new Map<string, () => void>();
    for (const n of song.notes) {
      const key = `${n.inst}:${sampleNote(n.inst, n.midi)}`;
      if (!this.cache.has(key)) jobs.set(key, () => this.instrumentBuffer(n.inst, n.midi));
    }
    return [...jobs.values()];
  }

  playSfx(id: SfxId, opts: PlayOptions = {}): void {
    if (this.voices.size >= MAX_SFX_VOICES) {
      if (EXPENDABLE.has(id)) return;
      const oldest = this.voices.values().next().value;
      if (oldest) this.release(oldest);
    }
    const { volume = 1, pitch = 1, delay = 0, pan = 0 } = opts;
    const source = new AudioBufferSourceNode(this.ctx, {
      buffer: this.sfxBuffer(id),
      playbackRate: Math.min(4, Math.max(0.25, pitch)),
    });
    const gain = new GainNode(this.ctx, { gain: Math.min(1, Math.max(0, volume)) });
    const voice: Voice = { gain, source };
    this.voices.add(voice);
    this.wire(source, gain, pan, this.buses.efectos, () => this.voices.delete(voice));
    source.start(this.ctx.currentTime + Math.max(0, delay));
  }

  private release(voice: Voice): void {
    this.voices.delete(voice);
    const t = this.ctx.currentTime;
    voice.gain.gain.setTargetAtTime(0, t, 0.012);
    voice.source.stop(t + 0.08);
  }

  /** Conecta y garantiza la limpieza de todos los nodos cuando termina la fuente. */
  private wire(
    source: AudioScheduledSourceNode,
    gain: GainNode,
    pan: number,
    out: AudioNode,
    ended?: () => void,
  ): void {
    source.connect(gain);
    let last: AudioNode = gain;
    if (pan !== 0) {
      last = new StereoPannerNode(this.ctx, { pan: Math.min(1, Math.max(-1, pan)) });
      gain.connect(last);
    }
    last.connect(out);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      last.disconnect();
      ended?.();
    };
  }

  createMusicChannel(): MusicChannel {
    const gain = new GainNode(this.ctx, { gain: 0 });
    gain.connect(this.buses.musica);
    return { gain, panners: new Map() };
  }

  playNote(note: TimedNote, at: number, channel: MusicChannel): void {
    // Un panorama compartido por posición, en lugar de uno por nota.
    let out = channel.panners.get(note.pan);
    if (!out) {
      out = new StereoPannerNode(this.ctx, { pan: note.pan });
      out.connect(channel.gain);
      channel.panners.set(note.pan, out);
    }
    const buffer = this.instrumentBuffer(note.inst, note.midi);
    const rate = DRUMS.has(note.inst) ? 1 : 2 ** ((note.midi - sampleNote(note.inst, note.midi)) / 12);
    const source = new AudioBufferSourceNode(this.ctx, { buffer, playbackRate: rate });
    const gain = new GainNode(this.ctx, { gain: note.vel });
    this.wire(source, gain, 0, out);
    source.start(at);
    if (SUSTAINED.has(note.inst)) {
      const tail = note.inst === 'colchon' ? 0.35 : 0.035;
      const end = at + note.length * 0.96;
      gain.gain.setTargetAtTime(0, end, tail);
      source.stop(end + tail * 8);
    }
  }

  /** Bucle de ambiente con fundido de entrada; devuelve su parada. */
  startBeds(fade = 2.5): (fadeOut?: number) => void {
    const t = this.ctx.currentTime;
    const group = new GainNode(this.ctx, { gain: 0 });
    group.gain.setValueAtTime(0, t);
    group.gain.linearRampToValueAtTime(1, t + fade);
    group.connect(this.buses.ambiente);
    const beds: [AudioBuffer, number][] = [
      [this.cityBuffer(), 0.55],
      [this.waterBuffer(), 0.4],
    ];
    const nodes = beds.map(([buffer, level]) => {
      const source = new AudioBufferSourceNode(this.ctx, { buffer, loop: true });
      const gain = new GainNode(this.ctx, { gain: level });
      source.connect(gain).connect(group);
      source.start(t);
      return { source, gain };
    });
    return (fadeOut = 1.2) => {
      const now = this.ctx.currentTime;
      group.gain.cancelScheduledValues(now);
      group.gain.setTargetAtTime(0, now, fadeOut / 4);
      nodes.forEach(({ source, gain }, i) => {
        source.onended = () => {
          source.disconnect();
          gain.disconnect();
          if (i === 0) group.disconnect();
        };
        source.stop(now + fadeOut * 1.6);
      });
    };
  }

  playAmbient(kind: 'gaviota' | 'tranvia', variant: number, pan: number, delay = 0): void {
    const buffer =
      kind === 'gaviota'
        ? this.buffer(`gaviota:${variant}`, SAMPLE_RATE, () => [renderGull(variant)])
        : this.sfxBuffer('tranvia');
    const source = new AudioBufferSourceNode(this.ctx, {
      buffer,
      playbackRate: kind === 'tranvia' ? 0.92 : 1,
    });
    const gain = new GainNode(this.ctx, { gain: kind === 'gaviota' ? 0.18 : 0.12 });
    this.wire(source, gain, pan, this.buses.ambiente);
    source.start(this.ctx.currentTime + delay);
  }

  dispose(): void {
    for (const v of this.voices) this.release(v);
    this.cache.clear();
    this.master.disconnect();
  }
}
