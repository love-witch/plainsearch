import { decodeEntities } from "./format";
import type { RawResult } from "./types";

const ENDPOINT = "https://api.search.brave.com/res/v1/web/search";

interface BraveWebItem {
  title?: string;
  url?: string;
  description?: string;
  extra_snippets?: string[];
  age?: string;
  profile?: { name?: string };
  thumbnail?: { src?: string; original?: string; logo?: boolean };
}

interface BraveResponse {
  query?: { more_results_available?: boolean };
  web?: { results?: BraveWebItem[] };
  news?: { results?: BraveWebItem[] };
  videos?: { results?: BraveWebItem[] };
}

/** HTML 태그(<strong> 등)와 엔티티를 걷어 낸다 */
export function stripTags(s = ""): string {
  return decodeEntities(s.replace(/<[^>]+>/g, "")).trim();
}

/** 주소로 보아 사이트 공통 그림(로고·기본 공유 이미지)인 것 */
export function isGenericImage(url?: string): boolean {
  if (!url) return false;
  return /logo|favicon|og[_-]?(?:image|img|default)|default[_-]?(?:og|share|thumb|img)|share[_-]?(?:image|img)|sns[_-]?(?:image|img)|meta[_-]?image|apple-touch|\/common\//i.test(url);
}

function toRaw(items: BraveWebItem[] | undefined, source: RawResult["source"]): RawResult[] {
  return (items ?? [])
    .filter((i) => i.url && i.title)
    .map((i) => ({
      title: stripTags(i.title),
      url: i.url!,
      description: stripTags(i.description),
      extraSnippets: i.extra_snippets?.map((s) => stripTags(s)),
      siteName: i.profile?.name,
      age: i.age,
      // 사이트 로고·공유용 기본 그림은 본문과 상관없으니 받지 않음
      thumbnail: i.thumbnail?.logo || isGenericImage(i.thumbnail?.original) ? undefined : i.thumbnail?.src,
      source,
    }));
}

export interface BraveOptions {
  country?: string; // KR
  lang?: string; // ko
  count?: number; // 최대 20
  offset?: number;
  /** 응답을 받으면 (사용량 기록용) */
  onResponse?: (res: Response) => void;
}

export async function braveSearch(
  query: string,
  apiKey: string,
  opts: BraveOptions = {},
): Promise<{ results: RawResult[]; more: boolean }> {
  const params = new URLSearchParams({
    q: query,
    country: opts.country ?? "KR",
    search_lang: opts.lang ?? "ko",
    ui_lang: "ko-KR",
    count: String(opts.count ?? 20),
    offset: String(opts.offset ?? 0),
    result_filter: "web,news,videos",
    extra_snippets: "true",
    safesearch: "moderate",
  });
  const res = await fetch(`${ENDPOINT}?${params}`, {
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip",
      "X-Subscription-Token": apiKey,
    },
    signal: AbortSignal.timeout(3500),
  });
  try {
    opts.onResponse?.(res);
  } catch {}
  if (!res.ok) {
    throw new Error(`Brave API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const data = (await res.json()) as BraveResponse;
  return {
    results: [...toRaw(data.web?.results, "web"), ...toRaw(data.news?.results, "news"), ...toRaw(data.videos?.results, "web")],
    more: data.query?.more_results_available ?? false,
  };
}
