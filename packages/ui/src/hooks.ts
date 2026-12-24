import { useEffect, useRef, useState } from 'react';
import { useNet } from './net.ts';

/** Número que se desliza hasta su nuevo valor. */
export function useCountUp(value: number, ms = 650): number {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const origin = from.current;
    if (origin === value) return;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const next = Math.round(origin + (value - origin) * (1 - (1 - t) ** 3));
      from.current = next;
      setShown(next);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    // Con la pestaña oculta no hay fotogramas: el valor final queda garantizado.
    const settle = setTimeout(() => {
      from.current = value;
      setShown(value);
    }, ms + 80);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(settle);
    };
  }, [value, ms]);
  return shown;
}

/** Segundos restantes de la decisión en curso, o null. */
export function useCountdown(): { seconds: number; ms: number } | null {
  const deadlineAt = useNet((s) => s.deadlineAt);
  const [, tick] = useState(0);
  useEffect(() => {
    if (deadlineAt === null) return;
    const id = setInterval(() => tick((n) => n + 1), 200);
    return () => clearInterval(id);
  }, [deadlineAt]);
  if (deadlineAt === null) return null;
  const ms = Math.max(0, deadlineAt - performance.now());
  return { ms, seconds: Math.ceil(ms / 1000) };
}

/** Tiempo de juego transcurrido, estimado entre sincronizaciones. */
export function useElapsed(): number {
  const base = useNet((s) => s.elapsedBase);
  const running = useNet((s) => s.room?.status === 'playing' && !s.room.paused);
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [running]);
  return running ? base.ms + performance.now() - base.at : base.ms;
}

/** Mantiene la pantalla encendida mientras se juega, si el navegador lo permite. */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.hidden) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (cancelled) await next.release();
        else lock = next;
      } catch {
        // Sin permiso o sin contexto seguro: no es imprescindible.
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [active]);
}
