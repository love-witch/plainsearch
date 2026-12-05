// 어학사전 탭
//  - 국어: 국립국어원 표준국어대사전 (키 STDICT_KEY, 2026-12 주소가 kdict.korean.go.kr/standard 로 바뀜)
//  - 한영: 국립국어원 한국어기초사전 영어 번역 (키 KRDICT_KEY)
//  - 영어 단어: 영영 dictionaryapi.dev (키 없음) + 영한 뜻 한국어 위키낱말사전 (키 없음)
// 모두 무료, Brave 사용 없음. 결과는 30일 기억.
import type { Env } from "./types";
import { decodeEntities } from "./format";
import { saveDiag } from "./db";

export interface KoEntry { word: string; no?: string; pos?: string; senses: string[]; link?: string }
export interface KoEnEntry { word: string; pos?: string; senses: { en: string; dfn?: string; ko?: string }[]; link?: string }
export interface EnEntry { word: string; phonetic?: string; audio?: string; ko: string[]; meanings: { pos: string; defs: { en: string; ex?: string }[] }[] }
export interface DictResult { ko: KoEntry[]; koen: KoEnEntry[]; en: EnEntry | null; missingKeys: string[] }

const isEnglish = (q: string) => /^[a-z][a-z' -]{0,40}$/i.test(q.trim());
const t = (s?: string) => (s ? decodeEntities(s.replace(/^<!\[CDATA\[|\]\]>$/g, "")).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim() : "");

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2500), headers: { "User-Agent": "PlainSearch/1.0 (+https://plainsearch.co.kr)" } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}
async function getText(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(2500), headers: { "User-Agent": "PlainSearch/1.0 (+https://plainsearch.co.kr)" } });
    return r.ok ? await r.text() : null;
  } catch {
    return null;
  }
}

/** 표준국어대사전 검색 (JSON) */
export function parseStdict(j: unknown): KoEntry[] {
  type Item = { word?: string; sup_no?: string; pos?: string; target_code?: string; sense?: { definition?: string; link?: string } | { definition?: string; link?: string }[] };
  const items = ((j as { channel?: { item?: Item[] } })?.channel?.item ?? []) as Item[];
  const map = new Map<string, KoEntry>();
  for (const i of items) {
    const word = t(i.word).replace(/[-^]/g, "");
    if (!word) continue;
    const k = `${word}|${i.sup_no ?? ""}|${i.pos ?? ""}`;
    const e = map.get(k) ?? { word, no: i.sup_no && i.sup_no !== "0" ? i.sup_no : undefined, pos: i.pos || undefined, senses: [], link: undefined };
    for (const s of Array.isArray(i.sense) ? i.sense : i.sense ? [i.sense] : []) {
      const d = t(s.definition);
      if (d && e.senses.length < 4) e.senses.push(d);
      e.link ??= s.link;
    }
    map.set(k, e);
  }
  return [...map.values()].slice(0, 6);
}

/** 한국어기초사전 검색 (XML, 영어 번역) */
export function parseKrdict(xml: string): KoEnEntry[] {
  const out: KoEnEntry[] = [];
  for (const item of xml.split(/<item>/).slice(1)) {
    const word = t(item.match(/<word>([\s\S]*?)<\/word>/)?.[1]);
    if (!word) continue;
    const pos = t(item.match(/<pos>([\s\S]*?)<\/pos>/)?.[1]) || undefined;
    const link = t(item.match(/<link>([\s\S]*?)<\/link>/)?.[1]) || undefined;
    const senses: KoEnEntry["senses"] = [];
    for (const s of item.split(/<sense>/).slice(1)) {
      const en = t(s.match(/<trans_word>([\s\S]*?)<\/trans_word>/)?.[1]);
      if (!en) continue;
      senses.push({ en, dfn: t(s.match(/<trans_dfn>([\s\S]*?)<\/trans_dfn>/)?.[1]) || undefined, ko: t(s.match(/<definition>([\s\S]*?)<\/definition>/)?.[1]) || undefined });
      if (senses.length >= 4) break;
    }
    if (senses.length) out.push({ word, pos, senses, link });
    if (out.length >= 5) break;
  }
  return out;
}

/** 위키낱말사전(한국어판) 영어 단어의 한국어 뜻 */
export function parseKoWiktionary(wikitext: string): string[] {
  const m = wikitext.match(/==\s*영어\s*==([\s\S]*?)(?:\n==[^=]|$)/);
  if (!m) return [];
  const out: string[] = [];
  for (const line of m[1].split("\n")) {
    if (!/^#[^:*#]/.test(line)) continue;
    const s = line
      .replace(/^#\s*/, "")
      .replace(/\{\{[^{}|]*\|([^{}|]*)\}\}/g, "$1")
      .replace(/\{\{[^{}]*\}\}/g, "")
      .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
      .replace(/'{2,}/g, "")
      .replace(/<[^>]+>/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (s && s.length <= 80 && /[가-힣]/.test(s)) out.push(s);
    if (out.length >= 5) break;
  }
  return out;
}

async function english(word: string): Promise<EnEntry | null> {
  const w = word.trim().toLowerCase();
  const [api, wk] = await Promise.all([
    getJson<{ word: string; phonetic?: string; phonetics?: { text?: string; audio?: string }[]; meanings?: { partOfSpeech: string; definitions: { definition: string; example?: string }[] }[] }[]>(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(w)}`,
    ),
    getJson<{ parse?: { wikitext?: string } }>(
      `https://ko.wiktionary.org/w/api.php?action=parse&format=json&formatversion=2&prop=wikitext&redirects=1&page=${encodeURIComponent(w)}`,
    ),
  ]);
  const first = Array.isArray(api) ? api[0] : undefined;
  const ko = wk?.parse?.wikitext ? parseKoWiktionary(wk.parse.wikitext) : [];
  if (!first && !ko.length) return null;
  const meanings = (Array.isArray(api) ? api : []).flatMap((e) => e.meanings ?? []).slice(0, 4).map((m) => ({
    pos: m.partOfSpeech,
    defs: m.definitions.slice(0, 3).map((d) => ({ en: d.definition, ex: d.example })),
  }));
  const ph = first?.phonetics?.find((p) => p.audio) ?? first?.phonetics?.find((p) => p.text);
  return { word: first?.word ?? w, phonetic: first?.phonetic ?? ph?.text, audio: ph?.audio || undefined, ko, meanings };
}

/** 한국어기초사전 (한영) — 느릴 때가 있어 4초까지, 실패하면 진단 기록 */
async function krdict(env: Env, q: string): Promise<string | null> {
  const url = `https://krdict.korean.go.kr/api/search?key=${env.KRDICT_KEY}&num=10&translated=y&trans_lang=1&q=${encodeURIComponent(q)}`;
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { "User-Agent": "Mozilla/5.0 (compatible; PlainSearch/1.0; +https://plainsearch.co.kr)" } });
      const text = await r.text();
      if (r.ok && /<channel>/.test(text)) return text;
      await saveDiag(env, [{ source: "krdict", ok: false, detail: `${q} · HTTP ${r.status} · ${text.slice(0, 300).replace(/\s+/g, " ")}` }]).catch(() => {});
    } catch (e) {
      await saveDiag(env, [{ source: "krdict", ok: false, detail: `${q} · ${String(e)}` }]).catch(() => {});
    }
  }
  return null;
}

/** 표준국어대사전 (응답이 이상하면 진단 기록) */
async function stdict(env: Env, q: string): Promise<unknown> {
  try {
    const r = await fetch(`https://kdict.korean.go.kr/standard/api/search.do?key=${env.STDICT_KEY}&req_type=json&num=10&q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(2500),
      headers: { "User-Agent": "Mozilla/5.0 (compatible; PlainSearch/1.0; +https://plainsearch.co.kr)" },
    });
    const text = await r.text();
    try {
      const j = JSON.parse(text);
      if (!(j as { channel?: unknown }).channel) throw new Error("no channel");
      return j;
    } catch {
      await saveDiag(env, [{ source: "stdict", ok: false, detail: `HTTP ${r.status} · ${r.headers.get("content-type")} · ${text.slice(0, 400).replace(/\s+/g, " ")}` }]).catch(() => {});
      return null;
    }
  } catch (e) {
    await saveDiag(env, [{ source: "stdict", ok: false, detail: String(e) }]).catch(() => {});
    return null;
  }
}

export async function searchDict(env: Env, query: string): Promise<DictResult> {
  const q = query.trim().slice(0, 40);
  const key = `dict:v3:${q.toLowerCase()}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<DictResult>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const missingKeys: string[] = [];
  let res: DictResult;
  if (isEnglish(q)) {
    res = { ko: [], koen: [], en: await english(q), missingKeys };
  } else {
    if (!env.STDICT_KEY) missingKeys.push("표준국어대사전");
    if (!env.KRDICT_KEY) missingKeys.push("한국어기초사전");
    const [std, kr] = await Promise.all([
      env.STDICT_KEY ? stdict(env, q) : null,
      env.KRDICT_KEY ? krdict(env, q) : null,
    ]);
    res = { ko: std ? parseStdict(std) : [], koen: kr ? parseKrdict(kr) : [], en: null, missingKeys };
    await saveDiag(env, [{ source: "dict_last", ok: res.ko.length > 0, detail: `${q} · 국어키 ${env.STDICT_KEY ? "있음" : "없음"} · 한영키 ${env.KRDICT_KEY ? "있음" : "없음"} · 국어 ${res.ko.length}개 · 한영 ${res.koen.length}개 · 응답 ${std ? JSON.stringify(std).slice(0, 300) : "없음"}` }]).catch(() => {});
  }
  const found = res.ko.length || res.koen.length || res.en;
  if (env.CACHE && !missingKeys.length && (isEnglish(q) || (res.ko.length && res.koen.length))) {
    try {
      await env.CACHE.put(key, JSON.stringify(res), { expirationTtl: found ? 30 * 86400 : 86400 });
    } catch {}
  }
  return res;
}
