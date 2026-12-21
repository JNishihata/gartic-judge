import { config } from "../config.ts";
import { execute, queryAll } from "./connection.ts";
import type { Effort, ScorerMode, Settings } from "../../shared/types.ts";

const DEFAULT_SETTINGS: Settings = {
  model: config.defaultModel,
  effort: "medium",
  concurrency: 5,
  scorer: config.anthropicApiKey ? "claude" : "mock",
  mockFailRate: 0.1,
  prizeText: "",
};

const PAUSED_KEY = "scoringPaused";

export function getSettings(): Settings {
  const rows = queryAll<{ key: string; value: string }>("SELECT key, value FROM settings");
  const saved = Object.fromEntries(
    rows.filter((r) => r.key in DEFAULT_SETTINGS).map((r) => [r.key, JSON.parse(r.value)]),
  );
  return { ...DEFAULT_SETTINGS, ...saved };
}

export function isScoringPaused(): boolean {
  const row = queryAll<{ value: string }>("SELECT value FROM settings WHERE key = ?", PAUSED_KEY)[0];
  return row ? JSON.parse(row.value) === true : false;
}

export function setScoringPaused(paused: boolean) {
  saveSetting(PAUSED_KEY, paused);
}

function saveSetting(key: string, value: unknown) {
  execute(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    JSON.stringify(value),
  );
}

export function updateSettings(patch: Partial<Record<keyof Settings, unknown>>): Settings {
  const current = getSettings();
  const next: Settings = {
    model: nonEmptyString(patch.model) ?? current.model,
    effort: oneOf<Effort>(patch.effort, ["low", "medium", "high"]) ?? current.effort,
    concurrency: patch.concurrency === undefined ? current.concurrency : clampInt(patch.concurrency, 1, 16),
    scorer: oneOf<ScorerMode>(patch.scorer, ["claude", "mock"]) ?? current.scorer,
    mockFailRate: patch.mockFailRate === undefined ? current.mockFailRate : clampNumber(patch.mockFailRate, 0, 1),
    prizeText: typeof patch.prizeText === "string" ? patch.prizeText.trim().slice(0, 60) : current.prizeText,
  };
  for (const [key, value] of Object.entries(next)) saveSetting(key, value);
  return next;
}

export function clampInt(value: unknown, min: number, max: number): number {
  return Math.round(clampNumber(value, min, max));
}

export function clampNumber(value: unknown, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function oneOf<T extends string>(value: unknown, choices: readonly T[]): T | undefined {
  return choices.includes(value as T) ? (value as T) : undefined;
}
