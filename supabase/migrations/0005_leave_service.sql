-- 플레인서치만 그만두기 (통합 계정·다른 서비스는 그대로)
-- 통합 이용약관: '탈퇴'는 통합 계정 전체, 한 서비스만 그만 쓰는 것은 그 서비스의 '이용 그만두기'

-- 회원 상태에 'left'(그만둠) 추가
alter table plainsearch.members drop constraint if exists members_status_check;
alter table plainsearch.members add constraint members_status_check
  check (status in ('active', 'left', 'withdrawn', 'suspended'));

-- 통합 계정 쪽 정리: 서비스 목록에서 '그만둠', 플레인서치 로그인 모두 끊기, 동의 기록은 남기고 철회 표시
create or replace function plainsearch.leave_service(p_account text)
returns void language plpgsql security definer set search_path = '' as $$
declare now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
begin
  update accounts.service_memberships set status = 'left', left_at = now_ms
   where account_id = p_account and service = 'plainsearch';
  update accounts.consents set withdrawn_at = now_ms
   where account_id = p_account and service = 'plainsearch' and withdrawn_at is null;
  delete from accounts.sessions where account_id = p_account and service = 'plainsearch';
end $$;
revoke execute on function plainsearch.leave_service(text) from public, anon, authenticated;
grant execute on function plainsearch.leave_service(text) to plainsearch_app;

-- 다시 로그인하면 플레인서치 이용을 다시 시작 (그만둔 기록이면 active 로)
create or replace function plainsearch.join_service(p_account text)
returns void language sql security definer set search_path = '' as $$
  insert into accounts.service_memberships (account_id, service, status, joined_at)
  values (p_account, 'plainsearch', 'active', (extract(epoch from now()) * 1000)::bigint)
  on conflict (account_id, service) do update
    set status = 'active', left_at = null
    where accounts.service_memberships.status = 'left'
$$;
