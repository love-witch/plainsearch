-- 플레인서치 1단계 테이블
-- 사이트 목록: 허용/차단/섹션 지정을 한곳에서 관리
create table public.sites (
  id bigint generated always as identity primary key,
  hostname text not null unique,
  status text not null default 'neutral' check (status in ('allow', 'block', 'neutral')),
  section text check (section in ('website','experience','news','music','content','place')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 사용자 사이트 등록 신청
create table public.submissions (
  id bigint generated always as identity primary key,
  url text not null,
  hostname text not null,
  description text,
  submitted_by uuid references auth.users(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.submissions (status, created_at);

-- 이후 자체 크롤러용 대기열
create table public.crawl_queue (
  id bigint generated always as identity primary key,
  url text not null unique,
  priority smallint not null default 5,
  attempts smallint not null default 0,
  last_error text,
  next_run_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index on public.crawl_queue (next_run_at, priority);

-- 사용자별 규칙 (이 사이트 항상 숨기기/항상 보이기)
create table public.user_rules (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  hostname text not null,
  action text not null check (action in ('hide','pin')),
  created_at timestamptz not null default now(),
  unique (user_id, hostname)
);

-- 검색 로그 (개인정보 없이 검색어·결과 수만)
create table public.search_logs (
  id bigint generated always as identity primary key,
  query text not null,
  section text,
  result_count int not null default 0,
  hidden_count int not null default 0,
  cached boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.search_logs (created_at);

-- 보안: 모든 테이블 RLS 켜기. 서버(Workers)는 service key로만 접근
alter table public.sites enable row level security;
alter table public.submissions enable row level security;
alter table public.crawl_queue enable row level security;
alter table public.user_rules enable row level security;
alter table public.search_logs enable row level security;

-- 로그인한 사용자는 자기 규칙만 보고 고칠 수 있음
create policy "own rules" on public.user_rules
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- 로그인한 사용자는 사이트 등록 신청 가능, 자기 신청만 조회
create policy "submit sites" on public.submissions
  for insert to authenticated
  with check ((select auth.uid()) = submitted_by);
create policy "read own submissions" on public.submissions
  for select to authenticated
  using ((select auth.uid()) = submitted_by);
