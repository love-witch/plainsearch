import { describe, expect, it } from "vitest";
import { bodyUrl, judgeBody } from "../src/bodycheck";

describe("본문 광고 확인", () => {
  it("네이버 블로그는 모바일 주소로 연다", () => {
    expect(bodyUrl("https://blog.naver.com/abc/223000000001")).toBe("https://m.blog.naver.com/abc/223000000001");
  });
  it("글 끝의 원고료 표시를 잡는다", () => {
    const html = `<div>${"좋았어요 ".repeat(2000)}</div><p>본 포스팅은 업체로부터 소정의 원고료를 받아 작성되었습니다.</p>`;
    expect(judgeBody(html).ad).toBe(true);
  });
  it("체험단 플랫폼 배너를 잡는다", () => {
    expect(judgeBody(`<img src="https://cdn.revu.net/banner.png">`).ad).toBe(true);
  });
  it("평범한 글은 통과", () => {
    expect(judgeBody(`<p>주말에 다녀왔어요. 내돈내산 후기입니다.</p>`).ad).toBe(false);
  });
});

import { extractImages } from "../src/bodycheck";
describe("블로그 사진 뽑기", () => {
  it("네이버 블로그 사진만, 작은 크기로, 최대 4장", () => {
    const html = `
      <img src="https://blogpfthumb-phinf.pstatic.net/p.jpg">
      <img src="https://storep-phinf.pstatic.net/sticker.png">
      <img src="https://mblogthumb-phinf.pstatic.net/a.jpg?type=w80_blur" data-lazy-src="https://mblogthumb-phinf.pstatic.net/a.jpg?type=w800">
      <img data-lazy-src="https://mblogthumb-phinf.pstatic.net/b.jpg?type=w800">
      <img src="https://mblogthumb-phinf.pstatic.net/b.jpg?type=w800">
      <img src="https://example.com/ad.jpg">
      <img src="https://blog.kakaocdn.net/dn/c.jpg"><img src="https://blog.kakaocdn.net/dn/d.jpg"><img src="https://blog.kakaocdn.net/dn/e.jpg">`;
    const out = extractImages(html, "https://m.blog.naver.com/x/1");
    expect(out).toEqual([
      "https://mblogthumb-phinf.pstatic.net/a.jpg?type=w400",
      "https://mblogthumb-phinf.pstatic.net/b.jpg?type=w400",
      "https://blog.kakaocdn.net/dn/c.jpg",
      "https://blog.kakaocdn.net/dn/d.jpg",
    ]);
  });
});

import { extractBlogMeta, isBusinessBlog } from "../src/bodycheck";
describe("블로그 이름·작성자", () => {
  it("네이버 블로그", () => {
    const html = `<meta property="og:site_name" content="네이버 블로그"><meta property="naver:blog:nickname" content="구두쟁이">
      <meta property="naver:blog:profile_image" content="https://blogpfthumb-phinf.pstatic.net/a.jpg"><script>var x={"blogName":"구두 이야기"}</script>`;
    expect(extractBlogMeta(html)).toEqual({ name: "구두 이야기", author: "구두쟁이", avatar: "https://blogpfthumb-phinf.pstatic.net/a.jpg" });
  });
  it("티스토리", () => {
    const html = `<meta property="og:site_name" content="여행 기록장"><meta name="by" content="민지">`;
    expect(extractBlogMeta(html)).toEqual({ name: "여행 기록장", author: "민지", avatar: undefined });
  });
  it("업체 블로그는 광고 점수 올림", () => {
    expect(isBusinessBlog({ name: "버윅 코리아 공식 블로그" })).toBe(false);
    expect(isBusinessBlog({ name: "버윅 스토어" })).toBe(true);
    expect(isBusinessBlog({ name: "구두 이야기", author: "구두쟁이" })).toBe(false);
    const body = `<p>${"좋아요 ".repeat(50)}</p><p>최저가로 만나보세요</p>`;
    expect(judgeBody(body).ad).toBe(false);
    expect(judgeBody(body, 0.5).ad).toBe(true);
  });
});

import { blogKey, parseTistoryRss } from "../src/blogprofile";
describe("티스토리 블로그 이름·주인", () => {
  it("주소에서 키", () => {
    expect(blogKey("https://slowdin.tistory.com/entry/abc")).toBe("t:slowdin");
    expect(blogKey("https://blog.naver.com/hello_1/2234")).toBe("n:hello_1");
    expect(blogKey("https://www.tistory.com/x")).toBeNull();
    expect(blogKey("https://example.com/a")).toBeNull();
  });
  it("RSS 에서 이름·주인", () => {
    const xml = `<rss><channel><title>콜드제로</title><item><title>글</title><author>ColdZero</author></item></channel></rss>`;
    expect(parseTistoryRss(xml)).toEqual({ name: "콜드제로", author: "ColdZero" });
  });
});
