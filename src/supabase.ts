import type { Env } from "./types";

/** Supabase REST 호출 (service key, 서버에서만). 설정이 없거나 실패해도 검색은 그대로 동작 */
async function sb(env: Env, path: string, init: RequestInit): Promise<Response | null> {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_KEY) return null;
  try {
    return await fetch(`${env.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: env.SUPABASE_SERVICE_KEY,
        Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(1500),
    });
  } catch {
    return null;
  }
}

export interface SearchLog {
  query: string;
  section: string | null;
  result_count: number;
  hidden_count: number;
  cached: boolean;
}

/** 검색어·결과 수만 남김 (사용자 정보 없음) */
export async function logSearch(env: Env, log: SearchLog): Promise<void> {
  await sb(env, "search_logs", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify(log) });
}

/** 최근 24시간 인기 검색어 (5분 캐시) */
export async function popularQueries(env: Env): Promise<string[]> {
  const key = "popular:v1";
  try {
    if (env.CACHE) {
      const hit = await env.CACHE.get<string[]>(key, "json");
      if (hit) return hit;
    }
    const res = await sb(env, "rpc/popular_queries", {
      method: "POST",
      body: JSON.stringify({ p_hours: 24, p_lim: 10 }),
    });
    if (!res || !res.ok) return [];
    const rows = (await res.json()) as { query: string }[];
    const list = rows.map((r) => r.query);
    if (env.CACHE) await env.CACHE.put(key, JSON.stringify(list), { expirationTtl: 300 });
    return list;
  } catch {
    return [];
  }
}
