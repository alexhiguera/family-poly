import { randomUUID } from 'node:crypto';
import type { PlayerAction } from '@fp/game-engine';
import type { Credentials, Op, Reply, RequestData, Responses, RoomView, SyncMessage } from '@fp/shared';
import { io, type Socket } from 'socket.io-client';

/** Cliente de pruebas: un navegador simulado. */
export class TestClient {
  readonly socket: Socket;
  last: SyncMessage | null = null;
  messages: SyncMessage[] = [];
  me: Credentials | null = null;

  constructor(port: number, headers: Record<string, string> = {}) {
    this.socket = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      extraHeaders: headers,
    });
    this.socket.on('sync', (m: SyncMessage) => {
      this.last = m;
      this.messages.push(m);
    });
  }
  get room(): RoomView {
    if (!this.last) throw new Error('Sin sincronizar');
    return this.last.room;
  }
  get game() {
    const { game } = this.room;
    if (!game) throw new Error('Sin partida');
    return game;
  }
  raw(op: string, data?: unknown): Promise<Reply> {
    return this.socket.timeout(4000).emitWithAck('request', op, data);
  }
  async ask<K extends Op>(op: K, data: RequestData<K>): Promise<Responses[K]> {
    const reply = await this.raw(op, data);
    if (!reply.ok) throw new Error(`${reply.code}: ${reply.message}`);
    return reply.data as Responses[K];
  }
  act(action: PlayerAction, phaseSeq = this.game.phaseSeq, actionId: string = randomUUID()) {
    return this.ask('game:action', { action, phaseSeq, actionId });
  }
  close() {
    this.socket.disconnect();
  }
}

export async function until(check: () => boolean, ms = 4000): Promise<void> {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('Tiempo de espera agotado');
    await new Promise((r) => setTimeout(r, 5));
  }
}
