import fs from "node:fs";
import path from "node:path";
import { paths } from "../config.ts";

export const uploadFilePath = (uploadId: string) => path.join(paths.uploads, uploadId);
export const frameDir = (albumId: number) => path.join(paths.frames, String(albumId));
export const frameFilePath = (relativePath: string) => path.join(paths.frames, relativePath);

export async function removeAlbumFiles(albumId: number, uploadIds: string[]) {
  await fs.promises.rm(frameDir(albumId), { recursive: true, force: true });
  for (const id of uploadIds) await fs.promises.rm(uploadFilePath(id), { force: true });
}

export async function removeAllImageFiles() {
  for (const dir of [paths.uploads, paths.frames]) {
    await fs.promises.rm(dir, { recursive: true, force: true });
    await fs.promises.mkdir(dir, { recursive: true });
  }
}
