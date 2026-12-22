import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { makeDummyAlbumGif } from "../src/server/dummy.ts";

const PORT = 8899;
const BASE = `http://localhost:${PORT}`;
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "gartic-e2e-"));

let failed = 0;
const ok = (cond: unknown, msg: string) => {
  console.log(`${cond ? "✓" : "✗"} ${msg}`);
  if (!cond) failed++;
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function req(method: string, url: string, body?: unknown, raw?: Buffer) {
  const res = await fetch(BASE + url, {
    method,
    headers: raw ? { "Content-Type": "application/octet-stream" } : body !== undefined ? { "Content-Type": "application/json" } : {},
    body: raw ? new Uint8Array(raw) : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}

const server = spawn("npx", ["tsx", "src/server/index.ts"], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dataDir, ALLOW_INSECURE_NO_AUTH: "1", ANTHROPIC_API_KEY: "", CF_ACCESS_TEAM_DOMAIN: "", ADMIN_PASSWORD: "" },
  stdio: ["ignore", "pipe", "pipe"],
});
server.stderr.on("data", () => {});

try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(BASE + "/api/health")).ok) break; } catch {}
    await sleep(200);
  }

  ok((await req("POST", "/api/admin/teams/count", { count: 3 })).status === 200, "チームを3つ作れる");
  let state = (await req("GET", "/api/admin/state")).json;
  ok(state.teams.map((t: any) => t.letter).join("") === "ABC", "チーム名が A, B, C になる");
  const [A, B] = state.teams;
  await req("PUT", "/api/admin/settings", { scorer: "mock", mockFailRate: 0 });

  const gif = await makeDummyAlbumGif(3, 8);
  const init = { filename: "album1.gif", size: gif.length, mime: "image/gif", albumKey: "e2e_album_one", partIndex: 0, partTotal: 1 };
  const u1 = (await req("POST", `/api/u/${A.token}/uploads`, init)).json;
  const half = Math.floor(gif.length / 2);
  await req("PUT", `/api/u/${A.token}/uploads/${u1.id}?offset=0`, undefined, gif.subarray(0, half));
  const again = (await req("POST", `/api/u/${A.token}/uploads`, init)).json;
  ok(again.id === u1.id && again.received === half, "同じファイルを送り直すと途中から再開できる");
  const wrong = await req("PUT", `/api/u/${A.token}/uploads/${u1.id}?offset=0`, undefined, gif.subarray(0, 100));
  ok(wrong.status === 409 && wrong.json.received === half, "位置がずれた送信は409で正しい位置を返す");
  const fin = (await req("PUT", `/api/u/${A.token}/uploads/${u1.id}?offset=${half}`, undefined, gif.subarray(half))).json;
  ok(fin.done === true, "残りを送ると完了する");

  const frames = await Promise.all([0, 1, 2].map((i) => sharp(gif, { page: i }).png().toBuffer()));
  for (let i = 0; i < frames.length; i++) {
    const r = (await req("POST", `/api/u/${B.token}/uploads`, { filename: `p${i}.png`, size: frames[i].length, mime: "image/png", albumKey: "e2e_images_b", partIndex: i, partTotal: 3 })).json;
    await req("PUT", `/api/u/${B.token}/uploads/${r.id}?offset=0`, undefined, frames[i]);
  }
  const gif2 = await makeDummyAlbumGif(5, 6);
  const r2 = (await req("POST", `/api/u/${B.token}/uploads`, { filename: "b2.gif", size: gif2.length, mime: "image/gif", albumKey: "e2e_album_b2", partIndex: 0, partTotal: 1 })).json;
  await req("PUT", `/api/u/${B.token}/uploads/${r2.id}?offset=0`, undefined, gif2);

  ok((await req("POST", `/api/u/not-a-token/uploads`, init)).status === 404, "無効なURLでは送れない");
  ok((await req("POST", `/api/u/${A.token}/uploads`, { ...init, mime: "text/plain", albumKey: "e2e_bad_mime" })).status === 415, "画像以外は受け付けない");

  for (let i = 0; i < 40; i++) {
    state = (await req("GET", "/api/admin/state")).json;
    if (state.totals.processing === 0 && state.totals.albums === 3) break;
    await sleep(250);
  }
  const albumsA = state.teams[0].albums;
  const albumsB = state.teams[1].albums;
  ok(albumsA.length === 1 && albumsA[0].frameCount === 8, `GIF（8場面）から8フレーム取り出せる（実際: ${albumsA[0]?.frameCount}）`);
  ok(albumsB.find((a: any) => a.label.includes("画像3枚"))?.frameCount === 3, "画像3枚が1アルバム（3場面）になる");
  const img = await fetch(`${BASE}/api/u/${A.token}/albums/${albumsA[0].id}/frames/1`);
  ok(img.ok && img.headers.get("content-type") === "image/png", "アップロード画面でサムネイルが見られる");
  const other = await fetch(`${BASE}/api/u/${B.token}/albums/${albumsA[0].id}/frames/1`);
  ok(other.status === 404, "ほかのチームのアルバムは見られない");

  ok((await req("POST", "/api/admin/score", { mode: "pending" })).json.queued === 3, "未採点3件を採点に回せる");
  for (let i = 0; i < 40; i++) {
    state = (await req("GET", "/api/admin/state")).json;
    if (state.totals.scored === 3) break;
    await sleep(300);
  }
  ok(state.totals.scored === 3, "3件とも採点が終わる");
  ok(state.teams.flatMap((t: any) => t.albums).every((a: any) => a.score.difficulty >= 1 && a.score.difficulty <= 5), "お題の難しさ（1〜5）も記録される");

  const waitQueueEmpty = async () => {
    for (let i = 0; i < 40; i++) {
      state = (await req("GET", "/api/admin/state")).json;
      if (state.totals.running + state.totals.queued === 0) break;
      await sleep(200);
    }
  };
  const allAlbums = () => state.teams.flatMap((t: any) => t.albums);

  await req("PUT", "/api/admin/settings", { concurrency: 1 });
  await req("POST", "/api/admin/score", { mode: "all" });
  state = (await req("GET", "/api/admin/state")).json;
  ok(state.totals.running === 1 && state.totals.queued === 2, "同時に1件ずつなら、1件採点中・2件待ちになる");
  const queuedId = allAlbums().find((a: any) => a.score.status === "queued").id;
  ok((await req("POST", "/api/admin/score/cancel", { ids: [queuedId] })).json.cancelled === 1, "待ちのアルバムを1件取り消せる");
  ok((await req("POST", "/api/admin/score/cancel", { ids: "all" })).json.cancelled === 2, "採点中も含めて残りをすべて取り消せる");
  await waitQueueEmpty();
  ok(state.totals.running + state.totals.queued === 0 && allAlbums().every((a: any) => a.score.status === "done"), "取り消すと、前の点数がある状態に戻る");

  await req("POST", "/api/admin/scoring/pause");
  state = (await req("GET", "/api/admin/state")).json;
  ok(state.scoringPaused === true, "緊急停止できる");
  ok((await req("POST", "/api/admin/score", { mode: "pending" })).status === 409, "緊急停止中は採点を始められない");
  await req("POST", "/api/admin/scoring/resume");
  ok((await req("POST", "/api/admin/score", { mode: "ids", ids: [queuedId] })).json.queued === 1, "再開すると、また採点できる");
  await waitQueueEmpty();
  await req("PUT", "/api/admin/settings", { concurrency: 5 });

  const target = state.teams[1].albums[0];
  const edited = (await req("PUT", `/api/admin/albums/${target.id}/score`, { transfer: 50, drawing: 30, fun: 20, comment: "手で直したコメント", bestFrame: 2, bestMoment: "テスト" })).json;
  ok(edited.score.total === 100 && edited.score.edited, "点数とコメントを手で直せる");
  ok((await req("PUT", `/api/admin/albums/${target.id}/score`, { transfer: 99, drawing: 30, fun: 20 })).json.score.transfer === 50, "上限を超える点数は上限に丸める");

  const ranking = (await req("GET", "/api/admin/ranking")).json;
  ok(ranking.teams.length === 2 && ranking.unscoredTeams.length === 1, "アルバムのないチームCは順位に入らない");
  ok(ranking.teams[0].letter === "B" && ranking.teams[0].best.id === target.id, "平均点の高いチームBが1位、代表アルバムは最高点のもの");
  ok(ranking.teams[0].others.length === 1 && ranking.teams[0].others[0].id !== target.id, "代表以外のアルバムも順位データに入る");

  ok((await req("POST", "/api/admin/prompts", { round: 1, text: "  " })).status === 400, "空のお題は登録できない");
  const prompt = (await req("POST", "/api/admin/prompts", { round: 1, text: "走るペンギン" })).json;
  ok(prompt.id > 0 && prompt.round === 1, "共通のお題を登録できる");
  const uploadState = (await req("GET", `/api/u/${A.token}/state`)).json;
  ok(uploadState.prompts.length === 1, "アップロード画面にお題の一覧が届く");
  const albumA = albumsA[0].id;
  const albumB = target.id;
  ok((await req("PUT", `/api/u/${A.token}/albums/${albumA}/prompt`, { promptId: prompt.id })).status === 200, "アップロード画面でお題を選べる");
  const needsRescore = async (id: number) => (await req("GET", `/api/admin/albums/${id}`)).json.album.needsRescore;
  ok(await needsRescore(albumA), "採点した後でお題を選ぶと、再採点が必要という印が付く");
  ok((await req("PUT", `/api/u/${B.token}/albums/${albumA}/prompt`, { promptId: prompt.id })).status === 404, "ほかのチームのアルバムのお題は変えられない");
  ok((await req("PUT", `/api/admin/albums/${albumB}/prompt`, { promptId: 99999 })).status === 400, "存在しないお題は選べない");
  await req("PUT", `/api/admin/albums/${albumB}/prompt`, { promptId: prompt.id });
  await req("POST", "/api/admin/score", { mode: "ids", ids: [albumA] });
  await waitQueueEmpty();
  ok(!(await needsRescore(albumA)), "採点し直すと、再採点の印が消える");
  await req("PUT", `/api/admin/prompts/${prompt.id}`, { round: 1, text: "走るパンダ" });
  ok(await needsRescore(albumA), "お題の文を直しても、再採点の印が付く");
  await req("PUT", `/api/admin/prompts/${prompt.id}`, { round: 1, text: "走るペンギン" });
  ok(!(await needsRescore(albumA)), "お題を元に戻すと、再採点の印が消える");
  await req("PUT", `/api/admin/albums/${albumB}/score`, { transfer: 50, drawing: 30, fun: 20 });
  ok(!(await needsRescore(albumB)), "手で点数を保存すると、今のお題で確認済みとして扱う");
  const reviewRanking = (await req("GET", "/api/admin/ranking")).json;
  const review = reviewRanking.promptReviews[0];
  ok(review?.prompt.id === prompt.id && review.entries.map((e: any) => e.letter).join("") === "AB", "お題ごとの振り返りに、同じお題の全チームが並ぶ");
  ok(review.entries[0].album.score.firstPrompt === "走るペンギン", "採点で、登録したお題が最初のお題として記録される");
  await req("DELETE", `/api/admin/prompts/${prompt.id}`);
  state = (await req("GET", "/api/admin/state")).json;
  ok(state.prompts.length === 0 && allAlbums().every((a: any) => a.promptId === null), "お題を消すと、選んでいたアルバムは未選択に戻る");

  const csvRes = await fetch(BASE + "/api/admin/export.csv");
  const csvBytes = Buffer.from((await csvRes.arrayBuffer()) as ArrayBuffer);
  ok(csvBytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])) && csvBytes.toString("utf8").includes("手で直したコメント"), "CSVで書き出せる（Excel用のBOM付き）");
  const json = (await req("GET", "/api/admin/export.json")).json;
  ok(json.ranking[0].team === "B" && json.teams.length === 3, "JSONで書き出せる");

  await req("POST", "/api/admin/teams/accepting", { teamId: A.id, accepting: false });
  ok((await req("POST", `/api/u/${A.token}/uploads`, { ...init, albumKey: "e2e_after_close" })).status === 403, "受付終了後はアップロードできない");
  await req("POST", `/api/admin/teams/${B.id}/regenerate`);
  ok((await req("GET", `/api/u/${B.token}/state`)).status === 404, "URLを作り直すと古いURLは無効になる");

  await req("POST", "/api/admin/purge-images");
  state = (await req("GET", "/api/admin/state")).json;
  ok(state.teams.every((t: any) => t.albums.every((a: any) => a.imagesDeleted)) && state.totals.scored === 3, "画像をまとめて削除しても点数は残る");
  ok(fs.readdirSync(path.join(dataDir, "frames")).length === 0 && fs.readdirSync(path.join(dataDir, "uploads")).length === 0, "画像ファイルがサーバーから消えている");
} finally {
  server.kill("SIGTERM");
  fs.rmSync(dataDir, { recursive: true, force: true });
}

console.log(failed ? `\n${failed}件 失敗` : "\nすべて成功");
process.exit(failed ? 1 : 0);
