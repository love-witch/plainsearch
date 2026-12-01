import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { CSS } from "./styles";
import { SECTIONS, SECTION_LABELS, type SearchResponse, type Section } from "../types";
import type { Weather } from "../weather";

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
      if(e.results[e.results.length-1].isFinal){btn.classList.remove('listening');input.form.submit()}};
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

function Layout(props: { title: string; bodyClass: string; children: Child }) {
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
        <footer class="legal">
          <a href={`${HUB}/terms`} rel="noopener">이용약관</a>
          <a href={`${HUB}/privacy`} rel="noopener"><b>개인정보처리방침</b></a>
          <a href={`${HUB}/faq`} rel="noopener">통합 계정 안내</a>
          <span>© 하이퍼리얼</span>
        </footer>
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
      <form action="/search" method="get" role="search">
        <input
          id="q"
          name="q"
          type="search"
          value={props.q ?? ""}
          placeholder="광고 없이, 사람이 쓴 정보만"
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
    <Layout title="플레인서치" bodyClass="home">
      <Top loggedIn={props.loggedIn} />
      <main>
        <h1>
          찾고 싶은 것만,
          <br />
          <b>깨끗하게.</b>
        </h1>
        <SearchBox autofocus />
        <p class="hint">광고·협찬·AI 자동생성 글과 쇼핑 페이지는 걸러서 보여 드려요.</p>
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

function favicon(host: string) {
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

export function ResultsPage(props: {
  data: SearchResponse;
  active: Section | "all";
  side?: { popular: string[]; weather: Weather | null };
  loggedIn?: boolean;
  error?: string;
  debug?: boolean;
}) {
  const { data, active } = props;
  const q = encodeURIComponent(data.query);
  const shown = SECTIONS.filter((s) => (active === "all" || active === s) && data.sections[s]?.length);
  const total = SECTIONS.reduce((n, s) => n + (data.sections[s]?.length ?? 0), 0);
  // 썸네일이 있는 결과를 모아 맨 위 이미지 줄로 보여 준다 (전체 보기일 때만)
  const strip = active === "all"
    ? SECTIONS.flatMap((s) => data.sections[s] ?? []).filter((r) => r.thumbnail).slice(0, 10)
    : [];
  return (
    <Layout title={`${data.query} - 플레인서치`} bodyClass="results-page">
      <Top loggedIn={props.loggedIn} />
      <div class="bar">
        <div class="bar-in">
          <SearchBox q={data.query} section={active} />
        </div>
      </div>
      <nav class="chips" aria-label="섹션">
        <a class={`chip ${active === "all" ? "on" : ""}`} href={`/search?q=${q}`}>전체</a>
        {SECTIONS.map((s) => (
          <a class={`chip ${active === s ? "on" : ""}`} href={`/search?q=${q}&s=${s}`}>
            {SECTION_LABELS[s]}
          </a>
        ))}
      </nav>
      <div class="layout">
      <div class="wrap">
        <p class="meta">
          결과 {total}개 · 걸러 낸 결과 {data.hidden}개{data.cached ? " · 캐시" : ""}
        </p>
        {strip.length >= 3 ? (
          <div class="strip" aria-label="이미지">
            {strip.map((r) => (
              <a href={r.url} rel="noopener noreferrer" title={r.title}>
                <img src={r.thumbnail} alt={r.title} loading="lazy" onerror="this.parentNode.remove()" />
              </a>
            ))}
          </div>
        ) : null}
        {props.error ? <p class="empty">{props.error}</p> : null}
        {!props.error && shown.length === 0 ? <p class="empty">보여 드릴 결과가 없어요.</p> : null}
        {shown.map((s) => (
          <section class="sec">
            <h2>{SECTION_LABELS[s]}</h2>
            {data.sections[s]!.map((r) => (
              <article class="item">
                <div class="item-text">
                  <a href={r.url} rel="noopener noreferrer">
                    <div class="host">
                      <img src={favicon(r.hostname)} alt="" loading="lazy" onerror="this.remove()" />
                      <span>{r.siteName ?? r.hostname}</span>
                      {r.age ? <span>· {r.age}</span> : null}
                    </div>
                    <h3>{r.title}</h3>
                  </a>
                  <p>{r.description}</p>
                </div>
                {r.thumbnail ? (
                  <a class="thumb" href={r.url} rel="noopener noreferrer" tabindex={-1} aria-hidden="true">
                    <img src={r.thumbnail} alt="" loading="lazy" onerror="this.parentNode.remove()" />
                  </a>
                ) : null}
              </article>
            ))}
          </section>
        ))}
        {props.debug ? (
          <section class="sec debug">
            <h2>걸러 낸 결과 ({data.hiddenItems.length}) · Brave 원본 {data.rawCount}개</h2>
            {data.hiddenItems.map((h) => (
              <article class="item">
                <a href={h.url} rel="noopener noreferrer"><h3>{h.title}</h3></a>
                <p>{h.reason} · {h.url}</p>
              </article>
            ))}
          </section>
        ) : (
          <p class="meta"><a href={`/search?q=${q}&debug=1`}>걸러 낸 결과 보기</a></p>
        )}
        <p class="foot">
          웹 검색 결과 제공: <a href="https://search.brave.com" rel="noopener">Brave Search</a>
        </p>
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
            <p>로그인하면 나만의 차단·고정 사이트를 쓸 수 있어요.</p>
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
          <p>광고·협찬·AI 자동생성 글과 쇼핑·영상 페이지 {data.hidden}개를 걸렀어요.</p>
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
    <Layout title="플레인서치 이용 그만두기" bodyClass="results-page">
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
