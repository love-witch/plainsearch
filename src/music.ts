import { sameName } from "./romanize";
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
  /** 가수 사진 (Deezer) */
  artistPic?: string;
  /** 검색 결과의 유튜브 영상 아이디 (애플 미리 듣기가 없을 때 들어 보기) */
  youtube?: string;
  /** 검색 결과에서 찾은 실제 곡 페이지 (멜론·지니·벅스) */
  pages?: Partial<Record<"멜론" | "지니" | "벅스", string>>;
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

/** 애플(iTunes) 검색 중계 — Supabase 엣지 함수 plainsearch-itunes */
export const ITUNES_PROXY = "https://xhqhzbbdnntakpjyorlx.supabase.co/functions/v1/plainsearch-itunes";

async function fromITunes(query: string): Promise<Song[]> {
  const params = new URLSearchParams({ term: query, country: "KR", media: "music", entity: "song", limit: "12", lang: "ko_kr" });
  // 애플은 클라우드플레어 IP 를 막아서(429) Supabase 의 중계(plainsearch-itunes)를 거쳐 묻는다
  // 한국 스토어가 0개를 주면 미국 스토어 (한국 곡도 대부분 있음, 가수 이름은 영어일 수 있음)
  const ask = async (country: string) => {
    params.set("country", country);
    const res = await fetch(`${ITUNES_PROXY}?${params}`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error(`iTunes ${res.status}`);
    return ((await res.json()) as { results?: ITunesItem[] }).results ?? [];
  };
  // 애플 한국 스토어(country=KR)에는 곡 목록이 없어 늘 0개 → 미국 스토어만 (2026-12 확인)
  const items = await ask("US");
  return items
    .filter((i) => i.trackName && i.artistName)
    .map((i) => ({
      title: i.trackName!,
      artist: i.artistName!,
      album: (i.collectionName ?? "").replace(/\s*-\s*(Single|EP)$/i, ""),
      year: i.releaseDate?.slice(0, 4),
      art: i.artworkUrl100?.replace(/100x100bb/, "300x300bb"),
      preview: i.previewUrl,
      appleUrl: i.trackViewUrl,
      date: i.releaseDate ? `${i.releaseDate.slice(0, 10).replace(/-/g, ".")}.` : undefined,
      genre: i.primaryGenreName,
      albumKind: /- (Single|EP)$/i.test(i.collectionName ?? "") || (i.trackCount ?? 99) <= 4 ? "싱글/EP" : "정규",
      albumUrl: i.collectionViewUrl,
      artistUrl: i.artistViewUrl,
    }));
}

interface DeezerTrack {
  id: number;
  title: string;
  preview?: string;
  link?: string;
  artist?: { name?: string; picture_medium?: string; link?: string };
  album?: { id?: number; title?: string; cover_medium?: string; link?: string };
}

/** Deezer (키 없음): 미리 듣기·앨범·표지·가수 사진. 대표곡은 발매일·앨범 종류까지 */
async function fromDeezer(query: string): Promise<Song[]> {
  const res = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=12`, { signal: AbortSignal.timeout(2500) });
  if (!res.ok) throw new Error(`Deezer ${res.status}`);
  const items = ((await res.json()) as { data?: DeezerTrack[] }).data ?? [];
  const songs: Song[] = items
    .filter((t) => t.title && t.artist?.name)
    .map((t) => ({
      title: t.title,
      artist: t.artist!.name!,
      album: t.album?.title ?? "",
      art: t.album?.cover_medium,
      preview: t.preview || undefined,
      artistPic: t.artist?.picture_medium,
      _albumId: t.album?.id,
    } as Song & { _albumId?: number }));
  // 대표곡 앨범의 발매일·종류
  const top = songs[0] as (Song & { _albumId?: number }) | undefined;
  if (top?._albumId) {
    try {
      const a = (await (await fetch(`https://api.deezer.com/album/${top._albumId}`, { signal: AbortSignal.timeout(1500) })).json()) as {
        release_date?: string;
        record_type?: string;
        genres?: { data?: { name?: string }[] };
      };
      if (a.release_date) {
        top.date = `${a.release_date.replace(/-/g, ".")}.`;
        top.year = a.release_date.slice(0, 4);
      }
      if (a.record_type) top.albumKind = a.record_type === "album" ? "정규" : "싱글/EP";
      top.genre ??= a.genres?.data?.[0]?.name;
    } catch {}
  }
  return songs.map(({ _albumId, ...s }: Song & { _albumId?: number }) => s);
}

/** 두 곳(iTunes·Deezer)을 함께 물어 같은 곡은 합침 (한쪽이 막혀도 다른 쪽으로) */
export async function searchMusic(env: Env, query: string): Promise<Song[]> {
  const key = `music:v6:${query.toLowerCase()}`; // v4: iTunes + Deezer
  try {
    const hit = env.CACHE ? await env.CACHE.get<Song[]>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const [it, dz] = await Promise.allSettled([fromITunes(query), fromDeezer(query)]);
  if (it.status === "rejected") console.error("music itunes", String(it.reason));
  if (dz.status === "rejected") console.error("music deezer", String(dz.reason));
  const a = it.status === "fulfilled" ? it.value : [];
  const b = dz.status === "fulfilled" ? dz.value : [];
  const out: Song[] = [];
  const byKey = new Map<string, Song>();
  for (const s of [...a, ...b]) {
    const k = clean(s.title).replace(/feat.*$/, "");
    const have = byKey.get(k);
    if (have) {
      // 빈 칸만 채움
      for (const f of ["album", "art", "preview", "date", "year", "genre", "albumKind", "artistPic"] as const) if (!have[f] && s[f]) (have as unknown as Record<string, unknown>)[f] = s[f];
      continue;
    }
    byKey.set(k, s);
    out.push(s);
  }
  const res = out.slice(0, 10);
  if (env.CACHE && (a.length || b.length)) {
    try {
      await env.CACHE.put(key, JSON.stringify(res), { expirationTtl: 86400 });
    } catch {}
  }
  return res;
}

const SITE_NAMES = /\s*(?:[-|:·/]\s*)?(?:멜론|지니(?:뮤직)?|벅스|melon|genie(?: music)?|bugs!?|naver vibe|vibe|flo|플로)\s*$/i;
export function stripSiteName(s: string): string {
  let t = s.trim();
  for (let i = 0; i < 2; i++) t = t.replace(SITE_NAMES, "").trim();
  return t;
}

/** 멜론·지니·벅스 곡 페이지 결과에서 곡 정보 뽑기 ('이 바보야/정승환', '이 바보야 - 정승환') */
export function songsFromWeb(results: SearchResult[]): Song[] {
  const out: Song[] = [];
  for (const r of results) {
    if (!/(^|\.)(melon\.com|genie\.co\.kr|bugs\.co\.kr|vibe\.naver\.com|flo\.com)$/.test(r.hostname)) continue;
    if (!/song|track|songinfo|detail/i.test(r.url)) continue;
    // 끝에 붙은 사이트 이름 떼기: '스토커 - 10CM - 벅스', '이 바보야 / 정승환 | 멜론'
    const t = stripSiteName(r.title);
    const m = t.match(/^(.+?)\s*(?:\/|\s-\s)\s*(.+)$/);
    if (!m) continue;
    const artist = stripSiteName(m[2]);
    if (!artist) continue;
    const svc = /melon/.test(r.hostname) ? "멜론" : /genie/.test(r.hostname) ? "지니" : /bugs/.test(r.hostname) ? "벅스" : null;
    out.push({ title: m[1].trim(), artist, album: "", art: r.thumbnail, pages: svc ? { [svc]: r.url } : {} });
  }
  return out;
}

/**
 * 보여 줄 곡 고르기: iTunes 후보 + 웹(멜론·지니·벅스 곡 페이지)에서 뽑은 곡
 * 웹에 곡 페이지가 있으면 음악 검색으로 보고 기준을 낮춤 (가수 이름이 영어로 된 iTunes 곡도 잡히게)
 */
const HANGUL = /[\uac00-\ud7a3]/;
/** 커버·연주·오르골·MR 같은 '원곡이 아닌' 버전 */
const NOT_ORIGINAL = /cover|커버|inst(?:rumental)?|\bmr\b|orgel|오르골|music ?box|piano ver|피아노 ?ver|karaoke|노래방|remix|lullaby|자장가|8 ?bit|acoustic ver|ver\.\)|버전\)/i;

/** 곡 고르기: 원곡·인기곡이 먼저 (커버·연주는 뒤로), 가수 이름은 한글로 */
export function pickSongs(query: string, itunes: Song[], web: Song[], context = ""): Song[] {
  const musicy = web.length > 0 || isMusicQuery(query, itunes);
  if (!musicy) return [];
  const min = web.length > 0 ? 0.4 : 0.5;
  const out: Song[] = [];
  const key = (s: Song) => clean(s.title).replace(/feat.*$/, "");
  const sameArtist = (a: string, b: string) => clean(a) === clean(b);
  // 1) 멜론·지니·벅스 곡 페이지 (한글 이름, 실제로 많이 듣는 곡)
  for (const s of web) {
    const have = out.find((o) => key(o) === key(s) && sameArtist(o.artist, s.artist));
    if (have) have.pages = { ...(have.pages ?? {}), ...(s.pages ?? {}) };
    else out.push({ ...s, pages: { ...(s.pages ?? {}) } });
  }
  // 2) 애플 곡: 같은 곡이면 미리 듣기·앨범·날짜만 채움 (애플은 가수 이름을 영어로 적기도 함)
  for (const s of itunes) {
    if (!(overlap(query, `${s.title} ${s.artist}`) >= min || web.some((w) => key(w) === key(s)))) continue;
    const have =
      out.find((o) => key(o) === key(s) && sameArtist(o.artist, s.artist)) ??
      (!HANGUL.test(s.artist) ? out.find((o) => key(o) === key(s) && HANGUL.test(o.artist) && !o.preview && sameName(o.artist, s.artist)) : undefined);
    if (have) {
      for (const f of ["album", "art", "preview", "date", "year", "genre", "albumKind", "artistPic", "appleUrl", "albumUrl", "artistUrl"] as const)
        if (!have[f] && s[f]) (have as unknown as Record<string, unknown>)[f] = s[f];
      continue;
    }
    if (out.some((o) => key(o) === key(s) && sameArtist(o.artist, s.artist))) continue;
    out.push({ ...s, pages: { ...(s.pages ?? {}) } });
  }
  // 3) 점수: 검색 결과 글에 가수 이름이 많이 나올수록(=많이 알려진 원곡) 앞으로, 커버·연주는 뒤로
  const ctx = clean(context);
  const qNot = NOT_ORIGINAL.test(query);
  const score = (s: Song, i: number) => {
    let n = 0;
    const a = clean(s.artist);
    if (a.length >= 2) n += Math.min(5, ctx.split(a).length - 1) * 2;
    if (Object.keys(s.pages ?? {}).length) n += 3;
    const t = key(s);
    if (t && t === clean(query)) n += 8; // 검색어와 제목이 똑같음 ('이바보야' = '이 바보야', '바보야' 는 아님)
    else if (t && clean(query).includes(t)) n += 2;
    if (!qNot && NOT_ORIGINAL.test(`${s.title} ${s.album ?? ""} ${s.artist}`)) n -= 10;
    return n - i * 0.01; // 같으면 원래 순서
  };
  const ranked = out.map((s, i) => [s, score(s, i)] as const).sort((x, y) => y[1] - x[1]).map(([s]) => s);
  return ranked.slice(0, 4).map((s) => ({ ...s, genre: koreanGenre(s.genre) }));
}

const GENRE_KO: Record<string, string> = {
  "k-pop": "K-팝", pop: "팝", ballad: "발라드", rock: "록", "hip-hop/rap": "힙합", "hip-hop": "힙합", rap: "랩", "r&b/soul": "R&B", "r&b": "R&B",
  dance: "댄스", soundtrack: "OST", electronic: "일렉트로닉", indie: "인디", alternative: "얼터너티브", jazz: "재즈", classical: "클래식",
  "singer/songwriter": "싱어송라이터", folk: "포크", trot: "트로트", "j-pop": "J-팝", "children's music": "동요", worship: "CCM", "christian & gospel": "CCM",
};
/** 장르는 한글로 (일본어·모르는 영어 장르는 빼기) */
export function koreanGenre(g?: string): string | undefined {
  if (!g) return undefined;
  if (HANGUL.test(g)) return g;
  return GENRE_KO[g.trim().toLowerCase()];
}

/** 음악 사이트로 바로 가는 주소 (곡 제목 + 가수) */
/** 곡 페이지 번호 (멜론 songId · 벅스 track · 지니 xgnm) */
function ids(s: Song) {
  const m = s.pages?.멜론?.match(/songId=(\d+)/)?.[1];
  const b = s.pages?.벅스?.match(/track\/(\d+)/)?.[1];
  const g = s.pages?.지니?.match(/xgnm=(\d+)/)?.[1];
  return { m, b, g };
}

/** 휴대폰이면 모바일 페이지, PC 면 PC 페이지 */
function page(svc: "멜론" | "벅스" | "지니", id: string, mobile: boolean, lyrics = false): string {
  if (svc === "멜론")
    return mobile
      ? `https://m2.melon.com/song/${lyrics ? "lyrics" : "detail"}.htm?songId=${id}`
      : `https://www.melon.com/song/detail.htm?songId=${id}`;
  if (svc === "벅스") return mobile ? `https://m.bugs.co.kr/track/${id}` : `https://music.bugs.co.kr/track/${id}`;
  return mobile ? `https://mw.genie.co.kr/detail/songInfo?xgnm=${id}` : `https://www.genie.co.kr/detail/songInfo?xgnm=${id}`;
}

/**
 * 들을 수 있는 곳: 멜론·지니·벅스는 검색 결과에서 그 곡 페이지를 찾았을 때만 (정확한 곡으로 바로).
 * 바이브·스포티파이·애플뮤직·유튜브는 늘 (휴대폰·PC 모두 잘 열리는 주소).
 */
export function musicLinks(s: Song, mobile = false): { label: string; href: string }[] {
  const q = encodeURIComponent(`${s.title} ${s.artist}`);
  const { m, b, g } = ids(s);
  return [
    ...(m ? [{ label: "멜론", href: page("멜론", m, mobile) }] : []),
    ...(g ? [{ label: "지니", href: page("지니", g, mobile) }] : []),
    ...(b ? [{ label: "벅스", href: page("벅스", b, mobile) }] : []),
    { label: "바이브", href: `https://vibe.naver.com/search?query=${q}` },
    { label: "스포티파이", href: `https://open.spotify.com/search/${q}` },
    { label: "애플뮤직", href: s.appleUrl ?? `https://music.apple.com/kr/search?term=${q}` },
    { label: "유튜브", href: `https://${mobile ? "m" : "www"}.youtube.com/results?search_query=${q}` },
  ];
}

/** 가사: 곡 페이지(가사가 함께 나옴). 멜론은 휴대폰이면 가사 화면으로 바로. 곡 페이지가 없으면 바이브 검색 */
export function lyricsLink(s: Song, mobile = false): string {
  const { m, b, g } = ids(s);
  if (m) return page("멜론", m, mobile, true);
  if (b) return page("벅스", b, mobile);
  if (g) return page("지니", g, mobile);
  return `https://vibe.naver.com/search?query=${encodeURIComponent(`${s.title} ${s.artist}`)}`;
}

/** 곡 제목·앨범을 눌렀을 때 */
export function songLink(s: Song, mobile = false): string {
  const { m, b, g } = ids(s);
  if (m) return page("멜론", m, mobile);
  if (b) return page("벅스", b, mobile);
  if (g) return page("지니", g, mobile);
  return s.appleUrl ?? `https://vibe.naver.com/search?query=${encodeURIComponent(`${s.title} ${s.artist}`)}`;
}

/** 아티스트: 바이브 검색 (휴대폰·PC 모두 맞게 열림) */
export const artistLink = (s: Song) => `https://vibe.naver.com/search?query=${encodeURIComponent(stripSiteName(s.artist))}`;
