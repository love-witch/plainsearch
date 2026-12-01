import { adScore, HIDE_THRESHOLD } from "./filter";
import type { Env, HiddenItem, SearchResult } from "./types";

/**
 * 블로그·커뮤니티 글은 요약만으로는 광고 여부를 알 수 없다.
 * ("소정의 원고료…" 같은 문구는 보통 본문 맨 아래에 있음)
 * 그래서 개인경험 섹션 결과는 본문을 직접 열어 확인한다. 판정은 URL별로 7일 캐시.
 */

/** 체험단·리뷰 플랫폼 (본문에 이 주소의 배너·링크가 있으면 광고 글) */
const REVIEW_PLATFORMS = [
  "revu.net", "reviewnote.co.kr", "dinnerqueen.net", "mrblog.net", "seoulouba.co.kr",
  "storyn.kr", "tble.kr", "reviewplace.co.kr", "ringble.co.kr", "cometoplay.kr",
  "gangnam-review.net", "popomon.com", "4blog.net", "chvu.co.kr", "modublog.co.kr",
  "link.coupang.com", "coupa.ng",
];
const PLATFORM_RE = new RegExp(REVIEW_PLATFORMS.map((h) => h.replace(/\./g, "\\.")).join("|"), "i");

const MAX_CHECKS = 12;
const TIMEOUT_MS = 2500;
const MAX_HTML = 400_000;

/** 네이버 블로그는 본문이 iframe 안에 있어서 모바일 주소로 연다 */
export function bodyUrl(url: string): string {
  const m = url.match(/^https?:\/\/(?:m\.)?blog\.naver\.com\/([^/?#]+)\/(\d+)/);
  if (m) return `https://m.blog.naver.com/${m[1]}/${m[2]}`;
  const q = url.match(/^https?:\/\/(?:m\.)?blog\.naver\.com\/PostView\.n(?:hn|aver)\?.*blogId=([^&]+).*logNo=(\d+)/);
  if (q) return `https://m.blog.naver.com/${q[1]}/${q[2]}`;
  return url;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export interface Verdict {
  ad: boolean;
  reason: string;
}

/** 본문 HTML로 광고 여부 판정 */
export function judgeBody(html: string): Verdict {
  const platform = html.match(PLATFORM_RE);
  if (platform) return { ad: true, reason: `본문에 체험단·제휴 링크 (${platform[0]})` };
  const text = htmlToText(html);
  // 광고 표시는 대개 글 끝에 있으므로 끝 3000자 + 앞 1500자를 본다
  const sample = text.length > 4500 ? text.slice(0, 1500) + " " + text.slice(-3000) : text;
  const score = adScore({ title: "", description: sample });
  if (score >= HIDE_THRESHOLD) return { ad: true, reason: `본문 광고·협찬 표시 (점수 ${score})` };
  return { ad: false, reason: "" };
}

async function fetchVerdict(url: string): Promise<Verdict | null> {
  try {
    const res = await fetch(bodyUrl(url), {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)",
        "Accept-Language": "ko-KR,ko;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return null;
    const html = (await res.text()).slice(0, MAX_HTML);
    return judgeBody(html);
  } catch {
    return null;
  }
}

/** 개인경험 결과 본문을 확인해 광고 글을 골라낸다 */
export async function checkBodies(
  env: Env,
  items: SearchResult[],
): Promise<{ kept: SearchResult[]; hiddenItems: HiddenItem[] }> {
  const targets = items.filter((r) => r.section === "experience").slice(0, MAX_CHECKS);
  const verdicts = new Map<string, Verdict>();
  await Promise.all(
    targets.map(async (r) => {
      const key = `body:v1:${r.url}`;
      let v: Verdict | null = null;
      try {
        v = env.CACHE ? await env.CACHE.get<Verdict>(key, "json") : null;
      } catch {}
      if (!v) {
        v = await fetchVerdict(r.url);
        if (v && env.CACHE) {
          try {
            await env.CACHE.put(key, JSON.stringify(v), { expirationTtl: 7 * 24 * 3600 });
          } catch {}
        }
      }
      if (v) verdicts.set(r.url, v);
    }),
  );
  const kept: SearchResult[] = [];
  const hiddenItems: HiddenItem[] = [];
  for (const r of items) {
    const v = verdicts.get(r.url);
    if (v?.ad) hiddenItems.push({ title: r.title, url: r.url, reason: v.reason });
    else kept.push(r);
  }
  return { kept, hiddenItems };
}
