import crypto from "node:crypto";
import { execute, nowIso, queryAll, queryOne, toFlag, transaction } from "./connection.ts";
import { clampInt } from "./settings.ts";

export interface TeamRecord {
  id: number;
  letter: string;
  token: string;
  accepting: boolean;
}

interface TeamRow {
  id: number;
  letter: string;
  token: string;
  accepting: number;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const newToken = () => crypto.randomBytes(18).toString("base64url");

const toRecord = (row: TeamRow): TeamRecord => ({ ...row, accepting: row.accepting === 1 });

export function listTeamRecords(): TeamRecord[] {
  return queryAll<TeamRow>("SELECT id, letter, token, accepting FROM teams ORDER BY letter").map(toRecord);
}

export function findTeamByToken(token: string): TeamRecord | undefined {
  const row = queryOne<TeamRow>("SELECT id, letter, token, accepting FROM teams WHERE token = ?", token);
  return row && toRecord(row);
}

export function setTeamCount(count: number): { ok: true } | { ok: false; error: string } {
  const wanted = LETTERS.slice(0, clampInt(count, 1, LETTERS.length)).split("");
  const teams = listTeamRecords();
  const toRemove = teams.filter((t) => !wanted.includes(t.letter));

  for (const team of toRemove) {
    const albums = queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM albums WHERE team_id = ?", team.id)!.c;
    if (albums > 0) {
      return { ok: false, error: `チーム${team.letter}にはアルバムがあるため減らせません。先にアルバムを削除してください。` };
    }
  }

  const existing = new Set(teams.map((t) => t.letter));
  transaction(() => {
    for (const team of toRemove) execute("DELETE FROM teams WHERE id = ?", team.id);
    for (const letter of wanted) {
      if (existing.has(letter)) continue;
      execute("INSERT INTO teams (letter, token, accepting, created_at) VALUES (?, ?, 1, ?)", letter, newToken(), nowIso());
    }
  });
  return { ok: true };
}

export function setAccepting(teamId: number | "all", accepting: boolean) {
  if (teamId === "all") execute("UPDATE teams SET accepting = ?", toFlag(accepting));
  else execute("UPDATE teams SET accepting = ? WHERE id = ?", toFlag(accepting), teamId);
}

export function regenerateToken(teamId: number) {
  execute("UPDATE teams SET token = ? WHERE id = ?", newToken(), teamId);
}
