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
supabase/migrations/0001_init.sql   sites, submissions, crawl_queue, user_rules, search_logs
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
