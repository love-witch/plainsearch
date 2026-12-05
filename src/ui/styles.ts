/** 디자인 기준: 흰 배경(다크 모드 짙은 남색), 보라→그린→노랑 그라데이션(노랑 비중 큼),
 *  테두리 1~2px, 얇은 글씨, 작고 촘촘하게 */
export const CSS = `
:root{
  --bg:#fff; --fg:#1b1d29; --muted:#6b6f80; --line:#e7e8ef; --card:#fff;
  --violet:#C9A7FF; --violet2:#B45CFF; --green:#86EFAC; --green2:#6EE7B7; --yellow:#FDE047; --yellow2:#FACC15;
  --link:#0b57d0; --visited:#6a3fb5;
  --g-logo:linear-gradient(100deg,var(--violet2) 0%,var(--green2) 38%,var(--yellow2) 70%,var(--yellow) 100%);
  --g-ring:linear-gradient(120deg,var(--violet) 0%,var(--green) 35%,var(--yellow) 65%,var(--yellow2) 100%);
  --g-chip:linear-gradient(160deg,var(--violet) 0%,var(--green) 40%,var(--yellow) 100%);
  --g-bar:linear-gradient(180deg,var(--violet2),var(--green2) 45%,var(--yellow2));
  --fs:16px; --search-h:58px; --chip-h:36px;
}
html{color-scheme:light}
html[data-theme="dark"]{color-scheme:dark;--bg:#0d1230;--fg:#e8eaf6;--muted:#9aa0bd;--line:#252c52;--card:#121842;--link:#8ab4ff;--visited:#c9a7ff}
@media (max-width:640px){ :root{--fs:16px;--search-h:50px;--chip-h:34px} }
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--fg);overflow-x:hidden}
body{font-family:"Pretendard Variable",Pretendard,-apple-system,system-ui,sans-serif;font-weight:300;font-size:var(--fs);line-height:1.6;-webkit-font-smoothing:antialiased}
a{color:inherit;text-decoration:none}
button,input{font:inherit;color:inherit}

/* 상단: 로고+로그인 한 줄 */
.top{display:flex;align-items:center;justify-content:space-between;height:52px;padding:0 20px;width:100%;max-width:760px;margin:0 auto}
.logo{font-weight:500;font-size:20px;letter-spacing:-.02em;background:var(--g-logo);-webkit-background-clip:text;background-clip:text;color:transparent}
.top-right{display:flex;align-items:center;gap:8px}
.theme-btn{font-size:13px;font-weight:400;padding:6px 12px;border:1px solid var(--line);border-radius:999px;background:transparent;cursor:pointer;color:var(--muted)}
.login{font-size:13px;font-weight:400;padding:6px 14px;border:1px solid var(--line);border-radius:999px}

/* 검색창: 그라데이션 1.5px 테두리 */
.search{position:relative;border-radius:999px;padding:1.5px;background:var(--g-ring)}
.search form{display:flex;align-items:center;height:calc(var(--search-h) - 3px);background:var(--bg);border-radius:999px;padding:0 10px 0 26px}
.search input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-size:calc(var(--fs) + 2px);font-weight:300}
.search input::placeholder{color:var(--muted)}
.icon-btn{width:36px;height:36px;border:0;background:transparent;border-radius:50%;display:grid;place-items:center;cursor:pointer;color:var(--muted)}
.icon-btn svg{width:18px;height:18px}
.icon-btn.go{color:var(--fg)}
.icon-btn.listening{color:var(--violet2)}

/* 홈 */
.home{min-height:100dvh;display:flex;flex-direction:column;position:relative}
.home .top{position:relative;z-index:1}
.home main{flex:1;display:flex;flex-direction:column;justify-content:center;width:100%;max-width:680px;margin:0 auto;padding:0 20px 18vh;position:relative;z-index:1}
.home h1{font-weight:100;font-size:clamp(44px,12vw,64px);line-height:1.3;letter-spacing:-.03em;margin:0 0 28px}
.home h1 b{font-weight:600;background:var(--g-logo);-webkit-background-clip:text;background-clip:text;color:transparent}
.home .hint{margin-top:14px;color:var(--muted);font-size:14px;line-height:1.6}
/* 배경: 움직이는 원 — 원마다 각자 그라데이션.
   화면에 고정된 틀(.bg) 안에서 잘라 내므로 스크롤해도 아래·오른쪽 여백이 안 생김 */
.bg{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:0}
.blobs{--w:min(100vw,680px);position:absolute;top:0;bottom:0;left:50%;width:var(--w);margin-left:calc(var(--w) / -2)}
.blob{position:absolute;border-radius:50%;opacity:.75;will-change:transform}
.blob.a{width:calc(var(--w)*.72);height:calc(var(--w)*.72);left:77%;bottom:calc(var(--w)*-.05);
  background:linear-gradient(160deg,#ece0ff 0%,#e3e4ff 45%,#d9f5ee 100%);animation:drift1 22s ease-in-out infinite alternate}
.blob.d{width:calc(var(--w)*.33);height:calc(var(--w)*.33);left:79%;bottom:calc(var(--w)*.04);
  background:linear-gradient(200deg,#e2f0ff 0%,#dcf7ec 100%);animation:drift2 18s ease-in-out infinite alternate}
.blob.c{width:calc(var(--w)*.7);height:calc(var(--w)*.7);left:62%;bottom:calc(var(--w)*-.47);
  background:linear-gradient(110deg,#dcf7e4 0%,#fbf6cf 50%,#fff1bf 100%);animation:drift3 26s ease-in-out infinite alternate}
.blob.b{width:calc(var(--w)*.64);height:calc(var(--w)*.64);left:36%;bottom:calc(var(--w)*-.54);
  background:linear-gradient(135deg,#dcf1fa 0%,#ddf7e9 50%,#f1f9d9 100%);animation:drift2 24s ease-in-out infinite alternate-reverse}
.blob.e{width:calc(var(--w)*.59);height:calc(var(--w)*.59);left:-26%;bottom:calc(var(--w)*-.41);
  background:linear-gradient(120deg,#efe0ff 0%,#e5e2ff 50%,#dfeafd 100%);animation:drift1 28s ease-in-out infinite alternate-reverse}
@keyframes drift1{from{transform:translate(0,0) scale(1)}to{transform:translate(calc(var(--w)*-.12),calc(var(--w)*-.08)) scale(1.08)}}
@keyframes drift2{from{transform:translate(0,0) scale(1)}to{transform:translate(calc(var(--w)*.1),calc(var(--w)*-.1)) scale(.92)}}
@keyframes drift3{from{transform:translate(0,0) scale(1)}to{transform:translate(calc(var(--w)*-.1),calc(var(--w)*.06)) scale(1.1)}}
html[data-theme="dark"] .blob{opacity:.28}

/* 결과: 검색창 한 줄만 고정 */
.results-page .bar{position:sticky;top:0;z-index:5;background:var(--bg);padding:6px 20px 0}
.results-page .top{max-width:1140px}
.results-page .bar{padding:6px 0 0}
.bar-in{max-width:1140px;margin:0 auto;padding:0 20px}
.results-page .bar .search{max-width:760px}
.chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:10px 20px 10px;max-width:1140px;margin:0 auto}
.results-page .bar{box-shadow:0 1px 0 var(--line)}
.results-page .search form{height:48px;padding-left:20px}
.chips::-webkit-scrollbar{display:none}
.chip{flex:none;height:var(--chip-h);display:inline-flex;align-items:center;padding:0 14px;border:1px solid var(--line);border-radius:999px;font-size:14.5px;font-weight:400;white-space:nowrap}
.chip.on{border-color:transparent;background:var(--g-chip);color:#1b1d29}
/* 결과 본문 760px + 오른쪽 사이드 300px */
.layout{display:flex;gap:40px;align-items:flex-start;max-width:1140px;margin:0 auto;padding:4px 20px 28px}
.wrap{flex:1;min-width:0;max-width:760px}
.side{flex:none;width:300px}
.login-box p{margin:0 0 12px;color:var(--muted)}
.login-btn{display:block;text-align:center;padding:11px 0;border-radius:999px;background:var(--g-chip);color:#1b1d29;font-size:14px;font-weight:500}
.weather{display:flex;align-items:center;gap:14px}
.wx-icon{font-size:34px;line-height:1}
.wx-temp{font-size:24px;font-weight:400;line-height:1.2}
.wx-desc{font-size:13px;color:var(--muted)}
.popular{list-style:none;margin:0;padding:0;counter-reset:none}
.popular a{display:flex;gap:12px;padding:5px 0;font-size:14px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.popular b{width:14px;flex:none;font-weight:500;background:var(--g-logo);-webkit-background-clip:text;background-clip:text;color:transparent}
.side .muted{color:var(--muted)}
.leave-link{display:block;margin-top:12px;text-align:right;font-size:11px;color:var(--muted);opacity:.6;text-decoration:none}
.leave-link:hover{opacity:1}
.leave-list{margin:0 0 18px;padding-left:18px;line-height:1.9}
.leave-list b{font-weight:500}
.side .card{border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px;background:var(--card)}
.side h4{margin:0 0 8px;font-size:13px;font-weight:500;color:var(--muted)}
.side p{margin:0;font-size:13px}
.side ul{list-style:none;margin:0;padding:0}
.side li a{display:flex;justify-content:space-between;padding:5px 0;font-size:14px}
.side li a span{color:var(--muted);font-size:12px}
.side .more{display:inline-block;margin-top:8px;font-size:12px;color:var(--link)}
@media (max-width:1000px){.side{display:none}}
.meta{color:var(--muted);font-size:13.5px;margin:4px 0 10px}
section.sec{margin:0 0 14px;padding-bottom:6px}
section.sec+section.sec{border-top:8px solid color-mix(in srgb,var(--line) 45%,transparent);margin-left:-20px;margin-right:-20px;padding:18px 20px 6px}
@media (min-width:761px){section.sec+section.sec{margin-left:0;margin-right:0;padding:18px 0 6px;border-top-width:1px}}
.sec h2{display:flex;align-items:center;gap:8px;font-size:15.5px;font-weight:500;margin:0 0 4px;color:var(--fg);letter-spacing:.01em}
.sec h2::before{content:"";width:3px;height:14px;border-radius:2px;background:var(--g-bar)}
.item{padding:13px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.item:last-child{border-bottom:0}
/* 결과 머리: 동그란 사이트 아이콘 + 사이트 이름 / 주소 (네이버처럼) */

.item-head{display:flex;align-items:center;gap:10px;margin-bottom:8px;min-width:0}
.fav{flex:none;width:34px;height:34px;border-radius:50%;background:color-mix(in srgb,var(--line) 55%,transparent);display:grid;place-items:center;overflow:hidden}
.fav{position:relative}
.fav b{font-size:13px;font-weight:500;color:var(--muted)}
.fav img{position:absolute;inset:0;margin:auto;width:18px;height:18px;border-radius:4px;background:color-mix(in srgb,var(--line) 55%,var(--bg))}
.who{display:flex;flex-direction:column;min-width:0;line-height:1.35}
.who .site{font-size:14.5px;color:var(--fg);font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.who .crumb{font-size:12px;letter-spacing:-.2px;color:var(--muted);opacity:.7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.item-body{display:flex;gap:8px;align-items:flex-start}
.item-body p{word-break:normal}
.item h3{margin:0 0 6px;font-size:calc(var(--fs) + 2.5px);font-weight:400;line-height:1.42;letter-spacing:-.01em;color:var(--link)}
.item a:visited h3{color:var(--visited)}
@media (hover:hover){.item a:hover h3{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}}
.item p{margin:0;color:var(--fg);opacity:.8;line-height:1.53;font-size:var(--fs);letter-spacing:-.01em;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.item{display:flex;flex-direction:column;align-items:stretch;word-break:keep-all;overflow-wrap:anywhere}
.item-text{flex:1;min-width:0}
.thumb{flex:none;width:130px;height:98px;margin-top:3px;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:var(--line)}
.thumb img{width:100%;height:100%;object-fit:cover;display:block}
@media (max-width:640px){.thumb{width:98px;height:98px}}
.thumb.sm{width:76px;height:76px}
.strip{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin:0 0 22px}
.strip::-webkit-scrollbar{display:none}
.strip a{flex:none;width:150px;height:100px;border-radius:12px;overflow:hidden;border:1px solid var(--line);background:var(--line)}
.strip img{width:100%;height:100%;object-fit:cover;display:block}
.debug .item{opacity:.75}
.debug p{word-break:break-all;font-size:12px}
.empty{color:var(--muted);padding:40px 0}
.foot{color:var(--muted);font-size:12px;padding:20px 0}
.foot a{text-decoration:underline}
/* 사이트 아래 정보 */
.site-foot{position:relative;z-index:1;margin-top:auto;padding:10px 16px calc(10px + env(safe-area-inset-bottom));text-align:center;font-size:10.5px;line-height:1.5;color:var(--muted);opacity:.55}
.site-foot:hover,.site-foot:focus-within{opacity:.85}
.home .site-foot{background:transparent}
.sf-row{display:flex;flex-wrap:wrap;justify-content:center;align-items:center;margin:0;white-space:nowrap}
.sf-row:last-of-type{margin-bottom:0}
.sf-row>*+*::before{content:"";display:inline-block;width:1px;height:8px;background:currentColor;opacity:.35;margin:0 7px;vertical-align:middle}
.sf-row a,.sf-inline button{color:var(--muted);text-decoration:none;font:inherit;background:none;border:0;padding:0;cursor:pointer}
.sf-row a:hover,.sf-inline button:hover{text-decoration:underline}
.sf-row b{font-weight:500}
.sf-inline{display:inline;margin:0}
.sf-biz-btn{font:inherit;color:var(--muted);background:none;border:0;padding:0;cursor:pointer;display:inline-flex;align-items:center}
.sf-biz-btn::after{content:"";width:4px;height:4px;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(45deg);margin:-2px 0 0 5px}
.sf-biz-btn[aria-expanded="true"]::after{transform:rotate(-135deg);margin-top:3px}
.sf-biz{margin:6px auto 0;max-width:360px;text-align:left;font-size:10.5px;line-height:1.7}
.sf-biz div{display:flex;gap:10px}
.sf-biz dt{flex:none;width:84px}
.sf-biz dd{margin:0}
/* 문서 화면 (약관·개인정보처리방침·검색 기준·고객센터) */
.doc{max-width:760px;margin:0 auto;padding:28px 20px 60px;line-height:1.75;font-size:15px}
.doc h1{font-weight:300;font-size:26px;margin:0 0 20px}
.doc h2,.doc-body h2,.doc-body h3{font-weight:500;font-size:17px;margin:28px 0 8px}
.doc ul,.doc ol{padding-left:20px}
.doc b,.doc strong{font-weight:500}
.doc a{color:var(--link)}
.doc table{border-collapse:collapse;width:100%;font-size:13px}
.doc th,.doc td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}
.doc .table-scroll{overflow-x:auto}
.doc .legal-note{color:var(--muted);font-size:13px}
.contact-box{border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin:16px 0}
.contact-box div{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:4px 0}
.contact-box span{width:56px;color:var(--muted);font-size:13px}
.contact-box b{font-weight:500}
.contact-box em{font-style:normal;color:var(--muted);font-size:12px}
/* 검색어 굵게 · 더 찾아보기 */
.item h3 .hl{font-weight:600}
.item p .hl{font-weight:600;color:var(--fg)}
.item p{-webkit-line-clamp:4}
.item h3{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.meta a{color:var(--muted);text-decoration:none}
.meta a:hover{text-decoration:underline}
.more-q{margin:28px 0 8px}
.more-q h2{font-size:13px;font-weight:400;color:var(--muted);margin:0 0 10px}
.more-q div{display:flex;flex-wrap:wrap;gap:6px}
@media (min-width:1001px){.more-q{display:none}}
/* 블로그 사진 여러 장 */
.gallery{display:flex;gap:6px;margin-top:10px;overflow-x:auto;scrollbar-width:none}
.gallery::-webkit-scrollbar{display:none}
.gallery img{flex:none;width:calc((100% - 18px) / 3.3);max-width:150px;aspect-ratio:1/1;object-fit:cover;border-radius:12px;background:var(--line)}
/* 페이지 번호 */
.pager{display:flex;justify-content:center;align-items:center;gap:4px;margin:26px 0 6px}
.pg,.pg-arrow{min-width:36px;height:36px;display:inline-grid;place-items:center;border-radius:999px;font-size:15.5px;color:var(--fg)}
.pg:hover,.pg-arrow:hover{background:color-mix(in srgb,var(--line) 60%,transparent)}
.pg.on{background:var(--g-chip);color:#1b1d29;font-weight:500}
.pg-arrow{font-size:20px;color:var(--muted)}
.pg-arrow.off{opacity:.3}
/* 위키 결과: 핵심 정보 · 목차 바로가기 (네이버처럼) */
.facts{margin:8px 0 0;font-size:calc(var(--fs) - .5px);line-height:1.6}
.facts div{display:flex;gap:12px}
.facts dt{flex:none;min-width:2.6em;color:var(--muted)}
.facts dd{margin:0;color:var(--fg);opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.toc{display:flex;align-items:center;margin-top:6px;overflow-x:auto;scrollbar-width:none;white-space:nowrap}
.toc::-webkit-scrollbar{display:none}
.toc a{flex:none;font-size:14px;color:var(--muted);padding:2px 0}
.toc a+a::before{content:"·";margin:0 8px;color:var(--muted);opacity:.6}
@media (hover:hover){.toc a:hover{color:var(--link);text-decoration:underline}}
.snip{display:block;color:inherit}
/* 주소는 뒤가 잘려도 되고, 날짜는 늘 보이게 */
.who .crumb{display:flex;min-width:0}
.who .crumb .addr{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.who .crumb .age{flex:none;margin-left:4px;white-space:nowrap}
/* 장소 묶음 */
.places .place{padding:12px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.places .place:last-of-type{border-bottom:0}
.pl-main{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.pl-name{font-size:calc(var(--fs) + 2px);color:var(--link)}
.pl-cat{font-size:13px;color:var(--muted)}
.pl-sub{display:flex;gap:8px;margin-top:3px;font-size:14px;color:var(--fg);opacity:.8;min-width:0}
.pl-dist{flex:none;font-weight:500}
.pl-addr{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pl-btns{display:flex;gap:6px;margin-top:8px;overflow-x:auto;scrollbar-width:none}
.pl-btns::-webkit-scrollbar{display:none}
.pl-btns a{flex:none;height:32px;display:inline-flex;align-items:center;padding:0 12px;border:1px solid var(--line);border-radius:8px;font-size:13.5px;color:var(--fg)}
.pl-more{display:block;text-align:center;padding:12px 0 4px;font-size:14px;color:var(--muted)}
/* 음악 묶음 */
.music .song{display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid color-mix(in srgb,var(--line) 70%,transparent)}
.music .song:last-of-type{border-bottom:0}
.sg-art{flex:none;width:56px;height:56px;border-radius:8px;object-fit:cover;background:var(--line)}
.sg-text{flex:1;min-width:0}
.sg-title{display:block;font-size:calc(var(--fs) + 1px);color:var(--link);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sg-sub{font-size:13px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sg-links{display:flex;gap:10px;margin-top:3px;font-size:12.5px;overflow-x:auto;scrollbar-width:none;white-space:nowrap}
.sg-links::-webkit-scrollbar{display:none}
.sg-links a{color:var(--link)}
.sg-links .sg-lyrics{color:var(--fg);font-weight:500}
.sg-play{flex:none;width:40px;height:40px;border-radius:50%;border:1px solid var(--line);background:transparent;display:grid;place-items:center;cursor:pointer;color:var(--fg)}
.sg-play svg{width:18px;height:18px;fill:currentColor;margin-left:2px}
.sg-play.on{background:var(--g-chip);border-color:transparent;color:#1b1d29}
.sg-play.on svg{margin-left:0}
.sg-play.on path{d:path("M7 5h4v14H7zM13 5h4v14h-4z")}
.fav img.avatar{width:100%;height:100%;border-radius:50%;object-fit:cover}
/* 음악: 대표곡 큰 카드 (네이버처럼) */
.mu-head{display:flex;align-items:center;gap:12px;margin:4px 0 12px}
.mu-head-text{flex:1;min-width:0}
.mu-title{display:block;color:var(--fg);font-size:calc(var(--fs) + 8px);font-weight:500;letter-spacing:-.02em;line-height:1.3}
.mu-meta{font-size:14px;color:var(--muted);margin-top:2px}
.mu-head-art{flex:none;width:64px;height:64px;border-radius:10px;object-fit:cover}
.mu-player{display:flex;align-items:center;gap:14px;padding:12px;border-radius:16px;background:#4a3b2a;color:#fff}
.mu-p-art{flex:none;width:72px;height:72px;border-radius:8px;object-fit:cover}
.mu-p-text{flex:1;min-width:0}
.mu-p-title{font-size:calc(var(--fs) + 1px);font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mu-p-artist{font-size:13.5px;opacity:.8}
.mu-p-badge{display:inline-block;margin-top:6px;padding:2px 8px;border-radius:4px;background:rgba(0,0,0,.35);font-size:12px}
.sg-play.big{width:52px;height:52px;background:#fff;border:0;color:#1b1d29}
.sg-play.big svg{width:22px;height:22px}
.mu-label{font-size:13px;color:var(--muted);margin-bottom:8px}
.mu-where{margin-top:8px;padding:0 2px}
.mu-where-label{flex:none;font-size:12.5px;color:var(--muted)}
.mu-svc{display:flex;align-items:center;gap:12px;overflow-x:auto;scrollbar-width:none;white-space:nowrap}
.mu-svc::-webkit-scrollbar{display:none}
.mu-svc a{display:inline-flex;align-items:center;gap:4px;font-size:13px;color:var(--fg)}
.mu-svc i{width:16px;height:16px;border-radius:50%;display:inline-grid;place-items:center;color:#fff;font-style:normal;font-size:9px;font-weight:600}
.mu-cards{display:flex;gap:8px;margin:10px 0 6px;overflow-x:auto;scrollbar-width:none}
.mu-cards::-webkit-scrollbar{display:none}
.mu-card{flex:1 1 0;min-width:0;padding:11px 12px;border-radius:14px;background:color-mix(in srgb,var(--line) 40%,transparent);color:var(--fg)}
.mu-card-row{display:flex;align-items:center;gap:8px;min-width:0}
.mu-card-row{min-height:36px}
.mu-card-row img,.mu-avatar{flex:none;width:36px;height:36px;border-radius:10px;object-fit:cover}
.mu-card-row img.mu-artist-pic{border-radius:50%}
.mu-avatar{display:grid;place-items:center;background:var(--line);color:var(--muted);font-size:16px;border-radius:50%}
.mu-card-row span:last-child{min-width:0;display:flex;flex-direction:column}
.mu-card-row b{font-weight:500;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mu-card-row em{font-style:normal;font-size:12.5px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* 가수 카드 */
.ar-head{display:flex;align-items:center;gap:14px;margin:4px 0 10px}
.ar-photo{flex:none;width:76px;height:76px;border-radius:50%;object-fit:cover;background:var(--line)}
.ar-none{display:grid;place-items:center;font-size:26px;color:var(--muted)}
.ar-text{min-width:0}
.ar-intro{margin:4px 0 0;font-size:14px;color:var(--fg);opacity:.8;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ar-facts{margin:0 0 6px}
.ar-sub{font-size:15px;font-weight:500;margin:16px 0 2px}
.ar-rank{flex:none;width:16px;text-align:center;font-size:14px;color:var(--muted)}
.ar-albums{display:flex;gap:10px;overflow-x:auto;scrollbar-width:none;padding:6px 0 2px}
.ar-albums::-webkit-scrollbar{display:none}
.ar-albums a{flex:none;width:112px;color:var(--fg)}
.ar-albums img,.ar-noart{display:block;width:112px;height:112px;border-radius:10px;object-fit:cover;background:var(--line)}
.ar-albums b{display:block;margin-top:6px;font-size:13.5px;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ar-albums em{font-style:normal;font-size:12.5px;color:var(--muted)}

.hero{padding-top:6px}
.hero-top{display:flex;gap:14px;align-items:flex-start}
.hero-text{flex:1;min-width:0}
.hero-name{display:block;font-size:24px;font-weight:500;color:var(--fg);letter-spacing:-.3px;line-height:1.3}
.hero-site{display:inline-flex;align-items:center;gap:6px;margin-top:6px;font-size:13.5px;color:var(--muted)}
.hero-site img{width:16px;height:16px;border-radius:4px}
.hero-img{flex:none;width:96px;height:96px;border-radius:14px;object-fit:cover;background:var(--line)}
.hero-desc{margin:10px 0 0;font-size:15px;line-height:1.65;color:var(--fg);display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.hero-facts{margin-top:10px}
.hero-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.hero-links a{font-size:14px;padding:8px 14px;border-radius:999px;border:1px solid var(--line);color:var(--fg)}
.hero-links a.hero-go{background:var(--g-chip);border-color:transparent;color:#1b1d29}

.yt-box{position:relative;margin:10px 0;border-radius:14px;overflow:hidden;aspect-ratio:16/9;background:#000}
.yt-box iframe{position:absolute;inset:0;width:100%;height:100%;border:0}

.img-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
@media(min-width:640px){.img-grid{grid-template-columns:repeat(3,1fr)}}
.img-grid a{display:block;color:var(--muted)}
.img-grid img{display:block;width:100%;aspect-ratio:1/1;object-fit:cover;border-radius:12px;background:var(--line)}
.img-grid span{display:block;margin-top:4px;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dict-card{padding:16px 0;border-bottom:1px solid var(--line)}
.dict-card:last-child{border-bottom:0}
.dict-head{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.dict-word{font-size:22px;font-weight:500;color:var(--fg)}
.dict-word sup{font-size:12px;color:var(--muted);margin-left:1px}
.dict-ph{font-size:15px;color:var(--muted)}
.dict-tag{font-size:12.5px;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:1px 8px}
.dict-say{border:0;background:none;padding:2px;cursor:pointer;color:var(--muted)}
.dict-say svg{width:20px;height:20px;fill:currentColor;vertical-align:middle}
.dict-sub{font-size:13.5px;font-weight:500;color:var(--muted);margin:12px 0 6px}
.dict-entry{margin-top:10px}
.dict-pos em{font-style:normal;font-size:13px;color:var(--muted)}
.dict-list{margin:4px 0 0;padding-left:20px;font-size:15.5px;line-height:1.65}
.dict-list li{margin:2px 0}
.dict-en{font-weight:500}
.dict-ex{font-size:14px;color:var(--muted)}
.dict-src{margin:10px 0 0;font-size:12px;color:var(--muted)}

.debug{background:var(--soft,rgba(127,127,127,.06));border-radius:16px;padding:14px 16px;margin:8px 0 16px}
.debug-head{display:flex;justify-content:space-between;align-items:center}
.debug-head h2{margin:0;font-size:16px;font-weight:500}
.debug-head a{font-size:13.5px;color:var(--muted)}
.debug .item{padding:10px 0;border-bottom:1px solid var(--line)}
.debug .item:last-child{border-bottom:0}
.debug-title{font-size:15px;color:var(--link)}
.debug-why{margin:3px 0 0;font-size:13px;color:var(--muted)}

.yt-box{padding-top:0}
.yt-close{position:absolute;top:8px;right:8px;z-index:2;border:0;border-radius:999px;padding:5px 11px;font-size:12.5px;background:rgba(0,0,0,.6);color:#fff;cursor:pointer}
.mu-fix{display:block;width:max-content;margin:10px 0 0 auto;font-size:12px;color:var(--muted);opacity:.75}
.mu-fix:hover{opacity:1;text-decoration:underline}
`;
