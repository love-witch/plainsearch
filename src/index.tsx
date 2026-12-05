import { Hono, type Context } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { runSearch, runSearchFor } from "./search";
import { koreanizeNames, learnNames } from "./sitenames";
import { attachWikiCards } from "./wiki";
import { attachBlogProfiles, getBlogInfo, getProfile } from "./blogprofile";
import { saveDiag } from "./db";
import { verdictFor } from "./bodycheck";
import { enrichSongs, lastMeta, ytVia } from "./songmeta";
import { probeSources } from "./diag";
import { searchPlaces, type Place } from "./places";
import { pickSongs, searchMusic, songsFromWeb, type Song } from "./music";
import { searchArtist, type Artist } from "./artist";
import { logSearch, popularQueries, pruneLogs, purgeWithdrawn } from "./db";
import { getWeather } from "./weather";
import { AboutPage, ContactPage, DocPage, HomePage, LeavePage, MessagePage, ResultsPage } from "./ui/pages";
import { hubDoc, type LegalDoc } from "./legal";
import { currentAccount, finishLogin, leave, loginUrl, logout, ssoReady, SERVICE_ID } from "./auth";
import { EXTRA_TABS, SECTIONS, type Env, type Section, type Tab } from "./types";
import { searchImages } from "./images";
import { searchDict } from "./dict";

const app = new Hono<{ Bindings: Env }>();

app.use("*", secureHeaders({ referrerPolicy: "no-referrer" }));

// Hono JSX는 doctype을 넣지 않으므로 직접 붙인다 (없으면 quirks 모드로 레이아웃이 깨짐)
const page = (el: unknown) => "<!DOCTYPE html>" + String(el);

app.get("/", async (c) => {
  const me = await currentAccount(c);
  return c.html(page(<HomePage loggedIn={!!me} />));
});

/* ---------- 통합 로그인 (src/auth.ts) ---------- */
const noStore = { "Cache-Control": "no-store" };
const loginNotReady = (c: Context<{ Bindings: Env }>) =>
  c.html(page(<MessagePage title="로그인 준비 중" message="통합 계정 로그인을 준비하고 있어요. 조금만 기다려 주세요." link={{ href: "/", label: "처음으로" }} />), 503);

app.get("/login", (c) => {
  if (!ssoReady(c.env)) return loginNotReady(c);
  return c.redirect(loginUrl(c, c.req.query("next") ?? "/"), 302);
});
app.get("/signup", (c) => {
  if (!ssoReady(c.env)) return loginNotReady(c);
  return c.redirect(loginUrl(c, c.req.query("next") ?? "/", true), 302);
});
/** 비밀번호 찾기 → 창구(플레인홉)의 '하이퍼리얼 통합 계정 › 비밀번호 찾기' (끝나면 플레인서치 로그인으로 돌아옴, 2026-12-01) */
app.get("/forgot", (c) => {
  const q = new URLSearchParams({ client: SERVICE_ID, origin: new URL(c.req.url).origin });
  if (c.req.query("by") === "email") q.set("by", "email");
  return c.redirect(`${(c.env.SSO_HOST || "https://plainhop.com").replace(/\/$/, "")}/forgot?${q}`, 302);
});
app.get("/sso/callback", async (c) => {
  const r = await finishLogin(c);
  if ("next" in r) return c.redirect(r.next, 302);
  return c.html(page(<MessagePage title="로그인하지 못했어요" message={r.error} link={{ href: "/login", label: "다시 로그인하기" }} />), 400, noStore);
});
app.get("/leave", async (c) => {
  const me = await currentAccount(c);
  if (!me) return c.redirect("/login?next=/leave", 302);
  return c.html(page(<LeavePage />), 200, noStore);
});
app.post("/leave", async (c) => {
  const me = await currentAccount(c);
  if (!me) return c.redirect("/", 303);
  const ok = await leave(c, me);
  return c.html(
    page(
      ok ? (
        <MessagePage title="플레인서치 이용을 그만뒀어요" message="통합 계정과 다른 서비스는 그대로예요. 다시 로그인하면 언제든 다시 쓸 수 있어요." link={{ href: "/", label: "처음으로" }} />
      ) : (
        <MessagePage title="처리하지 못했어요" message="잠시 문제가 있어요. 조금 뒤 다시 시도해 주세요." link={{ href: "/leave", label: "다시 하기" }} />
      ),
    ),
    ok ? 200 : 500,
    noStore,
  );
});
app.post("/logout", async (c) => {
  await logout(c);
  return c.redirect("/", 303);
});

app.get("/search", async (c) => {
  const q = c.req.query("q")?.trim();
  if (!q) return c.redirect("/");
  const s = c.req.query("s") as Tab | undefined;
  // 이미지·어학사전 탭은 웹 검색 없이 따로 (Brave 웹 검색 요청을 쓰지 않음)
  if (s === "image" || s === "dict") {
    const [me, popular, images, dict] = await Promise.all([
      currentAccount(c),
      popularQueries(c.env, (p) => c.executionCtx.waitUntil(p)).catch(() => [] as string[]),
      s === "image" ? searchImages(c.env, q, (p) => c.executionCtx.waitUntil(p)).catch((e) => (console.error("images", e), { items: [], hidden: 0 })) : undefined,
      s === "dict" ? searchDict(c.env, q).catch((e) => (console.error("dict", e), undefined)) : undefined,
    ]);
    const empty = { query: q, sections: {}, hidden: images?.hidden ?? 0, hiddenItems: [], rawCount: 0, cached: true, page: 1, more: false };
    c.header("Cache-Control", "private, max-age=300");
    return c.html(page(<ResultsPage data={empty} active={s} side={{ popular, weather: null }} images={images} dict={dict} loggedIn={!!me} />));
  }
  const active = s && (SECTIONS as readonly string[]).includes(s) ? (s as Section) : "all";
  const pageNo = Number(c.req.query("p") ?? 1) || 1;
  // 사이드(인기 검색어·날씨)는 검색과 동시에 가져오고, 실패해도 검색 화면은 그대로
  // 사이드는 0.5초까지만 기다림 (늦으면 이번엔 빼고, 뒤에서 마저 받아 다음 검색부터)
  const quick = <T,>(p: Promise<T>, fallback: T): Promise<T> => {
    c.executionCtx.waitUntil(p.catch(() => {}));
    return Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), 500))]);
  };
  const sideP = Promise.all([
    quick(popularQueries(c.env, (p) => c.executionCtx.waitUntil(p)), [] as string[]),
    quick(getWeather(c.req.raw.cf as { latitude?: string; longitude?: string; city?: string } | undefined, c.env.CACHE), null),
  ]).then(([popular, weather]) => ({ popular, weather }));
  // 장소(가게·관광지)는 지도 데이터에서 따로 찾아 맨 위에 (0.8초까지만 기다림)
  const placesP: Promise<Place[]> =
    pageNo === 1 && (active === "all" || active === "place")
      ? (() => {
          // 늦어도 끝까지 받아 기억해 두면 다음 검색부터 바로 나옴
          const full = searchPlaces(c.env, q.trim(), c.req.raw.cf as { latitude?: string; longitude?: string } | undefined).catch((e) => {
            console.error("places", e);
            return [] as Place[];
          });
          c.executionCtx.waitUntil(full);
          return Promise.race([full, new Promise<Place[]>((r) => setTimeout(() => r([]), 800))]);
        })()
      : Promise.resolve([]);
  // 가수 이름 검색이면 가수 카드 (1초까지만, 늦으면 뒤에서 받아 다음부터)
  const artistP: Promise<Artist | null> =
    pageNo === 1 && (active === "all" || active === "music")
      ? (() => {
          const full = searchArtist(c.env, q.trim()).catch((e) => {
            console.error("artist", e);
            return null;
          });
          c.executionCtx.waitUntil(full);
          return Promise.race([full, new Promise<null>((r) => setTimeout(() => r(null), 1300))]);
        })()
      : Promise.resolve(null);
  // 음악(곡·가수)도 따로 찾아 맨 위에 (0.8초까지만)
  const musicP: Promise<Song[]> =
    pageNo === 1 && (active === "all" || active === "music")
      ? (() => {
          // 늦어도 끝까지 받아 기억해 두면 다음 검색부터 바로 나옴
          const full = searchMusic(c.env, q.trim()).catch((e) => {
            console.error("music", e);
            return [] as Song[];
          });
          c.executionCtx.waitUntil(full);
          return Promise.race([full, new Promise<Song[]>((r) => setTimeout(() => r([]), 1000))]);
        })()
      : Promise.resolve([]);
  try {
    const bg = (p: Promise<unknown>) => c.executionCtx.waitUntil(p);
    // 음악 묶음은 어느 섹션에서 보든 같게: 늘 '전체' 첫 페이지 결과(기억해 둔 것)로 곡·영상을 고른다
    const [data, base] = await Promise.all([
      runSearchFor(c.env, q, active, pageNo, bg),
      active === "music" ? runSearch(c.env, q, 1, bg).catch(() => null) : Promise.resolve(null),
    ]);
    const total = Object.values(data.sections).reduce((n, l) => n + (l?.length ?? 0), 0);
    // 검색 기록은 첫 페이지만 (인기 검색어가 페이지 넘김으로 부풀지 않게)
    if (data.page === 1) c.executionCtx.waitUntil(
      logSearch(c.env, {
        query: data.query,
        section: active === "all" ? null : active,
        result_count: total,
        hidden_count: data.hidden,
        cached: data.cached,
      }),
    );
    // 사이트 이름을 한글로 (모르는 사이트는 뒤에서 배워 두고 다음 검색부터)
    const all = Object.values(data.sections).flatMap((l) => l ?? []);
    const [side, me, unknownHosts, , places, songs, artist] = await Promise.all([sideP, currentAccount(c), koreanizeNames(c.env, all), Promise.all([attachWikiCards(c.env, all, bg), attachBlogProfiles(c.env, all, bg)]), placesP, musicP, artistP]);
    // 곡: 원곡 먼저 고르고, 발매일·앨범(멜론·벅스 곡 페이지)과 들어 볼 유튜브 영상을 채움 (0.6초까지)
    // 음악 묶음은 '전체' 첫 페이지 결과로만 골라서 어느 탭에서 보든 똑같이
    const pool = base ? Object.values(base.sections).flatMap((l) => l ?? []) : all;
    const picked = artist ? [] : pickSongs(data.query, songs, songsFromWeb(pool), pool.map((r) => `${r.title} ${r.description}`).join(" "));
    if (picked.length) {
      await enrichSongs(c.env, picked, pool, bg);
      const t = picked[0];
      c.executionCtx.waitUntil(saveDiag(c.env, [{ source: "music_last", ok: !!(t.date && (t.preview || t.youtube)), detail: `${data.query} · ${active} · ${lastMeta || `${t.title}/${t.artist} 페이지 ${Object.keys(t.pages ?? {}).join(",") || "없음"} 날짜 ${t.date ?? "없음"}`} · 미리듣기 ${t.preview ? "애플" : t.youtube ? `유튜브(${ytVia})` : `없음(${ytVia})`}` }]).catch(() => {}));
    }
    if (unknownHosts.length) c.executionCtx.waitUntil(learnNames(c.env, unknownHosts));
    c.executionCtx.waitUntil(probeSources(c.env).catch(() => {}));
    c.header("Cache-Control", "private, max-age=60");
    return c.html(page(<ResultsPage data={data} active={active} side={side} places={places} artist={artist} songs={picked} mobile={/Mobi|Android|iPhone|iPad/i.test(c.req.header("user-agent") ?? "")} loggedIn={!!me} debug={c.req.query("debug") === "1"} />));
  } catch (e) {
    console.error(e);
    const empty = { query: q, sections: {}, hidden: 0, hiddenItems: [], rawCount: 0, cached: false, page: 1, more: false };
    return c.html(
      page(<ResultsPage data={empty} active={active} side={await sideP} error="검색 서버에 잠시 문제가 있어요. 조금 뒤 다시 시도해 주세요." />),
      502,
    );
  }
});

/** 앱·확장용 JSON API */
app.get("/api/search", async (c) => {
  const q = c.req.query("q")?.trim();
  if (!q) return c.json({ error: "q is required" }, 400);
  try {
    const s = c.req.query("s") as Section | undefined;
    const sec = s && (SECTIONS as readonly string[]).includes(s) ? s : "all";
    return c.json(await runSearchFor(c.env, q, sec, Number(c.req.query("p") ?? 1) || 1));
  } catch (e) {
    console.error(e);
    return c.json({ error: "upstream_error" }, 502);
  }
});

/* ---------- 사이트 아래 정보: 모두 플레인서치 안에서 ---------- */
const DOCS: Record<string, [LegalDoc, string]> = {
  "/terms": ["terms", "이용약관"],
  "/privacy": ["privacy", "개인정보처리방침"],
  "/account-guide": ["account", "통합 계정 안내"],
};
for (const [path, [doc, title]] of Object.entries(DOCS)) {
  app.get(path, async (c) => {
    const [html, me] = await Promise.all([hubDoc(c.env, doc), currentAccount(c)]);
    return c.html(page(<DocPage title={title} html={html} loggedIn={!!me} />), html ? 200 : 503, {
      "Cache-Control": me ? "private, no-store" : "public, max-age=300",
    });
  });
}
app.get("/faq", (c) => c.redirect("/account-guide", 301));
app.get("/support", (c) => c.redirect("/contact", 301));
app.get("/about", async (c) => c.html(page(<AboutPage loggedIn={!!(await currentAccount(c))} />)));
app.get("/contact", async (c) => c.html(page(<ContactPage loggedIn={!!(await currentAccount(c))} />)));

/** 점검용: iTunes 곡 검색이 되는지 (캐시 안 씀) */
app.get("/api/music-check", async (c) => {
  const q = c.req.query("q") ?? "아이유";
  const probe = async (url: string, pick: (j: any) => string[]) => {
    const t = Date.now();
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      const j = res.ok ? await res.json() : null;
      return { status: res.status, ms: Date.now() - t, sample: j ? pick(j).slice(0, 3) : [] };
    } catch (e) {
      return { error: String(e), ms: Date.now() - t };
    }
  };
  const [itunes, deezer] = await Promise.all([
    probe(`https://itunes.apple.com/search?${new URLSearchParams({ term: q, country: "KR", media: "music", entity: "song", limit: "3" })}`,
      (j) => (j.results ?? []).map((r: any) => `${r.trackName} / ${r.artistName} / ${r.collectionName} / ${r.releaseDate}`)),
    probe(`https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=3`,
      (j) => (j.data ?? []).map((r: any) => `${r.title} / ${r.artist?.name} / ${r.album?.title} / 미리듣기 ${r.preview ? "있음" : "없음"}`)),
  ]);
  return c.json({ q, itunes, deezer });
});

app.get("/healthz", (c) => c.text("ok"));

/** 화면이 뜬 뒤 아직 확인 못 한 개인경험 글을 마저 확인 — 광고면 숨기고, 블로그 이름·사진을 채움 */
app.post("/api/verify", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { urls?: unknown };
  const urls = (Array.isArray(body.urls) ? body.urls : []).filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u)).slice(0, 15);
  const out: Record<string, { ad: boolean; reason?: string; name?: string; author?: string; avatar?: string; images?: string[] }> = {};
  await Promise.all(
    urls.map(async (u) => {
      const v = await verdictFor(c.env, u).catch(() => null);
      if (v) out[u] = { ad: v.ad, reason: v.ad ? v.reason : undefined, name: v.blog?.name, author: v.blog?.author, avatar: v.blog?.avatar, images: v.images?.slice(0, 4) };
    }),
  );
  return c.json(out);
});

/** 브라우저 쪽 진단 (애플 검색이 되는지) — 결과만 한 줄 기록 */
app.post("/api/cdiag", async (c) => {
  const k = c.req.query("k") ?? "";
  if (!/^itunes_(fetch|jsonp|top|try)$/.test(k)) return c.body(null, 204);
  const v = (c.req.query("v") ?? "").slice(0, 200);
  const ua = (c.req.header("user-agent") ?? "").slice(0, 120);
  c.executionCtx.waitUntil(saveDiag(c.env, [{ source: `client_${k}`, ok: v === "ok", detail: `${v} · ${ua}` }]).catch(() => {}));
  return c.body(null, 204);
});

/** 네이버 블로그 주인 프로필 사진 (검색 화면의 아이콘) — 사진 주소로 보내 줌 */
/** 블로그 이름·주인 (네이버 n:아이디, 티스토리 t:아이디) — 화면이 뜬 뒤 채움 */
app.get("/bi/:key", async (c) => {
  const key = c.req.param("key");
  if (!/^[nt]:[\w-]{2,40}$/.test(key)) return c.json({});
  const p = await getBlogInfo(c.env, key);
  c.header("Cache-Control", p ? "public, max-age=3600" : "no-store");
  return c.json({ name: p?.name ?? null, author: p?.author ?? null });
});

app.get("/bp/:id", async (c) => {
  const id = c.req.param("id");
  const fallback = "https://icons.duckduckgo.com/ip3/blog.naver.com.ico";
  if (!/^[\w-]{2,40}$/.test(id)) return c.redirect(fallback, 302);
  const p = await getProfile(c.env, id);
  c.header("Cache-Control", p ? "public, max-age=86400" : "no-store");
  // ?j=1 이면 이름·주인 이름도 (검색 화면이 처음 보는 블로그의 이름을 채울 때)
  if (c.req.query("j")) return c.json({ name: p?.name ?? null, author: p?.author ?? null, avatar: p?.avatar ?? null });
  return c.redirect(p?.avatar ?? fallback, 302);
});

export default {
  fetch: app.fetch,
  /** 매일 새벽 3시(한국): 오래된 검색 로그 정리 + 탈퇴 30일 지난 회원 데이터 정리 */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(pruneLogs(env).then((n) => console.log("pruned search_logs", n)));
    ctx.waitUntil(purgeWithdrawn(env).then((n) => console.log("purged withdrawn members", n)));
  },
} satisfies ExportedHandler<Env>;
