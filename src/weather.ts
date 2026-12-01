/** 사이드 날씨: Cloudflare가 알려 주는 접속 위치 → Open-Meteo(키 없음) 현재 날씨 */

export interface Weather {
  place: string;
  temp: number;
  label: string;
  icon: string;
}

const CITY_KO: Record<string, string> = {
  Seoul: "서울", Busan: "부산", Incheon: "인천", Daegu: "대구", Daejeon: "대전",
  Gwangju: "광주", Ulsan: "울산", Sejong: "세종", Suwon: "수원", Seongnam: "성남",
  Goyang: "고양", Yongin: "용인", Bucheon: "부천", Ansan: "안산", Anyang: "안양",
  Hwaseong: "화성", Cheongju: "청주", Jeonju: "전주", Changwon: "창원", Pohang: "포항",
  "Jeju City": "제주", Jeju: "제주", Chuncheon: "춘천", Wonju: "원주",
};

function describe(code: number): { label: string; icon: string } {
  if (code === 0) return { label: "맑음", icon: "☀️" };
  if (code <= 2) return { label: "구름 조금", icon: "🌤️" };
  if (code === 3) return { label: "흐림", icon: "☁️" };
  if (code === 45 || code === 48) return { label: "안개", icon: "🌫️" };
  if (code >= 51 && code <= 57) return { label: "이슬비", icon: "🌦️" };
  if (code >= 61 && code <= 67) return { label: "비", icon: "🌧️" };
  if (code >= 71 && code <= 77) return { label: "눈", icon: "🌨️" };
  if (code >= 80 && code <= 82) return { label: "소나기", icon: "🌦️" };
  if (code === 85 || code === 86) return { label: "눈", icon: "🌨️" };
  if (code >= 95) return { label: "뇌우", icon: "⛈️" };
  return { label: "흐림", icon: "☁️" };
}

type Cf = { latitude?: string; longitude?: string; city?: string } | undefined;

/** 실패하면 null (사이드에서 날씨 칸만 빠짐) */
export async function getWeather(cf: Cf, cache?: KVNamespace): Promise<Weather | null> {
  let lat = Number(cf?.latitude);
  let lon = Number(cf?.longitude);
  let place = cf?.city ? CITY_KO[cf.city] ?? cf.city : "서울";
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
    lat = 37.5665;
    lon = 126.978;
    place = "서울";
  }
  lat = Math.round(lat * 10) / 10;
  lon = Math.round(lon * 10) / 10;
  const key = `wx:v1:${lat}:${lon}`;
  try {
    const hit = cache ? await cache.get<{ temp: number; code: number }>(key, "json") : null;
    let cur = hit;
    if (!cur) {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&timezone=auto`;
      const res = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (!res.ok) return null;
      const j = (await res.json()) as { current?: { temperature_2m?: number; weather_code?: number } };
      if (j.current?.temperature_2m == null || j.current.weather_code == null) return null;
      cur = { temp: j.current.temperature_2m, code: j.current.weather_code };
      if (cache) await cache.put(key, JSON.stringify(cur), { expirationTtl: 1800 });
    }
    return { place, temp: Math.round(cur.temp), ...describe(cur.code) };
  } catch {
    return null;
  }
}
