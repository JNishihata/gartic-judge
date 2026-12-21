import crypto from "node:crypto";
import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { config } from "./config.ts";
import type { AuthMode } from "../shared/types.ts";

export const authMode: AuthMode =
  config.cfAccessTeamDomain && config.cfAccessAud ? "cloudflare-access" : config.adminPassword ? "password" : "none";

const jwks =
  authMode === "cloudflare-access"
    ? createRemoteJWKSet(new URL(`https://${config.cfAccessTeamDomain}/cdn-cgi/access/certs`))
    : null;

async function verifyAccess(c: Context): Promise<boolean> {
  const token = c.req.header("cf-access-jwt-assertion");
  if (!token || !jwks) return false;
  try {
    await jwtVerify(token, jwks, { issuer: `https://${config.cfAccessTeamDomain}`, audience: config.cfAccessAud });
    return true;
  } catch {
    return false;
  }
}

const COOKIE = "gj_admin";
const SESSION_HOURS = 12;
const key = crypto.createHash("sha256").update(`gartic-judge:${config.adminPassword}`).digest();
const sign = (v: string) => crypto.createHmac("sha256", key).update(v).digest("base64url");

function verifySession(c: Context): boolean {
  const v = getCookie(c, COOKIE);
  if (!v) return false;
  const [exp, sig] = v.split(".");
  if (!exp || !sig) return false;
  const expected = sign(exp);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  return Number(exp) > Date.now();
}

export function login(c: Context, password: string): boolean {
  if (authMode !== "password") return false;
  const a = crypto.createHash("sha256").update(password).digest();
  const b = crypto.createHash("sha256").update(config.adminPassword).digest();
  if (!crypto.timingSafeEqual(a, b)) return false;
  const exp = String(Date.now() + SESSION_HOURS * 3600 * 1000);
  setCookie(c, COOKIE, `${exp}.${sign(exp)}`, {
    httpOnly: true,
    sameSite: "Strict",
    secure: new URL(c.req.url).protocol === "https:" || c.req.header("x-forwarded-proto") === "https",
    path: "/",
    maxAge: SESSION_HOURS * 3600,
  });
  return true;
}

export function logout(c: Context) {
  deleteCookie(c, COOKIE, { path: "/" });
}

export async function isAdmin(c: Context): Promise<boolean> {
  if (authMode === "cloudflare-access") return verifyAccess(c);
  if (authMode === "password") return verifySession(c);
  return config.allowNoAuth;
}

export const requireAdmin: MiddlewareHandler = async (c, next) => {
  if (authMode === "none" && !config.allowNoAuth) {
    return c.json({ error: "認証が設定されていません。CF_ACCESS_TEAM_DOMAIN と CF_ACCESS_AUD、または ADMIN_PASSWORD を設定してください。" }, 503);
  }
  if (!(await isAdmin(c))) return c.json({ error: "ログインが必要です", authMode }, 401);
  await next();
};
