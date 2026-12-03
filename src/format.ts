/** 검색 결과를 사람이 읽기 좋게 다듬는 함수들 (화면에 그릴 때 사용 — 캐시된 결과에도 적용됨) */

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", middot: "·", hellip: "…", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”" };

/** &#x27; &#39; &quot; 같은 HTML 문자 코드를 실제 글자로 */
export function decodeEntities(s = ""): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return NAMED[code.toLowerCase()] ?? m;
  });
}

/**
 * 제목 끝의 사이트 이름 떼기: "… | 위키트리", "… - 위키백과, 우리 모두의 백과사전", "… : 네이버 블로그"
 * 앞부분이 충분히 길고, 뒷부분이 짧거나 사이트 이름과 겹칠 때만 뗌
 */
export function cleanTitle(title: string, siteName?: string): string {
  let t = decodeEntities(title).replace(/\s+/g, " ").trim();
  for (let i = 0; i < 2; i++) {
    const m = t.match(/^(.*\S)\s+[|\-–—:·]\s+([^|\-–—:]+)$/);
    if (!m) break;
    const [, head, tail] = m;
    const site = (siteName ?? "").toLowerCase();
    const looksLikeSite =
      tail.length <= 26 ||
      (site && (tail.toLowerCase().includes(site) || site.includes(tail.toLowerCase().split(/[ ,]/)[0])));
    if (head.length < 6 || !looksLikeSite) break;
    t = head;
  }
  return t;
}

/** "2025년 9월 26일" · ISO 날짜 → 30일 안이면 "6일 전" 처럼 */
export function relativeAge(age: string | undefined, now = Date.now()): string | undefined {
  if (!age) return undefined;
  let t: number | null = null;
  const ko = age.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/);
  if (ko) t = Date.UTC(+ko[1], +ko[2] - 1, +ko[3]) - 9 * 3600_000; // 한국 시간 자정
  else if (/^\d{4}-\d{2}-\d{2}/.test(age)) t = Date.parse(age);
  if (t === null || !Number.isFinite(t)) return age;
  const diff = now - t;
  if (diff < 0) return age;
  const day = 86400_000;
  if (diff < 3600_000) return "방금 전";
  if (diff < day) return `${Math.floor(diff / 3600_000)}시간 전`;
  if (diff < 30 * day) return `${Math.floor(diff / day)}일 전`;
  return age;
}

/** 검색어를 글 속에서 찾아 굵게 표시할 수 있게 [글, 강조여부] 조각으로 */
export function splitHighlight(text: string, query: string): [string, boolean][] {
  const terms = [...new Set(query.split(/\s+/).map((w) => w.trim()).filter((w) => w.length >= 1))]
    .sort((a, b) => b.length - a.length)
    .slice(0, 8)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!terms.length) return [[text, false]];
  const re = new RegExp(`(${terms.join("|")})`, "gi");
  const out: [string, boolean][] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) out.push([text.slice(last, m.index), false]);
    out.push([m[0], true]);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push([text.slice(last), false]);
  return out;
}

/** 네이버처럼 주소를 "www.site.com › kr › pyeongtaek › 10-day" 로 */
export function breadcrumb(url: string): string {
  try {
    const u = new URL(url);
    const parts = u.pathname
      .split("/")
      .filter(Boolean)
      .slice(0, 4)
      .map((p) => {
        try {
          return decodeURIComponent(p);
        } catch {
          return p;
        }
      });
    return [u.hostname, ...parts].join(" › ");
  } catch {
    return url;
  }
}

/** 누구나 아는 큰 사이트: 주소 줄을 굳이 보여 주지 않음 */
const WELL_KNOWN = [
  "naver.com", "daum.net", "kakao.com", "google.com", "youtube.com", "wikipedia.org", "namu.wiki",
  "tistory.com", "apple.com", "microsoft.com", "go.kr", "korea.kr",
];
export function isWellKnown(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return WELL_KNOWN.some((d) => h === d || h.endsWith("." + d));
}
