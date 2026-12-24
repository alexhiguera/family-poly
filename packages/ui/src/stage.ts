import type { GameEvent, PublicState } from '@fp/game-engine';
import { eventDuration } from '@fp/shared';
import { create } from 'zustand';
import { applyVisual } from './visual.ts';

export interface PlayingEvent {
  event: GameEvent;
  /** performance.now() al empezar. */
  start: number;
  duration: number;
}
export interface StageState {
  /** Partida tal y como debe verse ahora mismo, al ritmo de las animaciones. */
  game: PublicState | null;
  current: PlayingEvent | null;
  /** Quedan animaciones por reproducir. */
  busy: boolean;
  speed: number;
}

export const useStage = create<StageState>(() => ({ game: null, current: null, busy: false, speed: 1 }));

type Item = { event: GameEvent } | { snap: PublicState };
type Listener = (event: GameEvent, durationMs: number, game: PublicState) => void;

/** Si se acumula más animación que esto (pestaña dormida, red lenta), se salta al presente. */
const MAX_BACKLOG_MS = 25_000;

/**
 * Director de escena: reproduce en orden los eventos del servidor. Nunca bloquea la partida;
 * solo decide cuándo se enseña cada cosa.
 */
class Stage {
  private queue: Item[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private readonly listeners = new Set<Listener>();

  /** Se avisa al empezar cada evento, también si no tiene duración. */
  onEvent(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  push(game: PublicState, events: readonly GameEvent[], speed: number) {
    if (useStage.getState().speed !== speed) useStage.setState({ speed });
    const first = useStage.getState().game === null;
    if (first && events.length > 0 && events[0]!.type === 'gameStarted') {
      // El reparto inicial se ve desde el principio: todos en la Salida y sin dinero.
      useStage.setState({
        game: {
          ...game,
          result: null,
          players: game.players.map((p) => ({ ...p, cash: 0, position: 0 })),
          deeds: Object.fromEntries(Object.entries(game.deeds).map(([n, d]) => [n, { ...d, owner: null }])),
        },
      });
    } else if (first) {
      this.finish(game);
      return;
    }
    for (const event of events) this.queue.push({ event });
    this.queue.push({ snap: game });
    const backlog = this.queue.reduce((ms, i) => ms + ('event' in i ? eventDuration(i.event) : 0), 0) / speed;
    if (backlog > MAX_BACKLOG_MS || document.hidden) this.finish(game);
    else if (this.timer === null) this.pump();
  }

  private pump() {
    this.timer = null;
    for (;;) {
      const item = this.queue.shift();
      if (!item) {
        if (useStage.getState().busy || useStage.getState().current)
          useStage.setState({ busy: false, current: null });
        return;
      }
      if ('snap' in item) {
        useStage.setState({ game: item.snap, current: null });
        continue;
      }
      const { event } = item;
      const { game, speed } = useStage.getState();
      if (!game) continue;
      const duration = eventDuration(event) / speed;
      const next = applyVisual(game, event);
      // El movimiento se consolida al llegar; lo demás cambia al empezar su animación.
      const late = event.type === 'moved';
      useStage.setState({
        game: late ? game : next,
        current: duration > 0 ? { event, start: performance.now(), duration } : null,
        busy: true,
      });
      for (const fn of this.listeners) {
        try {
          fn(event, duration, next);
        } catch (e) {
          console.error('Error al representar un evento:', e);
        }
      }
      if (duration > 0) {
        this.timer = setTimeout(() => {
          if (late) useStage.setState({ game: next });
          this.pump();
        }, duration);
        return;
      }
    }
  }

  /** Salta al estado final sin animar. */
  private finish(game: PublicState) {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.queue = [];
    useStage.setState({ game, current: null, busy: false });
  }

  reset() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.queue = [];
    useStage.setState({ game: null, current: null, busy: false });
  }
}

export const stage = new Stage();
