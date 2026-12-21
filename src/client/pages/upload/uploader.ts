import { api, ApiError } from "../../api.ts";
import type { UploadProgress } from "../../../shared/types.ts";

const CHUNK_SIZE = 512 * 1024;
const MAX_ATTEMPTS = 8;
const REMEMBER_MS = 24 * 60 * 60 * 1000;

export type ItemStatus = "waiting" | "uploading" | "retrying" | "done" | "error";

export interface UploadItem {
  id: string;
  file: File;
  albumKey: string;
  partIndex: number;
  partTotal: number;
  groupLabel: string;
  sent: number;
  status: ItemStatus;
  error?: string;
}

export type ProgressListener = (patch: Partial<UploadItem>) => void;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const randomKey = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

function albumKeyFor(token: string, files: File[]): string {
  const storageKey = `gj:${token}:` + files.map((f) => `${f.name}|${f.size}|${f.lastModified}`).join("/");
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "null") as { key: string; savedAt: number } | null;
    if (saved && Date.now() - saved.savedAt < REMEMBER_MS) return saved.key;
  } catch {
  }
  const key = randomKey();
  try {
    localStorage.setItem(storageKey, JSON.stringify({ key, savedAt: Date.now() }));
  } catch {
  }
  return key;
}

const MIME_BY_EXTENSION: Record<string, string> = {
  gif: "image/gif", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp",
};

function mimeOf(file: File): string {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION[extension] ?? "application/octet-stream";
}

export function makeItems(token: string, files: File[], mode: "each" | "group"): UploadItem[] {
  const base = { sent: 0, status: "waiting" as const };

  if (mode === "each") {
    return files.map((file) => ({
      ...base, id: randomKey(), file, albumKey: albumKeyFor(token, [file]), partIndex: 0, partTotal: 1, groupLabel: file.name,
    }));
  }

  const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, "ja", { numeric: true }));
  const albumKey = albumKeyFor(token, sorted);
  return sorted.map((file, i) => ({
    ...base, id: randomKey(), file, albumKey, partIndex: i, partTotal: sorted.length, groupLabel: `画像${sorted.length}枚のアルバム`,
  }));
}

export async function uploadItem(token: string, item: UploadItem, onProgress: ProgressListener) {
  const base = `/api/u/${token}/uploads`;
  const finish = () => onProgress({ status: "done", sent: item.file.size, error: undefined });
  let uploadId: string | null = null;
  let offset = 0;
  let failures = 0;

  while (true) {
    try {
      await waitUntilOnline(onProgress);

      if (!uploadId) {
        const started = await api<UploadProgress>(base, {
          method: "POST",
          json: {
            filename: item.file.name, size: item.file.size, mime: mimeOf(item.file),
            albumKey: item.albumKey, partIndex: item.partIndex, partTotal: item.partTotal,
          },
        });
        uploadId = started.id;
        offset = started.received;
        if (started.done) return finish();
      }

      onProgress({ status: "uploading", sent: offset, error: undefined });
      while (offset < item.file.size) {
        const chunk = item.file.slice(offset, offset + CHUNK_SIZE);
        const progress = await api<UploadProgress>(`${base}/${uploadId}?offset=${offset}`, {
          method: "PUT",
          body: chunk,
          headers: { "Content-Type": "application/octet-stream" },
        });
        offset = progress.received;
        failures = 0;
        onProgress({ status: "uploading", sent: offset });
        if (progress.done) break;
      }
      return finish();
    } catch (e) {
      if (e instanceof ApiError) {
        const received = (e.body as { received?: unknown } | null)?.received;
        if (e.status === 409 && typeof received === "number") {
          offset = received;
          continue;
        }
        if (isPermanentError(e.status)) return onProgress({ status: "error", error: e.message });
      }

      failures++;
      if (failures >= MAX_ATTEMPTS) {
        return onProgress({ status: "error", error: "通信が不安定で送れませんでした。「再試行」を押してください。" });
      }
      const waitMs = Math.min(15_000, 1000 * 2 ** (failures - 1));
      onProgress({ status: "retrying", error: `通信エラー。${waitMs / 1000}秒後に続きから再送します（${failures}/${MAX_ATTEMPTS}）` });
      await sleep(waitMs);

      if (uploadId) {
        try {
          const progress = await api<UploadProgress>(`${base}/${uploadId}`);
          offset = progress.received;
          if (progress.done) return finish();
        } catch {
        }
      }
    }
  }
}

const isPermanentError = (status: number) => status >= 400 && status < 500 && status !== 408 && status !== 429;

async function waitUntilOnline(onProgress: ProgressListener) {
  if (navigator.onLine) return;
  onProgress({ status: "retrying", error: "電波を待っています…" });
  await new Promise((resolve) => window.addEventListener("online", resolve, { once: true }));
}
