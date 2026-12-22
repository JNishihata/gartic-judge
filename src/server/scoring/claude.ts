import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";
import type {
  BetaContentBlockParam,
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from "@anthropic-ai/sdk/resources/beta/messages/messages";
import { z } from "zod";
import { config } from "../config.ts";
import * as albumsDb from "../db/albums.ts";
import { clampInt } from "../db/settings.ts";
import { frameFilePath } from "../albums/files.ts";
import { promptTextOf } from "../db/prompts.ts";
import { RESULT_JSON_SCHEMA, SYSTEM_PROMPT, userInstruction } from "./prompt.ts";
import type { Effort } from "../../shared/types.ts";

const ResultSchema = z.object({
  first_prompt: z.string(),
  final_answer: z.string(),
  difficulty: z.number(),
  transfer: z.number(),
  drawing: z.number(),
  fun: z.number(),
  best_frame: z.number(),
  best_moment: z.string(),
  comment: z.string(),
});

const MODELS_WITH_FALLBACK = new Set([
  "claude-sonnet-5-6",
  "claude-sonnet-5-5",
  "claude-opus-5-6",
  "claude-opus-5-5",
  "claude-opus-5",
  "claude-fable-5-2",
  "claude-fable-5-1",
]);

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic({ apiKey: config.anthropicApiKey, maxRetries: 3, timeout: 180_000 });
  return client;
}

export async function scoreWithClaude(albumId: number, model: string, effort: Effort, signal: AbortSignal) {
  const frames = albumsDb.listFrames(albumId);
  const promptText = promptTextOf(albumId);
  const request = await buildRequest(frames, promptText, model, effort);
  const response = await send(request, signal);
  signal.throwIfAborted();

  if (response.stop_reason === "refusal") throw new Error("AIがこのアルバムの採点を辞退しました。手で点数を入力してください。");
  if (response.stop_reason === "max_tokens") throw new Error("AIの回答が途中で切れました。再試行してください。");

  const result = parseResult(response);
  albumsDb.saveScore(albumId, {
    transfer: result.transfer,
    drawing: result.drawing,
    fun: result.fun,
    difficulty: result.difficulty,
    comment: result.comment.trim(),
    bestFrame: clampInt(result.best_frame, 1, frames.length),
    bestMoment: result.best_moment.trim(),
    firstPrompt: promptText ?? result.first_prompt.trim(),
    finalAnswer: result.final_answer.trim(),
    scoredPrompt: promptText,
    source: "ai",
    model: response.model,
    edited: false,
    inputTokens: response.usage.input_tokens,
    outputTokens: response.usage.output_tokens,
  });
}

async function buildRequest(frames: albumsDb.FrameRecord[], promptText: string | null, model: string, effort: Effort): Promise<MessageCreateParamsNonStreaming> {
  const content: BetaContentBlockParam[] = [];
  for (const frame of frames) {
    const base64 = (await fs.promises.readFile(frameFilePath(frame.file))).toString("base64");
    content.push({ type: "text", text: `場面${frame.idx}:` });
    content.push({ type: "image", source: { type: "base64", media_type: "image/png", data: base64 } });
  }
  content.push({ type: "text", text: userInstruction(frames.length, promptText) });

  const request: MessageCreateParamsNonStreaming = {
    model,
    max_tokens: 16000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
    output_config: { effort, format: { type: "json_schema", schema: RESULT_JSON_SCHEMA } },
  };
  if (MODELS_WITH_FALLBACK.has(model)) {
    request.betas = ["server-side-fallback-2026-07-01"];
    request.fallbacks = "default";
  }
  return request;
}

async function send(request: MessageCreateParamsNonStreaming, signal: AbortSignal): Promise<BetaMessage> {
  try {
    return await getClient().beta.messages.create(request, { signal });
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError) || !request.fallbacks) throw e;
    const { betas: _betas, fallbacks: _fallbacks, ...plain } = request;
    return await getClient().beta.messages.create(plain, { signal });
  }
}

function parseResult(response: BetaMessage): z.infer<typeof ResultSchema> {
  const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  try {
    return ResultSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("AIの回答を読み取れませんでした。再試行してください。");
  }
}

export function describeApiError(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return "APIキーが無効です（401）。";
  if (e instanceof Anthropic.PermissionDeniedError) return "APIの利用権限がありません（403）。";
  if (e instanceof Anthropic.NotFoundError) return "モデル名が見つかりません（404）。設定のモデル名を確認してください。";
  if (e instanceof Anthropic.RateLimitError) return "APIの回数制限に達しました（429）。少し待って再試行するか、同時に採点する数を減らしてください。";
  if (e instanceof Anthropic.BadRequestError) return `APIがリクエストを受け付けませんでした（400）：${e.message}`;
  if (e instanceof Anthropic.APIConnectionError) return "APIに接続できませんでした。ネットワークを確認して再試行してください。";
  if (e instanceof Anthropic.APIError) return `APIエラー（${e.status ?? "?"}）：${e.message}`;
  if (e instanceof Error) return e.message;
  return String(e);
}
