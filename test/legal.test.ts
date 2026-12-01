import { describe, expect, it } from "vitest";
import { rewriteLinks } from "../src/legal";

describe("통합 문서 링크", () => {
  it("우리 화면이 있는 문서는 플레인서치 주소로", () => {
    expect(rewriteLinks('<a href="/privacy">x</a>')).toBe('<a href="/privacy">x</a>');
    expect(rewriteLinks('<a href="/support">x</a>')).toBe('<a href="/contact">x</a>');
    expect(rewriteLinks('<a href="/faq#q1">x</a>')).toBe('<a href="/account-guide#q1">x</a>');
  });
  it("계정 기능(탈퇴 등)만 창구로", () => {
    expect(rewriteLinks('<a href="/account/withdraw">x</a>')).toBe('<a href="https://plainhop.com/account/withdraw" rel="noopener">x</a>');
  });
  it("메일·외부 링크는 그대로", () => {
    expect(rewriteLinks('<a href="mailto:a@b.c">x</a>')).toBe('<a href="mailto:a@b.c">x</a>');
  });
});
