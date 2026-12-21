import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { config } from "./config.ts";
import { authMode } from "./auth.ts";
import { getSettings } from "./db/settings.ts";
import { resumeInterruptedScoring } from "./scoring/queue.ts";
import { uploadRoutes } from "./routes/upload.ts";
import { adminRoutes } from "./routes/admin.ts";
import { mountPages } from "./routes/pages.ts";

const app = new Hono();

app.use("*", async (c, next) => {
  await next();
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
});

app.get("/api/health", (c) => c.json({ ok: true }));
app.route("/api/u", uploadRoutes);
app.route("/api/admin", adminRoutes);
app.all("/api/*", (c) => c.json({ error: "not found" }, 404));
app.get("/", (c) => c.redirect("/admin"));
mountPages(app);

resumeInterruptedScoring();

serve({ fetch: app.fetch, port: config.port }, (info) => {
  const noAuth = authMode === "none" && config.allowNoAuth ? "・認証なしで動作中（ローカル専用）" : "";
  console.log(`gartic-judge: http://localhost:${info.port}（認証: ${authMode}${noAuth}）`);
  if (getSettings().scorer === "mock") console.log("採点方法：テスト用のダミー採点（管理画面の設定で Claude に切り替えられます）");
});
