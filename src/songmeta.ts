import { noteBrave, saveDiag } from "./db";
// 곡의 발매일·앨범·장르를 멜론·벅스·지니 곡 페이지에서, 들어 볼 영상은 검색 결과의 유튜브에서.
// 애플 한국 스토어 검색이 0개를 주고(2026-12 확인) 미국 스토어에는 한국 곡이 적어서, 애플만 믿지 않는다.
import type { Env, SearchResult } from "./types";
import type { Song } from "./music";
import { withinBudget, type Background } from "./budget";
import { decodeEntities } from "./format";
import { sameName } from "./romanize";
import { braveSearch } from "./brave";

export interface SongMeta { date?: string; album?: string; genre?: string; art?: string; name?: string }

const clean = (s: string) => s.toLowerCase().replace(/\(.*?\)|\[.*?\]/g, "").replace(/[^0-9a-z가-힣]/g, "");

/** 곡 페이지 HTML → 발매일·앨범·장르 (멜론 dt/dd, 벅스 th/td, 지니 span 모두 '이름 다음 값' 모양) */
export function parseSongPage(html: string): SongMeta {
  const text = decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<(?:br|\/?(?:dt|dd|th|td|tr|li|p|div|span|h\d|time|a|strong|em))\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const after = (label: RegExp) => {
    const i = text.findIndex((l) => label.test(l));
    if (i < 0) return undefined;
    const same = text[i].replace(label, "").replace(/^[\s:|]+/, "").trim();
    return same || text[i + 1];
  };
  const d = after(/^발매일\s*/)?.match(/(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})/);
  const album = after(/^앨범\s*(?:명)?\s*$|^앨범\s*:/);
  const genre = after(/^장르\s*/);
  const art = html.match(/<meta[^>]+property=["']og:image["'][^>]*content=["']([^"']+)["']/i)?.[1];
  const name = decodeEntities(html.match(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i)?.[1] ?? "") || undefined;
  return {
    date: d ? `${d[1]}.${d[2].padStart(2, "0")}.${d[3].padStart(2, "0")}.` : undefined,
    album: album && album.length <= 60 && !/^\d/.test(album) ? album : undefined,
    genre: genre && genre.length <= 30 ? genre.split(/[,/]/)[0].trim() : undefined,
    art: art && /^https:/.test(art) ? art : undefined,
    name,
  };
}

const BROWSER = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "Accept-Language": "ko-KR,ko;q=0.9" };

/** 멜론·지니 검색 화면에서 곡 번호 찾기 (검색 결과에 곡 페이지가 벅스뿐일 때 — 벅스는 서버에서 525 오류) */
export function parseMelonSearch(html: string): string[] {
  const ids = [...html.matchAll(/goSongDetail\(\s*'?(\d{4,12})'?\s*\)|data-song-no="(\d{4,12})"/g)].map((m) => m[1] ?? m[2]);
  return [...new Set(ids)].slice(0, 3);
}
/** 멜론 자동완성 JSON(x({...}))에서 제목·가수가 맞는 곡 번호 */
export function parseMelonKeyword(text: string, s: { title: string; artist: string }): string[] {
  try {
    const j = JSON.parse(text.slice(text.indexOf("(") + 1, text.lastIndexOf(")"))) as { SONGCONTENTS?: { SONGID: string; SONGNAME: string; ARTISTNAME: string }[] };
    const list = j.SONGCONTENTS ?? [];
    const ok = list.filter((x) => clean(x.SONGNAME) === clean(s.title) && (clean(x.ARTISTNAME).includes(clean(s.artist)) || clean(s.artist).includes(clean(x.ARTISTNAME))));
    return (ok.length ? ok : list.filter((x) => clean(x.SONGNAME) === clean(s.title))).map((x) => x.SONGID).slice(0, 2);
  } catch {
    return [];
  }
}
export function parseGenieSearch(html: string): string[] {
  const ids = [...html.matchAll(/songid="(\d{4,12})"|fnViewSongInfo\(\s*'?(\d{4,12})'?\s*\)/g)].map((m) => m[1] ?? m[2]);
  return [...new Set(ids)].slice(0, 3);
}
async function searchIds(url: string, parse: (h: string) => string[]): Promise<string[]> {
  try {
    const r = await fetch(url, { headers: BROWSER, signal: AbortSignal.timeout(2500) });
    return r.ok ? parse(await r.text()) : [];
  } catch {
    return [];
  }
}
/** 곡 이름·가수로 멜론(없으면 지니) 곡 페이지 주소 찾기, 30일 기억 */
async function findSongPages(env: Env, s: Song): Promise<string[]> {
  const key = `songpage:v2:${clean(s.title)}|${clean(s.artist)}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<string[]>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const q = encodeURIComponent(`${s.artist} ${s.title}`);
  // 멜론 검색창 자동완성(JSON)이 곡 번호를 바로 줌 (2026-12-05 확인: '정승환 이 바보야' → 30120986)
  const [m, g] = await Promise.all([
    searchIds(`https://www.melon.com/search/keyword/index.json?jscallback=x&query=${q}`, (h) => parseMelonKeyword(h, s)),
    searchIds(`https://www.genie.co.kr/search/searchSong?query=${q}`, parseGenieSearch),
  ]);
  const urls = [...m.map((id) => `https://www.melon.com/song/detail.htm?songId=${id}`), ...g.map((id) => `https://www.genie.co.kr/detail/songInfo?xgnm=${id}`)];
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(urls), { expirationTtl: urls.length ? 30 * 86400 : 86400 });
    } catch {}
  }
  return urls;
}

async function fetchMeta(env: Env, url: string): Promise<SongMeta> {
  const key = `songmeta:v5:${url}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<SongMeta>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  let meta: SongMeta = {};
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "Accept-Language": "ko-KR,ko;q=0.9" },
      signal: AbortSignal.timeout(2500),
    });
    const html = res.ok ? (await res.text()).slice(0, 400000) : "";
    if (res.ok) meta = parseSongPage(html);
    // 진단: 페이지는 열렸는데 발매일을 못 읽으면 '발매' 근처 글을 기록 (어떻게 생겼는지 보고 고치려고)
    if (!meta.date) {
      const at = html.indexOf("발매");
      const near = (at >= 0 ? html.slice(Math.max(0, at - 300), at + 300) : html.replace(/<script[\s\S]*?<\/script>/gi, "").slice(0, 600)).replace(/\s+/g, " ");
      saveDiag(env, [{ source: `songpage_${new URL(url).hostname}`, ok: false, detail: `HTTP ${res.status} · ${html.length}B · ${url} · ${near}` }]).catch(() => {});
    }
  } catch {
    return {};
  }
  if (env.CACHE) {
    try {
      // 발매일은 바뀌지 않으니 3개월, 못 찾았으면 하루
      await env.CACHE.put(key, JSON.stringify(meta), { expirationTtl: meta.date ? 90 * 86400 : 86400 });
    } catch {}
  }
  return meta;
}

/** 유튜브 영상 아이디 */
export function youtubeId(url: string): string | null {
  try {
    const u = new URL(url);
    if (/(^|\.)youtu\.be$/.test(u.hostname)) return u.pathname.slice(1, 12) || null;
    if (!/(^|\.)youtube\.com$/.test(u.hostname)) return null;
    const v = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{11})/)?.[1];
    return v && /^[\w-]{11}$/.test(v) ? v : null;
  } catch {
    return null;
  }
}

/** 검색 결과에서 이 곡의 유튜브 영상 (제목과 가수가 영상 제목에 함께 있을 때만) */
export function findVideo(song: Song, results: SearchResult[]): string | undefined {
  const t = clean(song.title);
  const a = clean(song.artist);
  if (!t) return undefined;
  for (const r of results) {
    const id = youtubeId(r.url);
    if (!id) continue;
    const vt = clean(`${r.title}`);
    if (!vt.includes(t)) continue;
    if (/cover|커버|inst|mr|노래방|karaoke|reaction|리액션/i.test(r.title)) continue;
    const words = r.title.split(/[\s\-|/()[\]【】「」'"]+/).filter(Boolean);
    if ((a && vt.includes(a)) || words.some((w) => sameName(song.artist, w)) || sameName(song.artist, r.title.split(/[-–|(]/)[0])) return id;
  }
  return undefined;
}

/** 유튜브 검색 화면에서 영상 목록 (무료, 막히면 빈 목록) */
export function parseYoutubeResults(html: string): { id: string; title: string }[] {
  const out: { id: string; title: string }[] = [];
  const re = /"videoRenderer":\{"videoId":"([\w-]{11})"[\s\S]{0,1500}?"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) && out.length < 10) {
    let title = m[2];
    try {
      title = JSON.parse(`"${m[2]}"`);
    } catch {}
    out.push({ id: m[1], title });
  }
  return out;
}

/** 곡의 유튜브 영상 찾기: ① 유튜브 검색 화면(무료) ② 안 되면 Brave 웹 검색 'site:youtube.com'(요청 1번). 30일 기억 */
async function findYoutube(env: Env, s: Song, bg?: Background): Promise<{ id?: string; via: string }> {
  const key = `yt:v1:${clean(s.title)}|${clean(s.artist)}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<{ id?: string; via: string }>(key, "json") : null;
    if (hit) return { ...hit, via: `기억(${hit.via})` };
  } catch {}
  const asResults = (l: { id: string; title: string }[]) => l.map((v) => ({ url: `https://www.youtube.com/watch?v=${v.id}`, title: v.title }) as SearchResult);
  let found: { id?: string; via: string } = { via: "없음" };
  try {
    const res = await fetch(`https://www.youtube.com/results?search_query=${encodeURIComponent(`${s.artist} ${s.title}`)}&hl=ko&gl=KR`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "Accept-Language": "ko-KR,ko;q=0.9" },
      signal: AbortSignal.timeout(2500),
    });
    if (res.ok) {
      const id = findVideo(s, asResults(parseYoutubeResults(await res.text())));
      if (id) found = { id, via: "유튜브" };
    }
  } catch {}
  if (!found.id && env.BRAVE_API_KEY && env.MOCK_SEARCH !== "true") {
    try {
      const r = await braveSearch(`${s.artist} ${s.title} site:youtube.com`, env.BRAVE_API_KEY, { count: 10, onResponse: (res) => bg?.(noteBrave(env, "youtube", res).catch(() => {})) });
      const id = findVideo(s, r.results.map((x) => ({ url: x.url, title: x.title }) as SearchResult));
      found = { id, via: id ? "Brave" : "없음" };
    } catch {}
  }
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(found), { expirationTtl: found.id ? 30 * 86400 : 86400 });
    } catch {}
  }
  return found;
}

/** 마지막으로 채운 곡 (진단 기록용) */
export let lastMeta = "";
export let ytVia = "";

/** 곡 목록에 발매일·앨범·장르(곡 페이지)와 유튜브 영상(검색 결과)을 채움 */
export async function enrichSongs(env: Env, songs: Song[], results: SearchResult[], bg?: Background): Promise<void> {
  for (const s of songs) if (!s.preview && !s.youtube) s.youtube = findVideo(s, results);
  // 맨 위 곡만: 검색 결과에 영상이 없으면 따로 찾음 (Brave 는 유튜브에서 못 찾을 때만 1번, 30일 기억)
  const top = songs[0];
  const ytTask =
    top && !top.preview && !top.youtube
      ? findYoutube(env, top, bg).then((y) => {
          if (y.id) top.youtube = y.id;
          ytVia = y.via;
        })
      : Promise.resolve().then(() => (ytVia = top?.youtube ? "검색 결과" : top?.preview ? "애플" : "없음"));
  await withinBudget(
    [ytTask, ...songs.slice(0, 4).map(async (s) => {
      if (s.date && s.album) return;
      // 곡 페이지(PC판)를 멜론 → 지니 → 벅스 순서로, 발매일을 찾을 때까지 (벅스는 2026-12 서버에서 525 오류)
      const id = (re: RegExp, u?: string) => u?.match(re)?.[1];
      const urls = [
        id(/songId=(\d+)/, s.pages?.멜론) && `https://www.melon.com/song/detail.htm?songId=${id(/songId=(\d+)/, s.pages?.멜론)}`,
        id(/xgnm=(\d+)/, s.pages?.지니) && `https://www.genie.co.kr/detail/songInfo?xgnm=${id(/xgnm=(\d+)/, s.pages?.지니)}`,
        id(/track\/(\d+)/, s.pages?.벅스) && `https://music.bugs.co.kr/track/${id(/track\/(\d+)/, s.pages?.벅스)}`,
      ].filter(Boolean) as string[];
      let m: SongMeta = {};
      for (const url of urls) {
        if (/bugs\.co\.kr|genie\.co\.kr/.test(url)) continue; // 벅스(525)·지니(서버에는 곡 정보 없는 빈 화면을 줌, 2026-12-05 확인)는 서버에서 못 읽음
        m = await fetchMeta(env, url);
        if (m.date) break;
      }
      // 아는 곡 페이지에서 못 찾으면 멜론·지니에서 곡 이름·가수로 검색해 (제목이 맞는 곡만)
      if (!m.date) {
        for (const url of (await findSongPages(env, s)).slice(0, 4)) {
          const x = await fetchMeta(env, url);
          if (x.date && (!x.name || clean(x.name).includes(clean(s.title)) || clean(s.title).includes(clean(x.name).slice(0, 4)))) {
            m = x;
            urls.push(url);
            break;
          }
        }
      }
      lastMeta = `${s.title}/${s.artist} → ${urls.length ? urls.map((u) => new URL(u).hostname).join(",") : "곡 페이지 없음"} · 날짜 ${m.date ?? "없음"} · 앨범 ${m.album ?? "없음"} · 영상 ${s.youtube ?? "없음"}`;
      s.date ??= m.date;
      if (!s.album && m.album) s.album = m.album;
      s.genre ??= m.genre;
      s.art ??= m.art;
    })],
    900,
    bg,
  );
}
