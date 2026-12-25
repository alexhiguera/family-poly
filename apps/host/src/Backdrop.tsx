import { MAPS } from '@fp/game-engine';
import { Board2D } from '@fp/renderer-2d';
import type { CameraInsets } from '@fp/renderer-3d';
import { Logo, useNet, useStage } from '@fp/ui';
import { Component, lazy, type ReactNode, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { notify } from './nav.ts';
import { change, isFestive, lowerQuality, useSettings } from './settings.ts';

const Board3D = lazy(() => import('@fp/renderer-3d').then((m) => ({ default: m.Board3D })));

/** Casilla abierta con un clic sobre el tablero. */
export const useInspect = create<{ tile: number | null }>(() => ({ tile: null }));
const inspect = (tile: number) => useInspect.setState({ tile });

const GAME: CameraInsets = { left: 0.205, right: 0.235, top: 0.02, bottom: 0.02 };
/** Con el resultado a la derecha, el trofeo ocupa el hueco de la izquierda. */
const OVER: CameraInsets = { left: 0, right: 0.48, top: 0, bottom: 0 };
const MENU: CameraInsets = { left: 0.24, right: 0, top: 0, bottom: 0 };

const webgl = (() => {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
})();

/** Si el 3D falla, la partida sigue en 2D. */
class Guard extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override componentDidCatch(error: unknown) {
    console.error('El tablero 3D ha fallado:', error);
    this.props.onFail();
  }
  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function Backdrop({ playing }: { playing: boolean }) {
  const { view, quality, time, camera, calm, christmas } = useSettings();
  const festive = isFestive(christmas);
  const [broken, setBroken] = useState(!webgl);
  const map = useNet((s) => s.room?.config.map ?? 'bilbao');
  const [ready, setReady] = useState(false);
  const slow = useRef(0);
  const over = useStage((s) => playing && Boolean(s.game?.result) && !s.busy);
  const show3d = !broken && (!playing || view === '3d');

  useEffect(() => {
    if (!broken) return;
    change({ view: '2d' });
    if (playing) notify('Este equipo no puede mostrar el tablero 3D: seguimos en 2D.');
  }, [broken, playing]);
  useEffect(() => {
    if (!show3d) setReady(false);
  }, [show3d]);

  const onReady = useCallback(() => setReady(true), []);
  const onSlow = useCallback(() => {
    slow.current++;
    if (slow.current % 3 === 0 && lowerQuality())
      notify('He bajado un punto la calidad gráfica para que vaya fluido. Puedes cambiarla en Ajustes.');
  }, []);

  return (
    <div className="backdrop">
      {show3d ? (
        <Guard onFail={() => setBroken(true)}>
          <Suspense fallback={null}>
            <Board3D
              map={map}
              quality={quality}
              time={playing ? time : 'atardecer'}
              camera={calm && camera === 'auto' ? 'fija' : camera}
              menu={!playing}
              insets={over ? OVER : playing ? GAME : MENU}
              still={calm}
              festive={festive}
              onTile={inspect}
              onReady={onReady}
              onSlow={onSlow}
            />
          </Suspense>
        </Guard>
      ) : (
        playing && (
          <div className="host-2d">
            <Board2D map={map} onTile={inspect} reduced={calm} festive={festive} />
          </div>
        )
      )}
      {show3d && <Loading done={ready} city={MAPS[map].name} />}
    </div>
  );
}

function Loading({ done, city }: { done: boolean; city: string }) {
  const hasGame = useStage((s) => s.game !== null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (!done) return setGone(false);
    const timer = setTimeout(() => setGone(true), 700);
    return () => clearTimeout(timer);
  }, [done]);
  if (gone) return null;
  return (
    <div className={`loading ${done ? 'done' : ''}`} role="status">
      <Logo />
      <i />
      <p>{hasGame ? 'Montando el tablero…' : `Levantando ${city}…`}</p>
    </div>
  );
}
