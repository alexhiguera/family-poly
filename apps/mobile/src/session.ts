import type { Credentials } from '@fp/shared';
import { ApiError, leaveRoom, load, request, requestNow, save, setRejoin } from '@fp/ui';
import { create } from 'zustand';

/** Asiento guardado en este móvil: permite volver a la partida tras cerrar el navegador. */
export interface SavedSeat extends Credentials {
  code: string;
  name: string;
  savedAt: number;
}

const KEY = 'asientos';
const MAX_SAVED = 8;

export const savedSeats = (): SavedSeat[] => load<SavedSeat[]>(KEY, []).sort((a, b) => b.savedAt - a.savedAt);

interface SessionState {
  seat: SavedSeat | null;
  /** Se está intentando volver a una partida guardada. */
  restoring: boolean;
  notice: string | null;
}
export const useSession = create<SessionState>(() => ({ seat: null, restoring: false, notice: null }));

export const codeFromUrl = (): string => {
  const match = /^\/m\/([a-z]{4})\/?$/i.exec(location.pathname);
  return match?.[1]?.toUpperCase() ?? '';
};

function remember(seat: SavedSeat) {
  save(KEY, [seat, ...savedSeats().filter((s) => s.gameId !== seat.gameId)].slice(0, MAX_SAVED));
}
export function forget(gameId: string) {
  save(
    KEY,
    savedSeats().filter((s) => s.gameId !== gameId),
  );
}

const resume = ({ gameId, playerId, secret }: SavedSeat) => ({ gameId, playerId, secret });

function occupy(seat: SavedSeat) {
  remember(seat);
  history.replaceState(null, '', `/m/${seat.code}`);
  useSession.setState({ seat, restoring: false, notice: null });
  // Tras cada corte de red se vuelve al mismo asiento sin preguntar nada.
  setRejoin(async () => {
    try {
      await requestNow('player:resume', resume(seat));
    } catch (e) {
      lost(seat, e);
    }
  });
}

/** El servidor ya no reconoce el asiento: se vuelve a la entrada con una explicación. */
function lost(seat: SavedSeat, e: unknown) {
  if (!(e instanceof ApiError) || (e.code !== 'not-found' && e.code !== 'forbidden')) throw e;
  forget(seat.gameId);
  exit(
    e.code === 'not-found' ? 'Esa partida ya no existe.' : 'Este móvil ya no puede entrar en ese asiento.',
  );
}

/** Antes de conectar: si hay un asiento guardado para esta dirección, se recupera directamente. */
export function prepareRestore() {
  const code = codeFromUrl();
  const seat = savedSeats().find((s) => s.code === code);
  if (!seat) return;
  useSession.setState({ restoring: true });
  setRejoin(async () => {
    try {
      await requestNow('player:resume', resume(seat));
      occupy(seat);
    } catch (e) {
      lost(seat, e);
    }
  });
}

export async function returnTo(seat: SavedSeat) {
  try {
    await request('player:resume', resume(seat));
    occupy(seat);
  } catch (e) {
    lost(seat, e);
  }
}

export async function join(code: string, name: string) {
  const credentials = await request('player:join', { code, name });
  occupy({ ...credentials, code, name, savedAt: Date.now() });
}

export async function claim(code: string, playerId: string, pin: string, name: string) {
  const credentials = await request('player:claim', { code, playerId, pin });
  occupy({ ...credentials, code, name, savedAt: Date.now() });
}

export function exit(notice: string | null = null) {
  leaveRoom();
  history.replaceState(null, '', '/m');
  useSession.setState({ seat: null, restoring: false, notice });
}
