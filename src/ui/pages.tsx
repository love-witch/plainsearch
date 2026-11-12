import { raw } from "hono/html";
import type { Child } from "hono/jsx";
import { CSS } from "./styles";
import { SECTIONS, SECTION_LABELS, type SearchResponse, type Section } from "../types";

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
        <meta name="color-scheme" content="light dark" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
        <style>{raw(CSS)}</style>
      </head>
      <body class={props.bodyClass}>
        {props.children}
        <script>{raw(VOICE_JS)}</script>
      </body>
    </html>
  );
}

function Top() {
  return (
    <header class="top">
      <a href="/" class="logo">plainsearch</a>
      <a href="/login" class="login">로그인</a>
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

export function HomePage() {
  return (
    <Layout title="플레인서치" bodyClass="home">
      <Top />
      <main>
        <h1>
          찾고 싶은 것만,
          <br />
          <b>깨끗하게.</b>
        </h1>
        <SearchBox autofocus />
        <p class="hint">광고·협찬·AI 자동생성 글과 쇼핑 페이지는 걸러서 보여 드려요.</p>
      </main>
      <div class="blobs" aria-hidden="true">
        <span class="blob a" />
        <span class="blob b" />
        <span class="blob c" />
      </div>
    </Layout>
  );
}

function favicon(host: string) {
  return `https://icons.duckduckgo.com/ip3/${host}.ico`;
}

export function ResultsPage(props: { data: SearchResponse; active: Section | "all"; error?: string }) {
  const { data, active } = props;
  const q = encodeURIComponent(data.query);
  const shown = SECTIONS.filter((s) => (active === "all" || active === s) && data.sections[s]?.length);
  const total = SECTIONS.reduce((n, s) => n + (data.sections[s]?.length ?? 0), 0);
  return (
    <Layout title={`${data.query} - 플레인서치`} bodyClass="results-page">
      <Top />
      <div class="bar">
        <SearchBox q={data.query} section={active} />
      </div>
      <nav class="chips" aria-label="섹션">
        <a class={`chip ${active === "all" ? "on" : ""}`} href={`/search?q=${q}`}>전체</a>
        {SECTIONS.map((s) => (
          <a class={`chip ${active === s ? "on" : ""}`} href={`/search?q=${q}&s=${s}`}>
            {SECTION_LABELS[s]}
          </a>
        ))}
      </nav>
      <div class="wrap">
        <p class="meta">
          결과 {total}개 · 걸러 낸 결과 {data.hidden}개{data.cached ? " · 캐시" : ""}
        </p>
        {props.error ? <p class="empty">{props.error}</p> : null}
        {!props.error && shown.length === 0 ? <p class="empty">보여 드릴 결과가 없어요.</p> : null}
        {shown.map((s) => (
          <section class="sec">
            <h2>{SECTION_LABELS[s]}</h2>
            {data.sections[s]!.map((r) => (
              <article class="item">
                <a href={r.url} rel="noopener noreferrer">
                  <div class="host">
                    <img src={favicon(r.hostname)} alt="" loading="lazy" onerror="this.remove()" />
                    <span>{r.siteName ?? r.hostname}</span>
                    {r.age ? <span>· {r.age}</span> : null}
                  </div>
                  <h3>{r.title}</h3>
                </a>
                <p>{r.description}</p>
              </article>
            ))}
          </section>
        ))}
        <p class="foot">
          웹 검색 결과 제공: <a href="https://search.brave.com" rel="noopener">Brave Search</a>
        </p>
      </div>
    </Layout>
  );
}
