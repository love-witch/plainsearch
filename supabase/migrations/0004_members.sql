-- 플레인서치 회원 표 (통합 계정 서비스 가족 규칙: 서비스 스키마마다 members 가 있어야 함)
-- 통합 계정 탈퇴·탈퇴 취소 때 플레인홉(창구)이 이 표의 status 를 함께 바꿈 (minihp lib/withdraw.ts setFamilyMembers)
-- 시간은 accounts 와 같게 밀리초(bigint)
create table if not exists plainsearch.members (
  id text primary key,            -- 통합 계정 id (accounts.accounts.id)
  status text not null default 'active' check (status in ('active', 'withdrawn', 'suspended')),
  created_at bigint not null,
  updated_at bigint not null,
  last_login_at bigint,
  deleted_at bigint,
  purged_at bigint
);
alter table plainsearch.members enable row level security;
grant select, insert, update, delete on plainsearch.members to plainsearch_app;
drop policy if exists app_all on plainsearch.members;
create policy app_all on plainsearch.members for all to plainsearch_app using (true) with check (true);
