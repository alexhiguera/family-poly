import { type Player, type PublicState, playerOf } from '@fp/game-engine';
import { useNet, useStage } from '@fp/ui';
import { usePending } from './feedback.ts';
import { useSession } from './session.ts';

export interface MyGame {
  game: PublicState;
  me: Player;
  /** Las animaciones han terminado y la partida mostrada es la real. */
  settled: boolean;
  /** Se puede pulsar: nada en curso, sin pausa y con conexión. */
  free: boolean;
}

/** Partida mostrada y jugador de este móvil. Solo se monta con la partida empezada. */
export function useMyGame(): MyGame {
  const game = useStage((s) => s.game)!;
  const busy = useStage((s) => s.busy);
  const version = useNet((s) => s.room?.game?.version);
  const online = useNet((s) => s.connected && !s.room?.paused);
  const pending = usePending((s) => s.pending);
  const id = useSession((s) => s.seat!.playerId);
  const settled = !busy && version === game.version;
  return { game, me: playerOf(game, id), settled, free: settled && online && !pending };
}
