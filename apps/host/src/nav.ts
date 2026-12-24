import type { ServerInfo } from '@fp/shared';
import { ApiError, connect, leaveRoom, load, request, requestNow, save, setRejoin, stage } from '@fp/ui';
import { create } from 'zustand';

export type Screen = 'menu' | 'nueva' | 'guardadas' | 'ayuda' | 'ajustes' | 'creditos' | 'adios' | 'sala';

interface Nav {
  screen: Screen;
  info: ServerInfo | null;
  /** Pantalla de solo lectura: otro televisor que mira una partida. */
  spectator: string | null;
  notice: { id: number; text: string } | null;
}
const watched = /^\/pantalla\/([A-Za-z]{4})$/.exec(location.pathname)?.[1]?.toUpperCase() ?? null;

export const useNav = create<Nav>(() => ({
  screen: watched ? 'sala' : 'menu',
  info: null,
  spectator: watched,
  notice: null,
}));
export const go = (screen: Screen): void => useNav.setState({ screen });

let noticeId = 0;
export function notify(text: string): void {
  const id = ++noticeId;
  useNav.setState({ notice: { id, text } });
  setTimeout(() => useNav.getState().notice?.id === id && useNav.setState({ notice: null }), 5200);
}

/** Ejecuta una petición y enseña el error si falla. */
export async function attempt<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    notify(e instanceof ApiError ? e.message : 'Algo no ha ido bien. Inténtalo otra vez.');
    return null;
  }
}

function hold(gameId: string) {
  save('sala', gameId);
  setRejoin(() => requestNow('host:open', { gameId }));
  go('sala');
}

export async function enterRoom(open: () => Promise<{ gameId: string }>): Promise<void> {
  stage.reset();
  const result = await attempt(open);
  if (result) hold(result.gameId);
}

/** Vuelve al menú. El servidor pausa la partida y ya está todo guardado. */
export async function closeRoom(): Promise<void> {
  await attempt(() => request('host:close', {}));
  save('sala', null);
  leaveRoom();
  go('menu');
}

export async function start(): Promise<void> {
  const key = new URLSearchParams(location.hash.slice(1)).get('clave') ?? undefined;
  if (watched) setRejoin(() => requestNow('screen:watch', { code: watched }));
  connect(key);
  try {
    const info = (await (await fetch('/api/info')).json()) as ServerInfo;
    useNav.setState({ info: { ...info, isHost: info.isHost || Boolean(key) } });
  } catch {
    notify('No se encuentra el servidor del juego.');
  }
  if (watched) return;
  // Tras recargar la página se vuelve a la partida que estaba abierta.
  const gameId = load<string | null>('sala', null);
  if (!gameId) return;
  try {
    await request('host:open', { gameId });
    hold(gameId);
  } catch {
    save('sala', null);
  }
}

/** Dirección que abren los móviles. */
export function joinUrl(info: ServerInfo, address: string, code: string): string {
  const port = import.meta.env.DEV ? location.port : String(info.port);
  return `http://${address}:${port}/m/${code}`;
}
