import { saveDiag } from "./db";
/**
 * 장소(가게·관광지) 검색 — 카카오 로컬 API (키워드로 장소 검색)
 * 웹 검색(Brave)으로는 '서브웨이 에듀타운점' 같은 실제 지점이 잘 안 나와서, 장소는 지도 데이터에서 직접 찾는다.
 * 키(KAKAO_REST_KEY)가 없으면 꺼짐. 결과는 하루 동안 KV 에 기억.
 */
import type { Env } from "./types";

export interface Place {
  name: string;
  category: string;
  address: string;
  phone?: string;
  url: string;
  lat: number;
  lng: number;
  /** 접속 위치에서 거리 (m) */
  distance?: number;
}

interface KakaoDoc {
  place_name: string;
  category_name: string;
  address_name: string;
  road_address_name: string;
  phone: string;
  place_url: string;
  x: string;
  y: string;
  distance?: string;
}

type Cf = { latitude?: string; longitude?: string } | undefined;

/**
 * 검색어와 이름이 충분히 겹치는 장소만 — 상관없는 장소가 끼지 않게.
 * 두 글자씩 잘라 3분의 1 이상 겹치면 같은 곳으로 봄 ('서브웨이' ↔ '써브웨이' 처럼 표기가 달라도)
 */
export function relevant(name: string, query: string): boolean {
  const n = name.replace(/\s+/g, "").toLowerCase();
  const q = query.replace(/\s+/g, "").toLowerCase();
  if (q.length < 2) return n.includes(q);
  const grams = new Set<string>();
  for (let i = 0; i + 2 <= q.length; i++) grams.add(q.slice(i, i + 2));
  let hit = 0;
  for (const g of grams) if (n.includes(g)) hit++;
  return hit / grams.size >= 1 / 3;
}

/** '음식점 > 패스트푸드 > 써브웨이' → '패스트푸드' */
export function shortCategory(c: string): string {
  const parts = c.split(">").map((s) => s.trim()).filter(Boolean);
  return parts[1] ?? parts[0] ?? "";
}

export async function searchPlaces(env: Env, query: string, cf: Cf): Promise<Place[]> {
  if (!env.KAKAO_REST_KEY) {
    saveDiag(env, [{ source: "kakao_last", ok: false, detail: `${query} · 카카오 키 없음` }]).catch(() => {});
    return [];
  }
  const lat = Number(cf?.latitude), lng = Number(cf?.longitude);
  const near = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);
  const key = `place:v1:${query.toLowerCase()}:${near ? `${lat.toFixed(1)},${lng.toFixed(1)}` : "-"}`;
  try {
    const hit = env.CACHE ? await env.CACHE.get<Place[]>(key, "json") : null;
    if (hit) return hit;
  } catch {}
  const params = new URLSearchParams({ query, size: "15" });
  if (near) {
    params.set("x", String(lng));
    params.set("y", String(lat));
  }
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?${params}`, {
    headers: { Authorization: `KakaoAK ${env.KAKAO_REST_KEY}` },
    signal: AbortSignal.timeout(1500),
  });
  if (!res.ok) {
    saveDiag(env, [{ source: "kakao_last", ok: false, detail: `${query} · HTTP ${res.status} · ${(await res.text()).slice(0, 200)}` }]).catch(() => {});
    throw new Error(`Kakao local ${res.status}`);
  }
  const docs = ((await res.json()) as { documents?: KakaoDoc[] }).documents ?? [];
  saveDiag(env, [{ source: "kakao_last", ok: docs.length > 0, detail: `${query} · 받은 곳 ${docs.length}개 · 검색어와 맞는 곳 ${docs.filter((d) => relevant(d.place_name, query)).length}개 · 예: ${docs.slice(0, 3).map((d) => d.place_name).join(", ")}` }]).catch(() => {});
  const places = docs
    .filter((d) => relevant(d.place_name, query))
    .slice(0, 5)
    .map((d) => ({
      name: d.place_name,
      category: shortCategory(d.category_name),
      address: d.road_address_name || d.address_name,
      phone: d.phone || undefined,
      url: d.place_url,
      lat: Number(d.y),
      lng: Number(d.x),
      distance: d.distance ? Number(d.distance) : undefined,
    }));
  if (env.CACHE) {
    try {
      await env.CACHE.put(key, JSON.stringify(places), { expirationTtl: 86400 });
    } catch {}
  }
  return places;
}

export function formatDistance(m?: number): string | undefined {
  if (m === undefined || !Number.isFinite(m)) return undefined;
  return m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)}km`;
}
