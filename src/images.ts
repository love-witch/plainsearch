import { noteBrave } from "./db";
// 이미지 탭 — Brave 이미지 검색 (이미지 탭을 열 때만 요청 1번, 하루 기억)
import type { Env } from "./types";
import { hostnameOf, isBlocked, shopScore } from "./filter";
import { decodeEntities } from "./format";

export interface ImageItem { title: string; page: string; src: string; host: string; w?: number; h?: number }

interface BraveImage {
  title?: string;
  url?: string;
  source?: string;
  thumbnail?: { src?: string; width?: number; height?: number };
  properties?: { url?: string; width?: number; height?: number };
}

export async function searchImages(env: Env, query: string, bg?: (p: Promise<unknown>) => void): Promise<{ items: ImageItem[]; hidden: number }> {
  const q = query.trim();
  const key = `img:v1:${q.toLowerCase()}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<{ items: ImageItem[]; hidden: number }>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  if (!env.BRAVE_API_KEY) return { items: [], hidden: 0 };
  const params = new URLSearchParams({ q, country: "KR", search_lang: "ko", count: "60", safesearch: "strict" });
  const res = await fetch(`https://api.search.brave.com/res/v1/images/search?${params}`, {
    headers: { Accept: "application/json", "X-Subscription-Token": env.BRAVE_API_KEY },
    signal: AbortSignal.timeout(3500),
  });
  bg?.(noteBrave(env, "images", res).catch(() => {}));
  if (!res.ok) throw new Error(`Brave images ${res.status}`);
  const list = ((await res.json()) as { results?: BraveImage[] }).results ?? [];
  let hidden = 0;
  const seen = new Set<string>();
  const items: ImageItem[] = [];
  for (const i of list) {
    const page = i.url ?? "";
    const src = i.thumbnail?.src;
    if (!page || !src || seen.has(src)) continue;
    seen.add(src);
    const title = decodeEntities(i.title ?? "");
    // 쇼핑몰 상품 사진은 다른 결과처럼 거름
    if (isBlocked(page) || shopScore({ title, description: "" }) >= 0.6) {
      hidden++;
      continue;
    }
    items.push({ title, page, src, host: hostnameOf(page).replace(/^www\./, ""), w: i.properties?.width ?? i.thumbnail?.width, h: i.properties?.height ?? i.thumbnail?.height });
  }
  const out = { items, hidden };
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(out), { expirationTtl: 86400 });
    } catch {}
  }
  return out;
}
