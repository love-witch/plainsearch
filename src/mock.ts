import type { RawResult } from "./types";

const thumb = (a: string, b: string) =>
  "data:image/svg+xml;utf8," +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="224" height="152"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="224" height="152" fill="url(#g)"/></svg>`);

/** MOCK_SEARCH=true 일 때 쓰는 가짜 결과 — 화면·필터 점검용 */
export function mockResults(q: string): RawResult[] {
  return [
    { source: "web", title: `${q} 공식 홈페이지`, url: "https://www.example.or.kr/", description: `${q}에 대한 공식 안내와 자료를 제공합니다.`, siteName: "공식 사이트", thumbnail: thumb("#C9A7FF", "#86EFAC") },
    { source: "web", title: `${q} - 위키백과`, url: "https://ko.wikipedia.org/wiki/Example", description: `${q}의 역사, 구성, 관련 항목을 정리한 문서.`, siteName: "위키백과", thumbnail: thumb("#6EE7B7", "#FACC15") },
    { source: "web", title: `${q} 입문 가이드`, url: "https://docs.example.dev/guide", description: "처음 시작하는 사람을 위한 단계별 안내 문서입니다." },
    { source: "web", title: `${q} 직접 다녀온 후기 (내돈내산)`, url: "https://blog.naver.com/someone/223000000001", description: "주말에 직접 가 봤어요. 생각보다 좋았던 점과 아쉬운 점을 정리했습니다.", siteName: "네이버 블로그", thumbnail: thumb("#86EFAC", "#FDE047") },
    { source: "web", title: `${q} 3개월 써 본 솔직 후기`, url: "https://someone.tistory.com/120", description: "석 달 동안 매일 쓰면서 느낀 점을 적었습니다." },
    { source: "web", title: `${q} 체험단 후기 - 소정의 원고료를 받았습니다`, url: "https://blog.naver.com/adblog/223000000002", description: "업체로부터 제품을 제공받아 작성한 글입니다.", siteName: "네이버 블로그" },
    { source: "web", title: `${q} 총정리! 꿀팁 7가지`, url: "https://ai-farm.tistory.com/1", description: `오늘은 이번 포스팅에서는 ${q}에 대해 알아보겠습니다. 도움이 되셨길 바랍니다. 최저가 구매 링크는 아래에.` },
    { source: "web", title: `${q} 최저가 특가`, url: "https://www.coupang.com/vp/products/123", description: "로켓배송 최저가" },
    { source: "web", title: `${q} 리뷰 영상`, url: "https://www.youtube.com/watch?v=abc", description: "영상 리뷰" },
    { source: "news", title: `${q} 관련 정부 발표…내년부터 적용`, url: "https://www.yna.co.kr/view/AKR2026111100000", description: "정부가 11일 관련 제도를 개편한다고 밝혔다.", age: "3시간 전", siteName: "연합뉴스", thumbnail: thumb("#FDE047", "#B45CFF") },
    { source: "news", title: `[분석] ${q}, 무엇이 달라지나`, url: "https://www.hani.co.kr/arti/000001.html", description: "전문가들은 변화의 폭이 크지 않을 것으로 본다.", age: "1일 전", siteName: "한겨레", thumbnail: thumb("#B45CFF", "#6EE7B7") },
    { source: "web", title: `${q} - 나무위키`, url: "https://namu.wiki/w/Example", description: "등장인물, 줄거리, 평가.", siteName: "나무위키" },
    { source: "web", title: `${q} 맛집 지도`, url: "https://www.diningcode.com/list?query=x", description: "지역별 식당 목록" },
  ];
}
