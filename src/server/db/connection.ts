import fs from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { config, paths } from "../config.ts";

for (const dir of [config.dataDir, paths.uploads, paths.frames]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new DatabaseSync(paths.db);

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS teams (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  letter     TEXT NOT NULL UNIQUE,
  token      TEXT NOT NULL UNIQUE,
  accepting  INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS uploads (
  id         TEXT PRIMARY KEY,
  team_id    INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  filename   TEXT NOT NULL,
  mime       TEXT NOT NULL,
  size       INTEGER NOT NULL,
  received   INTEGER NOT NULL DEFAULT 0,
  album_key  TEXT NOT NULL,
  part_index INTEGER NOT NULL,
  part_total INTEGER NOT NULL,
  status     TEXT NOT NULL DEFAULT 'uploading',
  album_id   INTEGER,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS prompts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  round      INTEGER NOT NULL,
  text       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS albums (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  team_id        INTEGER NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  album_key      TEXT NOT NULL UNIQUE,
  label          TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'processing',
  error          TEXT,
  frame_count    INTEGER NOT NULL DEFAULT 0,
  images_deleted INTEGER NOT NULL DEFAULT 0,
  prompt_id      INTEGER REFERENCES prompts(id) ON DELETE SET NULL,
  created_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS frames (
  album_id INTEGER NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  idx      INTEGER NOT NULL,
  file     TEXT NOT NULL,
  width    INTEGER NOT NULL,
  height   INTEGER NOT NULL,
  PRIMARY KEY (album_id, idx)
);

CREATE TABLE IF NOT EXISTS scores (
  album_id      INTEGER PRIMARY KEY REFERENCES albums(id) ON DELETE CASCADE,
  status        TEXT NOT NULL DEFAULT 'idle',
  transfer      INTEGER,
  drawing       INTEGER,
  fun           INTEGER,
  total         INTEGER,
  difficulty    INTEGER,
  comment       TEXT,
  best_frame    INTEGER,
  best_moment   TEXT,
  first_prompt  TEXT,
  scored_prompt TEXT,
  final_answer  TEXT,
  source        TEXT,
  model         TEXT,
  error         TEXT,
  edited        INTEGER NOT NULL DEFAULT 0,
  input_tokens  INTEGER,
  output_tokens INTEGER,
  updated_at    TEXT
);
`);

const albumColumns = db.prepare("PRAGMA table_info(albums)").all() as { name: string }[];
if (!albumColumns.some((c) => c.name === "prompt_id")) {
  db.exec("ALTER TABLE albums ADD COLUMN prompt_id INTEGER REFERENCES prompts(id) ON DELETE SET NULL");
}

const scoreColumns = db.prepare("PRAGMA table_info(scores)").all() as { name: string }[];
if (!scoreColumns.some((c) => c.name === "difficulty")) {
  db.exec("ALTER TABLE scores ADD COLUMN difficulty INTEGER");
}
if (!scoreColumns.some((c) => c.name === "scored_prompt")) {
  db.exec(`
    ALTER TABLE scores ADD COLUMN scored_prompt TEXT;
    UPDATE scores SET scored_prompt = (
      SELECT prompts.text FROM albums JOIN prompts ON prompts.id = albums.prompt_id WHERE albums.id = scores.album_id
    );
  `);
}

export function queryOne<T>(sql: string, ...params: SQLInputValue[]): T | undefined {
  return db.prepare(sql).get(...params) as T | undefined;
}

export function queryAll<T>(sql: string, ...params: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...params) as T[];
}

export function execute(sql: string, ...params: SQLInputValue[]): number {
  return Number(db.prepare(sql).run(...params).lastInsertRowid);
}

export function transaction(fn: () => void) {
  db.exec("BEGIN");
  try {
    fn();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

export const nowIso = () => new Date().toISOString();

export const toFlag = (b: boolean) => (b ? 1 : 0);
