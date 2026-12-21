import { config } from "../config.ts";
import * as albumsDb from "../db/albums.ts";
import { getSettings } from "../db/settings.ts";
import { describeApiError, scoreWithClaude } from "./claude.ts";
import { scoreWithMock } from "./mock.ts";

const waiting: number[] = [];
const running = new Set<number>();

export function enqueueScoring(albumIds: number[]) {
  for (const id of albumIds) {
    if (waiting.includes(id) || running.has(id)) continue;
    const album = albumsDb.getAlbum(id);
    if (!album || album.status !== "ready" || album.imagesDeleted) continue;
    albumsDb.setScoreStatus(id, "queued");
    waiting.push(id);
  }
  startNext();
}

export function queueStats() {
  return { queued: waiting.length, running: running.size };
}

export function resumeInterruptedScoring() {
  const ids = albumsDb.listInterruptedScoreIds();
  for (const id of ids) albumsDb.setScoreStatus(id, "idle");
  enqueueScoring(ids);
}

function startNext() {
  const { concurrency } = getSettings();
  while (running.size < concurrency && waiting.length > 0) {
    const id = waiting.shift()!;
    running.add(id);
    scoreOne(id)
      .catch((e) => {
        console.error(`[album ${id}] 採点に失敗`, e);
        albumsDb.setScoreStatus(id, "error", describeApiError(e));
      })
      .finally(() => {
        running.delete(id);
        startNext();
      });
  }
}

async function scoreOne(albumId: number) {
  albumsDb.setScoreStatus(albumId, "running");
  const settings = getSettings();
  if (albumsDb.listFrames(albumId).length === 0) throw new Error("場面の画像がありません");

  if (settings.scorer === "mock") return scoreWithMock(albumId, settings.mockFailRate);
  if (!config.anthropicApiKey) {
    throw new Error("ANTHROPIC_API_KEY が設定されていません。設定でテスト採点に切り替えるか、手で点数を入力してください。");
  }
  return scoreWithClaude(albumId, settings.model, settings.effort);
}
