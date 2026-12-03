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

import { pickSongs, songsFromWeb } from "../src/music";
describe("웹 결과로 곡 찾기", () => {
  const web = songsFromWeb([
    { hostname: "music.bugs.co.kr", url: "https://music.bugs.co.kr/track/30465939", title: "이 바보야/정승환", thumbnail: "a.jpg" },
    { hostname: "genie.co.kr", url: "https://www.genie.co.kr/detail/songInfo?xgnm=1", title: "이 바보야 / 정승환", thumbnail: "b.jpg" },
    { hostname: "melon.com", url: "https://www.melon.com/song/detail.htm?songId=1", title: "이 바보야 - 정승환" },
  ] as any);
  it("멜론·지니·벅스 곡 페이지에서 곡·가수", () => {
    expect(web[0]).toMatchObject({ title: "이 바보야", artist: "정승환", art: "a.jpg" });
    expect(web.length).toBe(3);
  });
  it("iTunes 가수 이름이 영어여도 웹에 곡이 있으면 보여 줌, 같은 곡은 한 번", () => {
    const it = [{ title: "이 바보야", artist: "Jung Seung Hwan", album: "목소리", preview: "p.m4a" }] as any;
    const out = pickSongs("바보야 정승환", it, web);
    expect(out.length).toBe(1);
    expect(out[0].preview).toBe("p.m4a");
  });
  it("iTunes 가 안 돼도 웹 곡으로", () => {
    expect(pickSongs("바보야 정승환", [], web)[0].title).toBe("이 바보야");
  });
});
