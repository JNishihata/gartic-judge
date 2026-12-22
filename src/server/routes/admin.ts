import { Hono } from "hono";
import { config } from "../config.ts";
import { authMode, isAdmin, login, logout, requireAdmin } from "../auth.ts";
import * as albumsDb from "../db/albums.ts";
import { clampInt, getSettings, isScoringPaused, updateSettings } from "../db/settings.ts";
import * as promptsDb from "../db/prompts.ts";
import { listTeamRecords, regenerateToken, setAccepting, setTeamCount } from "../db/teams.ts";
import { countActiveUploads } from "../db/uploads.ts";
import { addAlbumFromBuffer, deleteAlbum } from "../albums/service.ts";
import { frameFilePath, removeAllImageFiles } from "../albums/files.ts";
import { cancelAllScoring, cancelScoring, enqueueScoring, pauseScoring, queueStats, resumeScoring } from "../scoring/queue.ts";
import { computeRanking } from "../ranking.ts";
import { resultsAsCsv, resultsAsJson } from "../exporter.ts";
import { makeDummyAlbumGif } from "../dummy.ts";
import { numberParam, readJson, sendFile, timestamp } from "../http.ts";
import type { AdminState, Album } from "../../shared/types.ts";

export const adminRoutes = new Hono();

adminRoutes.get("/session", async (c) =>
  c.json({ authMode, loggedIn: await isAdmin(c), needsSetup: authMode === "none" && !config.allowNoAuth }),
);

adminRoutes.post("/login", async (c) => {
  const { password } = await readJson(c);
  if (!login(c, String(password ?? ""))) return c.json({ error: "パスワードが違います" }, 401);
  return c.json({ ok: true });
});

adminRoutes.post("/logout", (c) => {
  logout(c);
  return c.json({ ok: true });
});

adminRoutes.use("*", requireAdmin);

const currentRanking = () => computeRanking(albumsDb.listTeamsWithAlbums(), promptsDb.listPrompts(), getSettings().prizeText);

adminRoutes.get("/state", (c) => {
  const teams = albumsDb.listTeamsWithAlbums();
  const albums = teams.flatMap((t) => t.albums);
  const queue = queueStats();
  const count = (pred: (a: Album) => boolean) => albums.filter(pred).length;

  const state: AdminState = {
    settings: getSettings(),
    hasApiKey: config.anthropicApiKey !== "",
    authMode,
    teams,
    prompts: promptsDb.listPrompts(),
    totals: {
      albums: albums.length,
      ready: count((a) => a.status === "ready"),
      processing: count((a) => a.status === "processing"),
      scored: count((a) => a.score.status === "done"),
      running: queue.running,
      queued: queue.queued,
      errors: count((a) => a.status === "error" || a.score.status === "error"),
    },
    uploadingCount: countActiveUploads(),
    scoringPaused: isScoringPaused(),
  };
  return c.json(state);
});

adminRoutes.put("/settings", async (c) => c.json(updateSettings(await readJson(c))));

adminRoutes.post("/teams/count", async (c) => {
  const { count } = await readJson(c);
  const result = setTeamCount(Number(count));
  return result.ok ? c.json({ ok: true }) : c.json({ error: result.error }, 409);
});

adminRoutes.post("/teams/accepting", async (c) => {
  const { teamId, accepting } = await readJson(c);
  setAccepting(teamId === "all" ? "all" : Number(teamId), accepting === true);
  return c.json({ ok: true });
});

adminRoutes.post("/teams/:id/regenerate", (c) => {
  regenerateToken(numberParam(c, "id"));
  return c.json({ ok: true });
});

adminRoutes.post("/score", async (c) => {
  const { mode, ids } = await readJson(c);
  const albums = albumsDb.listAlbums().filter((a) => a.status === "ready" && !a.imagesDeleted);

  let targets: number[];
  if (mode === "ids") targets = Array.isArray(ids) ? ids.map(Number) : [];
  else if (mode === "errors") targets = albums.filter((a) => a.score.status === "error").map((a) => a.id);
  else if (mode === "all") targets = albums.filter((a) => !a.score.edited).map((a) => a.id);
  else targets = albums.filter((a) => a.score.status === "idle" || a.score.status === "error").map((a) => a.id);

  if (isScoringPaused()) return c.json({ error: "採点は緊急停止中です。再開してから採点してください。" }, 409);
  return c.json({ queued: enqueueScoring(targets) });
});

adminRoutes.post("/score/cancel", async (c) => {
  const { ids } = await readJson(c);
  const cancelled = ids === "all" ? cancelAllScoring() : cancelScoring(Array.isArray(ids) ? ids.map(Number) : []);
  return c.json({ cancelled });
});

adminRoutes.post("/scoring/pause", (c) => {
  pauseScoring();
  return c.json({ ok: true });
});

adminRoutes.post("/scoring/resume", (c) => {
  resumeScoring();
  return c.json({ ok: true });
});

function readPromptInput(body: Record<string, unknown>): { round: number; text: string } | string {
  const text = String(body.text ?? "").trim();
  const round = Number(body.round);
  if (!text) return "お題を入力してください";
  if (text.length > promptsDb.MAX_PROMPT_LENGTH) return `お題は${promptsDb.MAX_PROMPT_LENGTH}文字までです`;
  if (!Number.isInteger(round) || round < 1 || round > 99) return "ラウンドの番号が不正です";
  return { round, text };
}

adminRoutes.post("/prompts", async (c) => {
  const input = readPromptInput(await readJson(c));
  if (typeof input === "string") return c.json({ error: input }, 400);
  return c.json(promptsDb.createPrompt(input.round, input.text));
});

adminRoutes.put("/prompts/:id", async (c) => {
  const id = numberParam(c, "id");
  if (!promptsDb.getPrompt(id)) return c.json({ error: "見つかりません" }, 404);
  const input = readPromptInput(await readJson(c));
  if (typeof input === "string") return c.json({ error: input }, 400);
  promptsDb.updatePrompt(id, input.round, input.text);
  return c.json({ ok: true });
});

adminRoutes.delete("/prompts/:id", (c) => {
  promptsDb.deletePrompt(numberParam(c, "id"));
  return c.json({ ok: true });
});

adminRoutes.put("/albums/:id/prompt", async (c) => {
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album) return c.json({ error: "見つかりません" }, 404);
  const promptId = promptsDb.parsePromptId((await readJson(c)).promptId);
  if (promptId === undefined) return c.json({ error: "お題が見つかりません" }, 400);
  albumsDb.setAlbumPrompt(album.id, promptId);
  return c.json({ ok: true });
});

adminRoutes.get("/albums/:id", (c) => {
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album) return c.json({ error: "見つかりません" }, 404);
  const frames = albumsDb.listFrames(album.id).map(({ idx, width, height }) => ({ idx, width, height }));
  return c.json({ album, frames });
});

adminRoutes.put("/albums/:id/score", async (c) => {
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album) return c.json({ error: "見つかりません" }, 404);

  const body = await readJson(c);
  const current = album.score;
  const num = (key: string, fallback: number | null) => (body[key] === undefined || body[key] === null ? fallback ?? 0 : Number(body[key]));
  const text = (key: string, fallback: string | null, max: number) => (typeof body[key] === "string" ? body[key].slice(0, max) : fallback ?? "");

  albumsDb.saveScore(album.id, {
    transfer: num("transfer", current.transfer),
    drawing: num("drawing", current.drawing),
    fun: num("fun", current.fun),
    difficulty: current.difficulty,
    comment: text("comment", current.comment, 300),
    bestFrame: clampInt(num("bestFrame", current.bestFrame ?? 1), 1, Math.max(1, album.frameCount)),
    bestMoment: text("bestMoment", current.bestMoment, 200),
    firstPrompt: text("firstPrompt", current.firstPrompt, 200),
    finalAnswer: text("finalAnswer", current.finalAnswer, 200),
    scoredPrompt: promptsDb.promptTextOf(album.id),
    source: current.source === "ai" || current.source === "mock" ? current.source : "manual",
    model: current.model,
    edited: true,
    inputTokens: current.inputTokens,
    outputTokens: current.outputTokens,
  });
  return c.json(albumsDb.getAlbum(album.id));
});

adminRoutes.delete("/albums/:id", async (c) => {
  await deleteAlbum(numberParam(c, "id"));
  return c.json({ ok: true });
});

adminRoutes.get("/albums/:id/frames/:idx", async (c) => {
  const frame = albumsDb.getFrame(numberParam(c, "id"), numberParam(c, "idx"));
  if (!frame) return c.json({ error: "見つかりません" }, 404);
  return sendFile(frameFilePath(frame.file));
});

adminRoutes.get("/ranking", (c) => c.json(currentRanking()));

adminRoutes.get("/export.json", (c) => {
  c.header("Content-Disposition", `attachment; filename="gartic-results-${timestamp()}.json"`);
  return c.json(resultsAsJson(albumsDb.listTeamsWithAlbums(), currentRanking(), getSettings()));
});

adminRoutes.get("/export.csv", () => {
  const csv = resultsAsCsv(albumsDb.listTeamsWithAlbums(), currentRanking());
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="gartic-results-${timestamp()}.csv"`,
    },
  });
});

adminRoutes.post("/purge-images", async (c) => {
  await removeAllImageFiles();
  albumsDb.markAllImagesDeleted();
  return c.json({ ok: true });
});

adminRoutes.post("/reset-albums", async (c) => {
  const queue = queueStats();
  if (queue.running + queue.queued > 0) return c.json({ error: "採点中は消せません。採点が終わってからやり直してください。" }, 409);
  await removeAllImageFiles();
  albumsDb.deleteAllAlbumRecords();
  return c.json({ ok: true });
});

adminRoutes.post("/test/seed", async (c) => {
  const { albumsPerTeam } = await readJson(c);
  const perTeam = clampInt(albumsPerTeam ?? 6, 1, 10);
  if (listTeamRecords().length === 0) setTeamCount(4);

  let made = 0;
  for (const team of listTeamRecords()) {
    for (let i = 1; i <= perTeam; i++) {
      const gif = await makeDummyAlbumGif(team.id * 100 + i + Math.floor(Math.random() * 1000));
      await addAlbumFromBuffer(team.id, `dummy-${team.letter}-${i}.gif`, "image/gif", gif);
      made++;
    }
  }

  const prompts = promptsDb.listPrompts();
  if (prompts.length > 0) {
    for (const team of listTeamRecords()) {
      albumsDb.listAlbums(team.id).forEach((album, i) => {
        if (album.promptId === null) albumsDb.setAlbumPrompt(album.id, prompts[i % prompts.length].id);
      });
    }
  }
  return c.json({ made });
});

adminRoutes.get("/test/sample.gif", async () => {
  const gif = await makeDummyAlbumGif(Math.floor(Math.random() * 1000));
  return new Response(new Uint8Array(gif), {
    headers: { "Content-Type": "image/gif", "Content-Disposition": 'attachment; filename="dummy-album.gif"' },
  });
});
