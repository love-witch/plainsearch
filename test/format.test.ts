import { describe, expect, it } from "vitest";
import { cleanTitle, decodeEntities, relativeAge, splitHighlight } from "../src/format";

describe("결과 다듬기", () => {
  it("문자 코드를 글자로", () => {
    expect(decodeEntities("공개되는 &#x27;사마귀&#x27;는 &quot;A&quot; &amp; B")).toBe(`공개되는 '사마귀'는 "A" & B`);
  });
  it("제목 끝 사이트 이름 떼기", () => {
    expect(cleanTitle("넷플릭스 초기대작인데...오늘 드디어 공개되는 19금 '한국 영화' | 위키트리", "Wikitree")).toBe("넷플릭스 초기대작인데...오늘 드디어 공개되는 19금 '한국 영화'");
    expect(cleanTitle("사마귀 (2025년 영화) - 위키백과, 우리 모두의 백과사전", "Wikipedia")).toBe("사마귀 (2025년 영화)");
    expect(cleanTitle("짧은 - 제목")).toBe("짧은 - 제목");
  });
  it("최근 날짜는 n일 전", () => {
    const now = Date.UTC(2026, 11, 3, 3);
    expect(relativeAge("2026년 11월 27일", now)).toBe("6일 전");
    expect(relativeAge("2025년 9월 26일", now)).toBe("2025년 9월 26일");
  });
  it("검색어 굵게 조각", () => {
    expect(splitHighlight("영화 '사마귀' 리뷰", "사마귀 영화")).toEqual([["영화", true], [" '", false], ["사마귀", true], ["' 리뷰", false]]);
  });
});

import { koreanizeNames, pickKoreanName } from "../src/sitenames";
describe("사이트 이름 한글로", () => {
  it("표에 있는 사이트", async () => {
    const rs = [
      { hostname: "www.wikitree.co.kr", siteName: "Wikitree" },
      { hostname: "ko.wikipedia.org", siteName: "Wikipedia" },
      { hostname: "www.accuweather.com", siteName: "Accuweather" },
      { hostname: "blog.naver.com", siteName: "Naver Blog" },
    ] as any[];
    expect(await koreanizeNames({} as any, rs)).toEqual([]);
    expect(rs.map((r) => r.siteName)).toEqual(["위키트리", "위키백과", "아큐웨더", "네이버 블로그"]);
  });
  it("모르는 사이트는 배울 목록으로", async () => {
    const rs = [{ hostname: "www.someshop.kr", siteName: "Some Shop" }] as any[];
    expect(await koreanizeNames({} as any, rs)).toEqual(["www.someshop.kr"]);
  });
  it("첫 화면에서 한글 이름 찾기", () => {
    expect(pickKoreanName(`<meta property="og:site_name" content="제주올레"><title>Jeju Olle</title>`)).toBe("제주올레");
    expect(pickKoreanName(`<title>행복한 도시 | 평택시청</title>`)).toBe("평택시청");
    expect(pickKoreanName(`<title>Example</title>`)).toBeNull();
  });
});

import { isGenericImage } from "../src/brave";
describe("썸네일 거르기", () => {
  it("로고·기본 공유 그림은 빼기", () => {
    expect(isGenericImage("https://www.biff.kr/images/common/og_image.jpg")).toBe(true);
    expect(isGenericImage("https://site.com/img/logo.png")).toBe(true);
    expect(isGenericImage("https://cdn.site.com/news/2026/11/photo123.jpg")).toBe(false);
  });
  it("짧은 앞부분 제목도 사이트 이름 떼기", () => {
    expect(cleanTitle("재혼 황후 - 위키백과, 우리 모두의 백과사전", "위키백과")).toBe("재혼 황후");
  });
});

import { shopScore, filterResults } from "../src/filter";
import { looksOfficial } from "../src/search";
describe("쇼핑 거르기·공식 사이트", () => {
  it("상품 페이지는 거름", () => {
    expect(shopScore({ title: "삼양라면120g x 20", description: "대한민국 최초 라면인 삼양라면! 깔끔한 감칠맛이 일품입니다." })).toBeGreaterThanOrEqual(0.6);
    expect(shopScore({ title: "삼양라면 (120G*5)", description: "상품 고시 정보: 상품품목코드: 가공식품 · 상품판매코드: 8801073102545" })).toBeGreaterThanOrEqual(0.6);
    expect(shopScore({ title: "삼양라면", description: "삼양라면은 대한민국의 식료품 회사인 삼양식품에서 제조 중인 라면이다." })).toBeLessThan(0.6);
    const out = filterResults([
      { title: "x", url: "https://www.costco.co.kr/Foods/Processed-Food/p/652133", description: "", source: "web" },
      { title: "y", url: "https://lottemartzetta.com/products/OS8801073102545/details", description: "", source: "web" },
    ]);
    expect(out.kept.length).toBe(0);
  });
  it("공식 사이트 첫 화면", () => {
    const r = { section: "website", url: "https://mdev.samyangfoods.com/", hostname: "mdev.samyangfoods.com", title: "삼양식품", siteName: "삼양식품" } as any;
    expect(looksOfficial(r, "삼양라면")).toBe(true);
    expect(looksOfficial({ ...r, url: "https://x.com/a/b/c" }, "삼양라면")).toBe(false);
  });
});

import { breadcrumb } from "../src/format";
it("위키 주소에서 /w/ 빼기", () => {
  expect(breadcrumb("https://namu.wiki/w/재혼%20황후")).toBe("namu.wiki › 재혼 황후");
  expect(breadcrumb("https://ko.wikipedia.org/wiki/삼양라면")).toBe("ko.wikipedia.org › 삼양라면");
});

import { looksLikePlace } from "../src/filter";
describe("실제 장소는 살리기", () => {
  it("매장 안내·관광지는 거르지 않음", () => {
    const store = { title: "코스트코 양재점", url: "https://www.costco.co.kr/store-finder/Yangjae", description: "영업시간 10:00~22:00 · 서울 서초구 양재대로 159 · 주차 가능", source: "web" } as const;
    expect(looksLikePlace(store)).toBe(true);
    const out = filterResults([store]);
    expect(out.kept.length).toBe(1);
    const spot = { title: "성산일출봉", url: "https://www.visitjeju.net/kr/detail/view?contentsid=CONT_000000000500349", description: "입장료 5,000원 · 관람시간 07:00~19:00", source: "web" } as const;
    const o2 = filterResults([spot]);
    expect(o2.kept.length).toBe(1);
    expect(o2.kept[0].section).toBe("place");
  });
});
