import { describe, expect, it } from "vitest";
import { findVideo, parseSongPage, youtubeId } from "../src/songmeta";
describe("곡 페이지에서 발매일·앨범", () => {
  it("멜론 모양 (dt/dd)", () => {
    const html = `<dl class="list"><dt>앨범</dt><dd><a href="#">이 바보야</a></dd><dt>발매일</dt><dd>2021.02.04</dd><dt>장르</dt><dd>발라드</dd></dl>`;
    expect(parseSongPage(html)).toMatchObject({ date: "2021.02.04.", album: "이 바보야", genre: "발라드" });
  });
  it("벅스 모양 (th/td + time)", () => {
    const html = `<table><tr><th scope="row">앨범</th><td><a>Dear</a></td></tr><tr><th scope="row">발매일</th><td><time datetime="2019.6.3">2019.06.03</time></td></tr><tr><th>장르</th><td><a>발라드</a>, <a>국내</a></td></tr></table>`;
    expect(parseSongPage(html)).toMatchObject({ date: "2019.06.03.", album: "Dear", genre: "발라드" });
  });
});
describe("유튜브 영상", () => {
  it("아이디", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=abcdefghijk")).toBe("abcdefghijk");
    expect(youtubeId("https://youtu.be/abcdefghijk")).toBe("abcdefghijk");
    expect(youtubeId("https://m.youtube.com/shorts/abcdefghijk")).toBe("abcdefghijk");
  });
  it("제목·가수가 맞는 영상만, 커버는 빼기", () => {
    const res = [
      { url: "https://www.youtube.com/watch?v=CCCCCCCCCCC", title: "이 바보야 (cover) - 김아무개" },
      { url: "https://www.youtube.com/watch?v=AAAAAAAAAAA", title: "[MV] 정승환 - 이 바보야" },
    ] as any;
    expect(findVideo({ title: "이 바보야", artist: "정승환", album: "" }, res)).toBe("AAAAAAAAAAA");
    expect(findVideo({ title: "이 바보야", artist: "소향", album: "" }, res)).toBeUndefined();
  });
});

import { parseYoutubeResults } from "../src/songmeta";
describe("유튜브 검색 화면", () => {
  it("영상 아이디·제목", () => {
    const html = `var ytInitialData = {"contents":[{"videoRenderer":{"videoId":"AAAAAAAAAAA","thumbnail":{},"title":{"runs":[{"text":"[MV] 정승환 - 이 바보야 \\u0026 x"}]}}}]}`;
    expect(parseYoutubeResults(html)).toEqual([{ id: "AAAAAAAAAAA", title: "[MV] 정승환 - 이 바보야 & x" }]);
  });
});

import { parseGenieSearch, parseMelonSearch } from "../src/songmeta";
describe("멜론·지니 검색 화면", () => {
  it("곡 번호", () => {
    expect(parseMelonSearch(`<a href="javascript:melon.link.goSongDetail('33269016');">이 바보야</a><a onclick="goSongDetail('33269016')">`)).toEqual(["33269016"]);
    expect(parseGenieSearch(`<tr class="list" songid="93141217"><td>`)).toEqual(["93141217"]);
  });
});

import { parseMelonKeyword, parseSongPage as psp } from "../src/songmeta";
describe("멜론 자동완성·곡 페이지 (2026-12-05 실제 모양)", () => {
  it("곡 번호", () => {
    const t = `x({"STATUS":"0","SONGCONTENTS":[{"SONGID":"30120986","ARTISTNAME":"정승환","SONGNAME":"이 바보야","ALBUMNAME":"목소리"}]});`;
    expect(parseMelonKeyword(t, { title: "이 바보야", artist: "정승환" })).toEqual(["30120986"]);
  });
  it("발매일", () => {
    const h = `<meta property="og:title" content="이 바보야 - 정승환"><div class="meta">\n<dl class="list">\n<dt>앨범</dt>\n<dd><a href="javascript:melon.link.goAlbumDetail('10018979');">목소리</a></dd>\n<dt>발매일</dt>\n<dd>2016.11.29</dd>\n<dt>장르</dt>\n<dd>발라드</dd></dl></div>`;
    expect(psp(h)).toMatchObject({ date: "2016.11.29.", album: "목소리", genre: "발라드", name: "이 바보야 - 정승환" });
  });
});
