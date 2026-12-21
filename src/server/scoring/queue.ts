import { config } from "../config.ts";
import * as albumsDb from "../db/albums.ts";
import { getSettings, isScoringPaused, setScoringPaused } from "../db/settings.ts";
import { describeApiError, scoreWithClaude } from "./claude.ts";
import { scoreWithMock } from "./mock.ts";

const waiting: number[] = [];
const running = new Map<number, AbortController>();

export function enqueueScoring(albumIds: number[]): number {
  if (isScoringPaused()) return 0;
  let added = 0;
  for (const id of albumIds) {
    if (waiting.includes(id) || running.has(id)) continue;
    const album = albumsDb.getAlbum(id);
    if (!album || album.status !== "ready" || album.imagesDeleted) continue;
    albumsDb.setScoreStatus(id, "queued");
    waiting.push(id);
    added++;
  }
  startNext();
  return added;
}

export function cancelScoring(albumIds: number[]): number {
  let cancelled = 0;
  for (const id of albumIds) {
    const index = waiting.indexOf(id);
    if (index !== -1) {
      waiting.splice(index, 1);
      albumsDb.restoreScoreStatus(id);
      cancelled++;
    }
    const controller = running.get(id);
    if (controller) {
      controller.abort();
      cancelled++;
    }
  }
  return cancelled;
}

export function cancelAllScoring(): number {
  return cancelScoring([...waiting, ...running.keys()]);
}

export function pauseScoring() {
  setScoringPaused(true);
  cancelAllScoring();
}

export function resumeScoring() {
  setScoringPaused(false);
}

export function queueStats() {
  return { queued: waiting.length, running: running.size };
}

export function resumeInterruptedScoring() {
  const ids = albumsDb.listInterruptedScoreIds();
  for (const id of ids) albumsDb.restoreScoreStatus(id);
  enqueueScoring(ids);
}

function startNext() {
  if (isScoringPaused()) return;
  const { concurrency } = getSettings();
  while (running.size < concurrency && waiting.length > 0) {
    const id = waiting.shift()!;
    const controller = new AbortController();
    running.set(id, controller);
    scoreOne(id, controller.signal)
      .catch((e) => {
        if (controller.signal.aborted) {
          albumsDb.restoreScoreStatus(id);
          return;
        }
        console.error(`[album ${id}] 採点に失敗`, e);
        albumsDb.setScoreStatus(id, "error", describeApiError(e));
      })
      .finally(() => {
        running.delete(id);
        startNext();
      });
  }
}

async function scoreOne(albumId: number, signal: AbortSignal) {
  albumsDb.setScoreStatus(albumId, "running");
  const settings = getSettings();
  if (albumsDb.listFrames(albumId).length === 0) throw new Error("場面の画像がありません");

  if (settings.scorer === "mock") return scoreWithMock(albumId, settings.mockFailRate, signal);
  if (!config.anthropicApiKey) {
    throw new Error("ANTHROPIC_API_KEY が設定されていません。設定でテスト採点に切り替えるか、手で点数を入力してください。");
  }
  return scoreWithClaude(albumId, settings.model, settings.effort, signal);
}
