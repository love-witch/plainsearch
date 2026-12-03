import { describe, expect, it } from "vitest";
import { runSearchFor } from "../src/search";

const env = { MOCK_SEARCH: "true" } as any;
describe("섹션 보기 페이지", () => {
  it("결과가 없으면 다음 페이지도 없음", async () => {
    const r = await runSearchFor(env, "제주 올레길", "music", 1);
    expect(r.sections.music ?? []).toEqual([]);
    expect(r.more).toBe(false);
  });
  it("있는 섹션은 그 섹션 결과만", async () => {
    const r = await runSearchFor(env, "제주 올레길", "news", 1);
    expect(Object.keys(r.sections)).toEqual(["news"]);
    expect(r.more).toBe(false);
  });
});
