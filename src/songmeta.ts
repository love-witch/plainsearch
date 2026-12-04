// 곡의 발매일·앨범·장르를 멜론·벅스·지니 곡 페이지에서, 들어 볼 영상은 검색 결과의 유튜브에서.
// 애플 한국 스토어 검색이 0개를 주고(2026-12 확인) 미국 스토어에는 한국 곡이 적어서, 애플만 믿지 않는다.
import type { Env, SearchResult } from "./types";
import type { Song } from "./music";
import { withinBudget, type Background } from "./budget";
import { decodeEntities } from "./format";
import { sameName } from "./romanize";

export interface SongMeta { date?: string; album?: string; genre?: string; art?: string }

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
  return {
    date: d ? `${d[1]}.${d[2].padStart(2, "0")}.${d[3].padStart(2, "0")}.` : undefined,
    album: album && album.length <= 60 && !/^\d/.test(album) ? album : undefined,
    genre: genre && genre.length <= 30 ? genre.split(/[,/]/)[0].trim() : undefined,
    art: art && /^https:/.test(art) ? art : undefined,
  };
}

async function fetchMeta(env: Env, url: string): Promise<SongMeta> {
  const key = `songmeta:v2:${url}`;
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
    if (res.ok) meta = parseSongPage((await res.text()).slice(0, 400000));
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

/** 마지막으로 채운 곡 (진단 기록용) */
export let lastMeta = "";

/** 곡 목록에 발매일·앨범·장르(곡 페이지)와 유튜브 영상(검색 결과)을 채움 */
export async function enrichSongs(env: Env, songs: Song[], results: SearchResult[], bg?: Background): Promise<void> {
  for (const s of songs) if (!s.preview && !s.youtube) s.youtube = findVideo(s, results);
  await withinBudget(
    songs.slice(0, 4).map(async (s) => {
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
        m = await fetchMeta(env, url);
        if (m.date) break;
      }
      lastMeta = `${s.title}/${s.artist} → ${urls.length ? urls.map((u) => new URL(u).hostname).join(",") : "곡 페이지 없음"} · 날짜 ${m.date ?? "없음"} · 앨범 ${m.album ?? "없음"} · 영상 ${s.youtube ?? "없음"}`;
      s.date ??= m.date;
      if (!s.album && m.album) s.album = m.album;
      s.genre ??= m.genre;
      s.art ??= m.art;
    }),
    600,
    bg,
  );
}
