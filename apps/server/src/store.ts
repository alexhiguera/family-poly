import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { RoomStatus } from '@fp/shared';

export interface StoredRoom {
  id: string;
  code: string;
  status: RoomStatus;
  createdAt: number;
  updatedAt: number;
  /** JSON completo de la sala. */
  data: string;
  /** JSON con el resumen para la lista de partidas. */
  summary: string;
}
export interface ActionRecord {
  version: number;
  actor: string;
  action: string;
}

const SNAPSHOTS_PER_GAME = 6;
const FILE_BACKUPS = 5;

/** Persistencia local en SQLite. Cada escritura es una transacción y se confirma en disco antes de avisar a nadie. */
export class Store {
  private readonly db: DatabaseSync;

  constructor(private readonly dir: string | null) {
    if (dir) mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(dir ? join(dir, 'family-poly.sqlite') : ':memory:');
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 3000;
      CREATE TABLE IF NOT EXISTS games (
        id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, status TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, data TEXT NOT NULL, summary TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS actions (
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE, version INTEGER NOT NULL,
        at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, PRIMARY KEY (game_id, version)
      ) STRICT, WITHOUT ROWID;
      CREATE TABLE IF NOT EXISTS snapshots (
        game_id TEXT NOT NULL REFERENCES games(id) ON DELETE CASCADE, at INTEGER NOT NULL,
        data TEXT NOT NULL, PRIMARY KEY (game_id, at)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
    `);
  }

  private transaction(fn: () => void) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  save(room: StoredRoom, action?: ActionRecord, snapshot = false) {
    this.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO games (id, code, status, created_at, updated_at, data, summary) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET code = excluded.code, status = excluded.status,
             updated_at = excluded.updated_at, data = excluded.data, summary = excluded.summary`,
        )
        .run(room.id, room.code, room.status, room.createdAt, room.updatedAt, room.data, room.summary);
      if (action) {
        this.db
          .prepare('INSERT INTO actions (game_id, version, at, actor, action) VALUES (?, ?, ?, ?, ?)')
          .run(room.id, action.version, room.updatedAt, action.actor, action.action);
      }
      if (snapshot) {
        this.db
          .prepare('INSERT OR REPLACE INTO snapshots (game_id, at, data) VALUES (?, ?, ?)')
          .run(room.id, room.updatedAt, room.data);
        this.db
          .prepare(
            `DELETE FROM snapshots WHERE game_id = ? AND at NOT IN
               (SELECT at FROM snapshots WHERE game_id = ? ORDER BY at DESC LIMIT ?)`,
          )
          .run(room.id, room.id, SNAPSHOTS_PER_GAME);
      }
    });
  }

  /** Datos de la partida, de más reciente a más antiguo: el estado actual y después sus copias. */
  candidates(id: string): string[] {
    const row = this.db.prepare('SELECT data FROM games WHERE id = ?').get(id) as
      | { data: string }
      | undefined;
    if (!row) return [];
    const copies = this.db
      .prepare('SELECT data FROM snapshots WHERE game_id = ? ORDER BY at DESC')
      .all(id) as unknown as { data: string }[];
    return [row.data, ...copies.map((c) => c.data)];
  }

  summaries(): string[] {
    const rows = this.db.prepare('SELECT summary FROM games ORDER BY updated_at DESC').all();
    return (rows as unknown as { summary: string }[]).map((r) => r.summary);
  }

  idByCode(code: string): string | null {
    const row = this.db.prepare('SELECT id FROM games WHERE code = ?').get(code) as
      | { id: string }
      | undefined;
    return row?.id ?? null;
  }

  /** Al volver a una copia anterior se descartan las acciones posteriores. */
  forgetActionsAfter(id: string, version: number) {
    this.db.prepare('DELETE FROM actions WHERE game_id = ? AND version > ?').run(id, version);
  }

  actionCount(id: string): number {
    const row = this.db.prepare('SELECT COUNT(*) AS n FROM actions WHERE game_id = ?').get(id);
    return Number((row as { n: number }).n);
  }

  remove(id: string) {
    this.db.prepare('DELETE FROM games WHERE id = ?').run(id);
  }

  meta(key: string, create: () => string): string {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      | { value: string }
      | undefined;
    if (row) return row.value;
    const value = create();
    this.db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run(key, value);
    return value;
  }

  /** Copia completa del archivo, una por día; conserva las últimas. */
  backup(now = new Date()) {
    if (!this.dir) return;
    const folder = join(this.dir, 'copias');
    mkdirSync(folder, { recursive: true });
    const name = `family-poly-${now.toISOString().slice(0, 10)}.sqlite`;
    const existing = readdirSync(folder)
      .filter((f) => /^family-poly-\d{4}-\d{2}-\d{2}\.sqlite$/.test(f))
      .sort();
    if (existing.includes(name)) return;
    this.db.prepare('VACUUM INTO ?').run(join(folder, name));
    for (const old of [...existing, name].slice(0, -FILE_BACKUPS)) rmSync(join(folder, old));
  }

  close() {
    this.db.close();
  }
}
