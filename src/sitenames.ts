/**
 * 사이트 이름은 모두 한글로.
 *  1) 자주 나오는 사이트는 아래 표에서 (주소 끝부분이 맞는 것 중 가장 긴 것)
 *  2) Brave 가 준 이름이 이미 한글이면 그대로
 *  3) 그 밖에는 사이트 첫 화면의 og:site_name·제목에서 한글 이름을 찾아 KV 에 기억 (뒤에서 몰래, 다음 검색부터 적용)
 */
import type { Env, SearchResult } from "./types";

const KO: Record<string, string> = {
  // 네이버·다음·카카오
  "blog.naver.com": "네이버 블로그", "m.blog.naver.com": "네이버 블로그", "cafe.naver.com": "네이버 카페",
  "news.naver.com": "네이버 뉴스", "n.news.naver.com": "네이버 뉴스", "kin.naver.com": "네이버 지식iN",
  "terms.naver.com": "네이버 지식백과", "weather.naver.com": "네이버 날씨", "map.naver.com": "네이버 지도",
  "comic.naver.com": "네이버 웹툰", "post.naver.com": "네이버 포스트", "series.naver.com": "네이버 시리즈",
  "dict.naver.com": "네이버 사전", "naver.com": "네이버",
  "v.daum.net": "다음 뉴스", "cafe.daum.net": "다음 카페", "daum.net": "다음", "tistory.com": "티스토리",
  "brunch.co.kr": "브런치", "map.kakao.com": "카카오맵", "page.kakao.com": "카카오페이지",
  "webtoon.kakao.com": "카카오웹툰", "kakao.com": "카카오",
  // 백과·지식
  "ko.wikipedia.org": "위키백과", "wikipedia.org": "위키백과", "namu.wiki": "나무위키",
  "encykorea.aks.ac.kr": "한국민족문화대백과", "doopedia.co.kr": "두산백과", "stdict.korean.go.kr": "표준국어대사전",
  // 해외 플랫폼
  "google.com": "구글", "youtube.com": "유튜브", "instagram.com": "인스타그램", "facebook.com": "페이스북",
  "x.com": "엑스(트위터)", "twitter.com": "엑스(트위터)", "threads.net": "스레드", "reddit.com": "레딧",
  "github.com": "깃허브", "medium.com": "미디엄", "velog.io": "벨로그", "apple.com": "애플",
  "microsoft.com": "마이크로소프트", "amazon.com": "아마존", "pinterest.com": "핀터레스트", "linkedin.com": "링크드인",
  "tripadvisor.co.kr": "트립어드바이저", "tripadvisor.com": "트립어드바이저", "agoda.com": "아고다",
  "booking.com": "부킹닷컴", "airbnb.co.kr": "에어비앤비", "airbnb.com": "에어비앤비", "skyscanner.co.kr": "스카이스캐너",
  "accuweather.com": "아큐웨더", "weather.com": "웨더채널", "imdb.com": "IMDb", "rottentomatoes.com": "로튼토마토",
  "spotify.com": "스포티파이",
  // 영화·OTT·음악·책
  "netflix.com": "넷플릭스", "watcha.com": "왓챠", "pedia.watcha.com": "왓챠피디아", "tving.com": "티빙",
  "wavve.com": "웨이브", "coupangplay.com": "쿠팡플레이", "disneyplus.com": "디즈니플러스", "kinolights.com": "키노라이츠",
  "maxmovie.com": "맥스무비", "cine21.com": "씨네21", "cgv.co.kr": "CGV", "megabox.co.kr": "메가박스",
  "lottecinema.co.kr": "롯데시네마", "kobis.or.kr": "영화관입장권통합전산망", "melon.com": "멜론", "genie.co.kr": "지니뮤직",
  "bugs.co.kr": "벅스", "vibe.naver.com": "바이브", "flo.com": "플로", "kyobobook.co.kr": "교보문고", "yes24.com": "예스24",
  "aladin.co.kr": "알라딘", "ridibooks.com": "리디",
  // 언론
  "chosun.com": "조선일보", "joongang.co.kr": "중앙일보", "donga.com": "동아일보", "hani.co.kr": "한겨레",
  "khan.co.kr": "경향신문", "hankookilbo.com": "한국일보", "kmib.co.kr": "국민일보", "seoul.co.kr": "서울신문",
  "segye.com": "세계일보", "munhwa.com": "문화일보", "mk.co.kr": "매일경제", "hankyung.com": "한국경제",
  "yna.co.kr": "연합뉴스", "yonhapnewstv.co.kr": "연합뉴스TV", "kbs.co.kr": "KBS", "imbc.com": "MBC", "mbc.co.kr": "MBC",
  "sbs.co.kr": "SBS", "jtbc.co.kr": "JTBC", "ytn.co.kr": "YTN", "mbn.co.kr": "MBN", "ichannela.com": "채널A",
  "tvchosun.com": "TV조선", "mt.co.kr": "머니투데이", "edaily.co.kr": "이데일리", "newsis.com": "뉴시스",
  "news1.kr": "뉴스1", "nocutnews.co.kr": "노컷뉴스", "ohmynews.com": "오마이뉴스", "sedaily.com": "서울경제",
  "asiae.co.kr": "아시아경제", "heraldcorp.com": "헤럴드경제", "fnnews.com": "파이낸셜뉴스", "inews24.com": "아이뉴스24",
  "zdnet.co.kr": "지디넷코리아", "etnews.com": "전자신문", "bloter.net": "블로터", "dispatch.co.kr": "디스패치",
  "sportschosun.com": "스포츠조선", "osen.co.kr": "OSEN", "starnewskorea.com": "스타뉴스", "xportsnews.com": "엑스포츠뉴스",
  "tenasia.co.kr": "텐아시아", "wikitree.co.kr": "위키트리", "insight.co.kr": "인사이트", "huffingtonpost.kr": "허프포스트코리아",
  "sisain.co.kr": "시사IN", "pressian.com": "프레시안", "mediatoday.co.kr": "미디어오늘", "bbc.com": "BBC 뉴스",
  "cnn.com": "CNN", "nytimes.com": "뉴욕타임스", "theguardian.com": "가디언", "reuters.com": "로이터", "apnews.com": "AP 통신",
  "sciencetimes.co.kr": "사이언스타임즈", "dongascience.com": "동아사이언스",
  // 공공
  "kma.go.kr": "기상청", "weather.go.kr": "기상청 날씨누리", "airkorea.or.kr": "에어코리아", "korea.kr": "대한민국 정책브리핑",
  "gov.kr": "정부24", "nts.go.kr": "국세청", "hometax.go.kr": "홈택스", "nhis.or.kr": "국민건강보험공단",
  "law.go.kr": "국가법령정보센터", "kosis.kr": "국가통계포털", "seoul.go.kr": "서울특별시", "visitkorea.or.kr": "대한민국 구석구석",
  "visitjeju.net": "비짓제주", "jejuolle.org": "제주올레", "letskorail.com": "코레일", "korail.com": "코레일",
  "ex.co.kr": "한국도로공사", "subway.co.kr": "써브웨이", "tiendeo.co.kr": "티엔데오", "starbucks.co.kr": "스타벅스", "mcdonalds.co.kr": "맥도날드", "lotteeatz.com": "롯데잇츠", "ediya.com": "이디야커피", "paris.co.kr": "파리바게뜨", "baskinrobbins.co.kr": "배스킨라빈스", "samyangfoods.com": "삼양식품", "nongshim.com": "농심", "ottogi.co.kr": "오뚜기", "paldo.com": "팔도", "cj.co.kr": "CJ제일제당", "biff.kr": "부산국제영화제", "topstarnews.net": "톱스타뉴스", "pyeongtaek.go.kr": "평택시", "gg.go.kr": "경기도", "riss.kr": "RISS", "dbpia.co.kr": "DBpia",
  // 커뮤니티·맛집·여행
  "dcinside.com": "디시인사이드", "fmkorea.com": "에펨코리아", "clien.net": "클리앙", "ruliweb.com": "루리웹",
  "theqoo.net": "더쿠", "instiz.net": "인스티즈", "ppomppu.co.kr": "뽐뿌", "82cook.com": "82쿡", "mlbpark.donga.com": "엠엘비파크",
  "mangoplate.com": "망고플레이트", "diningcode.com": "다이닝코드", "siksinhot.com": "식신", "catchtable.co.kr": "캐치테이블",
  "yanolja.com": "야놀자", "yeogi.com": "여기어때", "goodchoice.kr": "여기어때", "myrealtrip.com": "마이리얼트립",
  // 기업
  "samsung.com": "삼성전자", "lge.co.kr": "LG전자", "hyundai.com": "현대자동차", "kia.com": "기아",
  "coupang.com": "쿠팡", "11st.co.kr": "11번가", "gmarket.co.kr": "G마켓", "musinsa.com": "무신사", "oliveyoung.co.kr": "올리브영",
};

const HANGUL = /[가-힣]/;

function fromTable(hostname: string): string | null {
  let h = hostname.toLowerCase().replace(/^www\./, "");
  while (h.includes(".")) {
    if (KO[h]) return KO[h];
    h = h.slice(h.indexOf(".") + 1);
  }
  return null;
}

/** 한글 이름을 아직 모르는 사이트 */
function needsLearning(r: SearchResult): boolean {
  return !fromTable(r.hostname) && !HANGUL.test(r.siteName ?? "");
}

const mem = new Map<string, string>();
const keyOf = (host: string) => `sn:v1:${host.toLowerCase().replace(/^www\./, "")}`;

/** 결과마다 사이트 이름을 한글로 바꿔 넣고, 아직 모르는 사이트 목록을 돌려줌 */
export async function koreanizeNames(env: Env, results: SearchResult[]): Promise<string[]> {
  const unknown = [...new Set(results.filter(needsLearning).map((r) => r.hostname))].slice(0, 20);
  const learned = new Map<string, string>();
  await Promise.all(
    unknown.map(async (h) => {
      const k = keyOf(h);
      let v = mem.get(k);
      if (v === undefined && env.CACHE) {
        try {
          v = (await env.CACHE.get(k)) ?? undefined;
        } catch {}
        if (v !== undefined) mem.set(k, v);
      }
      if (v !== undefined) learned.set(h, v);
    }),
  );
  for (const r of results) {
    const t = fromTable(r.hostname);
    if (t) r.siteName = t;
    else if (!HANGUL.test(r.siteName ?? "")) {
      const l = learned.get(r.hostname);
      if (l) r.siteName = l;
    }
  }
  return unknown.filter((h) => !learned.has(h));
}

/** og:site_name → application-name → 제목 앞부분 에서 한글 이름 찾기 */
export function pickKoreanName(html: string): string | null {
  const meta = (name: string) =>
    html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']{1,60})["']`, "i"))?.[1] ??
    html.match(new RegExp(`<meta[^>]+content=["']([^"']{1,60})["'][^>]*(?:property|name)=["']${name}["']`, "i"))?.[1];
  const title = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i)?.[1];
  const segs = title?.split(/\s[|\-–—:·]\s/) ?? [];
  // 첫 화면 제목은 보통 "사이트이름" 또는 "소개글 | 사이트이름"
  const cands = [meta("og:site_name"), meta("application-name"), segs.length > 1 ? segs[segs.length - 1] : segs[0], segs[0]];
  for (const c of cands) {
    const s = c?.replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
    if (s && HANGUL.test(s) && s.length <= 20) return s;
  }
  return null;
}

/** 뒤에서 몰래: 사이트 첫 화면을 열어 한글 이름을 배워 둠 (모르면 빈 값으로 7일 기억) */
export async function learnNames(env: Env, hosts: string[]): Promise<void> {
  if (!env.CACHE || !hosts.length) return;
  await Promise.all(
    hosts.slice(0, 8).map(async (h) => {
      let name: string | null = null;
      try {
        const res = await fetch(`https://${h}/`, {
          headers: { "User-Agent": "Mozilla/5.0 (compatible; PlainSearchBot/1.0; +https://plainsearch.co.kr)", "Accept-Language": "ko-KR,ko;q=0.9" },
          redirect: "follow",
          signal: AbortSignal.timeout(2500),
        });
        if (res.ok && (res.headers.get("content-type") ?? "").includes("html")) {
          name = pickKoreanName((await res.text()).slice(0, 60_000));
        }
      } catch {}
      const k = keyOf(h);
      mem.set(k, name ?? "");
      try {
        await env.CACHE!.put(k, name ?? "", { expirationTtl: name ? 30 * 86400 : 7 * 86400 });
      } catch {}
    }),
  );
}
