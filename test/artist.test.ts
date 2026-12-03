import { describe, expect, it } from "vitest";
import { isMusician } from "../src/artist";

describe("가수 알아보기", () => {
  it("위키백과 요약으로 가수·그룹 판단", () => {
    expect(isMusician("대한민국의 가수이자 배우이다.")).toBe(true);
    expect(isMusician("대한민국의 5인조 보이 그룹이다.")).toBe(true);
    expect(isMusician("대한민국의 식료품 회사이다.")).toBe(false);
  });
});
