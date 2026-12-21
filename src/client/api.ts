import { useEffect, useRef } from "react";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public body: unknown,
  ) {
    super(message);
  }
}

type ApiOptions = RequestInit & { json?: unknown };

export async function api<T = unknown>(url: string, { json, ...init }: ApiOptions = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...init.headers },
    body: json !== undefined ? JSON.stringify(json) : init.body,
  });

  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
  }

  if (!res.ok) {
    const message = (body as { error?: string } | null)?.error ?? `エラー（${res.status}）`;
    throw new ApiError(res.status, message, body);
  }
  return body as T;
}

export const adminFrameUrl = (albumId: number, idx: number) => `/api/admin/albums/${albumId}/frames/${idx}`;

export function usePolling(callback: () => void, intervalMs: number) {
  const latest = useRef(callback);
  latest.current = callback;

  useEffect(() => {
    latest.current();
    const timer = setInterval(() => latest.current(), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
}
