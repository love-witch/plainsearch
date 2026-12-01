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
