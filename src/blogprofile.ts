// 네이버 블로그 결과의 아이콘을 "블로그 주인 프로필 사진"으로.
// 블로그마다 RSS(rss.blog.naver.com/{아이디}.xml)에 블로그 이름과 프로필 사진 주소가 들어 있다.
// 한 번 알아낸 것은 KV 에 30일 기억 (프로필 사진은 가끔 바뀌므로).
import type { Env, SearchResult } from "./types";
import { withinBudget, type Background } from "./budget";
import { decodeEntities } from "./format";

type Profile = { name?: string; avatar?: string };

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
  return {
    name: name && name.length <= 40 ? name : undefined,
    avatar: avatar && /^https:\/\/[^\s"'<>]{8,300}$/.test(avatar) ? avatar : undefined,
  };
}

async function fetchProfile(id: string): Promise<Profile> {
  const res = await fetch(`https://rss.blog.naver.com/${id}.xml`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)" },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) return {};
  return parseRss((await res.text()).slice(0, 20000));
}

export async function attachBlogProfiles(env: Env, results: SearchResult[], bg?: Background): Promise<void> {
  const byId = new Map<string, SearchResult[]>();
  for (const r of results) {
    const id = naverBlogId(r.url);
    if (id) byId.set(id, [...(byId.get(id) ?? []), r]);
  }
  if (!byId.size) return;
  await withinBudget(
    [...byId].slice(0, 12).map(async ([id, rs]) => {
      const key = `bp:v1:${id}`;
      let p: Profile | null = null;
      try {
        p = env.CACHE ? await env.CACHE.get<Profile>(key, "json") : null;
      } catch {}
      if (!p) {
        try {
          p = await fetchProfile(id);
        } catch {
          return; // 이번엔 못 받음 — 기억하지 않고 다음에 다시
        }
        if (env.CACHE) {
          try {
            await env.CACHE.put(key, JSON.stringify(p), { expirationTtl: 30 * 86400 });
          } catch {}
        }
      }
      for (const r of rs) {
        if (!p.avatar && !p.name) continue;
        r.blog = { ...r.blog, name: r.blog?.name ?? p.name, avatar: p.avatar ?? r.blog?.avatar };
      }
    }),
    400,
    bg,
  );
}
