/**
 * 음악 검색 — 애플 iTunes 검색 (키 없음, 무료): 곡·가수·앨범·표지·30초 미리 듣기
 * 노래·가수를 찾는 검색일 때만 결과 맨 위에 '음악' 묶음으로. 가사는 저작권 때문에 벅스 가사 화면으로 연결.
 */
import type { Env } from "./types";

export interface Song {
  title: string;
  artist: string;
  album: string;
  year?: string;
  art?: string;
  preview?: string;
  appleUrl?: string;
}

interface ITunesItem {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
}

const clean = (s: string) => s.replace(/\s+/g, "").replace(/[()\[\]'"’`.,!?·\-]/g, "").toLowerCase();

/** 검색어를 두 글자씩 잘라 곡 제목+가수 이름과 얼마나 겹치는지 (0~1) */
export function overlap(query: string, target: string): number {
  const q = clean(query), t = clean(target);
  if (q.length < 2) return t.includes(q) ? 1 : 0;
  const grams = new Set<string>();
  for (let i = 0; i + 2 <= q.length; i++) grams.add(q.slice(i, i + 2));
  let hit = 0;
  for (const g of grams) if (t.includes(g)) hit++;
  return hit / grams.size;
}

/** 노래·가수를 찾는 검색 같으면 true: 검색어 대부분이 곡 제목·가수 이름에 들어 있음 */
export function isMusicQuery(query: string, songs: Song[]): boolean {
  return songs.slice(0, 3).some((s) => overlap(query, `${s.title} ${s.artist}`) >= 0.75);
}

export async function searchMusic(env: Env, query: string): Promise<Song[]> {
  const key = `music:v1:${query.toLowerCase()}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<Song[]>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const params = new URLSearchParams({ term: query, country: "KR", media: "music", entity: "song", limit: "12", lang: "ko_kr" });
  const res = await fetch(`https://itunes.apple.com/search?${params}`, { signal: AbortSignal.timeout(1500) });
  if (!res.ok) throw new Error(`iTunes ${res.status}`);
  const items = ((await res.json()) as { results?: ITunesItem[] }).results ?? [];
  const seen = new Set<string>();
  const songs: Song[] = [];
  for (const i of items) {
    if (!i.trackName || !i.artistName) continue;
    const k = clean(`${i.trackName}|${i.artistName}`).replace(/feat.*$/, "");
    if (seen.has(k)) continue;
    seen.add(k);
    songs.push({
      title: i.trackName,
      artist: i.artistName,
      album: i.collectionName ?? "",
      year: i.releaseDate?.slice(0, 4),
      art: i.artworkUrl100?.replace(/100x100bb/, "200x200bb"),
      preview: i.previewUrl,
      appleUrl: i.trackViewUrl,
    });
  }
  const out = isMusicQuery(query, songs) ? songs.filter((s) => overlap(query, `${s.title} ${s.artist}`) >= 0.5).slice(0, 4) : [];
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(out), { expirationTtl: 86400 });
    } catch {}
  }
  return out;
}

/** 음악 사이트로 바로 가는 주소 (곡 제목 + 가수) */
export function musicLinks(s: Song): { label: string; href: string }[] {
  const q = encodeURIComponent(`${s.title} ${s.artist}`);
  return [
    { label: "멜론", href: `https://www.melon.com/search/song/index.htm?q=${q}` },
    { label: "지니", href: `https://www.genie.co.kr/search/searchSong?query=${q}` },
    { label: "벅스", href: `https://music.bugs.co.kr/search/track?q=${q}` },
    { label: "스포티파이", href: `https://open.spotify.com/search/${q}` },
    ...(s.appleUrl ? [{ label: "애플뮤직", href: s.appleUrl }] : []),
  ];
}

/** 가사: 벅스 가사 검색 화면으로 연결 */
export const lyricsLink = (s: Song) => `https://music.bugs.co.kr/search/lyrics?q=${encodeURIComponent(`${s.title} ${s.artist}`)}`;
