/**
 * 나무위키·위키백과 결과를 네이버처럼: 요약 + 핵심 정보(장르·작가 …) + 목차 바로가기 + 대표 그림
 * 문서를 한 번 열어 정리해 두고 KV 에 3개월 기억 (처음 한 번만 조금 느림)
 */
import type { Env, SearchResult } from "./types";
import { withinBudget, type Background } from "./budget";

export interface WikiCard {
  facts: [string, string][];
  sections: { title: string; anchor: string }[];
  image?: string;
}

const FACT_LABELS = [
  "장르", "작가", "글", "그림", "원작", "감독", "각본", "출연", "주연", "연출", "극본", "제작",
  "출판사", "연재처", "연재 기간", "방송사", "방송 기간", "공개일", "개봉일", "국가", "회차", "플랫폼",
  "소속사", "데뷔", "출생", "국적", "직업", "본사", "설립", "분류", "위치", "개장",
  "활동 기간", "레이블", "멤버", "구성원", "데뷔곡", "팬덤",
];

const UA = "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)";
const text = (s: string) =>
  s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\[\d+\]/g, "").replace(/\s+/g, " ").trim();

export function isWiki(r: SearchResult): "namu" | "wikipedia" | null {
  if (/(^|\.)namu\.wiki$/.test(r.hostname) && /\/w\//.test(r.url)) return "namu";
  if (/^(ko\.)?(m\.)?wikipedia\.org$/.test(r.hostname.replace(/^ko\.m\./, "ko.")) && /\/wiki\//.test(r.url)) return "wikipedia";
  return null;
}

/** 표에서 '장르 | 궁중 로맨스' 같은 두 칸짜리 줄 뽑기 */
export function parseFacts(html: string, max = 3, only?: string[]): [string, string][] {
  const out: [string, string][] = [];
  for (const row of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = [...row[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/gi)].map((c) => text(c[1]));
    if (cells.length !== 2) continue;
    const [k, v] = cells;
    if (!(only ?? FACT_LABELS).includes(k) || !v || v.length > 60) continue;
    if (out.some(([kk]) => kk === k)) continue;
    out.push([k, v]);
    if (out.length >= max) break;
  }
  return out;
}

/** 나무위키 목차: <a id="s-1">1.</a> <span id="개요">개요</span> */
export function parseNamuSections(html: string): { title: string; anchor: string }[] {
  const out: { title: string; anchor: string }[] = [];
  const re = /id=["']s-(\d+)["'][^>]*>\s*\d+\.\s*<\/a>\s*(?:<[^>]+>\s*)*?<span[^>]*id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/span>/gi;
  for (const m of html.matchAll(re)) {
    const title = text(m[3]) || m[2];
    if (!title || title.length > 20 || /각주|둘러보기|관련 문서/.test(title)) continue;
    out.push({ title, anchor: `s-${m[1]}` });
    if (out.length >= 6) break;
  }
  if (out.length) return out;
  // 다른 모양일 때: 제목 칸(h2)의 '1. 개요' 글자로
  for (const m of html.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)) {
    const t = text(m[1]).replace(/\[편집\]$/, "").trim();
    const mm = t.match(/^(\d+)\.\s*(.{1,20})$/);
    if (!mm || /각주|둘러보기|관련 문서/.test(mm[2])) continue;
    out.push({ title: mm[2].trim(), anchor: `s-${mm[1]}` });
    if (out.length >= 6) break;
  }
  return out;
}

const ogImage = (html: string) =>
  html.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1] ??
  html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:image["']/i)?.[1];

async function fetchNamu(url: string): Promise<WikiCard | null> {
  const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9" }, signal: AbortSignal.timeout(2500) });
  if (!res.ok) return null;
  const html = (await res.text()).slice(0, 800_000);
  const img = ogImage(html);
  return { facts: parseFacts(html), sections: parseNamuSections(html), image: img && !/logo|namu-?wiki/i.test(img) ? img : undefined };
}

async function fetchWikipedia(url: string): Promise<WikiCard | null> {
  const title = decodeURIComponent(new URL(url).pathname.replace(/^\/wiki\//, ""));
  const api = `https://ko.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=sections|text&section=0&page=${encodeURIComponent(title)}`;
  const [lead, secs, sum] = await Promise.all([
    fetch(api, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(2500) }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(`https://ko.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=sections&page=${encodeURIComponent(title)}`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(2500),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    fetch(`https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(2500) })
      .then((r) => (r.ok ? r.json() : null)).catch(() => null),
  ]);
  const sections = ((secs as { parse?: { sections?: { toclevel: number; line: string; anchor: string }[] } })?.parse?.sections ?? [])
    .filter((s) => s.toclevel === 1 && !/각주|참고|외부 링크|같이 보기|출처/.test(s.line))
    .slice(0, 6)
    .map((s) => ({ title: text(s.line), anchor: s.anchor }));
  const html = (lead as { parse?: { text?: string } })?.parse?.text ?? "";
  const image = (sum as { thumbnail?: { source?: string } })?.thumbnail?.source;
  return { facts: parseFacts(html), sections, image };
}

/** 위키 결과마다 카드를 붙임 (KV 에 있으면 바로, 없으면 최대 2개까지 열어 봄) */
export async function attachWikiCards(env: Env, results: SearchResult[], bg?: Background): Promise<void> {
  const targets = results.filter((r) => isWiki(r)).slice(0, 3);
  // 0.6초 안에 준비된 것만 이번 화면에, 나머지는 뒤에서 정리해 다음 검색부터
  await withinBudget(
    targets.map(async (r, i) => {
      const key = `wiki:v1:${r.url}`;
      let card: WikiCard | null = null;
      try {
        card = env.CACHE ? await env.CACHE.get<WikiCard>(key, "json") : null;
      } catch {}
      if (!card && i < 2) {
        try {
          card = isWiki(r) === "namu" ? await fetchNamu(r.url) : await fetchWikipedia(r.url);
        } catch (e) {
          console.error("wiki", r.url, e);
        }
        if (env.CACHE) {
          try {
            await env.CACHE.put(key, JSON.stringify(card ?? { facts: [], sections: [] }), { expirationTtl: 90 * 86400 } /* 3개월 */);
          } catch {}
        }
      }
      if (card && (card.facts.length || card.sections.length || card.image)) r.wiki = card;
    }),
    600,
    bg,
  );
}
