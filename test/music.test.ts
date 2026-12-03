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

import { musicLinks } from "../src/music";
describe("들을 수 있는 곳 링크", () => {
  it("실제 곡 페이지가 있으면 그 페이지로", () => {
    const web = songsFromWeb([
      { hostname: "music.bugs.co.kr", url: "https://music.bugs.co.kr/track/30465939", title: "이 바보야/정승환" },
      { hostname: "genie.co.kr", url: "https://www.genie.co.kr/detail/songInfo?xgnm=1", title: "이 바보야 / 정승환" },
      { hostname: "melon.com", url: "https://www.melon.com/song/detail.htm?songId=1", title: "이 바보야 - 정승환" },
    ] as any);
    const [song] = pickSongs("바보야 정승환", [{ title: "이 바보야", artist: "정승환", album: "목소리", preview: "p" }] as any, web);
    const links = Object.fromEntries(musicLinks(song).map((l) => [l.label, l.href]));
    expect(links["벅스"]).toBe("https://music.bugs.co.kr/track/30465939");
    expect(links["지니"]).toBe("https://www.genie.co.kr/detail/songInfo?xgnm=1");
    expect(links["멜론"]).toBe("https://www.melon.com/song/detail.htm?songId=1");
    expect(song.preview).toBe("p");
  });
});

import { stripSiteName, lyricsLink } from "../src/music";
describe("사이트 이름 떼기", () => {
  it("'스토커 - 10CM - 벅스' → 스토커 / 10CM", () => {
    const [s] = songsFromWeb([{ hostname: "music.bugs.co.kr", url: "https://music.bugs.co.kr/track/1", title: "스토커 - 10CM - 벅스" }] as any);
    expect(s).toMatchObject({ title: "스토커", artist: "10CM" });
    expect(lyricsLink(s)).toBe("https://music.bugs.co.kr/track/1");
    expect(stripSiteName("10CM | 멜론")).toBe("10CM");
  });
});

describe("휴대폰·PC 링크", () => {
  it("휴대폰이면 모바일 페이지, 곡 페이지 없는 서비스는 안 보임", () => {
    const s = { title: "스토커", artist: "10CM", album: "", pages: { 멜론: "https://www.melon.com/song/detail.htm?songId=5", 벅스: "https://music.bugs.co.kr/track/7" } } as any;
    const m = Object.fromEntries(musicLinks(s, true).map((l) => [l.label, l.href]));
    expect(m["멜론"]).toBe("https://m2.melon.com/song/detail.htm?songId=5");
    expect(m["벅스"]).toBe("https://m.bugs.co.kr/track/7");
    expect(m["지니"]).toBeUndefined();
    expect(lyricsLink(s, true)).toBe("https://m2.melon.com/song/lyrics.htm?songId=5");
    expect(m["유튜브"]).toContain("m.youtube.com/results");
  });
});

describe("원곡·인기곡 먼저", () => {
  it("검색 결과 글에 많이 나온 가수의 곡이 먼저, 커버는 뒤로, 일본어 장르는 빼기", () => {
    const it = [
      { title: "이 바보야", artist: "소향", genre: "アジア" },
      { title: "이 바보야 (Orgel Cover Ver.)", artist: "Bom Kim" },
      { title: "이 바보야", artist: "정승환", genre: "Ballad" },
    ] as any;
    const out = pickSongs("이바보야", it, [], "정승환 이 바보야 가사 · 정승환 노래 정승환");
    expect(out.map((s) => s.artist)).toEqual(["정승환", "소향", "Bom Kim"]);
    expect(out[0].genre).toBe("발라드");
    expect(out[1].genre).toBeUndefined();
  });
});

describe("검색어와 제목이 같은 곡 먼저", () => {
  it("'이바보야' → '이 바보야'가 '바보야'보다 먼저", () => {
    const web = [
      { title: "바보야", artist: "재하(JAE HA)", pages: { 벅스: "b" } },
      { title: "이 바보야", artist: "정승환", pages: { 멜론: "m" } },
    ] as any;
    expect(pickSongs("이바보야", [], web, "재하 바보야 정승환 이 바보야")[0].artist).toBe("정승환");
  });
});
