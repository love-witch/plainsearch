import { ITUNES_PROXY } from "./music";
/**
 * 가수 검색 카드 (네이버처럼): 사진·소개·데뷔·소속사·멤버 + 대표곡 TOP5(미리 듣기) + 발매 앨범
 *  - 가수인지·소개·정보: 위키백과
 *  - 대표곡: Deezer 인기곡 → 없으면 iTunes
 *  - 발매 앨범: iTunes → 없으면 Deezer
 * 하루 동안 기억.
 */
import { parseFacts } from "./wiki";
import type { Env } from "./types";
import type { Song } from "./music";

export interface Album {
  title: string;
  year?: string;
  art?: string;
  url?: string;
}

export interface Artist {
  name: string;
  intro?: string;
  photo?: string;
  facts: [string, string][];
  top: Song[];
  albums: Album[];
}

const UA = "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)";
const get = async <T,>(url: string, ms = 2000): Promise<T | null> => {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(ms) });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
};
const clean = (s: string) => s.replace(/\s+/g, "").toLowerCase();

/** 위키백과 요약에서 가수·그룹·밴드인지 */
export function isMusician(desc: string): boolean {
  return /(가수|싱어송라이터|래퍼|보이\s?그룹|걸\s?그룹|아이돌|밴드|음악가|뮤지션|작곡가|보컬|듀오|혼성 그룹)/.test(desc);
}

async function wikiArtist(query: string) {
  // 요약과 정보 상자를 함께 받아 기다리는 시간을 반으로
  const [sum, lead] = await Promise.all([
    get<{ title?: string; description?: string; extract?: string; thumbnail?: { source?: string }; type?: string }>(
      `https://ko.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(query.replace(/\s+/g, "_"))}`,
    ),
    get<{ parse?: { text?: string } }>(
      `https://ko.wikipedia.org/w/api.php?action=parse&format=json&formatversion=2&redirects=1&prop=text&section=0&page=${encodeURIComponent(query.trim())}`,
    ),
  ]);
  if (!sum?.title || sum.type === "disambiguation") return null;
  const desc = `${sum.description ?? ""} ${sum.extract ?? ""}`;
  if (!isMusician(desc.slice(0, 300))) return null;
  const facts = parseFacts(lead?.parse?.text ?? "", 4, ["데뷔", "활동 기간", "소속사", "레이블", "멤버", "구성원", "장르", "국적"]);
  const intro = (sum.extract ?? "").split(/(?<=다\.)\s/)[0]?.slice(0, 120);
  return { name: sum.title.replace(/\s*\(.+\)$/, ""), intro, photo: sum.thumbnail?.source, facts };
}

interface DzArtist { id: number; name: string; picture_medium?: string }
interface DzTrack { title: string; preview?: string; album?: { title?: string; cover_medium?: string }; artist?: { name?: string } }
interface DzAlbum { title: string; release_date?: string; cover_medium?: string }

async function deezer(query: string) {
  const s = await get<{ data?: DzArtist[] }>(`https://api.deezer.com/search/artist?q=${encodeURIComponent(query)}&limit=1`);
  const a = s?.data?.[0];
  if (!a || clean(a.name) !== clean(query)) return null;
  const [top, albums] = await Promise.all([
    get<{ data?: DzTrack[] }>(`https://api.deezer.com/artist/${a.id}/top?limit=5`),
    get<{ data?: DzAlbum[] }>(`https://api.deezer.com/artist/${a.id}/albums?limit=20`),
  ]);
  return {
    photo: a.picture_medium,
    top: (top?.data ?? []).map((t): Song => ({ title: t.title, artist: t.artist?.name ?? a.name, album: t.album?.title ?? "", art: t.album?.cover_medium, preview: t.preview || undefined })),
    albums: (albums?.data ?? []).map((x): Album => ({ title: x.title, year: x.release_date?.slice(0, 4), art: x.cover_medium })),
  };
}

interface ItItem { trackName?: string; collectionName?: string; artistName?: string; artworkUrl100?: string; previewUrl?: string; releaseDate?: string; collectionViewUrl?: string; trackViewUrl?: string }

async function itunes(query: string) {
  const ask = async (country: string) => {
    const base = `${ITUNES_PROXY}?country=${country}&lang=ko_kr&attribute=artistTerm&term=${encodeURIComponent(query)}`;
    return Promise.all([
      get<{ results?: ItItem[] }>(`${base}&entity=song&limit=15`),
      get<{ results?: ItItem[] }>(`${base}&entity=album&limit=25`),
    ]);
  };
  // 한국 스토어가 0개를 주면 미국 스토어
  let [songs, albums] = await ask("KR");
  if (!songs?.results?.length && !albums?.results?.length) [songs, albums] = await ask("US");
  // 미국 스토어는 가수 이름이 영어(정승환 → Jung Seung Hwan)라서, 이름이 안 맞으면 가장 많이 나온 가수로
  const all = [...(songs?.results ?? []), ...(albums?.results ?? [])];
  const byName = all.some((i) => clean(i.artistName ?? "").includes(clean(query)));
  const counts = new Map<string, number>();
  for (const i of all) if (i.artistName) counts.set(i.artistName, (counts.get(i.artistName) ?? 0) + 1);
  const most = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];
  const mine = (i: ItItem) => (byName ? clean(i.artistName ?? "").includes(clean(query)) : !!most && i.artistName === most);
  const seen = new Set<string>();
  const top: Song[] = [];
  for (const i of (songs?.results ?? []).filter(mine)) {
    const k = clean(i.trackName ?? "");
    if (!i.trackName || seen.has(k)) continue;
    seen.add(k);
    top.push({ title: i.trackName, artist: i.artistName ?? query, album: i.collectionName ?? "", art: i.artworkUrl100?.replace("100x100bb", "300x300bb"), preview: i.previewUrl, appleUrl: i.trackViewUrl });
    if (top.length >= 5) break;
  }
  const albs: Album[] = (albums?.results ?? [])
    .filter(mine)
    .map((i) => ({ title: (i.collectionName ?? "").replace(/\s*-\s*(Single|EP)$/i, ""), year: i.releaseDate?.slice(0, 4), art: i.artworkUrl100?.replace("100x100bb", "300x300bb"), url: i.collectionViewUrl, d: i.releaseDate ?? "" }))
    .sort((a, b) => (a.d < b.d ? 1 : -1))
    .map(({ d: _d, ...x }) => x);
  return { top, albums: albs };
}

export async function searchArtist(env: Env, query: string): Promise<Artist | null> {
  const q = query.trim();
  if (!q || q.length > 30 || q.split(/\s+/).length > 3) return null;
  const key = `artist:v3:${q.toLowerCase()}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<Artist | { none: true }>(key, "json") : null;
    if (hit) return "none" in hit ? null : hit;
  } catch {}
  const [w, dz, it] = await Promise.all([wikiArtist(q), deezer(q).catch(() => null), itunes(q).catch(() => null)]);
  let out: Artist | null = null;
  // 위키백과가 가수라고 하거나, Deezer 가수 이름이 정확히 같을 때만
  if (w || dz) {
    const albums: Album[] = [];
    const seen = new Set<string>();
    for (const a of [...(it?.albums ?? []), ...(dz?.albums ?? [])]) {
      const k = clean(a.title);
      if (!a.title || seen.has(k)) continue;
      seen.add(k);
      albums.push(a);
    }
    out = {
      name: w?.name ?? q,
      intro: w?.intro,
      photo: w?.photo ?? dz?.photo,
      facts: w?.facts ?? [],
      top: dz?.top.length ? dz.top : it?.top ?? [],
      albums: albums.slice(0, 12),
    };
  }
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(out ?? { none: true }), { expirationTtl: 86400 });
    } catch {}
  }
  return out;
}
