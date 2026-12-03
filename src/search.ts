import { braveSearch } from "./brave";
import { checkBodies } from "./bodycheck";
import { filterResults } from "./filter";
import { mockResults } from "./mock";
import { SECTIONS, type Env, type RawResult, type SearchResponse, type SearchResult, type Section } from "./types";

export function normalizeQuery(q: string): string {
  return q.normalize("NFC").replace(/\s+/g, " ").trim().slice(0, 200);
}

const CACHE_VERSION = "v4"; // v4: 로고·기본 그림 썸네일 빼기
export const MAX_PAGE = 10;

/** 캐시 → (없으면) Brave → 필터 → 섹션별로 묶기 */
export async function runSearch(env: Env, rawQuery: string, page = 1): Promise<SearchResponse> {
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
      : await braveSearch(query, env.BRAVE_API_KEY!, { offset: page - 1 });
    if (env.CACHE) {
      const ttl = Math.max(60, Number(env.CACHE_TTL_SECONDS ?? 3600));
      // 원본 결과를 저장해 두면 필터 규칙을 바꿔도 캐시를 그대로 쓸 수 있다
      await env.CACHE.put(cacheKey, JSON.stringify(got), { expirationTtl: ttl });
    }
  }
  const raw = got.results;

  const first = filterResults(raw);
  // 개인경험(블로그·커뮤니티) 글은 본문을 열어 광고 표시를 확인 (가짜 결과일 때는 생략)
  const body = mock ? { kept: first.kept, hiddenItems: [] } : await checkBodies(env, first.kept);
  const kept = body.kept;
  const hiddenItems = [...first.hiddenItems, ...body.hiddenItems];
  const hidden = first.hidden + body.hiddenItems.length;
  const sections: Partial<Record<Section, SearchResult[]>> = {};
  for (const s of SECTIONS) {
    const list = kept.filter((r) => r.section === s);
    if (list.length) sections[s] = list;
  }
  return { query, sections, hidden, hiddenItems, rawCount: raw.length, cached, page, more: got.more && page < MAX_PAGE };
}
