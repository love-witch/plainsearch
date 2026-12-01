import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { runSearch } from "./search";
import { logSearch, popularQueries, pruneLogs } from "./db";
import { getWeather } from "./weather";
import { HomePage, ResultsPage } from "./ui/pages";
import { SECTIONS, type Env, type Section } from "./types";

const app = new Hono<{ Bindings: Env }>();

app.use("*", secureHeaders({ referrerPolicy: "no-referrer" }));

// Hono JSX는 doctype을 넣지 않으므로 직접 붙인다 (없으면 quirks 모드로 레이아웃이 깨짐)
const page = (el: unknown) => "<!DOCTYPE html>" + String(el);

app.get("/", (c) => c.html(page(<HomePage />)));

app.get("/search", async (c) => {
  const q = c.req.query("q")?.trim();
  if (!q) return c.redirect("/");
  const s = c.req.query("s") as Section | undefined;
  const active = s && (SECTIONS as readonly string[]).includes(s) ? s : "all";
  // 사이드(인기 검색어·날씨)는 검색과 동시에 가져오고, 실패해도 검색 화면은 그대로
  const sideP = Promise.all([
    popularQueries(c.env),
    getWeather(c.req.raw.cf as { latitude?: string; longitude?: string; city?: string } | undefined, c.env.CACHE),
  ]).then(([popular, weather]) => ({ popular, weather }));
  try {
    const data = await runSearch(c.env, q);
    const total = Object.values(data.sections).reduce((n, l) => n + (l?.length ?? 0), 0);
    c.executionCtx.waitUntil(
      logSearch(c.env, {
        query: data.query,
        section: active === "all" ? null : active,
        result_count: total,
        hidden_count: data.hidden,
        cached: data.cached,
      }),
    );
    const side = await sideP;
    c.header("Cache-Control", "private, max-age=60");
    return c.html(page(<ResultsPage data={data} active={active} side={side} debug={c.req.query("debug") === "1"} />));
  } catch (e) {
    console.error(e);
    const empty = { query: q, sections: {}, hidden: 0, hiddenItems: [], rawCount: 0, cached: false };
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
    return c.json(await runSearch(c.env, q));
  } catch (e) {
    console.error(e);
    return c.json({ error: "upstream_error" }, 502);
  }
});

app.get("/healthz", (c) => c.text("ok"));

export default {
  fetch: app.fetch,
  /** 매일 새벽 3시(한국): 오래된 검색 로그 정리 */
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(pruneLogs(env).then((n) => console.log("pruned search_logs", n)));
  },
} satisfies ExportedHandler<Env>;
