import postgres from "postgres";
import type { Env } from "./types";

/**
 * 플레인서치 DB 접근은 전부 이 파일에서만 한다.
 * 테이블은 모두 `plainsearch` 스키마 (플레인홉 ph·프레이홉 pray·accounts와 분리).
 * 나중에 DB를 옮기면 wrangler.toml의 Hyperdrive id만 바꾸면 된다.
 * DB가 없거나 실패해도 검색은 그대로 동작한다.
 *
 * 권한 (2026-12-01): 지금 Hyperdrive(ph-seoul)는 플레인홉과 같은 관리자 계정이라,
 * 모든 쿼리를 트랜잭션 안에서 `set local role plainsearch_app` 으로 바꿔 돌린다
 * → plainsearch 스키마와 로그인 함수만 쓸 수 있고 ph·pray·accounts 표는 못 건드림.
 * (`set local` 이라 트랜잭션이 끝나면 원래대로 — Hyperdrive 가 연결을 다른 서비스와 나눠 써도 섞이지 않음)
 * 전용 Hyperdrive(plainsearch_app 계정)로 바꿔도 이 코드는 그대로 동작한다.
 */
type Tx = postgres.TransactionSql;
async function withDb<T>(env: Env, fn: (sql: Tx) => Promise<T>): Promise<T | null> {
  if (!env.DB) return null;
  const sql = postgres(env.DB.connectionString, { max: 1, fetch_types: false, connect_timeout: 3 });
  try {
    return (await sql.begin(async (tx) => {
      await tx`set local role plainsearch_app`;
      return fn(tx);
    })) as T;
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

/* ---------- 통합 로그인 (accounts 는 plainsearch.* 함수로만) ---------- */

export async function sessionAccount(env: Env, tokenHash: string): Promise<string | null> {
  const r = await withDb(env, (sql) => sql<{ a: string | null }[]>`select plainsearch.session_account(${tokenHash}) as a`);
  return r?.[0]?.a ?? null;
}

export async function createSession(
  env: Env,
  s: { id: string; accountId: string; tokenHash: string; userAgent: string; expiresAt: number },
): Promise<boolean> {
  const r = await withDb(env, (sql) =>
    sql`select plainsearch.create_session(${s.id}, ${s.accountId}, ${s.tokenHash}, ${s.userAgent}, ${s.expiresAt})`,
  );
  return r !== null;
}

export async function deleteSession(env: Env, tokenHash: string): Promise<void> {
  await withDb(env, (sql) => sql`select plainsearch.delete_session(${tokenHash})`);
}

/** 로그인할 때 플레인서치 회원 표에 기록 (처음이면 추가), 회원 상태를 돌려줌. 실패하면 null */
export async function touchMember(env: Env, accountId: string): Promise<string | null> {
  const r = await withDb(env, async (sql) => {
    const now = Date.now();
    const rows = await sql<{ status: string }[]>`
      insert into plainsearch.members (id, status, created_at, updated_at, last_login_at)
      values (${accountId}, 'active', ${now}, ${now}, ${now})
      on conflict (id) do update set
        last_login_at = excluded.last_login_at,
        updated_at = excluded.updated_at,
        -- 플레인서치만 그만뒀던 사람이 다시 로그인하면 다시 시작
        status = case when plainsearch.members.status = 'left' then 'active' else plainsearch.members.status end,
        deleted_at = case when plainsearch.members.status = 'left' then null else plainsearch.members.deleted_at end
      returning status`;
    await sql`select plainsearch.join_service(${accountId})`;
    return rows[0]?.status ?? null;
  });
  return r ?? null;
}

/**
 * 플레인서치만 그만두기 — 통합 계정과 다른 서비스는 그대로
 *  · 내 차단·고정 사이트 삭제, 사이트 등록 신청은 신청 내용만 남기고 내 계정과의 연결을 끊음
 *  · 회원 상태 'left', 통합 계정의 플레인서치 이용·동의를 '그만둠'으로, 플레인서치 로그인 모두 끊기
 */
export async function leaveService(env: Env, accountId: string): Promise<boolean> {
  // withDb 가 이미 한 트랜잭션으로 묶어 줌
  const r = await withDb(env, async (tx) => {
      const now = Date.now();
      await tx`delete from plainsearch.user_rules where user_id = ${accountId}`;
      await tx`update plainsearch.submissions set user_id = null where user_id = ${accountId}`;
      await tx`update plainsearch.members set status = 'left', deleted_at = ${now}, updated_at = ${now}
               where id = ${accountId} and status = 'active'`;
      await tx`select plainsearch.leave_service(${accountId})`;
      return true;
  });
  return r === true;
}

/**
 * 탈퇴 30일 뒤 정리 (2026-12-01, 통합 이용약관: 탈퇴 30일 뒤 서비스마다 자기 데이터를 지움)
 * 통합 계정 탈퇴는 플레인홉(창구)이 plainsearch.members.status 를 'withdrawn' 으로 바꿈 (minihp lib/withdraw.ts)
 * → 30일 지나면 내 차단·고정 사이트 삭제, 사이트 등록 신청은 계정 연결만 끊고, purged_at 표시. 통합 계정 정보는 창구가 지움
 */
export async function purgeWithdrawn(env: Env): Promise<number> {
  const r = await withDb(env, async (tx) => {
    const now = Date.now();
    const cut = now - 30 * 86400_000;
    const ids = (await tx<{ id: string }[]>`
      select id from plainsearch.members
      where status = 'withdrawn' and deleted_at is not null and deleted_at < ${cut} and purged_at is null
      limit 500`).map((x) => x.id);
    if (!ids.length) return 0;
    await tx`delete from plainsearch.user_rules where user_id in ${tx(ids)}`;
    await tx`update plainsearch.submissions set user_id = null where user_id in ${tx(ids)}`;
    await tx`update plainsearch.members set purged_at = ${now}, updated_at = ${now} where id in ${tx(ids)}`;
    return ids.length;
  });
  return r ?? 0;
}

/** 30일 지난 검색 로그 삭제 (매일 새벽 cron) */
export async function pruneLogs(env: Env): Promise<number> {
  const r = await withDb(env, (sql) => sql`delete from plainsearch.search_logs where created_at < now() - interval '30 days'`);
  return r?.count ?? 0;
}

/** 최근 24시간 인기 검색어 (5분 캐시) */
/**
 * 인기 검색어 — 기억해 둔 목록을 바로 돌려주고(기다리지 않음), 5분이 지났으면 뒤에서 새로 계산.
 * 예전엔 5분마다 기억이 사라져 그때 데이터베이스를 기다리다 0.5초를 넘기면 빈 목록이 나갔음 (새로 고침해야 보이던 원인).
 */
export async function popularQueries(env: Env, bg?: (p: Promise<unknown>) => void): Promise<string[]> {
  const key = "popular:v2";
  const refresh = async () => {
    const rows = await withDb(env, (sql) => sql<{ query: string }[]>`select query from plainsearch.popular_queries(24, 10)`);
    if (!rows) return null;
    const list = rows.map((r) => r.query);
    try {
      if (env.CACHE) await env.CACHE.put(key, JSON.stringify({ at: Date.now(), list }), { expirationTtl: 7 * 86400 });
    } catch {}
    return list;
  };
  let hit: { at: number; list: string[] } | null = null;
  try {
    hit = env.CACHE ? await env.CACHE.get<{ at: number; list: string[] }>(key, "json") : null;
  } catch {}
  if (hit) {
    if (Date.now() - hit.at > 5 * 60 * 1000 && bg) bg(refresh().catch(() => null));
    return hit.list;
  }
  return (await refresh()) ?? [];
}

/** 바깥 서비스 점검 결과 저장 (diag.ts) */
export async function saveDiag(env: Env, rows: { source: string; ok: boolean; detail: string }[]): Promise<void> {
  await withDb(env, async (sql) => {
    for (const r of rows)
      await sql`insert into plainsearch.diag (source, ok, detail, updated_at) values (${r.source}, ${r.ok}, ${r.detail}, now())
                on conflict (source) do update set ok = excluded.ok, detail = excluded.detail, updated_at = now()`;
  });
}

/** Brave 요청 1번 기록 (한국 날짜 기준, 2027-01-01 부터) — kind: web·images·youtube */
export async function noteBrave(env: Env, kind: "web" | "images" | "youtube", res: Response): Promise<void> {
  const now = new Date(Date.now() + 9 * 3600 * 1000); // 한국 시간
  const day = now.toISOString().slice(0, 10);
  if (day < "2027-01-01") return;
  // 'X-RateLimit-Remaining: 1, 14999' 처럼 (초당, 이번 달) 순서
  const last = (h: string | null) => {
    const n = Number((h ?? "").split(",").pop()?.trim());
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const remaining = last(res.headers.get("x-ratelimit-remaining"));
  const limit = last(res.headers.get("x-ratelimit-limit"));
  await withDb(env, async (sql) => {
    await sql`insert into plainsearch.brave_usage (day, calls, web, images, youtube, remaining, monthly_limit)
              values (${day}, 1, ${kind === "web" ? 1 : 0}, ${kind === "images" ? 1 : 0}, ${kind === "youtube" ? 1 : 0}, ${remaining}, ${limit})
              on conflict (day) do update set calls = brave_usage.calls + 1,
                web = brave_usage.web + excluded.web, images = brave_usage.images + excluded.images, youtube = brave_usage.youtube + excluded.youtube,
                remaining = coalesce(excluded.remaining, brave_usage.remaining), monthly_limit = coalesce(excluded.monthly_limit, brave_usage.monthly_limit),
                updated_at = now()`;
  });
}
