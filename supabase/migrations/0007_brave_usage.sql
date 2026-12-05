-- 0007: Brave 사용량 기록 (2026-12-05) — 하루 한 줄, 2027-01-01 부터 기록 (12월은 테스트가 많아 정확하지 않음)
--  calls: 우리가 Brave 에 보낸 요청 수 (종류별), remaining/monthly_limit: Brave 가 응답에 알려 준 이번 달 남은 횟수·한도
create table if not exists plainsearch.brave_usage (
  day date primary key,
  calls int not null default 0,
  web int not null default 0,
  images int not null default 0,
  youtube int not null default 0,
  remaining int,
  monthly_limit int,
  updated_at timestamptz not null default now()
);
grant select, insert, update on plainsearch.brave_usage to plainsearch_app;
