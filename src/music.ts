/**
 * 음악 검색 — 애플 iTunes 검색 (키 없음, 무료): 곡·가수·앨범·표지·30초 미리 듣기
 * 노래·가수를 찾는 검색일 때만 결과 맨 위에 '음악' 묶음으로. 가사는 저작권 때문에 벅스 가사 화면으로 연결.
 */
import type { Env, SearchResult } from "./types";

export interface Song {
  title: string;
  artist: string;
  album: string;
  year?: string;
  art?: string;
  preview?: string;
  appleUrl?: string;
  /** 발매일 2024.11.03. */
  date?: string;
  genre?: string;
  /** 싱글/EP · 정규 */
  albumKind?: string;
  albumUrl?: string;
  artistUrl?: string;
}

interface ITunesItem {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  releaseDate?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
  collectionViewUrl?: string;
  artistViewUrl?: string;
  primaryGenreName?: string;
  trackCount?: number;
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
  const key = `music:v3:${query.toLowerCase()}`; // v3: 발매일·장르·앨범 종류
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
      album: (i.collectionName ?? "").replace(/\s*-\s*(Single|EP)$/i, ""),
      year: i.releaseDate?.slice(0, 4),
      art: i.artworkUrl100?.replace(/100x100bb/, "200x200bb"),
      preview: i.previewUrl,
      appleUrl: i.trackViewUrl,
      date: i.releaseDate ? `${i.releaseDate.slice(0, 10).replace(/-/g, ".")}.` : undefined,
      genre: i.primaryGenreName,
      albumKind: /- (Single|EP)$/i.test(i.collectionName ?? "") || (i.trackCount ?? 99) <= 4 ? "싱글/EP" : "정규",
      albumUrl: i.collectionViewUrl,
      artistUrl: i.artistViewUrl,
    });
  }
  // 후보를 그대로 기억해 두고, 보여 줄지는 웹 결과와 함께 판단 (pickSongs)
  const out = songs.slice(0, 8);
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(out), { expirationTtl: 86400 });
    } catch {}
  }
  return out;
}

/** 멜론·지니·벅스 곡 페이지 결과에서 곡 정보 뽑기 ('이 바보야/정승환', '이 바보야 - 정승환') */
export function songsFromWeb(results: SearchResult[]): Song[] {
  const out: Song[] = [];
  for (const r of results) {
    if (!/(^|\.)(melon\.com|genie\.co\.kr|bugs\.co\.kr|vibe\.naver\.com|flo\.com)$/.test(r.hostname)) continue;
    if (!/song|track|songinfo|detail/i.test(r.url)) continue;
    const t = r.title.replace(/\s*[|:]\s*(멜론|지니|벅스|Melon|genie|Bugs).*$/i, "").trim();
    const m = t.match(/^(.+?)\s*(?:\/|\s-\s)\s*(.+)$/);
    if (!m) continue;
    out.push({ title: m[1].trim(), artist: m[2].trim(), album: "", art: r.thumbnail });
  }
  return out;
}

/**
 * 보여 줄 곡 고르기: iTunes 후보 + 웹(멜론·지니·벅스 곡 페이지)에서 뽑은 곡
 * 웹에 곡 페이지가 있으면 음악 검색으로 보고 기준을 낮춤 (가수 이름이 영어로 된 iTunes 곡도 잡히게)
 */
export function pickSongs(query: string, itunes: Song[], web: Song[]): Song[] {
  const musicy = web.length > 0 || isMusicQuery(query, itunes);
  if (!musicy) return [];
  const min = web.length > 0 ? 0.4 : 0.5;
  const out: Song[] = [];
  const seen = new Set<string>();
  const add = (s: Song) => {
    const k = clean(s.title);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(s);
  };
  for (const s of itunes) if (overlap(query, `${s.title} ${s.artist}`) >= min || web.some((w) => clean(w.title) === clean(s.title))) add(s);
  for (const s of web) add(s);
  return out.slice(0, 4);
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
