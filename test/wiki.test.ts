import { describe, expect, it } from "vitest";
import { isWiki, parseFacts, parseNamuSections } from "../src/wiki";

describe("위키 결과 정리", () => {
  it("나무위키·위키백과 알아보기", () => {
    expect(isWiki({ hostname: "namu.wiki", url: "https://namu.wiki/w/재혼 황후" } as any)).toBe("namu");
    expect(isWiki({ hostname: "ko.wikipedia.org", url: "https://ko.wikipedia.org/wiki/재혼_황후" } as any)).toBe("wikipedia");
    expect(isWiki({ hostname: "example.com", url: "https://example.com/w/x" } as any)).toBeNull();
  });
  it("정보 표에서 장르·작가", () => {
    const html = `<table><tr><td colspan="2">재혼 황후</td></tr><tr><td><strong>장르</strong></td><td>궁중 로맨스, 후회, 계약, 재혼</td></tr>
      <tr><td>작가</td><td><a href="/w/x">알파타르트</a><sup>[1]</sup></td></tr><tr><td>연재처</td><td>네이버 시리즈</td></tr><tr><td>기타</td><td>무시</td></tr></table>`;
    expect(parseFacts(html)).toEqual([["장르", "궁중 로맨스, 후회, 계약, 재혼"], ["작가", "알파타르트"], ["연재처", "네이버 시리즈"]]);
  });
  it("나무위키 목차", () => {
    const html = `<h2 class="a"><span class="b"><a href="#toc" id="s-1">1.</a> <span id="개요">개요</span></span></h2>
      <h2><span><a href="#toc" id="s-2">2.</a> <span id="줄거리">줄거리</span></span></h2>
      <h2><span><a href="#toc" id="s-9">9.</a> <span id="각주">각주</span></span></h2>`;
    expect(parseNamuSections(html)).toEqual([{ title: "개요", anchor: "s-1" }, { title: "줄거리", anchor: "s-2" }]);
    expect(parseNamuSections(`<h2>3. 연재 현황[편집]</h2>`)).toEqual([{ title: "연재 현황", anchor: "s-3" }]);
  });
});
