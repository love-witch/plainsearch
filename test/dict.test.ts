import { describe, expect, it } from "vitest";
import { parseKoWiktionary, parseKrdict, parseStdict } from "../src/dict";
describe("어학사전", () => {
  it("표준국어대사전", () => {
    const j = { channel: { item: [{ word: "사과", sup_no: "1", pos: "명사", sense: { definition: "사과나무의 열매.", link: "https://x" } }, { word: "사과", sup_no: "2", pos: "명사", sense: { definition: "자기의 잘못을 인정하고 용서를 빎." } }] } };
    const r = parseStdict(j);
    expect(r.length).toBe(2);
    expect(r[0]).toMatchObject({ word: "사과", no: "1", pos: "명사", senses: ["사과나무의 열매."] });
  });
  it("한국어기초사전 영어 번역", () => {
    const xml = `<channel><item><word>사과</word><pos>명사</pos><link>https://k</link><sense><definition>사과나무의 열매.</definition><translation><trans_lang>영어</trans_lang><trans_word><![CDATA[apple]]></trans_word><trans_dfn><![CDATA[The fruit of an apple tree.]]></trans_dfn></translation></sense></item></channel>`;
    expect(parseKrdict(xml)[0]).toMatchObject({ word: "사과", pos: "명사", senses: [{ en: "apple", dfn: "The fruit of an apple tree." }] });
  });
  it("위키낱말사전 영어 단어의 한국어 뜻", () => {
    const w = `== 영어 ==\n=== 명사 ===\n# [[사과]]\n#: 예문\n# [[사과나무]]\n== 독일어 ==\n# 다른 것`;
    expect(parseKoWiktionary(w)).toEqual(["사과", "사과나무"]);
  });
});
