import path from "node:path";

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 8787),
  dataDir: path.resolve(env.DATA_DIR ?? "./data"),

  clientDir: path.resolve(env.CLIENT_DIR ?? "./dist/client"),

  anthropicApiKey: env.ANTHROPIC_API_KEY ?? "",
  defaultModel: env.CLAUDE_MODEL ?? "claude-sonnet-5-6",

  cfAccessTeamDomain: (env.CF_ACCESS_TEAM_DOMAIN ?? "").replace(/^https?:\/\//, "").replace(/\/$/, ""),
  cfAccessAud: env.CF_ACCESS_AUD ?? "",
  adminPassword: env.ADMIN_PASSWORD ?? "",
  allowNoAuth: env.ALLOW_INSECURE_NO_AUTH === "1",

  maxUploadBytes: Number(env.MAX_UPLOAD_MB ?? 60) * 1024 * 1024,
  maxFramesPerAlbum: Number(env.MAX_FRAMES_PER_ALBUM ?? 40),
  frameMaxEdge: Number(env.FRAME_MAX_EDGE ?? 1280),
};

export const paths = {
  db: path.join(config.dataDir, "app.sqlite"),
  uploads: path.join(config.dataDir, "uploads"),
  frames: path.join(config.dataDir, "frames"),
};
