-- 플레인서치 전용 스키마 `plainsearch`
-- 플레인홉(ph)·프레이홉(pray)·통합계정(accounts)과 같은 DB를 쓰지만 스키마를 완전히 분리한다.
-- 다른 스키마를 참조(외래 키)하지 않으므로, 나중에 이 스키마만 통째로 옮기면 된다:
--   pg_dump --schema=plainsearch ... | psql <새 DB>
create schema if not exists plainsearch;
revoke all on schema plainsearch from public, anon, authenticated;

-- 사이트 목록: 허용/차단/섹션 지정
create table plainsearch.sites (
  id bigint generated always as identity primary key,
  hostname text not null unique,
  status text not null default 'neutral' check (status in ('allow', 'block', 'neutral')),
  section text check (section in ('website','experience','news','music','content','place')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 사용자 사이트 등록 신청 (user_id는 통합계정 id, 외래 키 없이 값만 저장)
create table plainsearch.submissions (
  id bigint generated always as identity primary key,
  url text not null,
  hostname text not null,
  description text,
  user_id uuid,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on plainsearch.submissions (status, created_at);

-- 이후 자체 크롤러용 대기열
create table plainsearch.crawl_queue (
  id bigint generated always as identity primary key,
  url text not null unique,
  priority smallint not null default 5,
  attempts smallint not null default 0,
  last_error text,
  next_run_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on plainsearch.crawl_queue (next_run_at, priority);

-- 사용자별 규칙 (이 사이트 항상 숨기기/항상 보이기)
create table plainsearch.user_rules (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  hostname text not null,
  action text not null check (action in ('hide','pin')),
  created_at timestamptz not null default now(),
  unique (user_id, hostname)
);

-- 검색 로그 (개인정보 없이 검색어·결과 수만)
create table plainsearch.search_logs (
  id bigint generated always as identity primary key,
  query text not null,
  section text,
  result_count int not null default 0,
  hidden_count int not null default 0,
  cached boolean not null default false,
  created_at timestamptz not null default now()
);
create index on plainsearch.search_logs (created_at);

-- 모든 테이블 RLS 켜기 (정책 없음 = 서버 연결만 접근)
alter table plainsearch.sites enable row level security;
alter table plainsearch.submissions enable row level security;
alter table plainsearch.crawl_queue enable row level security;
alter table plainsearch.user_rules enable row level security;
alter table plainsearch.search_logs enable row level security;
