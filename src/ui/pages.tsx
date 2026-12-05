import { blogKey, naverBlogId } from "../blogprofile";
import type { SearchResult } from "../types";
import { MUSIC_SCRIPT } from "./musicscript";
import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { CSS } from "./styles";
import { EXTRA_TABS, SECTIONS, SECTION_LABELS, TAB_LABELS, type SearchResponse, type Section, type Tab } from "../types";
import type { ImageItem } from "../images";
import type { DictResult } from "../dict";
import type { Weather } from "../weather";
import { BUSINESS } from "../legal";
import { formatDistance, type Place } from "../places";
import { artistLink, lyricsLink, musicLinks, songLink, type Song } from "../music";
import type { Artist } from "../artist";
import { breadcrumb, cleanTitle, decodeEntities, isWellKnown, relativeAge, splitHighlight } from "../format";

/** 통합 계정 창구 (약관·개인정보처리방침·탈퇴) */
const HUB = "https://plainhop.com";

const VOICE_JS = `
(function(){
  var btn=document.getElementById('mic'); var input=document.getElementById('q');
  var SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!btn) return; if(!SR){btn.style.display='none';return}
  btn.addEventListener('click',function(){
    var r=new SR(); r.lang='ko-KR'; r.interimResults=true;
    btn.classList.add('listening');
    r.onresult=function(e){var t='';for(var i=0;i<e.results.length;i++)t+=e.results[i][0].transcript;input.value=t;
      if(e.results[e.results.length-1].isFinal){btn.classList.remove('listening');(input.form.requestSubmit?input.form.requestSubmit():input.form.submit())}};
    r.onerror=r.onend=function(){btn.classList.remove('listening')};
    r.start();
  });
})();`;

/** 저장된 화면 모드(light/dark/system)를 첫 화면 그리기 전에 적용. 기본은 라이트 */
const THEME_BOOT = `(function(){try{var t=localStorage.getItem('ps-theme')||'light';
var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
var h=document.documentElement;h.setAttribute('data-theme',d?'dark':'light');h.setAttribute('data-pref',t)}catch(e){}})();`;

const THEME_JS = `(function(){
  var labels={light:'라이트',dark:'다크',system:'자동'},order=['light','dark','system'];
  var btn=document.getElementById('theme'); if(!btn) return;
  function apply(t){var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);
    var h=document.documentElement;h.setAttribute('data-theme',d?'dark':'light');h.setAttribute('data-pref',t);
    btn.textContent='화면: '+labels[t];}
  var cur=document.documentElement.getAttribute('data-pref')||'light'; apply(cur);
  btn.addEventListener('click',function(){cur=order[(order.indexOf(cur)+1)%order.length];
    try{localStorage.setItem('ps-theme',cur)}catch(e){} apply(cur);});
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change',function(){if(cur==='system')apply('system')});
})();`;

const IconSearch = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-3.5-3.5" />
  </svg>
);
const IconMic = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0014 0M12 18v3" />
  </svg>
);

function Layout(props: { title: string; bodyClass: string; loggedIn?: boolean; children: Child }) {
  return (
    <html lang="ko">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <title>{props.title}</title>
        <script>{raw(THEME_BOOT)}</script>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <style>{raw(CSS)}</style>
      </head>
      <body class={props.bodyClass}>
        {props.children}
        {/* 통합 이용약관·개인정보처리방침은 창구(플레인홉) 한 곳에 있음 — 모든 서비스 화면에 게시 (약관 제2조, 2026-12-01) */}
        <SiteFooter loggedIn={props.loggedIn} />
        <script>{raw(VOICE_JS)}</script>
        <script>{raw(THEME_JS)}</script>
      </body>
    </html>
  );
}

function Top(props: { loggedIn?: boolean }) {
  return (
    <header class="top">
      <a href="/" class="logo">plainsearch</a>
      <div class="top-right">
        <button type="button" id="theme" class="theme-btn" aria-label="화면 모드 바꾸기">화면: 라이트</button>
        {props.loggedIn ? (
          <form method="post" action="/logout" style="margin:0">
            <button type="submit" class="login" style="background:transparent;cursor:pointer">로그아웃</button>
          </form>
        ) : (
          <a href="/login" class="login">로그인</a>
        )}
      </div>
    </header>
  );
}

function SearchBox(props: { q?: string; section?: string; autofocus?: boolean }) {
  return (
    <div class="search">
      {/* 다른 탭에서 새 검색어를 넣으면 '전체'로 (같은 검색어면 그 탭 그대로) */}
      <form action="/search" method="get" role="search" data-q={props.q ?? ""} onsubmit="var s=this.querySelector('input[name=s]');if(s&&this.q.value.trim()!==this.dataset.q.trim())s.disabled=true">
        <input
          id="q"
          name="q"
          type="search"
          value={props.q ?? ""}
          placeholder="광고 없이, 순수한 정보만"
          autocomplete="off"
          enterkeyhint="search"
          aria-label="검색어"
          autofocus={props.autofocus}
        />
        {props.section && props.section !== "all" ? <input type="hidden" name="s" value={props.section} /> : null}
        <button type="button" id="mic" class="icon-btn" aria-label="음성 검색"><IconMic /></button>
        <button type="submit" class="icon-btn go" aria-label="검색"><IconSearch /></button>
      </form>
    </div>
  );
}

export function HomePage(props: { loggedIn?: boolean } = {}) {
  return (
    <Layout title="플레인서치" bodyClass="home" loggedIn={props.loggedIn}>
      <Top loggedIn={props.loggedIn} />
      <main>
        <h1>
          찾고 싶은 것만,
          <br />
          <b>깨끗하게.</b>
        </h1>
        <SearchBox autofocus />
        <p class="hint">상업적 광고·협찬·판매·AI 자동생성 글을 빼고 보여 드려요.</p>
      </main>
      <div class="bg" aria-hidden="true">
        <div class="blobs">
          <span class="blob a" />
          <span class="blob b" />
          <span class="blob c" />
          <span class="blob d" />
          <span class="blob e" />
        </div>
      </div>
    </Layout>
  );
}

/** 검색어를 굵게 (네이버처럼) */
function Hl(props: { text: string; q: string }) {
  return <>{splitHighlight(props.text, props.q).map(([t, on]) => (on ? <b class="hl">{t}</b> : t))}</>;
}

/** 맨 아래 페이지 번호 (누르면 그 페이지로) */
function Pager(props: { q: string; section: string; page: number; more: boolean }) {
  const { page, more } = props;
  if (page === 1 && !more) return null;
  const last = Math.min(10, more ? Math.max(page + 4, 5) : page);
  const first = Math.max(1, Math.min(page - 2, last - 4));
  const href = (p: number) =>
    `/search?q=${encodeURIComponent(props.q)}${props.section !== "all" ? `&s=${props.section}` : ""}${p > 1 ? `&p=${p}` : ""}`;
  const nums: number[] = [];
  for (let i = first; i <= last; i++) nums.push(i);
  return (
    <nav class="pager" aria-label="페이지">
      {page > 1 ? <a class="pg-arrow" href={href(page - 1)} aria-label="이전 페이지">‹</a> : <span class="pg-arrow off">‹</span>}
      {nums.map((n) =>
        n === page ? <span class="pg on" aria-current="page">{n}</span> : <a class="pg" href={href(n)}>{n}</a>,
      )}
      {page < last ? <a class="pg-arrow" href={href(page + 1)} aria-label="다음 페이지">›</a> : <span class="pg-arrow off">›</span>}
    </nav>
  );
}

const SERVICE_COLOR: Record<string, string> = { 멜론: "#00CD3C", 지니: "#00A9FF", 벅스: "#FF3D6B", 스포티파이: "#1DB954", 애플뮤직: "#FA2D48", 유튜브: "#FF0000", 바이브: "#7B3FF2" };

/** 음악 묶음 (네이버처럼): 대표곡 큰 카드 + 미리 듣기 바 + 들을 수 있는 곳 + 아티스트·수록앨범, 나머지 곡은 작게 */
function MusicBlock(props: { songs: Song[]; mobile?: boolean }) {
  const [top, ...rest] = props.songs;
  const mob = !!props.mobile;
  return (
    <section class="sec music">
      <h2>음악</h2>
      <div class="mu-head" data-t={top.title} data-a={top.artist}>
        <div class="mu-head-text">
          <a class="mu-title" href={songLink(top, mob)} rel="noopener noreferrer">{top.title}</a>
          <div class="mu-meta">{["노래", top.artist, top.date].filter(Boolean).join(" · ")}</div>
        </div>
        {top.art ? <img class="mu-head-art" src={top.art} alt="" referrerpolicy="no-referrer" onerror="this.remove()" /> : null}
      </div>
      {top.preview ? (
        <div class="mu-player" data-art={top.art ?? ""}>
          {top.art ? <img class="mu-p-art" src={top.art} alt="" crossorigin="anonymous" referrerpolicy="no-referrer" /> : null}
          <div class="mu-p-text">
            <div class="mu-p-title">{top.title}</div>
            <div class="mu-p-artist">{top.artist}</div>
            <span class="mu-p-badge">미리 듣기</span>
          </div>
          <button type="button" class="sg-play big" data-src={top.preview} aria-label={`${top.title} 30초 미리 듣기`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          </button>
        </div>
      ) : top.youtube ? (
        <div class="mu-player" data-art={top.art ?? ""}>
          {top.art ? <img class="mu-p-art" src={top.art} alt="" crossorigin="anonymous" referrerpolicy="no-referrer" /> : null}
          <div class="mu-p-text">
            <div class="mu-p-title">{top.title}</div>
            <div class="mu-p-artist">{top.artist}</div>
            <span class="mu-p-badge">유튜브로 듣기</span>
          </div>
          <button type="button" class="sg-play big" data-yt={top.youtube} aria-label={`${top.title} 유튜브로 듣기`}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
          </button>
        </div>
      ) : null}
      <div class="mu-where">
        <div class="mu-svc">
          <span class="mu-where-label">듣기</span>
          {musicLinks(top, mob).map((l) => (
            <a href={l.href} rel="noopener noreferrer" data-svc={l.label}>
              <i style={`background:${SERVICE_COLOR[l.label] ?? "#888"}`}>{l.label.slice(0, 1)}</i>
              {l.label}
            </a>
          ))}
        </div>
      </div>
      <div class="mu-cards">
        <a class="mu-card" href={artistLink(top)} rel="noopener noreferrer">
          <div class="mu-label">아티스트</div>
          <div class="mu-card-row">
            {top.artistPic ? (
              <img class="mu-artist-pic" src={top.artistPic} alt="" referrerpolicy="no-referrer" onerror="this.remove()" />
            ) : (
              <span class="mu-avatar">{top.artist.slice(0, 1)}</span>
            )}
            <span><b>{top.artist}</b>{top.genre ? <em>{top.genre}</em> : null}</span>
          </div>
        </a>
        {top.album ? (
          <a class="mu-card mu-album" href={songLink(top, mob)} rel="noopener noreferrer">
            <div class="mu-label">수록앨범</div>
            <div class="mu-card-row">
              {top.art ? <img src={top.art} alt="" referrerpolicy="no-referrer" onerror="this.remove()" /> : <span class="mu-avatar">♪</span>}
              <span><b>{top.album}</b>{top.albumKind ? <em>{top.albumKind}</em> : null}</span>
            </div>
          </a>
        ) : null}
        <a class="mu-card mu-lyr" href={lyricsLink(top, mob)} rel="noopener noreferrer">
          <div class="mu-label">가사</div>
          <div class="mu-card-row"><span><b>가사 보기</b><em>곡 페이지 ›</em></span></div>
        </a>
      </div>
      {rest.map((s) => (
        <article class="song" data-t={s.title} data-a={s.artist} data-al={s.album ? "1" : undefined} data-y={s.date ? "1" : undefined}>
          <a href={songLink(s, mob)} rel="noopener noreferrer" tabindex={-1} aria-hidden="true">
            {s.art ? <img class="sg-art" src={s.art} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" /> : <span class="sg-art" />}
          </a>
          <div class="sg-text">
            <a class="sg-title" href={songLink(s, mob)} rel="noopener noreferrer">{s.title}</a>
            <div class="sg-sub">{s.artist}{s.album ? ` · ${s.album}` : ""}{s.date ? ` · ${s.date.slice(0, 4)}` : ""}</div>
            <div class="sg-links">
              <a class="sg-lyrics" href={lyricsLink(s, mob)} rel="noopener noreferrer">가사</a>
              {musicLinks(s, mob).map((l) => (
                <a href={l.href} rel="noopener noreferrer">{l.label}</a>
              ))}
            </div>
          </div>
          {s.preview ? (
            <button type="button" class="sg-play" data-src={s.preview} aria-label={`${s.title} 30초 미리 듣기`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </button>
          ) : s.youtube ? (
            <button type="button" class="sg-play" data-yt={s.youtube} aria-label={`${s.title} 유튜브로 듣기`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
            </button>
          ) : null}
        </article>
      ))}
      <a class="mu-fix" href="/contact?about=music">정보 수정 요청</a>
      <PlayerScript />
    </section>
  );
}

/** 미리 듣기 버튼 (한 곡씩) + 미리 듣기 바 바탕을 앨범 색으로 */
function PlayerScript() {
  return <script>{raw(MUSIC_SCRIPT)}</script>;
}

/** 가수 카드 (네이버처럼): 사진·소개·정보, 대표곡(미리 듣기), 발매 앨범, 들을 수 있는 곳 */
function ArtistBlock(props: { artist: Artist; mobile?: boolean }) {
  const a = props.artist;
  const mob = !!props.mobile;
  const q = encodeURIComponent(a.name);
  const where = [
    { label: "바이브", href: `https://vibe.naver.com/search?query=${q}` },
    ...(mob ? [] : [{ label: "멜론", href: `https://www.melon.com/search/artist/index.htm?q=${q}` }]),
    { label: "스포티파이", href: `https://open.spotify.com/search/${q}` },
    { label: "애플뮤직", href: `https://music.apple.com/kr/search?term=${q}` },
    { label: "유튜브", href: `https://${mob ? "m" : "www"}.youtube.com/results?search_query=${q}` },
  ];
  return (
    <section class="sec music artist" data-artist={a.name}>
      <h2>가수</h2>
      <div class="ar-head">
        {a.photo ? <img class="ar-photo" src={a.photo} alt="" referrerpolicy="no-referrer" onerror="this.remove()" /> : <span class="ar-photo ar-none">{a.name.slice(0, 1)}</span>}
        <div class="ar-text">
          <div class="mu-title">{a.name}</div>
          {a.intro ? <p class="ar-intro">{a.intro}</p> : null}
        </div>
      </div>
      {a.facts.length ? (
        <dl class="facts ar-facts">
          {a.facts.map(([k, v]) => (
            <div>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div class="mu-where">
        <div class="mu-svc">
          <span class="mu-where-label">듣기</span>
          {where.map((l) => (
            <a href={l.href} rel="noopener noreferrer">
              <i style={`background:${SERVICE_COLOR[l.label] ?? "#888"}`}>{l.label.slice(0, 1)}</i>
              {l.label}
            </a>
          ))}
        </div>
      </div>
      <div class="ar-top">
      {a.top.length ? (
        <>
          <h3 class="ar-sub">대표곡</h3>
          {a.top.map((s, i) => (
            <article class="song" data-t={s.title}>
              <span class="ar-rank">{i + 1}</span>
              {s.art ? <img class="sg-art" src={s.art} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" /> : <span class="sg-art" />}
              <div class="sg-text">
                <a class="sg-title" href={songLink(s, mob)} rel="noopener noreferrer">{s.title}</a>
                <div class="sg-sub">{s.album}</div>
              </div>
              {s.preview ? (
                <button type="button" class="sg-play" data-src={s.preview} aria-label={`${s.title} 30초 미리 듣기`}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
                </button>
              ) : null}
            </article>
          ))}
        </>
      ) : null}
      </div>
      <div class="ar-al">
      {a.albums.length ? (
        <>
          <h3 class="ar-sub">발매 앨범</h3>
          <div class="ar-albums">
            {a.albums.map((al) => (
              <a href={al.url ?? `https://vibe.naver.com/search?query=${encodeURIComponent(`${al.title} ${a.name}`)}`} rel="noopener noreferrer">
                {al.art ? <img src={al.art} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" /> : <span class="ar-noart" />}
                <b>{al.title}</b>
                {al.year ? <em>{al.year}</em> : null}
              </a>
            ))}
          </div>
        </>
      ) : null}
      </div>
      <a class="mu-fix" href="/contact?about=music">정보 수정 요청</a>
      <PlayerScript />
    </section>
  );
}

/** 장소 묶음 (네이버 플레이스처럼): 이름·분류·거리·주소 + 전화·길찾기 */
function PlaceBlock(props: { places: Place[]; q: string }) {
  return (
    <section class="sec places">
      <h2>장소</h2>
      {props.places.map((p) => (
        <article class="place">
          <a class="pl-main" href={p.url} rel="noopener noreferrer">
            <span class="pl-name">{p.name}</span>
            <span class="pl-cat">{p.category}</span>
          </a>
          <div class="pl-sub">
            {formatDistance(p.distance) ? <span class="pl-dist">{formatDistance(p.distance)}</span> : null}
            <span class="pl-addr">{p.address}</span>
          </div>
          <div class="pl-btns">
            {p.phone ? <a href={`tel:${p.phone.replace(/[^0-9+]/g, "")}`}>전화 {p.phone}</a> : null}
            <a href={`https://map.kakao.com/link/to/${encodeURIComponent(p.name)},${p.lat},${p.lng}`} rel="noopener noreferrer">길찾기</a>
            <a href={p.url} rel="noopener noreferrer">상세 정보</a>
          </div>
        </article>
      ))}
      <a class="pl-more" href={`https://map.kakao.com/?q=${encodeURIComponent(props.q)}`} rel="noopener noreferrer">지도에서 더 보기 ›</a>
    </section>
  );
}

const tistoryHost = (h: string) => /\.tistory\.com$/i.test(h);
function favicon(host: string) {
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

/** 대표 공간 고르기: 검색어의 공식 사이트(회사·제품·기관) + 위키백과 요약 */
export function pickHero(data: SearchResponse): { official?: SearchResult; wiki?: SearchResult } {
  const qn = data.query.replace(/\s+/g, "").toLowerCase();
  if (qn.length < 2) return {};
  const all = SECTIONS.flatMap((s) => data.sections[s] ?? []);
  const official = (data.sections.website ?? []).slice(0, 6).find((r) => {
    if (r.wiki || /wiki/.test(r.hostname)) return false;
    let depth = 9;
    try {
      depth = new URL(r.url).pathname.replace(/\/(index|main|home)\.(html?|php|jsp|asp)$/i, "/").split("/").filter(Boolean).length;
    } catch {}
    if (depth > 1) return false;
    // 사이트 이름이나 주소가 검색어이거나, 제목 첫 마디가 검색어와 같을 때만 (곡 이름이 제목에 든 악보·가사 페이지는 아님)
    const site = (r.siteName ?? "").replace(/\s+/g, "").toLowerCase();
    const head = r.title.split(/\s[-|–:·]\s|[|]/)[0].replace(/\s+/g, "").toLowerCase();
    return (site.length > 0 && site.includes(qn)) || r.hostname.replace(/[.-]/g, "").includes(qn) || head === qn;
  });
  const wiki = all.find((r) => r.wiki && /wikipedia\.org$|namu\.wiki$/.test(r.hostname) && r.title.replace(/\s+/g, "").toLowerCase().startsWith(qn));
  // 공식 사이트는 '누가 봐도 그 기업'일 때만: 위키백과에 기업 정보(설립·본사·업종 등)가 있는 이름이어야 하고,
  // 쇼핑몰 임대·무료 홈페이지 주소(cafe24·wix·imweb 등)는 아님. 같은 이름의 작은 회사가 많아서 그 밖에는 고르지 않는다.
  const company = !!wiki?.wiki?.facts.some(([k]) => /설립|창립|본사|업종|대표자|창업자|매출|자회사|모회사/.test(k));
  const hosted = /(^|\.)(cafe24|wixsite|wix|imweb|sixshop|godo|blogspot|github|netlify|vercel|pages|notion|tistory|modoo|weebly|squarespace)\./i.test(official?.hostname ?? "") || /demo/i.test(official?.hostname ?? "");
  const off = company && !hosted ? official : undefined;
  return off || wiki ? { official: off, wiki } : {};
}

function HeroBlock(props: { official?: SearchResult; wiki?: SearchResult; q: string }) {
  const o = props.official;
  const w = props.wiki;
  const main = o ?? w!;
  const name = o ? o.siteName ?? cleanTitle(o.title, o.siteName) : cleanTitle(w!.title, w!.siteName).replace(/\s*[-–|].*$/, "");
  const desc = decodeEntities((w?.description || o?.description) ?? "");
  const image = w?.wiki?.image;
  return (
    <section class="sec hero">
      <div class="hero-top">
        <div class="hero-text">
          <a class="hero-name" href={main.url} rel="noopener noreferrer">{name}</a>
          {o ? (
            <a class="hero-site" href={o.url} rel="noopener noreferrer">
              <img src={favicon(o.hostname)} alt="" loading="lazy" onerror="this.remove()" />
              <span>공식 사이트 · {o.hostname.replace(/^www\./, "")}</span>
            </a>
          ) : null}
        </div>
        {image ? <img class="hero-img" src={image} alt="" referrerpolicy="no-referrer" onerror="this.remove()" /> : null}
      </div>
      {desc ? <p class="hero-desc">{desc}</p> : null}
      {w?.wiki?.facts.length ? (
        <dl class="facts hero-facts">
          {w.wiki.facts.map(([k, v]) => (
            <div>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div class="hero-links">
        {o ? <a class="hero-go" href={o.url} rel="noopener noreferrer">공식 사이트 바로 가기 ›</a> : null}
        {w ? <a href={w.url} rel="noopener noreferrer">{w.siteName ?? (/namu/.test(w.hostname) ? "나무위키" : "위키백과")}에서 더 보기 ›</a> : null}
      </div>
    </section>
  );
}

/** 처음 보는 네이버 블로그: 화면이 뜬 뒤 블로그 이름·주인 이름을 채움 (화면을 기다리게 하지 않음) */
/** 아직 광고 확인이 안 된 개인경험 글: 화면이 뜬 뒤 확인해서 광고면 숨기고 블로그 이름·사진을 채움 */
function VerifyScript() {
  return (
    <script>{raw(`(function(){var els=[].slice.call(document.querySelectorAll('.item[data-chk]'));if(!els.length)return;
fetch('/api/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({urls:els.map(function(e){return e.dataset.chk})})}).then(function(r){return r.json()}).catch(function(){return {}}).then(function(m){
var gone=0;els.forEach(function(e){var v=m&&m[e.dataset.chk];if(!v)return;
if(v.ad){var ps=e.closest('.sec');e.remove();gone++;if(ps&&!ps.querySelector('.item'))ps.remove();return}
var s=e.querySelector('.site');if(v.name&&s)s.textContent=v.name;
var a=e.querySelector('.addr');if(v.author&&a&&a.textContent.indexOf(v.author)<0)a.textContent+=' · '+v.author;
var f=e.querySelector('.fav');if(v.avatar&&f&&!f.querySelector('img.avatar')){var im=f.querySelector('img');if(im)im.remove();f.insertAdjacentHTML('beforeend','<img class="avatar" src="'+v.avatar.replace(/"/g,'')+'" alt="" referrerpolicy="no-referrer" onerror="this.remove()">')}
var b=e.querySelector('.item-body');if(v.images&&v.images.length&&b&&!b.querySelector('.thumb'))b.insertAdjacentHTML('beforeend','<a class="thumb" href="'+e.dataset.chk.replace(/"/g,'')+'" rel="noopener noreferrer" tabindex="-1" aria-hidden="true"><img src="'+v.images[0].replace(/"/g,'')+'" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()"></a>')});
if(gone){var h=document.querySelector('.meta a');if(h)h.textContent=h.textContent.replace(/[0-9]+개/,function(x){return (parseInt(x,10)+gone)+'개'})}})})();`)}</script>
  );
}

function BlogNameScript() {
  return (
    <script>{raw(`(function(){var seen={};document.querySelectorAll('.item-head[data-bp]').forEach(function(h){var id=h.dataset.bp;(seen[id]=seen[id]||fetch('/bi/'+id).then(function(r){return r.json()}).catch(function(){return {}})).then(function(p){if(!p)return;var s=h.querySelector('.site'),a=h.querySelector('.addr');if(p.name&&s&&/^(네이버 블로그|티스토리|tistory|blog\\.naver\\.com|m\\.blog\\.naver\\.com)$/.test(s.textContent))s.textContent=p.name;if(p.author&&a&&a.textContent.indexOf(p.author)<0)a.textContent=a.textContent+' · '+p.author})})})();`)}</script>
  );
}

const TAB_ORDER: Tab[] = ["website", "experience", "image", "news", "music", "dict", "content", "place"];
const tabLabel = (t: Tab) => ((EXTRA_TABS as readonly string[]).includes(t) ? TAB_LABELS[t as "image" | "dict"] : SECTION_LABELS[t as Section]);

/** 이미지 탭: 사진 격자 (누르면 원래 페이지) */
function ImageGrid(props: { q: string; images?: { items: ImageItem[]; hidden: number } }) {
  const items = props.images?.items ?? [];
  if (!items.length) return <p class="empty">‘{props.q}’에 대한 이미지 결과가 없어요. <a href={`/search?q=${encodeURIComponent(props.q)}`}>전체 결과 보기</a></p>;
  return (
    <section class="sec imgs">
      <p class="meta">이미지 {items.length}개{props.images?.hidden ? ` · 쇼핑 사진 ${props.images.hidden}개 걸러 냄` : ""}</p>
      <div class="img-grid">
        {items.map((i) => (
          <a href={i.page} rel="noopener noreferrer" title={i.title}>
            <img src={i.src} alt={i.title} loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" />
            <span>{i.host}</span>
          </a>
        ))}
      </div>
    </section>
  );
}

/** 어학사전 탭: 국어(표준국어대사전) · 한영(한국어기초사전) · 영어(영영 + 한국어 뜻) */
function DictBlock(props: { q: string; dict?: DictResult }) {
  const d = props.dict;
  const none = !d || (!d.ko.length && !d.koen.length && !d.en);
  return (
    <section class="sec dict">
      {d?.en ? (
        <div class="dict-card">
          <div class="dict-head">
            <b class="dict-word">{d.en.word}</b>
            {d.en.phonetic ? <span class="dict-ph">{d.en.phonetic}</span> : null}
            {d.en.audio ? (
              <button type="button" class="dict-say" onclick={`new Audio(${JSON.stringify(d.en.audio)}).play()`} aria-label="발음 듣기">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4zm12.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4z" /></svg>
              </button>
            ) : null}
          </div>
          {d.en.ko.length ? (
            <>
              <h3 class="dict-sub">영한 · 한국어 뜻</h3>
              <ol class="dict-list">{d.en.ko.map((k) => <li>{k}</li>)}</ol>
            </>
          ) : null}
          {d.en.meanings.length ? (
            <>
              <h3 class="dict-sub">영영</h3>
              {d.en.meanings.map((m) => (
                <div class="dict-pos">
                  <em>{m.pos}</em>
                  <ol class="dict-list">
                    {m.defs.map((x) => (
                      <li>
                        {x.en}
                        {x.ex ? <div class="dict-ex">{x.ex}</div> : null}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </>
          ) : null}
          <p class="dict-src">출처: 위키낱말사전 · Free Dictionary API</p>
        </div>
      ) : null}
      {d?.ko.length ? (
        <div class="dict-card">
          <h3 class="dict-sub">국어사전</h3>
          {d.ko.map((e) => (
            <div class="dict-entry">
              <div class="dict-head">
                <b class="dict-word">{e.word}{e.no ? <sup>{e.no}</sup> : null}</b>
                {e.pos ? <span class="dict-tag">{e.pos}</span> : null}
              </div>
              <ol class="dict-list">{e.senses.map((x) => <li>{x}</li>)}</ol>
            </div>
          ))}
          <p class="dict-src">출처: 국립국어원 표준국어대사전</p>
        </div>
      ) : null}
      {d?.koen.length ? (
        <div class="dict-card">
          <h3 class="dict-sub">한영사전</h3>
          {d.koen.map((e) => (
            <div class="dict-entry">
              <div class="dict-head">
                <b class="dict-word">{e.word}</b>
                {e.pos ? <span class="dict-tag">{e.pos}</span> : null}
              </div>
              <ol class="dict-list">
                {e.senses.map((x) => (
                  <li>
                    <b class="dict-en">{x.en}</b>
                    {x.dfn ? <div class="dict-ex">{x.dfn}</div> : null}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          <p class="dict-src">출처: 국립국어원 한국어기초사전</p>
        </div>
      ) : null}
      {none ? (
        <p class="empty">
          {d?.missingKeys.length ? "사전 연결을 준비하고 있어요. 곧 열려요." : `‘${props.q}’에 대한 사전 결과가 없어요.`}{" "}
          <a href={`/search?q=${encodeURIComponent(props.q)}`}>전체 결과 보기</a>
        </p>
      ) : null}
    </section>
  );
}

export function ResultsPage(props: {
  data: SearchResponse;
  active: Tab | "all";
  side?: { popular: string[]; weather: Weather | null };
  images?: { items: ImageItem[]; hidden: number };
  dict?: DictResult;
  places?: Place[];
  songs?: Song[];
  artist?: Artist | null;
  mobile?: boolean;
  loggedIn?: boolean;
  error?: string;
  debug?: boolean;
}) {
  const { data, active } = props;
  const extra = (EXTRA_TABS as readonly string[]).includes(active);
  const q = encodeURIComponent(data.query);
  // 대표 공간: 전체 첫 페이지에서, 가수 카드가 없을 때 (공식 사이트·위키백과 요약)
  // 검색어가 노래 제목이면 노래 정보가 대표 (맨 위)
  const songFirst = !!props.songs?.length && props.songs[0].title.replace(/\s+|\(.*?\)/g, "").toLowerCase() === data.query.replace(/\s+/g, "").toLowerCase();
  const hero = active === "all" && data.page === 1 && !props.artist && !songFirst ? pickHero(data) : {};
  const used = new Set([hero.official?.url, hero.wiki?.url].filter(Boolean));
  const list = (s: Section) => (data.sections[s] ?? []).filter((r) => !used.has(r.url));
  const shown = SECTIONS.filter((s) => (active === "all" || active === s) && list(s).length);
  const total = SECTIONS.reduce((n, s) => n + (data.sections[s]?.length ?? 0), 0);
  return (
    <Layout title={`${data.query} - 플레인서치`} bodyClass="results-page" loggedIn={props.loggedIn}>
      <Top loggedIn={props.loggedIn} />
      <div class="bar">
        <div class="bar-in">
          <SearchBox q={data.query} section={active} />
        </div>
      <nav class="chips" aria-label="섹션">
        <a class={`chip ${active === "all" ? "on" : ""}`} href={`/search?q=${q}`}>전체</a>
        {TAB_ORDER.map((s) => (
          <a class={`chip ${active === s ? "on" : ""}`} href={`/search?q=${q}&s=${s}`}>
            {tabLabel(s)}
          </a>
        ))}
      </nav>
      </div>
      <div class="layout">
      <div class="wrap">
        {active === "image" ? (
          <ImageGrid q={data.query} images={props.images} />
        ) : active === "dict" ? (
          <DictBlock q={data.query} dict={props.dict} />
        ) : (
        <p class="meta">
          결과 {total}개 · <a href={`/search?q=${q}&debug=1`}>광고 등 {data.hidden}개 걸러 냄 ›</a>
        </p>
        )}
        {props.debug ? (
          <section class="sec debug">
            <div class="debug-head">
              <h2>걸러 낸 결과 {data.hiddenItems.length}개</h2>
              <a href={`/search?q=${q}`}>닫기 ✕</a>
            </div>
            {data.hiddenItems.length ? (
              data.hiddenItems.map((h) => (
                <article class="item">
                  <a href={h.url} rel="noopener noreferrer" class="debug-title">{h.title}</a>
                  <p class="debug-why">{h.reason}</p>
                </article>
              ))
            ) : (
              <p class="empty">이 검색에서는 걸러 낸 결과가 없어요.</p>
            )}
          </section>
        ) : null}

        {props.artist ? <ArtistBlock artist={props.artist} mobile={props.mobile} /> : null}
        {hero.official || hero.wiki ? <HeroBlock official={hero.official} wiki={hero.wiki} q={data.query} /> : null}
        {props.songs?.length ? <MusicBlock songs={props.songs} mobile={props.mobile} /> : null}
        {props.places?.length ? <PlaceBlock places={props.places} q={data.query} /> : null}
        {props.error ? <p class="empty">{props.error}</p> : null}
        {!props.error && !extra && shown.length === 0 ? (
          <p class="empty">
            {active === "all"
              ? data.page > 1 ? "이 페이지의 결과는 모두 걸러졌어요." : "보여 드릴 결과가 없어요."
              : `‘${data.query}’에 대한 ${tabLabel(active)} 결과가 없어요.`}{" "}
            {active !== "all" ? <a href={`/search?q=${q}`}>전체 결과 보기</a> : null}
          </p>
        ) : null}
        {shown.map((s) => (
          <section class="sec">
            <h2>{SECTION_LABELS[s]}</h2>
            {list(s).map((r) => (
              <article class="item" data-chk={r.unchecked ? r.url : undefined}>
                <a class="item-head" href={r.url} rel="noopener noreferrer" tabindex={-1} data-bp={blogKey(r.url) && !(r.blog?.name && r.blog?.author) ? blogKey(r.url)! : undefined}>
                  <span class="fav">
                    <b aria-hidden="true">{(r.blog?.name ?? r.siteName ?? r.hostname.replace(/^www\./, "")).slice(0, 1).toUpperCase()}</b>
                    {r.blog?.avatar ? (
                      <img class="avatar" src={r.blog.avatar} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />
                    ) : naverBlogId(r.url) ? (
                      <img class="avatar" src={`/bp/${naverBlogId(r.url)}`} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />
                    ) : (
                      <img src={favicon(r.hostname)} alt="" loading="lazy" onerror="this.remove()" />
                    )}
                  </span>
                  <span class="who">
                    <span class="site">{(r.blog?.name ?? (tistoryHost(r.hostname) ? "티스토리" : r.siteName ?? r.hostname)).replace(/^네이버\s?블로그\s*[|:·-]\s*(?=\S)/, "")}</span>
                    {r.blog || blogKey(r.url) ? (
                      <span class="crumb">
                        <span class="addr">{[tistoryHost(r.hostname) ? "티스토리" : naverBlogId(r.url) ? "네이버 블로그" : r.siteName ?? r.hostname, r.blog?.author].filter(Boolean).join(" · ")}</span>
                        {r.age ? <span class="age">· {relativeAge(r.age)}</span> : null}
                      </span>
                    ) : isWellKnown(r.hostname) ? (
                      r.age ? <span class="crumb">{relativeAge(r.age)}</span> : null
                    ) : (
                      <span class="crumb">
                        <span class="addr">{breadcrumb(r.url)}</span>
                        {r.age ? <span class="age">· {relativeAge(r.age)}</span> : null}
                      </span>
                    )}
                  </span>
                </a>
                <a href={r.url} rel="noopener noreferrer">
                  <h3><Hl text={cleanTitle(r.title, r.siteName)} q={data.query} /></h3>
                </a>
                <div class="item-body">
                  <div class="item-text">
                    <a class="snip" href={r.url} rel="noopener noreferrer" tabindex={-1}>
                      <p><Hl text={decodeEntities(r.description)} q={data.query} /></p>
                    </a>
                    {r.wiki?.facts.length ? (
                      <dl class="facts">
                        {r.wiki.facts.map(([k, v]) => (
                          <div>
                            <dt>{k}</dt>
                            <dd>{v}</dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </div>
                  {/* 사진이 1~2장이면 첫 장만 본문 옆에, 3장 이상일 때만 본문 아래 사진 줄 */}
                  {r.images?.length && r.images.length < 3 ? (
                    <a class={`thumb${decodeEntities(r.description).length < 70 ? " sm" : ""}`} href={r.url} rel="noopener noreferrer" tabindex={-1} aria-hidden="true">
                      <img src={r.images[0]} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" />
                    </a>
                  ) : (r.wiki?.image || r.thumbnail) && !r.images?.length && (r.wiki || decodeEntities(r.description).length >= 40) ? (
                    <a class={`thumb${decodeEntities(r.description).length < 70 && !r.wiki?.facts.length ? " sm" : ""}`} href={r.url} rel="noopener noreferrer" tabindex={-1} aria-hidden="true">
                      <img src={r.wiki?.image ?? r.thumbnail} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.remove()" />
                    </a>
                  ) : null}
                </div>
                {r.wiki?.sections.length ? (
                  <nav class="toc" aria-label="문서 목차">
                    {r.wiki.sections.map((sec) => (
                      <a href={`${r.url.split("#")[0]}#${sec.anchor}`} rel="noopener noreferrer">{sec.title}</a>
                    ))}
                  </nav>
                ) : null}
                {r.images && r.images.length >= 3 ? (
                  <a class="gallery" href={r.url} rel="noopener noreferrer" tabindex={-1} aria-hidden="true">
                    {r.images.map((src) => (
                      <img src={src} alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />
                    ))}
                  </a>
                ) : null}
              </article>
            ))}
          </section>
        ))}
        <BlogNameScript />
        <VerifyScript />
        <Pager q={data.query} section={active} page={data.page} more={data.more} />
        {props.side?.popular.length ? (
          <section class="more-q">
            <h2>다른 사람들이 찾는 검색어</h2>
            <div>
              {props.side.popular.filter((p) => p !== data.query.toLowerCase()).slice(0, 8).map((p) => (
                <a class="chip" href={`/search?q=${encodeURIComponent(p)}`}>{p}</a>
              ))}
            </div>
          </section>
        ) : null}
      </div>
      <aside class="side" aria-label="사이드">
        {props.loggedIn ? (
          <div class="card login-box">
            <p>하이퍼리얼 통합 계정으로 로그인되어 있어요.</p>
            <form method="post" action="/logout" style="margin:0">
              <button type="submit" class="login-btn" style="width:100%;border:0;cursor:pointer">로그아웃</button>
            </form>
            <a class="leave-link" href="/leave">이용 그만두기</a>
          </div>
        ) : (
          <div class="card login-box">
            <a class="login-btn" href={`/login?next=${encodeURIComponent(`/search?q=${data.query}`)}`}>통합 계정으로 로그인</a>
          </div>
        )}
        {props.side?.weather ? (
          <div class="card weather">
            <span class="wx-icon" aria-hidden="true">{props.side.weather.icon}</span>
            <div>
              <div class="wx-temp">{props.side.weather.temp}°</div>
              <div class="wx-desc">{props.side.weather.place} · {props.side.weather.label}</div>
            </div>
          </div>
        ) : null}
        <div class="card">
          <h4>인기 검색어</h4>
          {props.side?.popular.length ? (
            <ol class="popular">
              {props.side.popular.map((p, i) => (
                <li>
                  <a href={`/search?q=${encodeURIComponent(p)}`}>
                    <b>{i + 1}</b>
                    {p}
                  </a>
                </li>
              ))}
            </ol>
          ) : (
            <p class="muted">아직 모으는 중이에요.</p>
          )}
        </div>
        <div class="card">
          <h4>걸러 낸 결과</h4>
          <p>광고·협찬·AI 자동생성 글과 쇼핑 판매 페이지 {data.hidden}개를 걸렀어요.</p>
          <a class="more" href={`/search?q=${q}&debug=1`}>걸러 낸 결과 보기</a>
        </div>
        <div class="card">
          <h4>섹션 바로가기</h4>
          <ul>
            {SECTIONS.filter((s) => data.sections[s]?.length).map((s) => (
              <li>
                <a href={`/search?q=${q}&s=${s}`}>
                  {SECTION_LABELS[s]} <span>{data.sections[s]!.length}</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div class="card">
          <h4>사이트 등록</h4>
          <p>광고 없는 좋은 사이트를 알고 계신가요? 사이트 등록은 곧 열려요.</p>
        </div>
      </aside>
      </div>
    </Layout>
  );
}

/** 짧은 안내 화면 (로그인 실패 등) */
export function MessagePage(props: { title: string; message: string; link?: { href: string; label: string } }) {
  return (
    <Layout title={`${props.title} - 플레인서치`} bodyClass="results-page">
      <Top />
      <div class="wrap" style="padding-top:60px;text-align:center">
        <h1 style="font-weight:400;font-size:24px;margin:0 0 12px">{props.title}</h1>
        <p class="meta" style="font-size:15px">{props.message}</p>
        {props.link ? (
          <p style="margin-top:24px">
            <a class="login-btn" style="display:inline-block;padding:11px 28px" href={props.link.href}>{props.link.label}</a>
          </p>
        ) : null}
      </div>
    </Layout>
  );
}

/** 플레인서치 이용 그만두기 확인 화면 */
export function LeavePage() {
  return (
    <Layout title="플레인서치 이용 그만두기" bodyClass="results-page" loggedIn>
      <Top loggedIn />
      <div class="wrap" style="padding-top:48px;max-width:520px">
        <h1 style="font-weight:300;font-size:24px;margin:0 0 16px">플레인서치 이용을 그만둘까요?</h1>
        <ul class="leave-list">
          <li>내 차단·고정 사이트 설정이 바로 지워지고 되돌릴 수 없어요.</li>
          <li>사이트 등록 신청은 신청 내용만 남고 내 계정과의 연결은 끊겨요.</li>
          <li>플레인서치 로그인이 모두 끊겨요.</li>
          <li><b>하이퍼리얼 통합 계정과 플레인홉·프레이홉은 그대로예요.</b></li>
          <li>나중에 다시 로그인하면 언제든 다시 쓸 수 있어요.</li>
        </ul>
        <p class="meta">통합 계정까지 모두 탈퇴하려면 <a href={`${HUB}/account/withdraw`} rel="noopener">플레인홉의 계정 설정 › 회원 탈퇴</a>에서 할 수 있어요. 탈퇴하면 모든 서비스에서 함께 탈퇴돼요.</p>
        <form method="post" action="/leave" style="margin-top:24px">
          <button type="submit" class="login-btn" style="width:100%;border:0;cursor:pointer">플레인서치 이용 그만두기</button>
        </form>
        <p style="text-align:center;margin-top:14px"><a class="meta" href="/">취소</a></p>
      </div>
    </Layout>
  );
}

/** 사이트 아래 정보 — 모든 문서는 플레인서치 안(plainsearch.co.kr)에서 열림 */
function SiteFooter(props: { loggedIn?: boolean }) {
  return (
    <footer class="site-foot">
      <nav class="sf-row">
        <a href="/about">검색 기준</a>
        <a href="/contact">고객센터</a>
        <a href="/privacy"><b>개인정보처리방침</b></a>
        <a href="/terms">이용약관</a>
        <button type="button" class="sf-biz-btn" aria-expanded="false" aria-controls="sf-biz">사업자 정보</button>
      </nav>
      <dl id="sf-biz" class="sf-biz" hidden>
        {BUSINESS.map(([k, v]) => (
          <div>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <script>{raw(`(function(){var b=document.querySelector('.sf-biz-btn'),d=document.getElementById('sf-biz');if(!b||!d)return;b.addEventListener('click',function(){var o=d.hidden;d.hidden=!o;b.setAttribute('aria-expanded',String(o))})})();`)}</script>
    </footer>
  );
}

/** 통합 문서(이용약관·개인정보처리방침·통합 계정 안내)를 플레인서치 화면 안에 */
export function DocPage(props: { title: string; html: string | null; loggedIn?: boolean }) {
  return (
    <Layout title={`${props.title} - 플레인서치`} bodyClass="results-page doc-page" loggedIn={props.loggedIn}>
      <Top loggedIn={props.loggedIn} />
      <article class="doc">
        <h1>{props.title}</h1>
        {props.html ? (
          <div class="doc-body">{raw(props.html)}</div>
        ) : (
          <p class="meta">문서를 잠시 불러오지 못했어요. 조금 뒤 다시 열어 주세요.</p>
        )}
      </article>
    </Layout>
  );
}

/** 검색 기준 */
export function AboutPage(props: { loggedIn?: boolean }) {
  return (
    <Layout title="검색 기준 - 플레인서치" bodyClass="results-page doc-page" loggedIn={props.loggedIn}>
      <Top loggedIn={props.loggedIn} />
      <article class="doc">
        <h1>검색 기준</h1>
        <p>플레인서치는 광고·협찬 글과 자동으로 만든 글을 걸러 내고, 사람이 직접 만든 사이트와 글을 먼저 보여 드려요.</p>
        <h2>보여 드리는 것</h2>
        <ul>
          <li><b>웹사이트</b> — 기관·회사·단체의 공식 사이트, 정보 사이트</li>
          <li><b>개인경험</b> — 직접 겪고 쓴 블로그·커뮤니티 글</li>
          <li><b>뉴스</b> — 언론사 기사</li>
          <li><b>콘텐츠</b> — 유튜브 영상, OTT(넷플릭스·티빙 …), 웹툰</li>
          <li>음악·콘텐츠 등 섹션별로 나눠서 보여 드려요.</li>
        </ul>
        <h2>걸러 내는 것</h2>
        <ul>
          <li>쇼핑몰 상품 판매 페이지</li>
          <li>원고료·협찬·제품 제공을 받고 쓴 글 — 블로그 글은 본문 끝까지 열어 광고 표시를 확인해요.</li>
          <li>체험단·제휴 링크(쿠팡 파트너스 등)가 들어간 글</li>
          <li>자동으로 만든 글, 같은 내용을 여러 곳에 퍼뜨린 글</li>
        </ul>
        <p>걸러 낸 결과가 몇 개인지는 검색 결과 위와 오른쪽 사이드에 늘 보여 드리고, 무엇을 왜 걸렀는지도 볼 수 있어요.</p>
        <h2>결과는 어디서 오나요?</h2>
        <p>지금은 <a href="https://search.brave.com" rel="noopener">Brave Search</a>의 웹 검색 결과를 받아 플레인서치 기준으로 다시 고르고 있어요. 앞으로 직접 모은 사이트 목록을 늘려 갈 예정이에요.</p>
        <p class="meta">기준에 맞지 않는 결과를 보셨다면 <a href="/contact">고객센터</a>로 알려 주세요.</p>
      </article>
    </Layout>
  );
}

/** 고객센터 */
export function ContactPage(props: { loggedIn?: boolean }) {
  const email = BUSINESS.find(([k]) => k === "고객문의")?.[1] ?? "";
  return (
    <Layout title="고객센터 - 플레인서치" bodyClass="results-page doc-page" loggedIn={props.loggedIn}>
      <Top loggedIn={props.loggedIn} />
      <article class="doc">
        <h1>고객센터</h1>
        <p>검색 결과 오류, 걸러져야 할 광고 글, 계정 문의 등은 아래 이메일로 보내 주세요.</p>
        <div class="contact-box">
          <div><span>고객문의</span><b>{email}</b></div>
        </div>
        <h2>자주 묻는 질문</h2>
        <ul>
          <li><b>로그인·비밀번호</b> — 플레인서치는 하이퍼리얼 통합 계정으로 로그인해요. <a href="/account-guide">통합 계정 안내</a>를 확인해 주세요.</li>
          <li><b>플레인서치만 그만두기</b> — 로그인 후 오른쪽 로그인 칸 아래 '이용 그만두기'에서 할 수 있어요. 통합 계정은 그대로예요.</li>
          <li><b>검색 결과 기준</b> — <a href="/about">검색 기준</a>에서 확인할 수 있어요.</li>
        </ul>
      </article>
    </Layout>
  );
}
