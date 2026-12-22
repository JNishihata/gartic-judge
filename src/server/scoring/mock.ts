import * as albumsDb from "../db/albums.ts";
import { promptTextOf } from "../db/prompts.ts";

const COMMENTS = [
  "最初のお題が最後までしっかり届いた、奇跡のリレーでした！",
  "途中で急カーブ！それでも全員の想像力が光っていました。",
  "絵の工夫が細かくて、見ているだけで楽しいアルバムでした。",
  "まさかの大変身！みんなの笑いをさらった名場面がありました。",
  "シンプルな線なのに伝わる、表現力の高いチームワークでした。",
  "ゴールは全然違う場所に！でもその道のりが最高でした。",
];

const FINAL_ANSWERS = ["空飛ぶ食パン", "踊るサボテン", "寝ている宇宙人", "怒ったプリン", "泳ぐ消しゴム", "走る冷蔵庫"];

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

export async function scoreWithMock(albumId: number, failRate: number, signal: AbortSignal) {
  const promptText = promptTextOf(albumId);
  await sleep(800 + Math.random() * 2200, signal);
  signal.throwIfAborted();
  if (Math.random() < failRate) throw new Error("（テスト）わざと失敗させました。再試行してください。");

  const random = seededRandom(albumId * 9973);
  const frameCount = albumsDb.listFrames(albumId).length;
  const bestFrame = 1 + Math.floor(random() * frameCount);

  albumsDb.saveScore(albumId, {
    transfer: Math.round(10 + random() * 40),
    drawing: Math.round(8 + random() * 22),
    fun: Math.round(5 + random() * 15),
    difficulty: 1 + Math.floor(random() * 5),
    comment: COMMENTS[Math.floor(random() * COMMENTS.length)],
    bestFrame,
    bestMoment: `場面${bestFrame}の大胆な解釈`,
    firstPrompt: promptText ?? "",
    finalAnswer: FINAL_ANSWERS[Math.floor(random() * FINAL_ANSWERS.length)],
    scoredPrompt: promptText,
    source: "mock",
    model: "mock",
    edited: false,
  });
}

function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
