/** @fp/audio: sonido y música de Family Poly, sintetizados en el propio dispositivo. */
import { DEFAULT_VOLUMES, Mixer, type PlayOptions, type Volumes } from './mixer.ts';
import { inSlices, notesInWindow, toTimeline } from './scheduler.ts';
import { buildSong, type MusicTheme } from './score.ts';
import type { SfxId } from './sfx.ts';

export { DEFAULT_VOLUMES, type PlayOptions, type Volumes } from './mixer.ts';
export type { MusicTheme } from './score.ts';
export { SFX_IDS, type SfxId } from './sfx.ts';

export interface FamilyAudio {
  /** Llamar dentro de un gesto (toque o clic). Idempotente. Devuelve si el audio ya suena. */
  unlock(): Promise<boolean>;
  readonly unlocked: boolean;
  play(sfx: SfxId, opts?: PlayOptions): void;
  startAmbience(): void;
  stopAmbience(): void;
  startMusic(theme: MusicTheme): void;
  stopMusic(): void;
  setVolumes(volumes: Partial<Volumes>): void;
  getVolumes(): Volumes;
  setMuted(muted: boolean): void;
  suspend(): Promise<void>;
  resume(): Promise<void>;
  dispose(): void;
}

const TICK_MS = 90;
const FADE = 1.2;

interface PlayingMusic {
  theme: MusicTheme;
  stop(fade: number): void;
}

export function createAudio(initial: Partial<Volumes> = {}): FamilyAudio {
  let ctx: AudioContext | null = null;
  let mixer: Mixer | null = null;
  let volumes: Volumes = { ...DEFAULT_VOLUMES, ...initial };
  let muted = false;
  let suspended = false;
  let disposed = false;
  /** Lo deseado se recuerda antes del desbloqueo y arranca en cuanto se puede. */
  let wantedMusic: MusicTheme | null = null;
  let wantsAmbience = false;
  let music: PlayingMusic | null = null;
  let stopBeds: ((fade?: number) => void) | null = null;
  let stopWarmup: (() => void) | undefined;
  let lifeTimer: ReturnType<typeof setTimeout> | undefined;

  const running = (): boolean => ctx?.state === 'running';

  function beginMusic(theme: MusicTheme): void {
    const mix = mixer;
    if (!mix || music?.theme === theme) return;
    music?.stop(FADE);
    const song = buildSong(theme);
    const line = toTimeline(song);
    const channel = mix.createMusicChannel();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let origin = -1;
    let cursor = 0;

    const tick = () => {
      const now = mix.ctx.currentTime;
      // En segundo plano el navegador frena los temporizadores a 1 s: se adelanta más.
      const horizon = now + (document.hidden ? 1.6 : 0.3);
      for (const { note, at } of notesInWindow(line, origin, Math.max(cursor, now), horizon)) {
        mix.playNote(note, at, channel);
      }
      cursor = Math.max(cursor, horizon);
      timer = setTimeout(tick, TICK_MS);
    };
    const cancelPreparation = inSlices(mix.songJobs(song), () => {
      origin = mix.ctx.currentTime + 0.12;
      cursor = origin;
      channel.gain.gain.setValueAtTime(0, mix.ctx.currentTime);
      channel.gain.gain.linearRampToValueAtTime(1, origin + FADE);
      tick();
    });
    music = {
      theme,
      stop(fade) {
        cancelPreparation();
        clearTimeout(timer);
        const now = mix.ctx.currentTime;
        channel.gain.gain.cancelScheduledValues(now);
        channel.gain.gain.setTargetAtTime(0, now, fade / 4);
        setTimeout(() => channel.gain.disconnect(), fade * 2000 + 200);
      },
    };
  }

  function scheduleLife(): void {
    lifeTimer = setTimeout(
      () => {
        if (mixer && running() && !document.hidden) {
          const pan = Math.random() * 1.6 - 0.8;
          const variant = Math.floor(Math.random() * 4);
          mixer.playAmbient(Math.random() < 0.7 ? 'gaviota' : 'tranvia', variant, pan);
        }
        scheduleLife();
      },
      18000 + Math.random() * 32000,
    );
  }

  function beginAmbience(): void {
    const mix = mixer;
    if (!mix || stopBeds) return;
    stopBeds = inSlices(mix.bedJobs(), () => {
      stopBeds = mix.startBeds();
      scheduleLife();
    });
  }

  function applyWanted(): void {
    if (!running()) return;
    if (wantsAmbience) beginAmbience();
    if (wantedMusic) beginMusic(wantedMusic);
  }

  // iOS interrumpe el contexto al cambiar de aplicación o recibir una llamada.
  const onVisible = () => {
    if (!document.hidden && ctx && !suspended && !running()) void ctx.resume().catch(() => undefined);
  };

  return {
    async unlock() {
      if (disposed || typeof AudioContext === 'undefined') return false;
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        mixer = new Mixer(ctx);
        mixer.setVolumes(volumes, muted, 0);
        ctx.onstatechange = applyWanted;
        stopWarmup = inSlices(mixer.sfxJobs());
        document.addEventListener('visibilitychange', onVisible);
        // Un búfer mudo iniciado dentro del gesto termina de desbloquear Safari en iOS.
        const silent = new AudioBufferSourceNode(ctx, { buffer: ctx.createBuffer(1, 1, 22050) });
        silent.connect(ctx.destination);
        silent.start();
      }
      if (!running() && !suspended) {
        // Sin gesto válido, resume() puede quedar pendiente para siempre: no se espera más de 400 ms.
        await Promise.race([
          ctx.resume().catch(() => undefined),
          new Promise((done) => setTimeout(done, 400)),
        ]);
      }
      applyWanted();
      return running();
    },
    get unlocked() {
      return running();
    },
    play(sfx, opts) {
      if (mixer && running() && !muted) mixer.playSfx(sfx, opts);
    },
    startAmbience() {
      wantsAmbience = true;
      applyWanted();
    },
    stopAmbience() {
      wantsAmbience = false;
      clearTimeout(lifeTimer);
      stopBeds?.();
      stopBeds = null;
    },
    startMusic(theme) {
      wantedMusic = theme;
      applyWanted();
    },
    stopMusic() {
      wantedMusic = null;
      music?.stop(FADE);
      music = null;
    },
    setVolumes(v) {
      volumes = { ...volumes, ...v };
      mixer?.setVolumes(volumes, muted);
    },
    getVolumes: () => ({ ...volumes }),
    setMuted(m) {
      muted = m;
      mixer?.setVolumes(volumes, muted);
    },
    async suspend() {
      suspended = true;
      await ctx?.suspend();
    },
    async resume() {
      suspended = false;
      await ctx?.resume();
    },
    dispose() {
      disposed = true;
      clearTimeout(lifeTimer);
      stopWarmup?.();
      music?.stop(0.05);
      stopBeds?.(0.05);
      music = null;
      stopBeds = null;
      mixer?.dispose();
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
      void ctx?.close().catch(() => undefined);
      ctx = null;
      mixer = null;
    },
  };
}
