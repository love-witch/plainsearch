-- 0006: 관리자 연결(postgres)이 plainsearch_app 권한으로 바꿀 수 있게 (2026-12-03, 서울 DB 적용함)
-- src/db.ts 는 모든 쿼리를 `set local role plainsearch_app` 안에서 돌림 (2026-12-01).
-- PostgreSQL 16 부터는 역할을 만든 계정도 'SET' 허가가 따로 있어야 그 역할로 바꿀 수 있는데, 이게 빠져서
-- 12월 1일~3일 검색 기록·로그인 저장이 모두 실패했음 (검색 자체는 됨). 이 허가를 더해 고침.
GRANT plainsearch_app TO postgres WITH SET TRUE, INHERIT FALSE;
