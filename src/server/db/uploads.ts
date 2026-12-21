import { execute, nowIso, queryAll, queryOne } from "./connection.ts";

export interface UploadRecord {
  id: string;
  teamId: number;
  filename: string;
  mime: string;
  size: number;
  received: number;
  albumKey: string;
  partIndex: number;
  partTotal: number;
  done: boolean;
  albumId: number | null;
}

interface UploadRow {
  id: string;
  team_id: number;
  filename: string;
  mime: string;
  size: number;
  received: number;
  album_key: string;
  part_index: number;
  part_total: number;
  status: "uploading" | "done";
  album_id: number | null;
}

const toRecord = (r: UploadRow): UploadRecord => ({
  id: r.id,
  teamId: r.team_id,
  filename: r.filename,
  mime: r.mime,
  size: r.size,
  received: r.received,
  albumKey: r.album_key,
  partIndex: r.part_index,
  partTotal: r.part_total,
  done: r.status === "done",
  albumId: r.album_id,
});

export type NewUpload = Pick<UploadRecord, "id" | "teamId" | "filename" | "mime" | "size" | "albumKey" | "partIndex" | "partTotal">;

export function createUpload(u: NewUpload) {
  execute(
    `INSERT INTO uploads (id, team_id, filename, mime, size, received, album_key, part_index, part_total, status, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, 'uploading', ?)`,
    u.id, u.teamId, u.filename, u.mime, u.size, u.albumKey, u.partIndex, u.partTotal, nowIso(),
  );
}

export function getUpload(id: string): UploadRecord | undefined {
  const row = queryOne<UploadRow>("SELECT * FROM uploads WHERE id = ?", id);
  return row && toRecord(row);
}

export function findUpload(teamId: number, albumKey: string, partIndex: number): UploadRecord | undefined {
  const row = queryOne<UploadRow>(
    "SELECT * FROM uploads WHERE team_id = ? AND album_key = ? AND part_index = ?",
    teamId, albumKey, partIndex,
  );
  return row && toRecord(row);
}

export function setReceived(id: string, received: number, done: boolean) {
  execute("UPDATE uploads SET received = ?, status = ? WHERE id = ?", received, done ? "done" : "uploading", id);
}

export function listUploadsOfAlbumKey(teamId: number, albumKey: string): UploadRecord[] {
  return queryAll<UploadRow>("SELECT * FROM uploads WHERE team_id = ? AND album_key = ? ORDER BY part_index", teamId, albumKey).map(toRecord);
}

export function listUploadIdsOfAlbum(albumId: number): string[] {
  return queryAll<{ id: string }>("SELECT id FROM uploads WHERE album_id = ?", albumId).map((r) => r.id);
}

export function countActiveUploads(): number {
  const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
  return queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM uploads WHERE status = 'uploading' AND created_at > ?", since)!.c;
}
