/**
 * 통합 로그인 (하이퍼리얼 통합 계정) — 플레인홉이 로그인 창, 플레인서치는 결과를 받아 로그인
 * 프레이홉의 lib/sso-client.ts · pages/sso/callback.astro 와 같은 방식 (minihp lib/sso.ts)
 *
 *  1. /login → plainhop.com/sso/authorize?client=plainsearch&state=…&origin=…  (state 는 쿠키에도 기억)
 *  2. 플레인홉에서 로그인·가입·약관 동의 → 확인표(code, 2분)를 들고 /sso/callback 으로 돌아옴
 *  3. 확인표 서명(MEDIA_SIGNING_KEY)·state 를 확인하고 accounts.sessions 에 플레인서치 로그인 기록을 만듦
 *
 * 로그인·로그아웃은 서비스마다 따로 (플레인홉 로그인 상태와 무관)
 */
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createSession, deleteSession, leaveService, sessionAccount, touchMember } from "./db";
import type { Env } from "./types";

export const SERVICE_ID = "plainsearch";
const SESSION_COOKIE = "ps_session";
const SSO_COOKIE = "ps_sso";
const SESSION_DAYS = 90;

const enc = new TextEncoder();
const b64u = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)));
const randomB64u = (n: number) => b64u(crypto.getRandomValues(new Uint8Array(n)));

export async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s)));
  return [...d].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

/** 서명 키 = HMAC(MEDIA_SIGNING_KEY, 'sso|v1') — 플레인홉과 같은 방식 */
async function ssoKey(env: Env): Promise<Uint8Array> {
  return hmac(enc.encode(env.MEDIA_SIGNING_KEY!), "sso|v1");
}

export const ssoReady = (env: Env) => !!env.MEDIA_SIGNING_KEY;
const ssoHost = (env: Env) => (env.SSO_HOST || "https://plainhop.com").replace(/\/$/, "");

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** 확인표 확인 — 맞으면 계정 id */
export async function verifySsoCode(env: Env, code: string, state: string): Promise<string | null> {
  const [body, sig] = code.split(".");
  if (!body || !sig || code.length > 1000) return null;
  const want = b64u(await hmac(await ssoKey(env), body));
  if (!safeEqual(want, sig)) return null;
  try {
    const p = JSON.parse(fromB64u(body)) as { a: string; c: string; s: string; e: number };
    if (p.c !== SERVICE_ID || p.s !== state || typeof p.a !== "string" || !(p.e > Date.now())) return null;
    return p.a;
  } catch {
    return null;
  }
}

type Saved = { s: string; n: string };
function readSaved(c: Context): Saved[] {
  try {
    const v = JSON.parse(getCookie(c, SSO_COOKIE) || "[]");
    return (Array.isArray(v) ? v : [v]).filter((x) => typeof x?.s === "string").map((x) => ({ s: x.s, n: typeof x.n === "string" ? x.n : "" }));
  } catch {
    return [];
  }
}
function writeSaved(c: Context, list: Saved[]) {
  const secure = new URL(c.req.url).protocol === "https:";
  if (!list.length) deleteCookie(c, SSO_COOKIE, { path: "/sso/" });
  else setCookie(c, SSO_COOKIE, JSON.stringify(list.slice(-5)), { path: "/sso/", httpOnly: true, secure, sameSite: "Lax", maxAge: 3600 });
}

/** 로그인 창으로 보낼 주소 (돌아올 화면은 쿠키에 기억) */
export function loginUrl(c: Context<{ Bindings: Env }>, next: string, signup = false): string {
  const state = randomB64u(18);
  const safe = next.startsWith("/") && !next.startsWith("//") ? next : "";
  writeSaved(c, [...readSaved(c), { s: state, n: safe }]);
  const origin = new URL(c.req.url).origin;
  const q = new URLSearchParams({ client: SERVICE_ID, state, origin });
  if (signup) q.set("signup", "1");
  return `${ssoHost(c.env)}/sso/authorize?${q}`;
}

/** 돌아왔을 때: 확인표를 확인하고 로그인. 성공하면 돌아갈 주소, 실패하면 오류 문구 */
export async function finishLogin(c: Context<{ Bindings: Env }>): Promise<{ next: string } | { error: string }> {
  const code = c.req.query("code") ?? "";
  const state = c.req.query("state") ?? "";
  const list = readSaved(c);
  const hit = list.find((x) => x.s === state) ?? null;
  if (hit) writeSaved(c, list.filter((x) => x !== hit));
  const accountId = hit && ssoReady(c.env) ? await verifySsoCode(c.env, code, state) : null;
  if (!accountId) return { error: "로그인 시간이 지났거나 잘못된 요청이에요. 다시 로그인해 주세요." };

  const status = await touchMember(c.env, accountId);
  if (status === null) return { error: "잠시 문제가 있어 로그인하지 못했어요. 조금 뒤 다시 시도해 주세요." };
  if (status !== "active") return { error: "탈퇴했거나 이용이 멈춘 계정이에요." };

  const token = randomB64u(32);
  const expiresAt = Date.now() + SESSION_DAYS * 86400_000;
  const ok = await createSession(c.env, {
    id: crypto.randomUUID(),
    accountId,
    tokenHash: await sha256Hex(token),
    userAgent: c.req.header("user-agent") ?? "",
    expiresAt,
  });
  if (!ok) return { error: "잠시 문제가 있어 로그인하지 못했어요. 조금 뒤 다시 시도해 주세요." };
  setCookie(c, SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: new URL(c.req.url).protocol === "https:",
    sameSite: "Lax",
    expires: new Date(expiresAt),
  });
  return { next: hit!.n || "/" };
}

/** 지금 로그인한 계정 id (쿠키가 없으면 DB 를 부르지 않음) */
export async function currentAccount(c: Context<{ Bindings: Env }>): Promise<string | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token || token.length > 200) return null;
  return sessionAccount(c.env, await sha256Hex(token));
}

export async function logout(c: Context<{ Bindings: Env }>): Promise<void> {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await deleteSession(c.env, await sha256Hex(token));
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}

/** 플레인서치 이용 그만두기 (같은 사이트에서 보낸 요청만) */
export async function leave(c: Context<{ Bindings: Env }>, accountId: string): Promise<boolean> {
  const origin = c.req.header("origin");
  if (origin && origin !== new URL(c.req.url).origin) return false;
  const ok = await leaveService(c.env, accountId);
  if (ok) deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return ok;
}
