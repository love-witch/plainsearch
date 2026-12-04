export interface Env {
  CACHE?: KVNamespace;
  /** Hyperdrive → Supabase Postgres (plainsearch 스키마만 사용) */
  DB?: Hyperdrive;
  /** 서비스 연결 → 플레인홉(minihp) Worker: 통합 문서 조각을 불러옴 */
  HUB?: Fetcher;
  BRAVE_API_KEY?: string;
  /** 카카오 로컬 API 키 (장소 검색, 비밀값) */
  KAKAO_REST_KEY?: string;
  MOCK_SEARCH?: string;
  CACHE_TTL_SECONDS?: string;
  /** 통합 로그인 확인표 서명 키 (플레인홉·프레이홉과 같은 값, 비밀값) */
  MEDIA_SIGNING_KEY?: string;
  /** 국립국어원 표준국어대사전 API 키 (비밀값) */
  STDICT_KEY?: string;
  /** 국립국어원 한국어기초사전 API 키 — 한영 번역 (비밀값) */
  KRDICT_KEY?: string;
  /** 통합 로그인 창 주소 (기본 https://plainhop.com) */
  SSO_HOST?: string;
}

/** 결과 섹션 (화면 순서대로) */
export const SECTIONS = ["website", "experience", "news", "music", "content", "place"] as const;
export type Section = (typeof SECTIONS)[number];

/** 웹 결과와 따로 받는 탭 (이미지·어학사전) */
export const EXTRA_TABS = ["image", "dict"] as const;
export type ExtraTab = (typeof EXTRA_TABS)[number];
export type Tab = Section | ExtraTab;
export const TAB_LABELS: Record<ExtraTab, string> = { image: "이미지", dict: "어학사전" };

export const SECTION_LABELS: Record<Section, string> = {
  website: "웹사이트",
  experience: "개인경험",
  news: "뉴스",
  music: "음악",
  content: "콘텐츠",
  place: "장소",
};

/** Brave 등 원본에서 받아 온 결과를 공통 형태로 바꾼 것 */
export interface RawResult {
  title: string;
  url: string;
  description: string;
  extraSnippets?: string[];
  siteName?: string;
  age?: string;
  thumbnail?: string;
  source: "web" | "news";
  /** 블로그 본문에서 뽑은 사진 (최대 4장) */
  images?: string[];
  /** 블로그 이름·작성자·프로필 사진 (본문 확인 때 뽑음) */
  blog?: import("./bodycheck").BlogMeta;
  /** 광고 확인이 아직 안 끝난 개인경험 글 (화면이 뜬 뒤 마저 확인) */
  unchecked?: boolean;
  /** 나무위키·위키백과: 핵심 정보·목차·대표 그림 */
  wiki?: import("./wiki").WikiCard;
}

export interface SearchResult extends RawResult {
  hostname: string;
  section: Section;
  /** 0~1, 높을수록 광고·협찬·AI 자동생성 의심 */
  adScore: number;
}

export interface HiddenItem {
  title: string;
  url: string;
  reason: string;
}

export interface SearchResponse {
  query: string;
  sections: Partial<Record<Section, SearchResult[]>>;
  hidden: number;
  hiddenItems: HiddenItem[];
  rawCount: number;
  cached: boolean;
  /** 지금 페이지 (1부터) */
  page: number;
  /** 다음 페이지가 있는지 */
  more: boolean;
}
