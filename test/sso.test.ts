// @ts-ignore 테스트(Node)에서만 씀
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifySsoCode } from "../src/auth";

// 플레인홉(minihp lib/sso.ts signSsoCode)과 같은 방식으로 확인표를 만든다
const KEY = "test-signing-key";
// @ts-ignore
const b64u = (b: any): string => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function sign(a: string, c: string, s: string, e = Date.now() + 120_000) {
  const k = createHmac("sha256", KEY).update("sso|v1").digest();
  // @ts-ignore
  const body = b64u(Buffer.from(JSON.stringify({ a, c, s, e, n: "x" })));
  return `${body}.${b64u(createHmac("sha256", k).update(body).digest())}`;
}
const env = { MEDIA_SIGNING_KEY: KEY } as any;

describe("통합 로그인 확인표", () => {
  it("플레인홉이 만든 확인표를 받아들인다", async () => {
    expect(await verifySsoCode(env, sign("acc1", "plainsearch", "st"), "st")).toBe("acc1");
  });
  it("다른 서비스용·다른 state·지난 확인표는 거절", async () => {
    expect(await verifySsoCode(env, sign("acc1", "prayhope", "st"), "st")).toBeNull();
    expect(await verifySsoCode(env, sign("acc1", "plainsearch", "st"), "other")).toBeNull();
    expect(await verifySsoCode(env, sign("acc1", "plainsearch", "st", Date.now() - 1), "st")).toBeNull();
  });
  it("서명이 틀리면 거절", async () => {
    const code = sign("acc1", "plainsearch", "st");
    expect(await verifySsoCode(env, code.slice(0, -2) + "AA", "st")).toBeNull();
  });
});
