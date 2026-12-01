# 플레인서치 (plainsearch)

광고·협찬·AI 자동생성 글과 쇼핑·영상 페이지를 걸러 내는 검색엔진. Cloudflare Workers + Hono(TypeScript).

## 구조
```
src/
  index.tsx      라우트: / , /search , /api/search , /healthz
  search.ts      KV 캐시 → Brave → 필터 → 섹션별 묶기
  brave.ts       Brave Search API 호출
  filter.ts      차단 도메인, 광고·AI 의심 점수, 섹션 분류
  mock.ts        MOCK_SEARCH=true 일 때 가짜 결과
  ui/            화면(메인·결과)과 스타일
supabase/migrations/   plainsearch 스키마 (sites, submissions, crawl_queue, user_rules, search_logs, popular_queries)
test/            필터 테스트 (vitest)
```

## 로컬 실행
```bash
npm install
npm test                                   # 필터 테스트
npx wrangler dev --var MOCK_SEARCH:true    # 가짜 결과로 화면 확인
cp .dev.vars.example .dev.vars             # Brave 키를 넣으면 실제 검색
npx wrangler dev
```

## 배포 (새 Cloudflare 계정)
```bash
export CLOUDFLARE_API_TOKEN=...            # 새 계정에서 만든 토큰
export CLOUDFLARE_ACCOUNT_ID=...
npx wrangler kv namespace create plainsearch-cache   # 나온 id를 wrangler.toml에
npx wrangler secret put BRAVE_API_KEY
npx wrangler deploy
```

## 필터 기준
- 도메인 차단: 쇼핑·마켓, 영상 페이지 (`filter.ts`의 BLOCKED_HOSTS)
- 글 단위: 협찬·체험단·원고료·파트너스 표시, AI 상투 문구에 점수를 매겨 0.6 이상이면 숨김
- 블로그·커뮤니티는 "개인경험" 섹션, 언론사는 "뉴스" 섹션
- 지금은 검색 결과 요약문만 보고 판단함. 블로그 본문 끝의 협찬 표시까지 보려면 다음 단계에서 본문 확인을 추가

## DB 분리 원칙
- 플레인홉(ph)·프레이홉(pray)·accounts와 같은 Supabase DB를 쓰지만, 플레인서치는 `plainsearch` 스키마만 씁니다.
- 다른 스키마를 참조하지 않습니다(외래 키 없음). DB 접근 코드는 `src/db.ts` 한 곳에만 있습니다.
- 전용 DB 계정 `plainsearch_app`: plainsearch 스키마만 읽고 쓰고, ph·pray·accounts 테이블은 접근 불가.
  지금 Hyperdrive(`ph-seoul`)는 플레인홉과 같은 관리자 연결이라, `src/db.ts` 가 모든 쿼리를 트랜잭션 안에서 `set local role plainsearch_app` 으로 돌림 (2026-12-01).
- 통합 로그인(accounts)은 `plainsearch.session_account / create_session / delete_session / join_service` 함수로만 씁니다.
- 검색 로그는 30일 지나면 매일 새벽 자동 삭제(Worker cron).
- 통합 계정 탈퇴(members.status 'withdrawn') 30일 뒤 그 회원의 차단·고정 사이트 삭제, 등록 신청은 계정 연결만 끊음(같은 cron, `purgeWithdrawn`).
- 옮길 때: `pg_dump --schema=plainsearch` → 새 DB에 복원 → 새 Hyperdrive를 만들어 `wrangler.toml`의 id만 교체.

## 배포
GitHub `main`에 올리면 Cloudflare가 자동으로 배포합니다.
