import { describe, expect, it } from "vitest";
import { sameName, skeleton } from "../src/romanize";
describe("한글·로마자 가수 이름", () => {
  it("같은 사람", () => {
    expect(sameName("정승환", "Jung Seung Hwan")).toBe(true);
    expect(sameName("아이유", "IU")).toBe(false); // 너무 짧아 판단 안 함
    expect(sameName("성시경", "Sung Si Kyung")).toBe(true);
    expect(sameName("박효신", "Park Hyo Shin")).toBe(true);
  });
  it("다른 사람", () => {
    expect(sameName("정승환", "Sohyang & Shin Yong Jae")).toBe(false);
    expect(sameName("정승환", "Bom Kim")).toBe(false);
  });
  it("뼈대", () => expect(skeleton("정승환")).toBe(skeleton("Jung Seung Hwan")));
});
