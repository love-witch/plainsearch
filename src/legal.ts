/**
 * 하이퍼리얼 통합 문서 (이용약관·개인정보처리방침·통합 계정 안내)
 * 내용은 창구(플레인홉) 한 곳에서만 고치고, 플레인서치는 그 조각(/legal/terms …)을 불러와
 * 플레인서치 화면 안(plainsearch.co.kr/terms …)에 보여 준다 — 프레이홉 lib/legal.ts 와 같은 방식.
 * 같은 Cloudflare 계정이라 서비스 연결(HUB → minihp Worker)로 부르고, 없으면 인터넷으로.
 */
import type { Env } from "./types";

export type LegalDoc = "terms" | "privacy" | "account";
export const HUB_ORIGIN = "https://plainhop.com";

const TTL = 10 * 60 * 1000;
const mem = new Map<LegalDoc, { at: number; html: string }>();

/** 플레인서치 안에 있는 문서 주소 */
const LOCAL: Record<string, string> = { "/terms": "/terms", "/privacy": "/privacy", "/faq": "/account-guide", "/support": "/contact" };

/** 조각 속 링크: 우리 화면이 있으면 우리 주소로, 계정 기능(탈퇴 등)만 창구 주소로 */
export function rewriteLinks(html: string): string {
  return html.replace(/href="(\/[^"#?]*)([^"]*)"/g, (_m, path: string, rest: string) => {
    const local = LOCAL[path];
    return local ? `href="${local}${rest}"` : `href="${HUB_ORIGIN}${path}${rest}" rel="noopener"`;
  });
}

export async function hubDoc(env: Env, doc: LegalDoc): Promise<string | null> {
  const hit = mem.get(doc);
  if (hit && Date.now() - hit.at < TTL) return hit.html;
  const url = `${HUB_ORIGIN}/legal/${doc}`;
  try {
    const res = env.HUB
      ? await env.HUB.fetch(url)
      : await fetch(url, { cf: { cacheTtl: 300, cacheEverything: true }, signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const page = await res.text();
    const START = '<template id="legal-start"></template>';
    const a = page.indexOf(START);
    const b = page.indexOf('<template id="legal-end"></template>');
    if (a < 0 || b < a) throw new Error("표시를 찾지 못함");
    const html = rewriteLinks(page.slice(a + START.length, b));
    mem.set(doc, { at: Date.now(), html });
    return html;
  } catch (e) {
    console.error("hubDoc", doc, e);
    return hit?.html ?? null;
  }
}

/** 사이트 아래 사업자 정보 (플레인홉 config/service.ts business 와 같은 값) */
export const BUSINESS: [string, string][] = [
  ["상호", "하이퍼리얼"],
  ["대표", "임화선"],
  ["사업자등록번호", "627-45-01222"],
  ["통신판매업 신고", "제2026-경기송탄-0438호"],
  ["주소", "경기도 평택시 고덕로 190, 1637동 1503호"],
  ["전화", "070-4517-1199 (자동응답)"],
  ["이메일", "support@plainhop.com"],
];
