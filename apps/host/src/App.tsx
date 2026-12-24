import { useNet, useStage, useWakeLock } from '@fp/ui';
import { useEffect } from 'react';
import { Backdrop } from './Backdrop.tsx';
import { Game } from './Game.tsx';
import { Lobby } from './Lobby.tsx';
import { Menu } from './Menu.tsx';
import { closeRoom, notify, useNav } from './nav.ts';
import { change, useSettings } from './settings.ts';
import { scene } from './sound.ts';

export function App() {
  const screen = useNav((s) => s.screen);
  const spectator = useNav((s) => s.spectator);
  const room = useNet((s) => s.room);
  const removed = useNet((s) => s.removed);
  const over = useStage((s) => Boolean(s.game?.result) && !s.busy);
  const playing = screen === 'sala' && room !== null && room.status !== 'lobby';
  useWakeLock(playing);

  useEffect(() => scene(over && playing ? 'victoria' : playing ? 'partida' : 'menu'), [playing, over]);
  useEffect(() => {
    if (!removed || spectator) return;
    notify('Esa partida ya no existe.');
    void closeRoom();
  }, [removed, spectator]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return;
      const { view, muted } = useSettings.getState();
      if (e.key === 'f') toggleFullscreen();
      if (e.key === 'm') change({ muted: !muted });
      if (e.key === 'v') change({ view: view === '3d' ? '2d' : '3d' });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <Backdrop playing={playing} />
      {screen !== 'sala' && <Menu />}
      {screen === 'sala' && room?.status === 'lobby' && <Lobby room={room} />}
      {playing && <Game room={room} />}
      {screen === 'sala' && !room && spectator && <p className="waiting">Buscando la partida {spectator}…</p>}
      <Connection />
      <Notice />
    </>
  );
}

export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
}

function Connection() {
  const lost = useNet((s) => s.seen && !s.connected);
  if (!lost) return null;
  return (
    <p className="connection" role="status">
      Reconectando con el servidor del juego…
    </p>
  );
}

function Notice() {
  const notice = useNav((s) => s.notice);
  if (!notice) return null;
  return (
    <p key={notice.id} className="notice" role="alert">
      {notice.text}
    </p>
  );
}
