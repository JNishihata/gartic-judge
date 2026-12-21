import { getAlbum } from "./albums.ts";
import { execute, nowIso, queryAll, queryOne } from "./connection.ts";
import type { Prompt } from "../../shared/types.ts";

export const MAX_PROMPT_LENGTH = 100;

export function listPrompts(): Prompt[] {
  return queryAll<Prompt>("SELECT id, round, text FROM prompts ORDER BY round, id");
}

export function getPrompt(id: number): Prompt | undefined {
  return queryOne<Prompt>("SELECT id, round, text FROM prompts WHERE id = ?", id);
}

export function createPrompt(round: number, text: string): Prompt {
  const id = execute("INSERT INTO prompts (round, text, created_at) VALUES (?, ?, ?)", round, text, nowIso());
  return getPrompt(id)!;
}

export function updatePrompt(id: number, round: number, text: string) {
  execute("UPDATE prompts SET round = ?, text = ? WHERE id = ?", round, text, id);
}

export function promptTextOf(albumId: number): string | null {
  const promptId = getAlbum(albumId)?.promptId;
  return promptId ? (getPrompt(promptId)?.text ?? null) : null;
}

export function parsePromptId(value: unknown): number | null | undefined {
  if (value === null || value === "" || value === undefined) return null;
  const id = Number(value);
  return Number.isInteger(id) && getPrompt(id) ? id : undefined;
}

export function deletePrompt(id: number) {
  execute("UPDATE albums SET prompt_id = NULL WHERE prompt_id = ?", id);
  execute("DELETE FROM prompts WHERE id = ?", id);
}
