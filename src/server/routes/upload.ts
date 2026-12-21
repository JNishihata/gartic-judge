import crypto from "node:crypto";
import fs from "node:fs";
import { Hono } from "hono";
import { config } from "../config.ts";
import { findTeamByToken, type TeamRecord } from "../db/teams.ts";
import * as uploadsDb from "../db/uploads.ts";
import * as albumsDb from "../db/albums.ts";
import * as promptsDb from "../db/prompts.ts";
import { completeAlbumIfReady, deleteAlbum } from "../albums/service.ts";
import { frameFilePath, uploadFilePath } from "../albums/files.ts";
import { numberParam, readJson, sendFile } from "../http.ts";
import type { UploadProgress, UploadTeamState } from "../../shared/types.ts";

type Env = { Variables: { team: TeamRecord } };

export const uploadRoutes = new Hono<Env>();

const ALLOWED_MIME = /^image\/(gif|png|jpeg|webp)$/;
const MAX_FILES_PER_ALBUM = 60;
const CLOSED_MESSAGE = "このチームのアップロード受付は終了しました。";

uploadRoutes.use("/:token/*", async (c, next) => {
  const team = findTeamByToken(c.req.param("token") ?? "");
  if (!team) return c.json({ error: "このURLは無効です。管理者に新しいURLをもらってください。" }, 404);
  c.set("team", team);
  await next();
});

uploadRoutes.get("/:token/state", (c) => {
  const team = c.get("team");
  const state: UploadTeamState = {
    letter: team.letter,
    accepting: team.accepting,
    prompts: promptsDb.listPrompts(),
    albums: albumsDb
      .listAlbums(team.id)
      .map(({ id, label, status, error, frameCount, promptId, createdAt }) => ({ id, label, status, error, frameCount, promptId, createdAt })),
  };
  return c.json(state);
});

uploadRoutes.post("/:token/uploads", async (c) => {
  const team = c.get("team");
  if (!team.accepting) return c.json({ error: CLOSED_MESSAGE }, 403);

  const body = await readJson(c);
  const req = {
    filename: String(body.filename ?? "").slice(0, 200) || "image",
    size: Number(body.size),
    mime: String(body.mime ?? ""),
    albumKey: String(body.albumKey ?? ""),
    partIndex: Number(body.partIndex),
    partTotal: Number(body.partTotal),
  };

  if (!/^[A-Za-z0-9_-]{8,64}$/.test(req.albumKey)) return c.json({ error: "albumKey が不正です" }, 400);
  if (!Number.isInteger(req.partTotal) || req.partTotal < 1 || req.partTotal > MAX_FILES_PER_ALBUM) {
    return c.json({ error: `1アルバムの画像は${MAX_FILES_PER_ALBUM}枚までです` }, 400);
  }
  if (!Number.isInteger(req.partIndex) || req.partIndex < 0 || req.partIndex >= req.partTotal) return c.json({ error: "partIndex が不正です" }, 400);
  if (!Number.isInteger(req.size) || req.size <= 0) return c.json({ error: "ファイルが空です" }, 400);
  if (req.size > config.maxUploadBytes) return c.json({ error: `ファイルが大きすぎます（${config.maxUploadBytes / 1024 / 1024}MBまで）` }, 413);
  if (!ALLOWED_MIME.test(req.mime)) return c.json({ error: "GIF・PNG・JPEG・WebP だけアップロードできます" }, 415);

  const existing = uploadsDb.findUpload(team.id, req.albumKey, req.partIndex);
  if (existing) {
    if (existing.size !== req.size) return c.json({ error: "同じ場所に別のファイルを送ろうとしています。選び直してください。" }, 409);
    return c.json(progressOf(existing));
  }

  const id = crypto.randomUUID();
  await fs.promises.writeFile(uploadFilePath(id), Buffer.alloc(0));
  uploadsDb.createUpload({ id, teamId: team.id, ...req });
  return c.json<UploadProgress>({ id, received: 0, done: false });
});

uploadRoutes.get("/:token/uploads/:id", (c) => {
  const upload = uploadsDb.getUpload(c.req.param("id"));
  if (!upload || upload.teamId !== c.get("team").id) return c.json({ error: "見つかりません" }, 404);
  return c.json(progressOf(upload));
});

uploadRoutes.put("/:token/uploads/:id", async (c) => {
  const team = c.get("team");
  if (!team.accepting) return c.json({ error: CLOSED_MESSAGE }, 403);

  const upload = uploadsDb.getUpload(c.req.param("id"));
  if (!upload || upload.teamId !== team.id) return c.json({ error: "見つかりません" }, 404);
  if (upload.done) return c.json(progressOf(upload));

  const offset = Number(c.req.query("offset"));
  if (offset !== upload.received) return c.json({ error: "位置がずれています", received: upload.received }, 409);

  const chunk = Buffer.from(await c.req.arrayBuffer());
  if (chunk.length === 0 || upload.received + chunk.length > upload.size) {
    return c.json({ error: "データの大きさが合いません", received: upload.received }, 400);
  }

  await fs.promises.appendFile(uploadFilePath(upload.id), chunk);
  const received = upload.received + chunk.length;
  const done = received === upload.size;
  uploadsDb.setReceived(upload.id, received, done);
  if (done) completeAlbumIfReady(team.id, upload.albumKey);

  return c.json<UploadProgress>({ id: upload.id, received, done });
});

uploadRoutes.delete("/:token/albums/:id", async (c) => {
  const team = c.get("team");
  if (!team.accepting) return c.json({ error: CLOSED_MESSAGE }, 403);
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album || album.teamId !== team.id) return c.json({ error: "見つかりません" }, 404);
  await deleteAlbum(album.id);
  return c.json({ ok: true });
});

uploadRoutes.put("/:token/albums/:id/prompt", async (c) => {
  const team = c.get("team");
  if (!team.accepting) return c.json({ error: CLOSED_MESSAGE }, 403);
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album || album.teamId !== team.id) return c.json({ error: "見つかりません" }, 404);
  const promptId = promptsDb.parsePromptId((await readJson(c)).promptId);
  if (promptId === undefined) return c.json({ error: "お題が見つかりません" }, 400);
  albumsDb.setAlbumPrompt(album.id, promptId);
  return c.json({ ok: true });
});

uploadRoutes.get("/:token/albums/:id/frames/:idx", async (c) => {
  const album = albumsDb.getAlbum(numberParam(c, "id"));
  if (!album || album.teamId !== c.get("team").id) return c.json({ error: "見つかりません" }, 404);
  const frame = albumsDb.getFrame(album.id, numberParam(c, "idx"));
  if (!frame) return c.json({ error: "見つかりません" }, 404);
  return sendFile(frameFilePath(frame.file));
});

const progressOf = (u: uploadsDb.UploadRecord): UploadProgress => ({ id: u.id, received: u.received, done: u.done });
