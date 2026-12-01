-- 인기 검색어: 최근 p_hours 시간 동안 2번 이상 검색된 검색어 (30자 이하)
create or replace function public.popular_queries(p_hours int default 24, p_lim int default 10)
returns table (query text, cnt bigint)
language sql
stable
set search_path = ''
as $$
  select lower(l.query) as query, count(*) as cnt
  from public.search_logs l
  where l.created_at > now() - make_interval(hours => p_hours)
    and char_length(l.query) <= 30
  group by lower(l.query)
  having count(*) >= 2
  order by cnt desc, max(l.created_at) desc
  limit p_lim
$$;

-- 서버(service key)만 호출
revoke execute on function public.popular_queries(int, int) from public, anon, authenticated;
grant execute on function public.popular_queries(int, int) to service_role;
