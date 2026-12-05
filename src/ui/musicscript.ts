// 음악·가수 카드의 미리 듣기·발매일·앨범을 "보는 사람의 브라우저"에서 애플(iTunes) 검색으로 채운다.
// 이유: iTunes 는 클라우드플레어 서버 공용 IP 를 막아(HTTP 429) 서버에서는 못 받아 온다.
// 브라우저는 사람마다 IP 가 달라 막히지 않는다. JSONP(callback) 라서 CORS 설정이 필요 없다.
export const MUSIC_SCRIPT = `(function(){
var audio=null,cur=null;
document.addEventListener('click',function(e){var c=e.target.closest&&e.target.closest('.yt-close');if(c){var bx=c.closest('.yt-box');document.querySelectorAll('.sg-play.on[data-yt]').forEach(function(x){x.classList.remove('on')});if(bx)bx.remove();return}});
document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('.sg-play');if(!b)return;
if(b.dataset.yt){if(audio){audio.pause();cur&&cur.classList.remove('on');cur=null}
var box=b.closest('.mu-player')||b.closest('.song'),old=document.querySelector('.yt-box');
document.querySelectorAll('.sg-play.on[data-yt]').forEach(function(x){x.classList.remove('on')});
if(old){var same=old.dataset.yt===b.dataset.yt;old.remove();if(same)return}
b.classList.add('on');
var f=document.createElement('div');f.className='yt-box';f.dataset.yt=b.dataset.yt;f.innerHTML='<button type="button" class="yt-close" aria-label="영상 닫기">닫기 ✕</button><iframe src="https://www.youtube-nocookie.com/embed/'+encodeURIComponent(b.dataset.yt)+'?autoplay=1&playsinline=1" title="유튜브" referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
box.insertAdjacentElement('afterend',f);return}
if(cur===b){audio.pause();b.classList.remove('on');cur=null;return}
if(audio){audio.pause();cur&&cur.classList.remove('on')}
audio=new Audio(b.dataset.src);audio.play().catch(function(){});b.classList.add('on');cur=b;
audio.onended=function(){b.classList.remove('on');cur=null}});
var PLAY='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
function esc(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function norm(s){return String(s||'').toLowerCase().replace(/\\(.*?\\)|\\[.*?\\]/g,'').replace(/[^0-9a-z\\u3131-\\uD79D\\u3040-\\u30ff\\u4e00-\\u9fff]/g,'')}
function art(u,n){return u?u.replace(/\\/\\d+x\\d+bb\\./,'/'+n+'x'+n+'bb.'):''}
function day(d){return d?d.slice(0,10).replace(/-/g,'.')+'.':''}
function albumName(n){return String(n||'').replace(/\\s*-\\s*(Single|EP)$/i,'')}
function albumKind(n){return /-\\s*Single$/i.test(n)?'싱글':/-\\s*EP$/i.test(n)?'EP':'정규'}
var seq=0;
function report(k,v){try{navigator.sendBeacon&&navigator.sendBeacon('/api/cdiag?k='+k+'&v='+encodeURIComponent(String(v).slice(0,200)))}catch(e){}}
var reported={};
function once(k,v){if(reported[k])return;reported[k]=1;report(k,v)}
function jsonp(url){return new Promise(function(ok){var name='__ps_it'+(seq++),s=document.createElement('script'),done=false;
function end(v){if(done)return;done=true;try{delete window[name]}catch(e){window[name]=undefined}s.remove();ok(v)}
window[name]=function(d){end(d&&d.results||[])};s.onerror=function(){once('itunes_jsonp','error');end(null)};setTimeout(function(){once('itunes_jsonp','timeout');end(null)},5000);
s.src=url+'&callback='+name;document.head.appendChild(s)})}
// 애플 검색: 먼저 보통 요청(fetch), 막히면 JSONP. 둘 다 안 되면 사이트 진단 기록에 남김
// 애플 검색: 여러 방법을 차례로 (보통 요청 → JSONP → 언어 설정 빼고), 결과가 나오는 첫 방법을 쓰고 기억
var good=null;
function via(kind,url){return kind==='f'?fetch(url).then(function(r){if(!r.ok)throw new Error('HTTP '+r.status);return r.json()}).then(function(d){return d.results||[]}).catch(function(e){return null}):jsonp(url)}
function it(params){var base='https://itunes.apple.com/search?country=KR&media=music&'+params;
// 한국 스토어 검색은 결과가 0개로 오는 경우가 있어(2026-12 확인: IU 도 0개) 미국 스토어를 함께 쓴다
var us=base.replace('country=KR','country=US'),edge=function(u){return u.replace('https://itunes.apple.com/search?','https://xhqhzbbdnntakpjyorlx.supabase.co/functions/v1/plainsearch-itunes?')};
var tries=[['f',us],['f',edge(us)],['j',us]]; // 한국 스토어는 곡이 없어 늘 0개라 빼고 미국 스토어만
if(good!==null)tries=[tries[good]].concat(tries);var log=[];
function next(k){if(k>=tries.length){via('f','https://itunes.apple.com/search?country=KR&media=music&entity=song&limit=3&term=IU').then(function(l){via('f','https://itunes.apple.com/search?media=music&entity=song&limit=3&term=IU').then(function(l2){once('itunes_try',log.join(' ')+' IU-KR:'+(l?l.length:'x')+' IU-US:'+(l2?l2.length:'x'))})});return Promise.resolve([])}
var t=tries[k];return via(t[0],t[1]).then(function(l){log.push(t[0]+k+':'+(l?l.length:'x'));if(l&&l.length){if(good===null){good=k;once('itunes_try',log.join(' '))}return l}return next(k+1)})}
return next(0)}
function same(a,b){a=norm(a);b=norm(b);return !!a&&!!b&&(a===b||a.indexOf(b)===0||b.indexOf(a)===0)}
function byArtist(r,artist){var n=norm(artist);return !n||norm(r.artistName).indexOf(n)>=0||n.indexOf(norm(r.artistName))>=0}
function find(list,title,artist){var m=list.filter(function(r){return same(r.trackName,title)});
return m.filter(function(r){return byArtist(r,artist)})[0]||null}
// 애플은 가수 이름을 영어로 적기도 해서(정승환 → Jung Seung Hwan), '노래+가수'로 찾은 결과에서는 제목만 맞아도 받는다
// 한글 가수 이름 ↔ 로마자 이름(Jung Seung Hwan) 자음 뼈대 비교 (src/romanize.ts 와 같은 규칙)
var INI='g,g,n,d,d,r,m,b,b,s,s,,j,j,j,g,d,b,h'.split(','),FIN=',g,g,g,n,n,n,d,r,g,m,r,r,r,b,r,m,b,b,d,d,ng,d,d,g,d,b,'.split(',');
function sk(name){var o='',lo=String(name||'').toLowerCase(),lat=/[a-z]/.test(lo);for(var i=0;i<lo.length;i++){var c=lo.charCodeAt(i);if(c>=0xac00&&c<=0xd7a3){var k=c-0xac00;o+=INI[Math.floor(k/588)]+FIN[k%28]}else if(/[a-z]/.test(lo[i]))o+=lo[i];else o+=' '}
if(lat)o=o.replace(/r(?![aeiouwy])/g,'');return o.replace(/\\s+/g,'').replace(/ch|tch/g,'j').replace(/sh/g,'s').replace(/k/g,'g').replace(/t/g,'d').replace(/p/g,'b').replace(/l/g,'r').replace(/[aeiouwy]/g,'').replace(/(.)\\1+/g,'$1')}
function sameName(a,b){var x=sk(a);return x.length>=3&&x===sk(b)}
function loose(l,title,artist){return find(l,title,artist)||l.filter(function(r){return same(r.trackName,title)&&!/[가-힣]/.test(r.artistName)&&sameName(artist,r.artistName)})[0]}
function song(title,artist,tell){return it('entity=song&limit=15&lang=ko_kr&term='+encodeURIComponent(title+' '+artist)).then(function(l){
var r=loose(l,title,artist);if(r||!tell){if(tell)once('itunes_top','1:'+l.length+':'+r.trackName+'/'+r.artistName);return r||null}
return it('entity=song&limit=25&lang=ko_kr&term='+encodeURIComponent(title)).then(function(l2){var r2=loose(l2,title,artist);
once('itunes_top','2:'+l.length+'/'+l2.length+':'+(r2?r2.trackName+'/'+r2.artistName:'none')+' | '+l2.slice(0,4).map(function(x){return x.trackName+'/'+x.artistName}).join(', '));return r2||null})})}
function tint(p){var im=p.querySelector('.mu-p-art');if(!im)return;var f=function(){try{var c=document.createElement('canvas');c.width=c.height=8;var x=c.getContext('2d');x.drawImage(im,0,0,8,8);var d=x.getImageData(0,0,8,8).data,r=0,g=0,b=0,n=0;for(var i=0;i<d.length;i+=4){r+=d[i];g+=d[i+1];b+=d[i+2];n++}p.style.background='rgb('+(r/n*.55|0)+','+(g/n*.55|0)+','+(b/n*.55|0)+')'}catch(e){}};im.complete&&im.naturalWidth?f():im.addEventListener('load',f)}
function playBtn(r,big){return '<button type="button" class="sg-play'+(big?' big':'')+'" data-src="'+esc(r.previewUrl)+'" aria-label="'+esc(r.trackName)+' 30초 미리 듣기">'+PLAY+'</button>'}
function fillTop(box){var h=box.querySelector('.mu-head');if(!h)return Promise.resolve();
return song(h.dataset.t,h.dataset.a,1).then(function(r){if(!r)return;
var meta=h.querySelector('.mu-meta');if(meta&&!/\\d{4}\\./.test(meta.textContent)&&r.releaseDate)meta.textContent+=' · '+day(r.releaseDate);
if(!h.querySelector('.mu-head-art')&&r.artworkUrl100)h.insertAdjacentHTML('beforeend','<img class="mu-head-art" src="'+esc(art(r.artworkUrl100,300))+'" alt="">');
if(!box.querySelector('.mu-player')&&r.previewUrl){h.insertAdjacentHTML('afterend','<div class="mu-player"><img class="mu-p-art" src="'+esc(art(r.artworkUrl100,200))+'" alt="" crossorigin="anonymous"><div class="mu-p-text"><div class="mu-p-title">'+esc(h.dataset.t)+'</div><div class="mu-p-artist">'+esc(h.dataset.a)+'</div><span class="mu-p-badge">미리 듣기</span></div>'+playBtn(r,true)+'</div>')}
var p=box.querySelector('.mu-player');if(p)tint(p);
var ap=box.querySelector('.mu-svc a[data-svc="애플뮤직"]');if(ap&&r.trackViewUrl)ap.href=r.trackViewUrl;
var cards=box.querySelector('.mu-cards');if(cards&&!cards.querySelector('.mu-album')&&r.collectionName){var first=cards.querySelector('.mu-card');
var html='<a class="mu-card mu-album" href="'+esc(r.collectionViewUrl||r.trackViewUrl||'#')+'" rel="noopener noreferrer"><div class="mu-label">수록앨범</div><div class="mu-card-row"><img src="'+esc(art(r.artworkUrl100,100))+'" alt=""><span><b>'+esc(albumName(r.collectionName))+'</b><em>'+albumKind(r.collectionName)+'</em></span></div></a>';
first?first.insertAdjacentHTML('afterend',html):cards.insertAdjacentHTML('afterbegin',html)}})}
function fillRow(row){return song(row.dataset.t,row.dataset.a,1).then(function(r){if(!r)return;
var sub=row.querySelector('.sg-sub');if(sub&&!row.dataset.al&&r.collectionName)sub.textContent+=' · '+albumName(r.collectionName);
if(sub&&!row.dataset.y&&r.releaseDate)sub.textContent+=' · '+r.releaseDate.slice(0,4);
var a=row.querySelector('span.sg-art');if(a&&r.artworkUrl100)a.outerHTML='<img class="sg-art" src="'+esc(art(r.artworkUrl100,100))+'" alt="">';
var yb=row.querySelector('.sg-play[data-yt]');if(yb&&r.previewUrl){yb.remove()}if(!row.querySelector('.sg-play')&&r.previewUrl)row.insertAdjacentHTML('beforeend',playBtn(r))})}
function fillArtist(box){var name=box.dataset.artist;if(!name)return;
var top=box.querySelector('.ar-top');
var pS=it('entity=song&attribute=artistTerm&limit=50&lang=ko_kr&term='+encodeURIComponent(name)).then(function(l){return l.filter(function(r){return byArtist(r,name)})});
pS.then(function(l){if(!top)return;var rows=top.querySelectorAll('.song');
if(rows.length){rows.forEach(function(row){var r=find(l,row.dataset.t,name);if(!r)return;var yb=row.querySelector('.sg-play[data-yt]');if(yb&&r.previewUrl){yb.remove()}if(!row.querySelector('.sg-play')&&r.previewUrl)row.insertAdjacentHTML('beforeend',playBtn(r));
var a=row.querySelector('span.sg-art');if(a&&r.artworkUrl100)a.outerHTML='<img class="sg-art" src="'+esc(art(r.artworkUrl100,100))+'" alt="">'});return}
var seen={},pick=[];l.forEach(function(r){var k=norm(r.trackName);if(!k||seen[k]||pick.length>=5)return;seen[k]=1;pick.push(r)});if(!pick.length)return;
top.innerHTML='<h3 class="ar-sub">대표곡</h3>'+pick.map(function(r,i){return '<article class="song"><span class="ar-rank">'+(i+1)+'</span><img class="sg-art" src="'+esc(art(r.artworkUrl100,100))+'" alt="" loading="lazy"><div class="sg-text"><a class="sg-title" href="'+esc(r.trackViewUrl)+'" rel="noopener noreferrer">'+esc(r.trackName)+'</a><div class="sg-sub">'+esc(albumName(r.collectionName))+(r.releaseDate?' · '+r.releaseDate.slice(0,4):'')+'</div></div>'+(r.previewUrl?playBtn(r):'')+'</article>'}).join('')});
var al=box.querySelector('.ar-al');if(al&&!al.querySelector('a')){it('entity=album&attribute=artistTerm&limit=50&lang=ko_kr&term='+encodeURIComponent(name)).then(function(l){
var seen={},pick=l.filter(function(r){return byArtist(r,name)}).sort(function(a,b){return (b.releaseDate||'').localeCompare(a.releaseDate||'')}).filter(function(r){var k=norm(albumName(r.collectionName));if(!k||seen[k])return false;seen[k]=1;return true}).slice(0,12);
if(!pick.length)return;al.innerHTML='<h3 class="ar-sub">발매 앨범</h3><div class="ar-albums">'+pick.map(function(r){return '<a href="'+esc(r.collectionViewUrl)+'" rel="noopener noreferrer"><img src="'+esc(art(r.artworkUrl100,200))+'" alt="" loading="lazy"><b>'+esc(albumName(r.collectionName))+'</b><em>'+(r.releaseDate?r.releaseDate.slice(0,4)+' · ':'')+albumKind(r.collectionName)+'</em></a>'}).join('')+'</div>'})}}
document.querySelectorAll('.music:not(.artist)').forEach(function(box){var p=box.querySelector('.mu-player');if(p)tint(p);fillTop(box);box.querySelectorAll('.song[data-t]').forEach(fillRow)});
document.querySelectorAll('.music.artist').forEach(fillArtist);
})();`;
