import { describe, expect, it } from "vitest";
import { naverBlogId, parseRss } from "../src/blogprofile";
describe("네이버 블로그 프로필", () => {
  it("주소에서 블로그 아이디", () => {
    expect(naverBlogId("https://blog.naver.com/hello_1/223456789")).toBe("hello_1");
    expect(naverBlogId("https://m.blog.naver.com/PostView.naver?blogId=abc&logNo=1")).toBe("abc");
    expect(naverBlogId("https://m.blog.naver.com/PostView.naver?logNo=1")).toBeNull();
    expect(naverBlogId("https://tistory.com/abc/1")).toBeNull();
  });
  it("RSS 에서 이름·사진", () => {
    const xml = `<rss><channel><title><![CDATA[하늘 일기]]></title><image><url>http://blogpfthumb-phinf.pstatic.net/a/b.jpg</url><title>하늘 일기</title></image><item><title>글</title></item></channel></rss>`;
    expect(parseRss(xml)).toEqual({ name: "하늘 일기", avatar: "https://blogpfthumb-phinf.pstatic.net/a/b.jpg" });
  });
});
