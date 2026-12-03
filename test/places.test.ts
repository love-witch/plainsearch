import { describe, expect, it } from "vitest";
import { formatDistance, relevant, shortCategory } from "../src/places";

describe("장소", () => {
  it("검색어가 이름에 들어간 장소만", () => {
    expect(relevant("써브웨이 평택에듀타운점", "서브웨이 에듀타운")).toBe(true);
    expect(relevant("맥도날드 평택점", "서브웨이 에듀타운")).toBe(false);
    expect(relevant("써브웨이 평택고덕점", "서브웨이")).toBe(true);
  });
  it("분류·거리 표시", () => {
    expect(shortCategory("음식점 > 패스트푸드 > 써브웨이")).toBe("패스트푸드");
    expect(shortCategory("여행 > 관광,명소")).toBe("관광,명소");
    expect(formatDistance(430)).toBe("430m");
    expect(formatDistance(2345)).toBe("2.3km");
  });
});
