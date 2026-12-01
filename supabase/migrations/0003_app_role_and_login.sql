-- 플레인서치 전용 DB 계정 + 통합 로그인(accounts) 연결
--
-- plainsearch_app 계정이 할 수 있는 것
--   · plainsearch 스키마: 모든 테이블 읽기·쓰기
--   · accounts 스키마: 테이블 직접 접근 불가. 아래 로그인 함수 4개만 호출
--   · ph(플레인홉)·pray(프레이홉): 접근 불가
-- 비밀번호는 Supabase SQL 편집기에서 직접 정함:
--   alter role plainsearch_app password '새 비밀번호';

-- 1) 통합계정 id는 text (accounts.accounts.id 와 같은 형식)
alter table plainsearch.submissions alter column user_id type text using user_id::text;
alter table plainsearch.user_rules  alter column user_id type text using user_id::text;

-- 2) 전용 계정
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'plainsearch_app') then
    create role plainsearch_app login noinherit;
  end if;
end $$;
alter role plainsearch_app set search_path = plainsearch;
alter role plainsearch_app set statement_timeout = '8s';

grant usage on schema plainsearch to plainsearch_app;
grant select, insert, update, delete on all tables in schema plainsearch to plainsearch_app;
grant usage, select on all sequences in schema plainsearch to plainsearch_app;
alter default privileges in schema plainsearch grant select, insert, update, delete on tables to plainsearch_app;
alter default privileges in schema plainsearch grant usage, select on sequences to plainsearch_app;
grant execute on function plainsearch.popular_queries(int, int) to plainsearch_app;

-- RLS: 이 계정만 plainsearch 테이블 전체 접근
do $$ declare t text; begin
  foreach t in array array['sites','submissions','crawl_queue','user_rules','search_logs'] loop
    execute format('drop policy if exists app_all on plainsearch.%I', t);
    execute format('create policy app_all on plainsearch.%I for all to plainsearch_app using (true) with check (true)', t);
  end loop;
end $$;

-- 3) 통합 로그인 함수 (accounts 를 읽고 쓰는 유일한 통로, 시간은 밀리초)

-- 로그인 쿠키(토큰 해시)로 계정 확인 → 계정 id, 없거나 만료면 null
create or replace function plainsearch.session_account(p_token_hash text)
returns text language sql stable security definer set search_path = '' as $$
  select s.account_id
  from accounts.sessions s
  join accounts.accounts a on a.id = s.account_id
  where s.token_hash = p_token_hash
    and s.expires_at > (extract(epoch from now()) * 1000)::bigint
    and a.status = 'active' and a.deleted_at is null
  limit 1
$$;

-- 통합 로그인에서 돌아온 계정으로 플레인서치 세션 만들기
create or replace function plainsearch.create_session(
  p_id text, p_account text, p_token_hash text, p_user_agent text, p_expires_at bigint)
returns void language sql security definer set search_path = '' as $$
  insert into accounts.sessions (id, account_id, token_hash, user_agent, service, expires_at, created_at)
  values (p_id, p_account, p_token_hash, left(p_user_agent, 300), 'plainsearch', p_expires_at,
          (extract(epoch from now()) * 1000)::bigint)
$$;

-- 로그아웃
create or replace function plainsearch.delete_session(p_token_hash text)
returns void language sql security definer set search_path = '' as $$
  delete from accounts.sessions where token_hash = p_token_hash and service = 'plainsearch'
$$;

-- 첫 로그인 때 '플레인서치 가입' 기록 (이미 있으면 그대로)
create or replace function plainsearch.join_service(p_account text)
returns void language sql security definer set search_path = '' as $$
  insert into accounts.service_memberships (account_id, service, status, joined_at)
  values (p_account, 'plainsearch', 'active', (extract(epoch from now()) * 1000)::bigint)
  on conflict (account_id, service) do nothing
$$;

revoke execute on function plainsearch.session_account(text) from public, anon, authenticated;
revoke execute on function plainsearch.create_session(text, text, text, text, bigint) from public, anon, authenticated;
revoke execute on function plainsearch.delete_session(text) from public, anon, authenticated;
revoke execute on function plainsearch.join_service(text) from public, anon, authenticated;
grant execute on function plainsearch.session_account(text) to plainsearch_app;
grant execute on function plainsearch.create_session(text, text, text, text, bigint) to plainsearch_app;
grant execute on function plainsearch.delete_session(text) to plainsearch_app;
grant execute on function plainsearch.join_service(text) to plainsearch_app;
