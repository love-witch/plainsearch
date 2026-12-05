import { noteBrave } from "./db";
import { braveSearch } from "./brave";
import { checkBodies } from "./bodycheck";
import type { Background } from "./budget";
import { filterResults } from "./filter";
import { mockResults } from "./mock";
import { SECTIONS, type Env, type RawResult, type SearchResponse, type SearchResult, type Section } from "./types";

/**
 * 공식 사이트 같으면 true: 사이트 첫 화면(주소 경로가 거의 없음)이고,
 * 제목·사이트 이름이 검색어와 두 글자 이상 겹침 (예: '삼양라면' → '삼양식품' 첫 화면)
 */
export function looksOfficial(r: SearchResult, query: string): boolean {
  if (r.section !== "website" || r.wiki) return false;
  let path = "/";
  try {
    path = new URL(r.url).pathname.replace(/\/(index|main|home)\.(html?|php|jsp|asp)$/i, "/");
  } catch {}
  const depth = path.split("/").filter(Boolean).length;
  if (depth > 1 || /^(?:namu\.wiki|.*wikipedia\.org)$/.test(r.hostname)) return false;
  const q = query.replace(/\s+/g, "").toLowerCase();
  const name = `${r.title} ${r.siteName ?? ""}`.replace(/\s+/g, "").toLowerCase();
  for (let i = 0; i + 2 <= q.length; i++) if (name.includes(q.slice(i, i + 2))) return true;
  return false;
}

export function normalizeQuery(q: string): string {
  return q.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 200);
}

const CACHE_VERSION = "v5"; // v5: 유튜브 등 영상 결과 포함
export const MAX_PAGE = 10;

/** 캐시 → (없으면) Brave → 필터 → 섹션별로 묶기 */
export async function runSearch(env: Env, rawQuery: string, page = 1, bg?: Background): Promise<SearchResponse> {
  const query = normalizeQuery(rawQuery);
  page = Math.min(MAX_PAGE, Math.max(1, Math.floor(page) || 1));
  const mock = env.MOCK_SEARCH === "true" || !env.BRAVE_API_KEY;
  const cacheKey = `${CACHE_VERSION}:kr:${mock ? "mock:" : ""}p${page}:${query.toLowerCase()}`;

  let got: { results: RawResult[]; more: boolean } | null = null;
  let cached = false;
  if (env.CACHE) {
    got = await env.CACHE.get<{ results: RawResult[]; more: boolean }>(cacheKey, "json");
    cached = got !== null;
  }
  if (!got) {
    got = mock
      ? { results: page === 1 ? mockResults(query) : [], more: false }
      : await braveSearch(query, env.BRAVE_API_KEY!, { offset: page - 1, onResponse: (res) => bg?.(noteBrave(env, "web", res).catch(() => {})) });
    if (env.CACHE) {
      const ttl = Math.max(60, Number(env.CACHE_TTL_SECONDS ?? 86400));
      // 원본 결과를 저장해 두면 필터 규칙을 바꿔도 캐시를 그대로 쓸 수 있다
      await env.CACHE.put(cacheKey, JSON.stringify(got), { expirationTtl: ttl });
    }
  }
  const raw = got.results;

  const first = filterResults(raw, [], query);
  // 개인경험(블로그·커뮤니티) 글은 본문을 열어 광고 표시를 확인 (가짜 결과일 때는 생략)
  const body = mock ? { kept: first.kept, hiddenItems: [] } : await checkBodies(env, first.kept, bg);
  const kept = body.kept;
  const hiddenItems = [...first.hiddenItems, ...body.hiddenItems];
  const hidden = first.hidden + body.hiddenItems.length;
  const sections: Partial<Record<Section, SearchResult[]>> = {};
  for (const s of SECTIONS) {
    let list = kept.filter((r) => r.section === s);
    // 웹사이트는 공식 사이트(첫 화면)를 맨 위로
    if (s === "website") list = [...list.filter((r) => looksOfficial(r, query)), ...list.filter((r) => !looksOfficial(r, query))];
    if (list.length) sections[s] = list;
  }
  return { query, sections, hidden, hiddenItems, rawCount: raw.length, cached, page, more: got.more && page < MAX_PAGE };
}

const PER_PAGE = 10;
const MAX_SCAN = 3; // 섹션 보기에서 Brave 를 최대 몇 쪽까지 훑을지

/**
 * 섹션(웹사이트·뉴스 …)을 골랐을 때: Brave 여러 쪽에서 그 섹션 결과만 모아 10개씩 나눠 보여 줌.
 * 그래서 '결과 없음'인데 2쪽에 결과가 있는 일이 없다.
 */
export async function runSearchFor(
  env: Env,
  rawQuery: string,
  section: Section | "all",
  page = 1,
  bg?: Background,
): Promise<SearchResponse> {
  if (section === "all") return runSearch(env, rawQuery, page, bg);
  page = Math.min(MAX_PAGE, Math.max(1, Math.floor(page) || 1));
  const need = page * PER_PAGE + 1;
  const seen = new Set<string>();
  const collected: SearchResult[] = [];
  const hiddenItems: SearchResponse["hiddenItems"] = [];
  let hidden = 0, rawCount = 0, cached = true, more = true, bravePage = 1, query = normalizeQuery(rawQuery);
  // 여러 쪽을 한꺼번에(3쪽씩) 받아 기다리는 시간을 줄임
  while (collected.length < need && more && bravePage <= MAX_SCAN) {
    const pages = [];
    for (let p = bravePage; p < bravePage + 3 && p <= MAX_SCAN; p++) pages.push(p);
    const got = await Promise.allSettled(pages.map((p) => runSearch(env, rawQuery, p, bg)));
    if (got[0].status === "rejected" && bravePage === 1) throw got[0].reason;
    let stop = false;
    for (const g of got) {
      if (g.status === "rejected") { stop = true; break; } // 뒤쪽 페이지에서 실패하면 모은 것까지만
      const r = g.value;
      query = r.query;
      for (const it of r.sections[section] ?? []) {
        if (seen.has(it.url)) continue;
        seen.add(it.url);
        collected.push(it);
      }
      hidden += r.hidden;
      hiddenItems.push(...r.hiddenItems);
      rawCount += r.rawCount;
      cached &&= r.cached;
      more = r.more;
      if (!more) break;
    }
    if (stop) break;
    bravePage += pages.length;
  }
  // 큰 검색어(삼성전자 등)는 앞쪽 결과가 공식·뉴스로 꽉 차서 블로그가 안 나옴 →
  // 개인경험 탭에서 모자라면 '후기'·'블로그'를 붙인 검색에서 개인경험 글을 더 모은다 (검색어 표시는 그대로)
  if (section === "experience" && collected.length < need) {
    const extra = await Promise.allSettled(
      [runSearch(env, `${query} 후기`, 1, bg)], // Brave 요청 1번만 더 (사용량 아끼기)
    );
    for (const g of extra) {
      if (g.status !== "fulfilled") continue;
      for (const it of g.value.sections.experience ?? []) {
        if (seen.has(it.url)) continue;
        seen.add(it.url);
        collected.push(it);
      }
      hidden += g.value.hidden;
      hiddenItems.push(...g.value.hiddenItems);
    }
  }
  const list = collected.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  return {
    query,
    sections: list.length ? { [section]: list } : {},
    hidden,
    hiddenItems,
    rawCount,
    cached,
    page,
    more: collected.length > page * PER_PAGE && page < MAX_PAGE,
  };
}
