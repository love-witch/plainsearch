/**
 * 점검: 바깥 서비스(iTunes·Deezer·위키백과·나무위키·벅스·지니 …)가 우리 서버에서 응답하는지
 * 결과를 DB plainsearch.diag 에 남겨 운영자가 확인. 10분에 한 번만 (검색 때 뒤에서).
 */
import { saveDiag } from "./db";
import type { Env } from "./types";

const UA = "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)";
const TARGETS: [string, string][] = [
  ["itunes", "https://itunes.apple.com/search?term=%EC%95%84%EC%9D%B4%EC%9C%A0&country=KR&media=music&entity=song&limit=1"],
  ["itunes_edge", "https://xhqhzbbdnntakpjyorlx.supabase.co/functions/v1/plainsearch-itunes?term=%EC%95%84%EC%9D%B4%EC%9C%A0&entity=song&limit=1"],
  ["itunes_edge_us", "https://xhqhzbbdnntakpjyorlx.supabase.co/functions/v1/plainsearch-itunes?country=US&term=IU&entity=song&limit=1"],
  ["deezer", "https://api.deezer.com/search?q=IU&limit=1"],
  ["wikipedia", "https://ko.wikipedia.org/api/rest_v1/page/summary/%EC%95%84%EC%9D%B4%EC%9C%A0"],
  ["namu", "https://namu.wiki/w/%EC%95%84%EC%9D%B4%EC%9C%A0"],
  ["bugs", "https://music.bugs.co.kr/track/30465939"],
  ["genie", "https://www.genie.co.kr/detail/songInfo?xgnm=93269771"],
  ["melon", "https://www.melon.com/song/detail.htm?songId=33638428"],
  ["naverblog", "https://m.blog.naver.com/naver_diary"],
  ["naverrss", "https://rss.blog.naver.com/naver_diary.xml"],
  ["openmeteo", "https://api.open-meteo.com/v1/forecast?latitude=37.5&longitude=127&current=temperature_2m"],
];

export async function probeSources(env: Env): Promise<void> {
  if (env.CACHE) {
    try {
      if (await env.CACHE.get("diag:last")) return;
      await env.CACHE.put("diag:last", "1", { expirationTtl: 600 });
    } catch {}
  }
  // 비밀값이 들어 있는지만 (값은 기록하지 않음)
  const keys = { BRAVE_API_KEY: !!env.BRAVE_API_KEY, KAKAO_REST_KEY: !!env.KAKAO_REST_KEY, MEDIA_SIGNING_KEY: !!env.MEDIA_SIGNING_KEY, STDICT_KEY: !!env.STDICT_KEY, KRDICT_KEY: !!env.KRDICT_KEY };
  await saveDiag(env, [{ source: "env_keys", ok: Object.values(keys).every(Boolean), detail: Object.entries(keys).map(([k, v]) => `${k} ${v ? "있음" : "없음"}`).join(" · ") }]).catch(() => {});
  const rows = await Promise.all(
    TARGETS.map(async ([source, url]) => {
      const t = Date.now();
      try {
        const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9" }, signal: AbortSignal.timeout(4000) });
        const body = (await res.text()).slice(0, 4000);
        const ok = res.ok && body.length > 200;
        return { source, ok, detail: `HTTP ${res.status} · ${Date.now() - t}ms · ${body.length}B · ${body.replace(/\s+/g, " ").slice(0, 160)}` };
      } catch (e) {
        return { source, ok: false, detail: `${String(e).slice(0, 200)} · ${Date.now() - t}ms` };
      }
    }),
  );
  await saveDiag(env, rows);
}
