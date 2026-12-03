import type { HiddenItem, RawResult, SearchResult, Section } from "./types";

/** 통째로 빼는 도메인: 쇼핑·마켓 상품 페이지 */
const BLOCKED_HOSTS = [
  // 쇼핑·마켓
  "smartstore.naver.com", "brand.naver.com", "shopping.naver.com", "search.shopping.naver.com",
  "coupang.com", "gmarket.co.kr", "auction.co.kr", "11st.co.kr", "ssg.com", "lotteon.com",
  "wemakeprice.com", "tmon.co.kr", "interpark.com", "musinsa.com", "aliexpress.com",
  "temu.com", "amazon.com", "ebay.com", "kurly.com", "ohou.se",
  // 온라인으로만 파는 곳 (실제 매장이 있는 코스트코·이마트·홈플러스 등은 매장 안내가 나오도록 상품 페이지만 거름)
  "lottemartzetta.com", "gsshop.com",
  "cjonmall.com", "hmall.com", "lotteimall.com", "nsmall.com", "akmall.com", "29cm.co.kr", "wconcept.co.kr",
  "zigzag.kr", "a-bly.com", "danawa.com", "enuri.com", "bunjang.co.kr", "joongna.com", "halfclub.com",
  "shinsegaemall.ssg.com", "kakao.gift",
  // 콘텐츠 농장·자동생성이 많은 곳 (계속 보강)
  "pinterest.com", "pinterest.co.kr",
];

/** URL 경로로 거르는 패턴 (도메인은 살리고 일부 페이지만 제외) */
const BLOCKED_PATHS: RegExp[] = [
  /instagram\.com\/(p|reel)\//,
  /facebook\.com\/.*\/videos\//,
  /\/(product|products|goods|item)s?\/\d+/i,
  // 상품 번호가 붙은 상품 페이지
  /\/(product|products|goods|item|items|p)\/[A-Za-z]*\d{6,}/i,
  /[?&](goodsNo|goods_no|itemId|item_id|productId|product_id|prdNo|prd_no|pdNo)=/i,
];

/** 상품 판매 페이지 신호 (제목·요약) */
const SHOP_SIGNALS: [RegExp, number][] = [
  [/장바구니|바로\s*구매|구매하기|주문하기/, 0.5],
  [/상품\s*(고시\s*정보|정보\s*고시|판매\s*코드|품목\s*코드|번호)/, 0.7],
  [/(무료\s*배송|배송비|당일\s*배송|새벽\s*배송)/, 0.4],
  [/\d{1,3}(,\d{3})+\s*원/, 0.3],
  [/\d+\s*(g|kg|ml|l|개입|입|팩|봉|개)\s*[x×*]\s*\d+/i, 0.6],
  [/정가|판매가|할인가|최저가/, 0.4],
];

/** 상품 판매 페이지 같으면 0~1 */
export function shopScore(r: Pick<RawResult, "title" | "description" | "extraSnippets">): number {
  const text = [r.title, r.description, ...(r.extraSnippets ?? [])].join(" ");
  let score = 0;
  for (const [re, w] of SHOP_SIGNALS) if (re.test(text)) score += w;
  return Math.min(1, Math.round(score * 100) / 100);
}

/** 개인경험 섹션으로 보내는 블로그·커뮤니티 도메인 */
const EXPERIENCE_HOSTS = [
  "blog.naver.com", "m.blog.naver.com", "tistory.com", "brunch.co.kr", "velog.io",
  "medium.com", "egloos.com", "blog.daum.net", "postype.com", "cafe.naver.com",
  "clien.net", "theqoo.net", "dcinside.com", "ppomppu.co.kr", "ruliweb.com",
  "fmkorea.com", "instiz.net", "okky.kr", "reddit.com",
];

/** 뉴스 섹션으로 보내는 언론사 도메인 (Brave news 결과는 자동으로 뉴스) */
const NEWS_HOSTS = [
  "news.naver.com", "n.news.naver.com", "v.daum.net", "yna.co.kr", "chosun.com",
  "joongang.co.kr", "donga.com", "hani.co.kr", "khan.co.kr", "hankyung.com",
  "mk.co.kr", "sedaily.com", "kbs.co.kr", "imbc.com", "sbs.co.kr", "jtbc.co.kr",
  "ytn.co.kr", "newsis.com", "news1.kr", "edaily.co.kr", "mt.co.kr", "ohmynews.com",
  "pressian.com", "bbc.com", "reuters.com", "nytimes.com",
];

const CONTENT_HOSTS = [
  // 영상 (유튜브·네이버TV·카카오TV·틱톡)
  "youtube.com", "youtu.be", "m.youtube.com", "tv.naver.com", "tv.kakao.com", "tiktok.com",
  "comic.naver.com", "webtoon.kakao.com", "page.kakao.com", "netflix.com",
  "tving.com", "wavve.com", "watcha.com", "coupangplay.com", "disneyplus.com",
  "namu.wiki", "imdb.com", "themoviedb.org",
];

const MUSIC_HOSTS = ["melon.com", "genie.co.kr", "music.bugs.co.kr", "vibe.naver.com", "flo.com", "spotify.com"];

const PLACE_HOSTS = [
  "map.naver.com", "m.place.naver.com", "pcmap.place.naver.com", "place.naver.com", "place.map.kakao.com", "map.kakao.com",
  "diningcode.com", "catchtable.co.kr", "mangoplate.com", "siksinhot.com", "visitkorea.or.kr", "korean.visitkorea.or.kr",
  "visitjeju.net", "visitseoul.net", "visitbusan.net", "tripadvisor.co.kr", "tripadvisor.com", "jejuolle.org",
];

/** 실제 장소(가게·관광지) 안내 신호: 주소·영업시간·오시는 길 … — 이런 곳은 판매 신호가 있어도 거르지 않음 */
const PLACE_SIGNALS =
  /(영업\s*시간|운영\s*시간|오시는\s*길|찾아오시는|매장\s*(안내|찾기|위치|정보)|지점\s*안내|주차\s*(가능|안내|정보)|입장료|관람\s*시간|휴무일|정기\s*휴무|(도|시|군|구)\s+\S+(로|길)\s*\d+|\S+(동|읍|면)\s+\d+(-\d+)?번?지?)/;

export function looksLikePlace(r: Pick<RawResult, "title" | "description" | "extraSnippets">): boolean {
  return PLACE_SIGNALS.test([r.title, r.description, ...(r.extraSnippets ?? [])].join(" "));
}

/** 광고·협찬·체험단 표시 문구 (가중치) */
const AD_SIGNALS: [RegExp, number][] = [
  [/소정의\s*(원고료|수수료|제품)/, 0.9],
  [/(업체|브랜드)로부터\s*(제공|지원)/, 0.9],
  [/(협찬|광고)\s*(을|를)?\s*(받|포함)/, 0.8],
  [/체험단/, 0.7],
  [/유료\s*광고\s*포함/, 0.9],
  [/파트너스\s*활동/, 0.8],
  [/쿠팡\s*파트너스/, 0.9],
  [/(내돈내산|내 돈 내 산)/, -0.4],
  [/(최저가|할인\s*코드|쿠폰\s*코드|구매\s*링크|바로\s*구매)/, 0.5],
  [/(문의|상담)\s*(전화|카톡|010)/, 0.5],
];

/** AI 자동생성 글에 흔한 상투 문구 (약한 신호) */
const AI_SIGNALS: [RegExp, number][] = [
  [/(오늘은|이번 포스팅에서는)\s*.{0,20}(알아보겠습니다|알아볼게요)/, 0.25],
  [/(결론적으로|요약하자면|마무리하며)/, 0.1],
  [/(이 글이 도움이 되셨|도움이 되셨길 바랍니다)/, 0.2],
  [/(총정리|완벽 정리|A to Z|꿀팁 \d+가지)/, 0.2],
];

export const HIDE_THRESHOLD = 0.6;

export function hostnameOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function matchesHost(host: string, list: string[]): boolean {
  return list.some((h) => host === h || host.endsWith("." + h));
}

export function isBlocked(url: string, extraBlocked: string[] = []): boolean {
  const host = hostnameOf(url);
  if (!host) return true;
  if (matchesHost(host, BLOCKED_HOSTS) || matchesHost(host, extraBlocked)) return true;
  return BLOCKED_PATHS.some((re) => re.test(url));
}

/** 제목·요약·추가 스니펫으로 광고/AI 의심 점수를 매긴다 (0~1) */
export function adScore(r: Pick<RawResult, "title" | "description" | "extraSnippets">): number {
  const text = [r.title, r.description, ...(r.extraSnippets ?? [])].join(" ");
  let score = 0;
  for (const [re, w] of AD_SIGNALS) if (re.test(text)) score += w;
  for (const [re, w] of AI_SIGNALS) if (re.test(text)) score += w;
  return Math.max(0, Math.min(1, Math.round(score * 100) / 100));
}

export function classify(r: RawResult, host: string): Section {
  if (r.source === "news" || matchesHost(host, NEWS_HOSTS)) return "news";
  if (matchesHost(host, EXPERIENCE_HOSTS)) return "experience";
  if (matchesHost(host, MUSIC_HOSTS)) return "music";
  if (matchesHost(host, CONTENT_HOSTS)) return "content";
  if (matchesHost(host, PLACE_HOSTS)) return "place";
  return "website";
}

export interface FilterOutcome {
  kept: SearchResult[];
  hidden: number;
  hiddenItems: HiddenItem[];
}

/**
 * 판매 사이트지만 그 물건을 찾는 검색에서는 보여 줄 곳 (그 밖의 검색에서는 거름).
 * 예: 악보바다는 악보 판매 사이트 — '악보'를 찾을 때만, 노래 제목만 찾을 때는 아님.
 */
const QUERY_GATED: [string[], RegExp, string][] = [
  [["akbobada.com", "mapianist.com", "musicscore.co.kr", "sheetmusicplus.com", "musicnotes.com"], /악보|sheet|score|코드|타브|tab/i, "악보 판매 사이트 ('악보' 검색에서만 보여 줌)"],
];
export function gatedReason(url: string, query: string): string | null {
  const host = hostnameOf(url);
  if (!host) return null;
  for (const [hosts, need, why] of QUERY_GATED) if (matchesHost(host, hosts) && !need.test(query)) return why;
  return null;
}

/** 차단 → 점수 → 분류 → 같은 URL 중복 제거 */
export function filterResults(raw: RawResult[], extraBlocked: string[] = [], query = ""): FilterOutcome {
  const seen = new Set<string>();
  const kept: SearchResult[] = [];
  const hiddenItems: HiddenItem[] = [];
  let hidden = 0;
  for (const r of raw) {
    const key = r.url.replace(/[?#].*$/, "").replace(/\/$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    if (isBlocked(r.url, extraBlocked)) {
      hidden++;
      hiddenItems.push({ title: r.title, url: r.url, reason: "쇼핑 판매 사이트" });
      continue;
    }
    const gated = gatedReason(r.url, query);
    if (gated) {
      hidden++;
      hiddenItems.push({ title: r.title, url: r.url, reason: gated });
      continue;
    }
    const host = hostnameOf(r.url);
    const section = classify(r, host);
    // 가게·관광지 안내 페이지는 판매 신호가 있어도 살림 (온라인 상품 페이지만 거름)
    const place = section === "website" && looksLikePlace(r);
    const shop = section === "website" && !place ? shopScore(r) : 0;
    if (shop >= HIDE_THRESHOLD) {
      hidden++;
      hiddenItems.push({ title: r.title, url: r.url, reason: `상품 판매 페이지 (점수 ${shop})` });
      continue;
    }
    const score = adScore(r);
    // 광고 점수는 개인경험(블로그·커뮤니티)과 웹사이트에 적용, 뉴스는 언론사 기준으로 별도 관리
    if (section !== "news" && score >= HIDE_THRESHOLD) {
      hidden++;
      hiddenItems.push({ title: r.title, url: r.url, reason: `광고·협찬·AI 의심 점수 ${score}` });
      continue;
    }
    kept.push({ ...r, hostname: host, section: place ? "place" : section, adScore: score });
  }
  return { kept, hidden, hiddenItems };
}
