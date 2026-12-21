import fs from "node:fs";
import path from "node:path";
import type { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { config } from "../config.ts";

export function mountPages(app: Hono) {
  if (!fs.existsSync(config.clientDir)) return;

  const indexHtml = path.join(config.clientDir, "index.html");
  app.use("/assets/*", serveStatic({ root: path.relative(process.cwd(), config.clientDir) }));
  app.get("*", (c) => c.html(fs.readFileSync(indexHtml, "utf8")));
}
