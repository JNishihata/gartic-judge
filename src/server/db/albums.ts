import { db, execute, nowIso, queryAll, queryOne, toFlag } from "./connection.ts";
import { clampInt } from "./settings.ts";
import { listTeamRecords } from "./teams.ts";
import { MAX_DIFFICULTY, MAX_POINTS, type Album, type Score, type ScoreSource, type ScoreStatus, type Team } from "../../shared/types.ts";

interface AlbumRow {
  id: number;
  team_id: number;
  label: string;
  status: Album["status"];
  error: string | null;
  frame_count: number;
  images_deleted: number;
  prompt_id: number | null;
  prompt_text: string | null;
  created_at: string;
}

interface ScoreRow {
  album_id: number;
  status: ScoreStatus;
  transfer: number | null;
  drawing: number | null;
  fun: number | null;
  total: number | null;
  difficulty: number | null;
  comment: string | null;
  best_frame: number | null;
  best_moment: string | null;
  first_prompt: string | null;
  scored_prompt: string | null;
  final_answer: string | null;
  source: ScoreSource | null;
  model: string | null;
  error: string | null;
  edited: number;
  input_tokens: number | null;
  output_tokens: number | null;
  updated_at: string | null;
}

const EMPTY_SCORE: Score = {
  status: "idle", transfer: null, drawing: null, fun: null, total: null, difficulty: null, comment: null,
  bestFrame: null, bestMoment: null, firstPrompt: null, finalAnswer: null, source: null,
  model: null, error: null, edited: false, inputTokens: null, outputTokens: null, updatedAt: null,
};

function toScore(r: ScoreRow | undefined): Score {
  if (!r) return EMPTY_SCORE;
  return {
    status: r.status,
    transfer: r.transfer,
    drawing: r.drawing,
    fun: r.fun,
    total: r.total,
    difficulty: r.difficulty,
    comment: r.comment,
    bestFrame: r.best_frame,
    bestMoment: r.best_moment,
    firstPrompt: r.first_prompt,
    finalAnswer: r.final_answer,
    source: r.source,
    model: r.model,
    error: r.error,
    edited: r.edited === 1,
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    updatedAt: r.updated_at,
  };
}

const SELECT_ALBUMS = "SELECT albums.*, prompts.text AS prompt_text FROM albums LEFT JOIN prompts ON prompts.id = albums.prompt_id";

function needsRescore(a: AlbumRow, s: ScoreRow | undefined): boolean {
  if (!s || s.status !== "done" || a.images_deleted === 1) return false;
  if (a.prompt_text === null) return s.scored_prompt !== null;
  return a.prompt_text !== (s.scored_prompt ?? s.first_prompt);
}

function toAlbum(a: AlbumRow, s: ScoreRow | undefined): Album {
  return {
    id: a.id,
    teamId: a.team_id,
    label: a.label,
    status: a.status,
    error: a.error,
    frameCount: a.frame_count,
    imagesDeleted: a.images_deleted === 1,
    promptId: a.prompt_id,
    needsRescore: needsRescore(a, s),
    createdAt: a.created_at,
    score: toScore(s),
  };
}

export function listAlbums(teamId?: number): Album[] {
  const albums =
    teamId === undefined
      ? queryAll<AlbumRow>(`${SELECT_ALBUMS} ORDER BY albums.team_id, albums.id`)
      : queryAll<AlbumRow>(`${SELECT_ALBUMS} WHERE albums.team_id = ? ORDER BY albums.id`, teamId);
  const scores = new Map(queryAll<ScoreRow>("SELECT * FROM scores").map((s) => [s.album_id, s]));
  return albums.map((a) => toAlbum(a, scores.get(a.id)));
}

export function getAlbum(id: number): Album | undefined {
  const a = queryOne<AlbumRow>(`${SELECT_ALBUMS} WHERE albums.id = ?`, id);
  if (!a) return undefined;
  return toAlbum(a, queryOne<ScoreRow>("SELECT * FROM scores WHERE album_id = ?", id));
}

export function listTeamsWithAlbums(): Team[] {
  const albums = listAlbums();
  return listTeamRecords().map((t) => ({ ...t, albums: albums.filter((a) => a.teamId === t.id) }));
}

export function createAlbumOnce(teamId: number, albumKey: string, name: string): number | null {
  if (queryOne("SELECT id FROM albums WHERE album_key = ?", albumKey)) return null;

  const count = queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM albums WHERE team_id = ?", teamId)!.c;
  const label = `アルバム${count + 1}` + (name ? `（${name}）` : "");
  const id = execute(
    "INSERT INTO albums (team_id, album_key, label, status, created_at) VALUES (?, ?, ?, 'processing', ?)",
    teamId, albumKey, label, nowIso(),
  );
  execute("INSERT INTO scores (album_id, status) VALUES (?, 'idle')", id);
  execute("UPDATE uploads SET album_id = ? WHERE team_id = ? AND album_key = ?", id, teamId, albumKey);
  return id;
}

export function setAlbumPrompt(id: number, promptId: number | null) {
  execute("UPDATE albums SET prompt_id = ? WHERE id = ?", promptId, id);
}

export function markAlbumReady(id: number, frameCount: number) {
  execute("UPDATE albums SET status = 'ready', frame_count = ?, error = NULL WHERE id = ?", frameCount, id);
}

export function markAlbumFailed(id: number, error: string) {
  execute("UPDATE albums SET status = 'error', frame_count = 0, error = ? WHERE id = ?", error, id);
}

export function deleteAlbumRecord(id: number) {
  execute("DELETE FROM uploads WHERE album_id = ?", id);
  execute("DELETE FROM albums WHERE id = ?", id);
}

export function markAllImagesDeleted() {
  db.exec("DELETE FROM frames; DELETE FROM uploads; UPDATE albums SET images_deleted = 1;");
}

export function deleteAllAlbumRecords() {
  db.exec("DELETE FROM frames; DELETE FROM uploads; DELETE FROM scores; DELETE FROM albums;");
}

export interface FrameRecord {
  idx: number;
  file: string;
  width: number;
  height: number;
}

export function insertFrame(albumId: number, frame: FrameRecord) {
  execute(
    "INSERT OR REPLACE INTO frames (album_id, idx, file, width, height) VALUES (?, ?, ?, ?, ?)",
    albumId, frame.idx, frame.file, frame.width, frame.height,
  );
}

export function listFrames(albumId: number): FrameRecord[] {
  return queryAll<FrameRecord>("SELECT idx, file, width, height FROM frames WHERE album_id = ? ORDER BY idx", albumId);
}

export function getFrame(albumId: number, idx: number): FrameRecord | undefined {
  return queryOne<FrameRecord>("SELECT idx, file, width, height FROM frames WHERE album_id = ? AND idx = ?", albumId, idx);
}

export function setScoreStatus(albumId: number, status: ScoreStatus, error: string | null = null) {
  execute("UPDATE scores SET status = ?, error = ?, updated_at = ? WHERE album_id = ?", status, error, nowIso(), albumId);
}

export function restoreScoreStatus(albumId: number) {
  execute(
    "UPDATE scores SET status = CASE WHEN total IS NULL THEN 'idle' ELSE 'done' END, error = NULL, updated_at = ? WHERE album_id = ?",
    nowIso(),
    albumId,
  );
}

export interface ScoreInput {
  transfer: number;
  drawing: number;
  fun: number;
  difficulty: number | null;
  comment: string;
  bestFrame: number;
  bestMoment: string;
  firstPrompt: string;
  finalAnswer: string;
  scoredPrompt: string | null;
  source: ScoreSource;
  model: string | null;
  edited: boolean;
  inputTokens?: number | null;
  outputTokens?: number | null;
}

export function saveScore(albumId: number, s: ScoreInput) {
  const transfer = clampInt(s.transfer, 0, MAX_POINTS.transfer);
  const drawing = clampInt(s.drawing, 0, MAX_POINTS.drawing);
  const fun = clampInt(s.fun, 0, MAX_POINTS.fun);
  const difficulty = s.difficulty === null ? null : clampInt(s.difficulty, 1, MAX_DIFFICULTY);
  execute(
    `UPDATE scores SET
       status = 'done', transfer = ?, drawing = ?, fun = ?, total = ?, difficulty = ?,
       comment = ?, best_frame = ?, best_moment = ?, first_prompt = ?, final_answer = ?, scored_prompt = ?,
       source = ?, model = ?, error = NULL, edited = ?, input_tokens = ?, output_tokens = ?, updated_at = ?
     WHERE album_id = ?`,
    transfer, drawing, fun, transfer + drawing + fun, difficulty,
    s.comment, s.bestFrame, s.bestMoment, s.firstPrompt, s.finalAnswer, s.scoredPrompt,
    s.source, s.model, toFlag(s.edited), s.inputTokens ?? null, s.outputTokens ?? null, nowIso(),
    albumId,
  );
}

export function listInterruptedScoreIds(): number[] {
  return queryAll<{ album_id: number }>("SELECT album_id FROM scores WHERE status IN ('queued', 'running')").map((r) => r.album_id);
}
