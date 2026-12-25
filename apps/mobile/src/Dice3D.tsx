import type { Dice } from '@fp/game-engine';
import type { DiceTray } from '@fp/renderer-3d/DiceTray.ts';
import { DicePair, useStage } from '@fp/ui';
import { useEffect, useRef, useState } from 'react';
import { diceHit, diceShake, play } from './feedback.ts';
import { useSession } from './session.ts';

let supported: boolean | null = null;
function has3d(): boolean {
  supported ??= Boolean(document.createElement('canvas').getContext('webgl2'));
  return supported;
}

/**
 * Dados en 3D. Si `canThrow`, se arrastran con el dedo y al soltarlos se tiran; el resultado siempre lo
 * decide el servidor. Sin WebGL quedan los dados dibujados con CSS y el botón de lanzar.
 */
export function DiceBoard({ dice, canThrow }: { dice: Dice | null; canThrow: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tray = useRef<DiceTray | null>(null);
  /** La tirada en curso es de este jugador: solo entonces suena y vibra. */
  const mine = useRef(false);
  const me = useSession((s) => s.seat?.playerId);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(!has3d());
  const current = useStage((s) => (s.current?.event.type === 'diceRolled' ? s.current : null));
  const rolling = current?.event.type === 'diceRolled' ? current.event : null;

  useEffect(() => {
    if (flat) return;
    let live = true;
    import('@fp/renderer-3d/DiceTray.ts')
      .then((m) => {
        if (!live || !canvas.current) return;
        tray.current = new m.DiceTray(canvas.current, {
          onThrow: () => void play({ type: 'roll' }).then((ok) => ok || tray.current?.cancel()),
          onHit: (power) => {
            if (mine.current) diceHit(power);
          },
        });
        setReady(true);
      })
      .catch((e) => {
        console.warn('Dados 3D no disponibles:', e);
        if (live) setFlat(true);
      });
    return () => {
      live = false;
      tray.current?.dispose();
      tray.current = null;
    };
  }, [flat]);

  useEffect(() => {
    if (canThrow) mine.current = true;
    if (tray.current) tray.current.grabbable = canThrow;
  }, [canThrow, ready]);
  useEffect(() => {
    if (rolling) mine.current = rolling.player === me;
    if (flat && rolling?.player === me) diceShake();
    if (!tray.current) return;
    if (current && rolling)
      tray.current.roll(rolling.dice, Math.max(300, current.start + current.duration - performance.now()));
    else if (dice) tray.current.show(dice);
  }, [rolling?.n, dice?.[0], dice?.[1], ready]);

  if (flat)
    return (
      <div className="tray flat">
        {dice && <DicePair dice={dice} rollMs={current?.duration} rollKey={rolling?.n ?? 0} />}
      </div>
    );
  return (
    <div className={`tray ${canThrow ? 'can' : ''}`}>
      <canvas ref={canvas} role="img" aria-label={dice ? `Dados: ${dice[0]} y ${dice[1]}` : 'Dados'} />
      {canThrow && ready && <p aria-hidden>Arrastra los dados y suéltalos</p>}
    </div>
  );
}
