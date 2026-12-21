import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as albumsDb from "../db/albums.ts";
import * as uploadsDb from "../db/uploads.ts";
import { extractScenes } from "./extract.ts";
import { frameDir, removeAlbumFiles, uploadFilePath } from "./files.ts";

export function completeAlbumIfReady(teamId: number, albumKey: string) {
  const parts = uploadsDb.listUploadsOfAlbumKey(teamId, albumKey);
  if (parts.length === 0) return;

  const expected = parts[0].partTotal;
  const allArrived = parts.length === expected && parts.every((p) => p.done);
  if (!allArrived) return;

  const name = expected === 1 ? parts[0].filename.slice(0, 40) : `画像${expected}枚`;
  const albumId = albumsDb.createAlbumOnce(teamId, albumKey, name);
  if (albumId === null) return;

  enqueueExtraction(albumId, parts.map((p) => p.id));
}

let extractionChain: Promise<void> = Promise.resolve();

function enqueueExtraction(albumId: number, uploadIds: string[]) {
  extractionChain = extractionChain.then(() => extractAndSave(albumId, uploadIds));
}

async function extractAndSave(albumId: number, uploadIds: string[]) {
  const dir = frameDir(albumId);
  try {
    const scenes = await extractScenes(uploadIds.map(uploadFilePath));
    await fs.promises.rm(dir, { recursive: true, force: true });
    await fs.promises.mkdir(dir, { recursive: true });

    for (const [i, scene] of scenes.entries()) {
      const idx = i + 1;
      await fs.promises.writeFile(path.join(dir, `${idx}.png`), scene.png);
      albumsDb.insertFrame(albumId, { idx, file: `${albumId}/${idx}.png`, width: scene.width, height: scene.height });
    }
    albumsDb.markAlbumReady(albumId, scenes.length);
  } catch (e) {
    console.error(`[album ${albumId}] 場面の取り出しに失敗`, e);
    albumsDb.markAlbumFailed(albumId, "画像の読み取りに失敗しました。GIFか画像ファイルか確認して、もう一度アップロードしてください。");
  }
}

export async function deleteAlbum(albumId: number) {
  const uploadIds = uploadsDb.listUploadIdsOfAlbum(albumId);
  albumsDb.deleteAlbumRecord(albumId);
  await removeAlbumFiles(albumId, uploadIds);
}

export async function addAlbumFromBuffer(teamId: number, filename: string, mime: string, data: Buffer) {
  const id = crypto.randomUUID();
  const albumKey = `seed_${crypto.randomBytes(8).toString("hex")}`;
  await fs.promises.writeFile(uploadFilePath(id), data);
  uploadsDb.createUpload({ id, teamId, filename, mime, size: data.length, albumKey, partIndex: 0, partTotal: 1 });
  uploadsDb.setReceived(id, data.length, true);
  completeAlbumIfReady(teamId, albumKey);
}
