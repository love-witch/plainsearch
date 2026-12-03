import { describe, expect, it } from "vitest";
import { adScore, classify, filterResults, hostnameOf, isBlocked } from "../src/filter";
import { mockResults } from "../src/mock";
import { stripTags } from "../src/brave";
import type { RawResult } from "../src/types";

const r = (url: string, title = "제목", description = "", source: RawResult["source"] = "web"): RawResult => ({
  url, title, description, source,
});

describe("isBlocked", () => {
  it("쇼핑·영상 도메인과 하위 도메인을 막는다", () => {
    expect(isBlocked("https://www.coupang.com/vp/products/1")).toBe(true);
    expect(isBlocked("https://smartstore.naver.com/shop/products/1")).toBe(true);
    // 유튜브 등 영상은 거르지 않음 (콘텐츠 섹션)
    expect(isBlocked("https://m.youtube.com/watch?v=1")).toBe(false);
  });
  it("일반 사이트·블로그는 통과", () => {
    expect(isBlocked("https://blog.naver.com/a/1")).toBe(false);
    expect(isBlocked("https://www.korea.kr/")).toBe(false);
  });
  it("비슷한 이름의 다른 도메인은 막지 않는다", () => {
    expect(isBlocked("https://notcoupang.com/")).toBe(false);
  });
  it("잘못된 URL은 막는다", () => {
    expect(isBlocked("not a url")).toBe(true);
  });
});

describe("adScore", () => {
  it("협찬 표시 문구는 높은 점수", () => {
    expect(adScore({ title: "후기", description: "소정의 원고료를 받아 작성했습니다" })).toBeGreaterThanOrEqual(0.6);
  });
  it("내돈내산은 점수를 낮춘다", () => {
    expect(adScore({ title: "내돈내산 후기", description: "직접 사서 써 봤어요" })).toBe(0);
  });
  it("AI 상투 문구만 하나 있으면 숨기지 않는다", () => {
    expect(adScore({ title: "정리", description: "결론적으로 좋았어요" })).toBeLessThan(0.6);
  });
});

describe("classify", () => {
  it("섹션 분류", () => {
    expect(classify(r("https://x.tistory.com/1"), "x.tistory.com")).toBe("experience");
    expect(classify(r("https://www.yna.co.kr/a"), "yna.co.kr")).toBe("news");
    expect(classify(r("https://a.com", "t", "", "news"), "a.com")).toBe("news");
    expect(classify(r("https://namu.wiki/w/a"), "namu.wiki")).toBe("content");
    expect(classify(r("https://www.korea.kr"), "korea.kr")).toBe("website");
  });
});

describe("filterResults", () => {
  it("가짜 결과에서 광고·쇼핑·영상을 거르고 나머지를 섹션에 나눈다", () => {
    const { kept, hidden } = filterResults(mockResults("테스트"));
    const urls = kept.map((k) => k.url);
    expect(urls.some((u) => u.includes("coupang"))).toBe(false);
    expect(kept.find((k) => k.url.includes("youtube"))?.section).toBe("content");
    expect(urls.some((u) => u.includes("adblog"))).toBe(false);
    expect(urls.some((u) => u.includes("ai-farm"))).toBe(false);
    expect(hidden).toBe(3);
    expect(kept.find((k) => k.url.includes("someone/2230"))?.section).toBe("experience");
  });
  it("같은 URL 중복을 없앤다", () => {
    const { kept } = filterResults([r("https://a.com/x?utm=1"), r("https://a.com/x/")]);
    expect(kept).toHaveLength(1);
  });
});

describe("helpers", () => {
  it("hostnameOf는 www를 뗀다", () => expect(hostnameOf("https://www.A.com/x")).toBe("a.com"));
  it("stripTags", () => expect(stripTags("<strong>A</strong> &amp; B")).toBe("A & B"));
});

import { filterResults as fr2 } from "../src/filter";
describe("악보 판매 사이트", () => {
  const raw = [{ url: "https://www.akbobada.com/musicDetail.html?musicID=1", title: "이 바보야 악보", description: "정승환 이 바보야 악보" }] as any;
  it("노래 제목 검색에서는 거름", () => expect(fr2(raw, [], "이 바보야").kept.length).toBe(0));
  it("'악보' 검색에서는 보여 줌", () => expect(fr2(raw, [], "이 바보야 악보").kept.length).toBe(1));
});
