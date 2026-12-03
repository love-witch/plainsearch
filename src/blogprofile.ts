// 네이버 블로그 결과의 아이콘을 "블로그 주인 프로필 사진"으로.
// 블로그마다 RSS(rss.blog.naver.com/{아이디}.xml)에 블로그 이름과 프로필 사진 주소가 들어 있다.
// 한 번 알아낸 것은 KV 에 30일 기억 (프로필 사진은 가끔 바뀌므로).
import type { Env, SearchResult } from "./types";
import { withinBudget, type Background } from "./budget";
import { decodeEntities } from "./format";

export type Profile = { name?: string; avatar?: string; author?: string };

/** 네이버 블로그 글 주소에서 블로그 아이디 */
export function naverBlogId(url: string): string | null {
  try {
    const u = new URL(url);
    if (!/^(?:m\.)?blog\.naver\.com$/.test(u.hostname)) return null;
    const q = u.searchParams.get("blogId");
    if (q) return /^[\w-]{2,40}$/.test(q) ? q : null;
    const first = u.pathname.split("/")[1] ?? "";
    if (!first || /\.naver$|^(?:PostView|PostList|prologue)/i.test(first)) return null;
    return /^[\w-]{2,40}$/.test(first) ? first : null;
  } catch {
    return null;
  }
}

/** 블로그 RSS 에서 이름·프로필 사진 */
export function parseRss(xml: string): Profile {
  const head = xml.split(/<item\b/i)[0];
  const text = (s?: string) => (s ? decodeEntities(s.replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : undefined);
  const image = head.match(/<image>[\s\S]*?<url>\s*([^<\s]+)\s*<\/url>/i)?.[1];
  const name = text(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  let avatar = text(image);
  if (avatar) avatar = avatar.replace(/^http:/, "https:");
  const author = text(xml.match(/<author>([\s\S]*?)<\/author>/i)?.[1]);
  return {
    name: name && name.length <= 40 ? name : undefined,
    avatar: avatar && /^https:\/\/[^\s"'<>]{8,300}$/.test(avatar) ? avatar : undefined,
    author: author && author.length <= 30 && !/^[\w.-]+$/.test(author) ? author : undefined,
  };
}

const UA = { "User-Agent": "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)", "Accept-Language": "ko-KR,ko;q=0.9" };

/** 블로그 첫 화면 HTML 에서 프로필 사진 (RSS 가 안 될 때) */
export function parseBlogHome(html: string): Profile {
  const avatar = html.match(/https:\/\/blogpfthumb-phinf\.pstatic\.net\/[^"'\s)<>\\]{4,250}/)?.[0];
  const name = html.match(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']{1,40})["']/i)?.[1];
  return { name: name ? decodeEntities(name).replace(/\s*:\s*네이버 블로그$/, "").trim() || undefined : undefined, avatar };
}

async function fetchProfile(id: string): Promise<Profile> {
  try {
    const res = await fetch(`https://rss.blog.naver.com/${id}.xml`, { headers: UA, signal: AbortSignal.timeout(1500) });
    if (res.ok) {
      const p = parseRss((await res.text()).slice(0, 20000));
      if (p.avatar) return p;
    }
  } catch {}
  const res = await fetch(`https://m.blog.naver.com/${id}`, { headers: UA, signal: AbortSignal.timeout(1500) });
  if (!res.ok) return {};
  return parseBlogHome((await res.text()).slice(0, 300000));
}

const keyOf = (id: string) => `bp:v3:${id}`;

/** 기억해 둔 프로필, 없으면 네이버에서 받아 기억 (약 0.8초) */
export async function getProfile(env: Env, id: string): Promise<Profile | null> {
  try {
    const hit = env.CACHE ? await env.CACHE.get<Profile>(keyOf(id), "json") : null;
    if (hit) return hit;
  } catch {}
  let p: Profile;
  try {
    p = await fetchProfile(id);
  } catch {
    return null; // 이번엔 못 받음 — 기억하지 않고 다음에 다시
  }
  if (env.CACHE) {
    try {
      // 사진을 찾았으면 30일, 못 찾았으면 하루만 기억하고 다시 시도
      await env.CACHE.put(keyOf(id), JSON.stringify(p), { expirationTtl: p.avatar ? 30 * 86400 : 86400 });
    } catch {}
  }
  return p;
}

/** 검색 화면: 기억해 둔 프로필만 바로 붙인다 (처음 보는 블로그는 화면의 /bp/{아이디} 사진이 받아 옴 — 화면을 기다리게 하지 않음) */
export async function attachBlogProfiles(env: Env, results: SearchResult[], bg?: Background): Promise<void> {
  if (!env.CACHE) return;
  const byId = new Map<string, SearchResult[]>();
  for (const r of results) {
    const k = blogKey(r.url);
    if (k) byId.set(k, [...(byId.get(k) ?? []), r]);
  }
  if (!byId.size) return;
  await withinBudget(
    [...byId].slice(0, 15).map(async ([id, rs]) => {
      let p: Profile | null = null;
      try {
        p = await env.CACHE!.get<Profile>(id.startsWith("t:") ? `tp:v1:${id.slice(2)}` : keyOf(id.slice(2)), "json");
      } catch {}
      if (!p || (!p.avatar && !p.name)) return;
      for (const r of rs) r.blog = { ...r.blog, name: r.blog?.name ?? p.name, author: r.blog?.author ?? p.author, avatar: p.avatar ?? r.blog?.avatar };
    }),
    300,
    bg,
  );
}

/** 티스토리 글 주소에서 블로그 아이디 (아이디.tistory.com) */
export function tistoryId(url: string): string | null {
  try {
    const m = new URL(url).hostname.match(/^([a-z0-9-]{2,40})\.tistory\.com$/i);
    return m && m[1] !== "www" ? m[1].toLowerCase() : null;
  } catch {
    return null;
  }
}

/** 블로그 이름·주인 이름 키 ('n:아이디' 네이버, 't:아이디' 티스토리) */
export function blogKey(url: string): string | null {
  const n = naverBlogId(url);
  if (n) return `n:${n}`;
  const t = tistoryId(url);
  return t ? `t:${t}` : null;
}

/** 티스토리 RSS 에서 블로그 이름·주인 (/rss: 채널 제목 = 블로그 이름, 글의 author = 주인) */
export function parseTistoryRss(xml: string): Profile {
  const text = (v?: string) => (v ? decodeEntities(v.replace(/^<!\[CDATA\[|\]\]>$/g, "")).trim() : undefined);
  const head = xml.split(/<item\b/i)[0];
  const name = text(head.match(/<title>([\s\S]*?)<\/title>/i)?.[1]);
  const raw = text(xml.match(/<author>([\s\S]*?)<\/author>/i)?.[1]) ?? text(head.match(/<managingEditor>([\s\S]*?)<\/managingEditor>/i)?.[1]);
  // "이메일 (이름)" 모양이면 이름만
  const author = raw?.replace(/^.*\((.+)\)$/, "$1").trim();
  return {
    name: name && name.length <= 40 ? name : undefined,
    author: author && author.length <= 30 && !/@/.test(author) && author !== name ? author : undefined,
  };
}

async function fetchTistory(id: string): Promise<Profile> {
  const res = await fetch(`https://${id}.tistory.com/rss`, { headers: UA, signal: AbortSignal.timeout(1500) });
  if (!res.ok) return {};
  return parseTistoryRss((await res.text()).slice(0, 30000));
}

/** 블로그 이름·주인 (네이버·티스토리), 기억해 둔 것 없으면 받아 와서 기억 */
export async function getBlogInfo(env: Env, key: string): Promise<Profile | null> {
  if (key.startsWith("n:")) return getProfile(env, key.slice(2));
  if (!key.startsWith("t:")) return null;
  const id = key.slice(2);
  const ck = `tp:v1:${id}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<Profile>(ck, "json") : null;
    if (hit) return hit;
  } catch {}
  let p: Profile;
  try {
    p = await fetchTistory(id);
  } catch {
    return null;
  }
  if (env.CACHE) {
    try {
      await env.CACHE.put(ck, JSON.stringify(p), { expirationTtl: p.name ? 30 * 86400 : 86400 });
    } catch {}
  }
  return p;
}
