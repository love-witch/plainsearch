import postgres from "postgres";
import type { Env } from "./types";

/**
 * 플레인서치 DB 접근은 전부 이 파일에서만 한다.
 * 테이블은 모두 `plainsearch` 스키마 (플레인홉 ph·프레이홉 pray·accounts와 분리).
 * 나중에 DB를 옮기면 wrangler.toml의 Hyperdrive id만 바꾸면 된다.
 * DB가 없거나 실패해도 검색은 그대로 동작한다.
 */
async function withDb<T>(env: Env, fn: (sql: postgres.Sql) => Promise<T>): Promise<T | null> {
  if (!env.DB) return null;
  const sql = postgres(env.DB.connectionString, { max: 1, fetch_types: false, connect_timeout: 3 });
  try {
    return await fn(sql);
  } catch (e) {
    console.error("db", e);
    return null;
  } finally {
    await sql.end({ timeout: 1 }).catch(() => {});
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
  await withDb(env, (sql) =>
    sql`insert into plainsearch.search_logs (query, section, result_count, hidden_count, cached)
        values (${log.query}, ${log.section}, ${log.result_count}, ${log.hidden_count}, ${log.cached})`,
  );
}

/** 30일 지난 검색 로그 삭제 (매일 새벽 cron) */
export async function pruneLogs(env: Env): Promise<number> {
  const r = await withDb(env, (sql) => sql`delete from plainsearch.search_logs where created_at < now() - interval '30 days'`);
  return r?.count ?? 0;
}

/** 최근 24시간 인기 검색어 (5분 캐시) */
export async function popularQueries(env: Env): Promise<string[]> {
  const key = "popular:v1";
  try {
    if (env.CACHE) {
      const hit = await env.CACHE.get<string[]>(key, "json");
      if (hit) return hit;
    }
  } catch {}
  const rows = await withDb(env, (sql) => sql<{ query: string }[]>`select query from plainsearch.popular_queries(24, 10)`);
  if (!rows) return [];
  const list = rows.map((r) => r.query);
  try {
    if (env.CACHE) await env.CACHE.put(key, JSON.stringify(list), { expirationTtl: 300 });
  } catch {}
  return list;
}
