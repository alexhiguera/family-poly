import type { GameConfig } from '@fp/game-engine';
import type { GameSummary } from '@fp/shared';
import { newCode, parseExport, parseRoom, RequestError, Room, type RoomHooks } from './room.ts';
import type { Store } from './store.ts';

/** Salas abiertas en memoria y partidas guardadas en disco. */
export class Rooms {
  private readonly open = new Map<string, Room>();

  constructor(
    private readonly store: Store,
    private readonly hooks: RoomHooks,
  ) {}

  private freeCode(): string {
    for (;;) {
      const code = newCode();
      if (!this.store.idByCode(code)) return code;
    }
  }

  create(config: GameConfig): Room {
    const room = Room.create(config, this.freeCode(), this.store, this.hooks);
    this.open.set(room.data.id, room);
    return room;
  }

  /** Abre una partida; si los datos principales están dañados usa la copia válida más reciente. */
  get(id: string): Room {
    const loaded = this.open.get(id);
    if (loaded) return loaded;
    const candidates = this.store.candidates(id);
    for (const [index, json] of candidates.entries()) {
      try {
        const data = parseRoom(json);
        if (index > 0) {
          console.warn(`[partidas] ${id}: datos dañados, recuperada la copia ${index}.`);
          this.store.forgetActionsAfter(id, data.game?.version ?? 0);
        }
        // Tras un cierre inesperado nadie ha pausado: se espera a que la familia vuelva a la mesa.
        if (data.status === 'playing') data.paused = true;
        const room = new Room(data, this.store, this.hooks);
        this.open.set(id, room);
        return room;
      } catch (e) {
        console.error(`[partidas] ${id}: copia ${index} no válida:`, (e as Error).message.slice(0, 300));
      }
    }
    throw new RequestError(
      'not-found',
      candidates.length > 0 ? 'La partida está dañada y no se puede abrir.' : 'No existe esa partida.',
    );
  }

  byCode(code: string): Room {
    const id = this.store.idByCode(code);
    if (!id) throw new RequestError('not-found', 'No hay ninguna partida con ese código.');
    return this.get(id);
  }

  import(json: string): Room {
    let data: ReturnType<typeof parseExport>;
    try {
      data = parseExport(json);
    } catch {
      throw new RequestError('invalid', 'El archivo no es una partida válida de Family Poly.');
    }
    data.code = this.freeCode();
    const room = new Room(data, this.store, this.hooks);
    room.flush();
    this.open.set(data.id, room);
    return room;
  }

  list(): GameSummary[] {
    return this.store.summaries().map((s) => JSON.parse(s) as GameSummary);
  }

  delete(id: string) {
    this.open.delete(id);
    this.store.remove(id);
  }

  tick() {
    for (const room of this.open.values()) {
      try {
        room.tick();
      } catch (e) {
        console.error(`[partidas] ${room.data.id}: error en el reloj:`, e);
      }
    }
  }

  flush() {
    for (const room of this.open.values()) if (room.status === 'playing') room.flush();
  }
}
