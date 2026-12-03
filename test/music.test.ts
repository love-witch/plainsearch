import { describe, expect, it } from "vitest";
import { isMusicQuery, overlap } from "../src/music";

describe("음악 검색", () => {
  const songs = [{ title: "좋은 날", artist: "아이유", album: "Real" }] as any[];
  it("곡·가수를 찾는 검색만 음악으로", () => {
    expect(isMusicQuery("아이유 좋은날", songs)).toBe(true);
    expect(isMusicQuery("좋은날", songs)).toBe(true);
    expect(isMusicQuery("삼양라면", [{ title: "라면 먹고 갈래", artist: "누군가" }] as any)).toBe(false);
  });
  it("겹침 정도", () => {
    expect(overlap("아이유 좋은날", "좋은 날 아이유")).toBeGreaterThanOrEqual(0.75);
  });
});
