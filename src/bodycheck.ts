import { adScore, HIDE_THRESHOLD } from "./filter";
import type { Env, HiddenItem, SearchResult } from "./types";
import { withinBudget, type Background } from "./budget";

/**
 * 블로그·커뮤니티 글은 요약만으로는 광고 여부를 알 수 없다.
 * ("소정의 원고료…" 같은 문구는 보통 본문 맨 아래에 있음)
 * 그래서 개인경험 섹션 결과는 본문을 직접 열어 확인한다. 판정은 URL별로 6개월 캐시.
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
  /** 본문 사진 (네이버처럼 결과 아래에 여러 장) */
  images?: string[];
  /** 블로그 이름·작성자·프로필 사진 */
  blog?: BlogMeta;
}

export interface BlogMeta {
  name?: string;
  author?: string;
  avatar?: string;
}

const pick = (html: string, res: RegExp[], max = 40): string | undefined => {
  for (const re of res) {
    const m = html.match(re)?.[1];
    if (m) {
      const v = m.replace(/\\u([0-9a-f]{4})/gi, (_x, h) => String.fromCharCode(parseInt(h, 16))).replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
      if (v && v.length <= max) return v;
    }
  }
  return undefined;
};
const meta = (name: string) => [
  new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']+)["']`, "i"),
  new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${name}["']`, "i"),
];

/** 블로그 본문 HTML 에서 블로그 이름·작성자·프로필 사진 (네이버 블로그·티스토리·그 밖) */
export function extractBlogMeta(html: string): BlogMeta {
  const name = pick(html, [
    ...meta("naver:blog:title"),
    /"blogName"\s*:\s*"([^"]{1,40})"/,
    /class=["'][^"']*blog_name[^"']*["'][^>]*>\s*([^<]{1,40})</,
    ...meta("og:site_name"),
  ]);
  const author = pick(html, [
    ...meta("naver:blog:nickname"),
    /"nickName"\s*:\s*"([^"]{1,40})"/,
    ...meta("by"),
    ...meta("article:author"),
    ...meta("author"),
  ]);
  const avatar = pick(html, [...meta("naver:blog:profile_image"), /"profileImage(?:Url)?"\s*:\s*"(https?:[^"]{1,200})"/, /(https:\/\/blogpfthumb-phinf\.pstatic\.net\/[^"'\s)<>]{4,200})/], 300);
  const generic = /^(네이버 ?블로그|naver blog|티스토리|tistory|브런치|brunch)$/i;
  return {
    name: name && !generic.test(name) ? name : undefined,
    author: author && author !== name ? author : undefined,
    avatar: avatar && /^https:/.test(avatar) && avatar.length < 300 ? avatar : undefined,
  };
}

/** 업체가 운영하는 블로그 같은 이름 (공식·스토어·샵 …) */
const BUSINESS_BLOG = /스토어|store|샵|shop|몰\b|mall|컴퍼니|company|주식회사|\(주\)|브랜드|brand|대리점|본사|도매|쇼핑/i;
export function isBusinessBlog(b?: BlogMeta): boolean {
  return !!b && BUSINESS_BLOG.test(`${b.name ?? ""} ${b.author ?? ""}`);
}

/** 블로그·카페 사진 서버 (아이콘·스티커·프로필 사진은 제외) */
const PHOTO_HOST = /^(?:postfiles|blogfiles|mblogthumb-phinf|cafeptthumb-phinf|post-phinf)\.pstatic\.net$|^(?:blog\.kakaocdn\.net|img1\.daumcdn\.net|t1\.daumcdn\.net)$/;
const SKIP = /sticker|emoticon|emoji|icon|logo|profile|sprite|blank|spacer|static\/|\.gif(?:$|\?)|storep-phinf|blogpfthumb/i;

/** 본문 HTML 에서 사진 주소 뽑기 (최대 4장, 같은 사진 한 번) */
export function extractImages(html: string, baseUrl: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const re = /<img\b[^>]*?(?:data-lazy-src|data-src|data-original|src)\s*=\s*["']([^"']+)["'][^>]*>/gi;
  for (const m of html.matchAll(re)) {
    let src = m[1].replace(/&amp;/g, "&");
    try {
      const u = new URL(src, baseUrl);
      if (u.protocol !== "https:" && u.protocol !== "http:") continue;
      if (!PHOTO_HOST.test(u.hostname) || SKIP.test(u.pathname + u.search)) continue;
      u.protocol = "https:";
      // 네이버 사진은 작은 크기로 (빠르게)
      if (u.hostname.endsWith("pstatic.net")) u.searchParams.set("type", "w400");
      src = u.toString();
    } catch {
      continue;
    }
    const key = src.split("?")[0];
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(src);
    if (out.length >= 4) break;
  }
  return out;
}

/** 본문 HTML로 광고 여부 판정 */
export function judgeBody(html: string, boost = 0): Verdict {
  const platform = html.match(PLATFORM_RE);
  if (platform) return { ad: true, reason: `본문에 체험단·제휴 링크 (${platform[0]})` };
  const text = htmlToText(html);
  // 광고 표시는 대개 글 끝에 있으므로 끝 3000자 + 앞 1500자를 본다
  const sample = text.length > 4500 ? text.slice(0, 1500) + " " + text.slice(-3000) : text;
  const score = Math.min(1, adScore({ title: "", description: sample }) + boost);
  if (score >= HIDE_THRESHOLD)
    return { ad: true, reason: boost ? `업체 블로그 + 광고 신호 (점수 ${score})` : `본문 광고·협찬 표시 (점수 ${score})` };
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
    const blog = extractBlogMeta(html);
    // 업체 블로그(공식·스토어·샵 …)는 광고 점수를 0.5 올림 — 다른 신호가 조금만 있어도 거름
    const v = judgeBody(html, isBusinessBlog(blog) ? 0.5 : 0);
    if (blog.name || blog.author || blog.avatar) v.blog = blog;
    if (!v.ad) v.images = extractImages(html, res.url || url);
    return v;
  } catch {
    return null;
  }
}

/** 한 글의 판정 (기억해 둔 것, 없으면 본문을 열어 확인하고 6개월 기억) */
export async function verdictFor(env: Env, url: string): Promise<Verdict | null> {
  const key = `body:v3:${url}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<Verdict>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const v = await fetchVerdict(url);
  if (v && env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(v), { expirationTtl: 180 * 24 * 3600 });
    } catch {}
  }
  return v;
}

/** 개인경험 결과 본문을 확인해 광고 글을 골라낸다 */
export async function checkBodies(
  env: Env,
  items: SearchResult[],
  bg?: Background,
): Promise<{ kept: SearchResult[]; hiddenItems: HiddenItem[] }> {
  const targets = items.filter((r) => r.section === "experience").slice(0, MAX_CHECKS);
  const verdicts = new Map<string, Verdict>();
  // 0.7초 안에 확인된 것만 이번 화면에 쓰고, 나머지는 뒤에서 확인해 기억 (다음 검색부터 적용)
  await withinBudget(
    targets.map(async (r) => {
      const key = `body:v3:${r.url}`; // v3: 블로그 이름·작성자
      let v: Verdict | null = null;
      try {
        v = env.CACHE ? await env.CACHE.get<Verdict>(key, "json") : null;
      } catch {}
      if (!v) {
        v = await fetchVerdict(r.url);
        if (v && env.CACHE) {
          try {
            await env.CACHE.put(key, JSON.stringify(v), { expirationTtl: 180 * 24 * 3600 } /* 광고 판정 6개월 */);
          } catch {}
        }
      }
      if (v) verdicts.set(r.url, v);
    }),
    700,
    bg,
  );
  const kept: SearchResult[] = [];
  const hiddenItems: HiddenItem[] = [];
  for (const r of items) {
    const v = verdicts.get(r.url);
    if (v?.ad) hiddenItems.push({ title: r.title, url: r.url, reason: v.reason });
    // 아직 확인 못 한 개인경험 글은 표시해 두고, 화면이 뜬 뒤 브라우저가 마저 확인 (탭마다 결과가 달라지지 않게)
    else kept.push(v ? { ...r, ...(v.images?.length ? { images: v.images } : {}), ...(v.blog ? { blog: v.blog } : {}) } : r.section === "experience" ? { ...r, unchecked: true } : r);
  }
  return { kept, hiddenItems };
}
