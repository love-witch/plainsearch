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
  thumbnail?: { src?: string };
}

interface BraveResponse {
  query?: { more_results_available?: boolean };
  web?: { results?: BraveWebItem[] };
  news?: { results?: BraveWebItem[] };
}

/** HTML 태그(<strong> 등)와 엔티티를 걷어 낸다 */
export function stripTags(s = ""): string {
  return decodeEntities(s.replace(/<[^>]+>/g, "")).trim();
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
      thumbnail: i.thumbnail?.src,
      source,
    }));
}

export interface BraveOptions {
  country?: string; // KR
  lang?: string; // ko
  count?: number; // 최대 20
  offset?: number;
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
    result_filter: "web,news",
    extra_snippets: "true",
    safesearch: "moderate",
  });
  const res = await fetch(`${ENDPOINT}?${params}`, {
    headers: {
      Accept: "application/json",
      "Accept-Encoding": "gzip",
      "X-Subscription-Token": apiKey,
    },
  });
  if (!res.ok) {
    throw new Error(`Brave API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const data = (await res.json()) as BraveResponse;
  return {
    results: [...toRaw(data.web?.results, "web"), ...toRaw(data.news?.results, "news")],
    more: data.query?.more_results_available ?? false,
  };
}
