import { createAudio, type SfxId } from '@fp/audio';
import type { PlayerAction } from '@fp/game-engine';
import { ApiError, act, load, save, stage } from '@fp/ui';
import { create } from 'zustand';
import { useSession } from './session.ts';

// ─── Sonido y vibración ────────────────────────────────────────────────────

interface Settings {
  sound: boolean;
  vibration: boolean;
}
export const useSettings = create<Settings>(() =>
  load<Settings>('mando-ajustes', { sound: true, vibration: true }),
);
export function changeSettings(change: Partial<Settings>) {
  useSettings.setState(change);
  const { sound, vibration } = useSettings.getState();
  save('mando-ajustes', { sound, vibration });
  audio.setMuted(!sound);
}

/** La tele lleva la banda sonora; el móvil solo acompaña lo que afecta a su dueño. */
const audio = createAudio({ general: 0.55, musica: 0, ambiente: 0, efectos: 0.8 });
audio.setMuted(!useSettings.getState().sound);

const sound = (id: SfxId, volume = 0.7) => audio.play(id, { volume });
export function buzz(pattern: number | number[]) {
  if (useSettings.getState().vibration) navigator.vibrate?.(pattern);
}

/** Tirada propia sin dados 3D. */
export function diceShake() {
  sound('dadosAgitar', 0.6);
  buzz([20, 60, 20, 60, 20, 80, 40]);
}
let lastHit = 0;
/** Golpe de un dado: suena y vibra según su fuerza, sin repetirse demasiado. */
export function diceHit(power: number) {
  const now = performance.now();
  if (now - lastHit < 45) return;
  lastHit = now;
  const strength = Math.min(1, power / 9);
  sound('dadoRebote', 0.15 + strength * 0.6);
  buzz(Math.round(6 + strength * 16));
}

export function startFeedback() {
  const unlock = () => void audio.unlock();
  for (const type of ['pointerup', 'touchend', 'keydown']) addEventListener(type, unlock, { passive: true });
  addEventListener('click', (e) => {
    if ((e.target as Element).closest?.('button:not(:disabled)')) sound('clic', 0.35);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) void audio.suspend();
    else void audio.resume();
  });

  stage.onEvent((e) => {
    const me = useSession.getState().seat?.playerId;
    switch (e.type) {
      case 'turnStarted':
        if (e.player !== me) return;
        sound('turno');
        buzz([60, 60, 120]);
        return;
      case 'money':
        if (e.reason === 'inicio') return;
        if (e.to === me) sound('cobro', 0.6);
        else if (e.from === me) {
          sound('pago', 0.6);
          buzz(40);
        }
        return;
      case 'cardDrawn':
        if (e.player === me) sound('carta', 0.6);
        return;
      case 'bought':
        if (e.player === me) sound('compra', 0.6);
        return;
      case 'jailed':
        if (e.player === me) {
          sound('calabozo', 0.6);
          buzz([120, 60, 120]);
        }
        return;
      case 'auctionStarted':
        sound('subastaInicio', 0.5);
        buzz([40, 50, 40]);
        return;
      case 'bid':
        sound('subastaPuja', e.player === me ? 0.4 : 0.6);
        return;
      case 'tradeProposed':
        if (e.trade.to === me) {
          sound('notificacion');
          buzz([50, 50, 50]);
        }
        return;
      case 'tradeClosed':
        if (e.how === 'aceptado' && (e.from === me || e.to === me)) sound('trato', 0.6);
        return;
      case 'debt':
        if (e.player === me) {
          sound('error', 0.5);
          buzz([150, 70, 150]);
        }
        return;
      case 'gameOver':
        if (e.winner === me) {
          sound('victoria', 0.7);
          buzz([80, 60, 80, 60, 300]);
        }
        return;
    }
  });
}

// ─── Avisos breves ─────────────────────────────────────────────────────────

export interface Toast {
  id: number;
  text: string;
  tone: 'error' | 'ok';
}
export const useToasts = create<{ list: Toast[] }>(() => ({ list: [] }));
let nextToast = 1;
export function toast(text: string, tone: Toast['tone'] = 'error') {
  const id = nextToast++;
  useToasts.setState({ list: [{ id, text, tone }] });
  setTimeout(
    () => useToasts.setState((s) => ({ list: s.list.filter((t) => t.id !== id) })),
    tone === 'ok' ? 1800 : 3600,
  );
  if (tone === 'error') {
    sound('error', 0.4);
    buzz(60);
  }
}

// ─── Envío de acciones ─────────────────────────────────────────────────────

export const usePending = create<{ pending: boolean }>(() => ({ pending: false }));

/** Ejecuta una petición cada vez: mientras hay una en curso, los botones no hacen nada. */
export async function attempt(fn: () => Promise<unknown>, done?: string): Promise<boolean> {
  if (usePending.getState().pending) return false;
  usePending.setState({ pending: true });
  try {
    await fn();
    if (done) toast(done, 'ok');
    return true;
  } catch (e) {
    toast(e instanceof ApiError ? e.message : 'Algo no ha ido bien. Inténtalo otra vez.');
    return false;
  } finally {
    usePending.setState({ pending: false });
  }
}
export const play = (action: PlayerAction, done?: string) => attempt(() => act(action), done);
