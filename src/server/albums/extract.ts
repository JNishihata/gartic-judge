import fs from "node:fs";
import sharp from "sharp";
import { config } from "../config.ts";

sharp.cache(false);

export interface ExtractedFrame {
  png: Buffer;
  width: number;
  height: number;
}

interface RawFrame {
  png: Buffer;
  delayMs: number;
  signature: Uint8Array;
}

const SAME_SCENE_THRESHOLD = 2.0;
const SIGNATURE_SIZE = { width: 48, height: 33 };

export async function extractScenes(files: string[]): Promise<ExtractedFrame[]> {
  const frames: RawFrame[] = [];
  for (const file of files) frames.push(...(await readAllFrames(file)));
  if (frames.length === 0) throw new Error("画像が読み取れませんでした");

  const scenes = limitCount(mergeSameScenes(frames), config.maxFramesPerAlbum);

  return Promise.all(
    scenes.map(async (f) => {
      const meta = await sharp(f.png).metadata();
      return { png: f.png, width: meta.width ?? 0, height: meta.height ?? 0 };
    }),
  );
}

async function readAllFrames(file: string): Promise<RawFrame[]> {
  const input = await fs.promises.readFile(file);
  const meta = await sharp(input, { animated: true }).metadata();
  const pageCount = meta.pages ?? 1;

  const frames: RawFrame[] = [];
  for (let page = 0; page < pageCount; page++) {
    const png = await sharp(input, { page })
      .rotate()
      .resize({ width: config.frameMaxEdge, height: config.frameMaxEdge, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
    frames.push({ png, delayMs: meta.delay?.[page] ?? 0, signature: await makeSignature(png) });
  }
  return frames;
}

async function makeSignature(png: Buffer): Promise<Uint8Array> {
  const raw = await sharp(png).resize(SIGNATURE_SIZE.width, SIGNATURE_SIZE.height, { fit: "fill" }).greyscale().raw().toBuffer();
  return new Uint8Array(raw);
}

function difference(a: Uint8Array, b: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

function mergeSameScenes(frames: RawFrame[]): RawFrame[] {
  const scenes: RawFrame[] = [];
  for (const frame of frames) {
    const last = scenes.at(-1);
    if (last && difference(last.signature, frame.signature) < SAME_SCENE_THRESHOLD) {
      last.delayMs += frame.delayMs;
    } else {
      scenes.push({ ...frame });
    }
  }
  return scenes;
}

function limitCount(scenes: RawFrame[], max: number): RawFrame[] {
  if (scenes.length <= max) return scenes;
  const keep = new Set(
    scenes
      .map((scene, index) => ({ index, delayMs: scene.delayMs }))
      .sort((a, b) => b.delayMs - a.delayMs || a.index - b.index)
      .slice(0, max)
      .map((x) => x.index),
  );
  return scenes.filter((_, index) => keep.has(index));
}
