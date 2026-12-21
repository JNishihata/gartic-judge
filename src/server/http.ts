import fs from "node:fs";
import path from "node:path";
import type { Context } from "hono";

export async function readJson(c: Context): Promise<Record<string, unknown>> {
  const body = await c.req.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

const CONTENT_TYPES: Record<string, string> = { ".png": "image/png", ".gif": "image/gif" };

export async function sendFile(file: string): Promise<Response> {
  try {
    const data = await fs.promises.readFile(file);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": CONTENT_TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("not found", { status: 404 });
  }
}

export const numberParam = (c: Context, name: string) => Number(c.req.param(name));

export const timestamp = () => new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "");
