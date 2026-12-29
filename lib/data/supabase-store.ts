import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DataStore } from "./store";
import type {
  AiAnswerRow,
  BrandRow,
  ClientRow,
  CreatorRow,
  Dataset,
  FieldMetric,
  GadFormat,
  GadPlatform,
  GoogleAdCreativeRow,
  GoogleAdRow,
  IgPostRow,
  ShelfRow,
  RedditRow,
  IgProfileSnapshotRow,
  MetaAdRow,
  PageSpeedRow,
  ProspectPost,
  ProspectRow,
  ProspectSurfacedPost,
  RunRow,
  SerpQueryRow,
  SerpResultRow,
  SiteAuditRow,
  SitePage,
  SiteShotRow,
  SourceKey,
  IgStoryRow,
  IgStorySticker,
  IgWeekPostRow,
  KeywordGroup,
  KeywordVolumeRow,
  TaggedPostRow,
  TrendPoint,
  TrendQueryRow,
  TrendRegionRow,
  TrendSeriesRow,
  WebSnapshotRow,
} from "@/lib/model/rows";
import type { ClientNotes } from "@/lib/model/notes";

/**
 * Supabase implementation of DataStore (server only: pass the service-role
 * client from lib/server/supabase.ts). Schema: supabase/migrations/001_schema.sql.
 */

/** PostgREST returns at most this many rows per request. */
const PAGE = 1000;
/** Keep `in (...)` filters short enough for the URL. */
const IN_CHUNK = 150;
/** Rows per upsert request. */
const WRITE_CHUNK = 500;
/** Runs included in a Dataset (newest first). */
const DATASET_RUNS = 200;

export const TABLES = [
  "clients",
  "brands",
  "runs",
  "ig_profile_snapshots",
  "ig_posts",
  "meta_ads",
  "google_ads",
  "ai_answers",
  "tagged_posts",
  "creators",
  "web_snapshots",
  "client_notes",
  "serp_queries",
  "serp_results",
  "trend_series",
  "trend_regions",
  "trend_queries",
  "prospects",
  "google_ad_creatives",
  "page_speed",
  "site_shots",
  "site_audits",
  "keyword_volumes",
  "ig_week_posts",
  "ig_stories",
  "shelf_results",
  "reddit_items",
] as const;
export type TableName = (typeof TABLES)[number];

export function emptyNotes(): ClientNotes {
  return {
    headline: { badge: "", title: "", accent: "", body: "" },
    winning: [],
    losing: [],
    positioning: {},
    profiles: {},
    webInsights: [],
    plan: [],
    roadmap: [],
    aiFixes: {},
    sources: "",
  };
}

export type ClientInput = Partial<Omit<ClientRow, "created_at">> & Pick<ClientRow, "slug" | "name">;
export type BrandInput = Partial<Omit<BrandRow, "client_id">> & Pick<BrandRow, "name" | "short">;
export interface RunFinish {
  status: "succeeded" | "failed";
  items?: number;
  cost_usd?: number | null;
  error?: string | null;
  apify_run_id?: string | null;
}

export interface SupabaseStore extends DataStore {
  listClients(): Promise<Pick<ClientRow, "id" | "slug" | "name" | "active">[]>;
  getDataset(slug: string): Promise<Dataset | null>;
  upsertRows(table: string, rows: object[], onConflict: string): Promise<void>;
  startRun(clientId: string, source: SourceKey, apifyRunId?: string | null): Promise<RunRow>;
  finishRun(runId: string, result: RunFinish): Promise<void>;
  getNotes(clientId: string): Promise<ClientNotes>;
  saveNotes(clientId: string, notes: ClientNotes, by: string | null): Promise<void>;
  upsertClient(client: ClientInput): Promise<ClientRow>;
  upsertBrands(clientId: string, brands: BrandInput[]): Promise<BrandRow[]>;
  listRuns(clientId: string, limit?: number): Promise<RunRow[]>;
  getClientBySlug(slug: string): Promise<ClientRow | null>;
  /** The client's brands, client first then by sort. */
  listBrands(clientId: string): Promise<BrandRow[]>;
  /** Removes competitors dropped in the admin form (their rows cascade). */
  deleteBrands(clientId: string, ids: string[]): Promise<void>;
}

// ---------------------------------------------------------------------------
// value coercion (PostgREST: numeric/bigint may arrive as strings, timestamptz
// as "2026-12-21 10:00:00+00", jsonb as objects or, if written as text, strings)
// ---------------------------------------------------------------------------

type Raw = Record<string, unknown>;

const str = (v: unknown, d = ""): string => (v == null ? d : String(v));
const strOrNull = (v: unknown): string | null => (v == null ? null : String(v));
const num = (v: unknown, d = 0): number => {
  if (v == null || v === "") return d;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : d;
};
const numOrNull = (v: unknown): number | null => (v == null || v === "" ? null : num(v));
const bool = (v: unknown): boolean => v === true || v === "true" || v === "t";
const strArr = (v: unknown): string[] => {
  const j = json(v, [] as unknown[]);
  return Array.isArray(j) ? j.filter((x) => x != null).map(String) : [];
};
function json<T>(v: unknown, d: T): T {
  if (v == null) return d;
  if (typeof v === "string") {
    try {
      return JSON.parse(v) as T;
    } catch {
      return d;
    }
  }
  return v as T;
}
/** Timestamp -> ISO-8601 UTC ("2026-12-21T10:00:00.000Z"). */
export function iso(v: unknown): string {
  if (v == null || v === "") return "";
  const s = String(v);
  const t = (/^\d{4}-\d{2}-\d{2} /.test(s) ? s.replace(" ", "T") : s).replace(/(T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?[+-]\d{2})$/, "$1:00");
  const d = new Date(t);
  return Number.isNaN(d.getTime()) ? s : d.toISOString();
}
const isoOrNull = (v: unknown): string | null => (v == null || v === "" ? null : iso(v));
/** Date column -> YYYY-MM-DD. */
const day = (v: unknown): string => (v == null ? "" : String(v).slice(0, 10));
const dayOrNull = (v: unknown): string | null => (v == null || v === "" ? null : day(v));

// ---------------------------------------------------------------------------
// row mappers (drop extra columns such as updated_at, coerce types)
// ---------------------------------------------------------------------------

export function mapClient(r: Raw): ClientRow {
  const colors = json<{ primary?: string; accent?: string; tint?: string; border?: string }>(r.brand_colors, {});
  return {
    id: str(r.id),
    slug: str(r.slug),
    name: str(r.name),
    share_token: str(r.share_token),
    brand_colors: {
      primary: str(colors.primary),
      accent: str(colors.accent),
      ...(colors.tint ? { tint: str(colors.tint) } : {}),
      ...(colors.border ? { border: str(colors.border) } : {}),
    },
    ai_questions: strArr(r.ai_questions),
    ai_engines: strArr(r.ai_engines),
    country: str(r.country),
    category: strOrNull(r.category),
    seo_keywords: strArr(r.seo_keywords),
    discovery_hashtags: strArr(r.discovery_hashtags),
    active: bool(r.active),
    created_at: iso(r.created_at),
  };
}

export function mapBrand(r: Raw): BrandRow {
  return {
    id: str(r.id),
    client_id: str(r.client_id),
    name: str(r.name),
    short: str(r.short),
    is_client: bool(r.is_client),
    sort: num(r.sort),
    ig_handle: strOrNull(r.ig_handle),
    website: strOrNull(r.website),
    domain: strOrNull(r.domain),
    meta_page_name: strOrNull(r.meta_page_name),
    meta_page_id: strOrNull(r.meta_page_id),
    aliases: strArr(r.aliases),
    logo_path: strOrNull(r.logo_path),
  };
}

export function mapRun(r: Raw): RunRow {
  return {
    id: str(r.id),
    client_id: str(r.client_id),
    source: str(r.source) as SourceKey,
    status: str(r.status, "queued") as RunRow["status"],
    apify_run_id: strOrNull(r.apify_run_id),
    items: num(r.items),
    cost_usd: numOrNull(r.cost_usd),
    error: strOrNull(r.error),
    started_at: iso(r.started_at),
    finished_at: isoOrNull(r.finished_at),
  };
}

export function mapIgProfile(r: Raw): IgProfileSnapshotRow {
  return {
    brand_id: str(r.brand_id),
    captured_at: iso(r.captured_at),
    followers: num(r.followers),
    posts_count: num(r.posts_count),
    sample_n: num(r.sample_n),
    median_eng: num(r.median_eng),
    er: num(r.er),
    video_share: num(r.video_share),
    posts_per_week: num(r.posts_per_week),
    first_post_date: day(r.first_post_date),
    last_post_date: day(r.last_post_date),
  };
}

export function mapIgPost(r: Raw): IgPostRow {
  return {
    shortcode: str(r.shortcode),
    brand_id: str(r.brand_id),
    type: str(r.type, "Image") as IgPostRow["type"],
    caption: str(r.caption),
    posted_at: iso(r.posted_at),
    likes: num(r.likes),
    comments: num(r.comments),
    plays: numOrNull(r.plays),
    duration_s: numOrNull(r.duration_s),
    url: str(r.url),
    image_path: str(r.image_path),
    owner_username: str(r.owner_username),
    hashtags: strArr(r.hashtags),
    mentions: strArr(r.mentions),
    music: strOrNull(r.music),
    child_count: num(r.child_count),
    latest_comments: json<{ text?: unknown; owner?: unknown }[]>(r.latest_comments, []).map((c) => ({
      text: str(c?.text),
      owner: strOrNull(c?.owner),
    })),
    pinned: bool(r.pinned),
    followers_at_capture: num(r.followers_at_capture),
    captured_at: iso(r.captured_at),
  };
}

export function mapMetaAd(r: Raw): MetaAdRow {
  return {
    ad_archive_id: str(r.ad_archive_id),
    brand_id: str(r.brand_id),
    page_name: str(r.page_name),
    title: str(r.title),
    body: str(r.body),
    display_format: str(r.display_format),
    cta_text: strOrNull(r.cta_text),
    link_url: strOrNull(r.link_url),
    start_date: dayOrNull(r.start_date),
    end_date: dayOrNull(r.end_date),
    is_active: bool(r.is_active),
    platforms: strArr(r.platforms),
    image_path: strOrNull(r.image_path),
    library_url: str(r.library_url),
    page_total_active: numOrNull(r.page_total_active),
    page_total_capped: bool(r.page_total_capped),
    captured_at: iso(r.captured_at),
  };
}

export function mapGoogleAd(r: Raw): GoogleAdRow {
  return {
    creative_id: str(r.creative_id),
    brand_id: str(r.brand_id),
    advertiser_id: str(r.advertiser_id),
    advertiser_name: str(r.advertiser_name),
    format: str(r.format),
    first_shown: iso(r.first_shown),
    last_shown: iso(r.last_shown),
    served_days: num(r.served_days),
    library_url: str(r.library_url),
    image_path: strOrNull(r.image_path),
    headlines: strArr(r.headlines),
    captured_at: iso(r.captured_at),
  };
}

export function mapAiAnswer(r: Raw): AiAnswerRow {
  return {
    id: str(r.id),
    client_id: str(r.client_id),
    question: str(r.question),
    engine: str(r.engine),
    engine_label: str(r.engine_label),
    answer_md: str(r.answer_md),
    client_mentioned: bool(r.client_mentioned),
    client_position: numOrNull(r.client_position),
    client_cited: bool(r.client_cited),
    brands_named: strArr(r.brands_named),
    others_named: strArr(r.others_named),
    cited_domains: strArr(r.cited_domains),
    captured_at: iso(r.captured_at),
  };
}

export function mapTaggedPost(r: Raw): TaggedPostRow {
  return {
    id: str(r.id),
    brand_id: str(r.brand_id),
    short_code: str(r.short_code),
    owner_username: str(r.owner_username),
    product_type: str(r.product_type),
    posted_at: iso(r.posted_at),
    plays: num(r.plays),
    likes: num(r.likes),
    paid_partnership: bool(r.paid_partnership),
    caption: str(r.caption),
    url: str(r.url),
    captured_at: iso(r.captured_at),
    image_path: strOrNull(r.image_path),
  };
}

export function mapCreator(r: Raw): CreatorRow {
  return {
    username: str(r.username),
    full_name: str(r.full_name),
    followers: num(r.followers),
    biography: str(r.biography),
    business_category: strOrNull(r.business_category),
    verified: bool(r.verified),
    updated_at: iso(r.updated_at),
    pic_path: strOrNull(r.pic_path),
  };
}

export function mapWeb(r: Raw): WebSnapshotRow {
  return {
    brand_id: str(r.brand_id),
    captured_at: iso(r.captured_at),
    url: str(r.url),
    html_kb: num(r.html_kb),
    script_tags: num(r.script_tags),
    image_tags: num(r.image_tags),
    response_ms: num(r.response_ms),
    martech: json<{ name?: unknown; role?: unknown }[]>(r.martech, []).map((m) => ({
      name: str(m?.name),
      role: str(m?.role),
    })),
    products_count: numOrNull(r.products_count),
    products_by_year: json<Record<string, number> | null>(r.products_by_year, null),
  };
}

const numArr = (v: unknown): number[] => {
  const j = json(v, [] as unknown[]);
  return Array.isArray(j) ? j.map((x) => num(x)) : [];
};

export function mapSerpQuery(r: Raw): SerpQueryRow {
  return {
    client_id: str(r.client_id),
    keyword: str(r.keyword),
    country: str(r.country),
    people_also_ask: strArr(r.people_also_ask),
    related_searches: strArr(r.related_searches),
    total_results: numOrNull(r.total_results),
    ai_overview: strOrNull(r.ai_overview),
    fetched_at: iso(r.fetched_at),
  };
}

export function mapSerpResult(r: Raw): SerpResultRow {
  return {
    client_id: str(r.client_id),
    keyword: str(r.keyword),
    position: num(r.position),
    url: str(r.url),
    domain: str(r.domain),
    title: str(r.title),
    snippet: str(r.snippet),
    fetched_at: iso(r.fetched_at),
  };
}

export function mapTrendSeries(r: Raw): TrendSeriesRow {
  return {
    client_id: str(r.client_id),
    term: str(r.term),
    terms: strArr(r.terms),
    is_comparison: bool(r.is_comparison),
    brand_ids: json<unknown[]>(r.brand_ids, []).map((x) => (x == null || x === "" ? null : String(x))),
    geo: str(r.geo),
    time_range: str(r.time_range),
    points: json<Raw[]>(r.points, []).map(
      (p): TrendPoint => ({
        date: day(p?.date),
        label: str(p?.label),
        values: numArr(p?.values),
        ...(p?.partial === true ? { partial: true } : {}),
      }),
    ),
    averages: numArr(r.averages),
    fetched_at: iso(r.fetched_at),
  };
}

export function mapTrendRegion(r: Raw): TrendRegionRow {
  return {
    client_id: str(r.client_id),
    term: str(r.term),
    region: str(r.region),
    geo_code: str(r.geo_code),
    values: numArr(r.values),
    fetched_at: iso(r.fetched_at),
  };
}

export function mapTrendQuery(r: Raw): TrendQueryRow {
  return {
    client_id: str(r.client_id),
    term: str(r.term),
    kind: str(r.kind) === "rising" ? "rising" : "top",
    rank: num(r.rank),
    query: str(r.query),
    value: num(r.value),
    formatted: str(r.formatted),
    fetched_at: iso(r.fetched_at),
  };
}

function mapProspectPost(p: Raw): ProspectPost {
  const type = str(p.type);
  return {
    url: str(p.url),
    shortcode: str(p.shortcode),
    thumb_path: strOrNull(p.thumb_path),
    type: type === "Video" || type === "Sidecar" ? type : "Image",
    likes: num(p.likes),
    comments: num(p.comments),
    plays: numOrNull(p.plays),
    caption: str(p.caption),
    timestamp: iso(p.timestamp),
    mentions: strArr(p.mentions),
    hashtags: strArr(p.hashtags),
    paid_partnership: bool(p.paid_partnership),
  };
}

function mapSurfaced(v: unknown): ProspectSurfacedPost | null {
  const p = json<Raw | null>(v, null);
  if (!p || typeof p !== "object") return null;
  return {
    url: str(p.url),
    shortcode: str(p.shortcode),
    hashtag: str(p.hashtag),
    thumb_path: strOrNull(p.thumb_path),
    plays: numOrNull(p.plays),
    likes: num(p.likes),
    comments: num(p.comments),
    caption: str(p.caption),
    timestamp: iso(p.timestamp),
  };
}

export function mapProspect(r: Raw): ProspectRow {
  return {
    client_id: str(r.client_id),
    username: str(r.username),
    full_name: str(r.full_name),
    bio: str(r.bio),
    followers: num(r.followers),
    following: num(r.following),
    posts_count: num(r.posts_count),
    verified: bool(r.verified),
    is_business: bool(r.is_business),
    category: strOrNull(r.category),
    external_url: strOrNull(r.external_url),
    profile_url: str(r.profile_url),
    pic_path: strOrNull(r.pic_path),
    discovered_via: strArr(r.discovered_via),
    surfaced_post: mapSurfaced(r.surfaced_post),
    recent_posts: json<Raw[]>(r.recent_posts, []).filter((p) => p && typeof p === "object").map(mapProspectPost),
    fetched_at: iso(r.fetched_at),
  };
}

/** Keep only rows of the newest `fetched_at` per key (SEO tables keep history; the dashboard shows the latest capture). */
// ---------------------------------------------------------------------------
// 003_gads_site: Google Ads by platform, PageSpeed, screenshots, technical SEO
// ---------------------------------------------------------------------------

const boolOrNull = (v: unknown): boolean | null => (v == null ? null : bool(v));
const GAD_PLATFORMS: GadPlatform[] = ["SEARCH", "YOUTUBE", "SHOPPING"];

export function mapGoogleAdCreative(r: Raw): GoogleAdCreativeRow {
  const fmt = str(r.format).toUpperCase();
  const plats = new Set(strArr(r.platforms).map((p) => p.toUpperCase()));
  return {
    creative_id: str(r.creative_id),
    brand_id: str(r.brand_id),
    advertiser_id: str(r.advertiser_id),
    advertiser_name: str(r.advertiser_name),
    format: (fmt === "IMAGE" || fmt === "VIDEO" ? fmt : "TEXT") as GadFormat,
    platforms: GAD_PLATFORMS.filter((p) => plats.has(p)),
    first_shown: iso(r.first_shown),
    last_shown: iso(r.last_shown),
    served_days: num(r.served_days),
    headline: str(r.headline),
    description: str(r.description),
    headlines: strArr(r.headlines),
    descriptions: strArr(r.descriptions),
    variations: num(r.variations),
    click_url: strOrNull(r.click_url),
    cta: strOrNull(r.cta),
    video_url: strOrNull(r.video_url),
    image_path: strOrNull(r.image_path),
    library_url: str(r.library_url),
    captured_at: iso(r.captured_at),
  };
}

function mapField(v: unknown): FieldMetric | null {
  const f = v as Raw | null;
  if (!f || typeof f !== "object" || f.p == null) return null;
  return { p: num(f.p), category: str(f.category) };
}

export function mapPageSpeed(r: Raw): PageSpeedRow {
  const page = str(r.page);
  const lab = json<Raw | null>(r.lab, null);
  const field = json<Raw | null>(r.field, null);
  return {
    brand_id: str(r.brand_id),
    page: page === "plp" || page === "pdp" ? page : "home",
    url: str(r.url),
    final_url: strOrNull(r.final_url),
    primary_domain: r.primary_domain == null ? true : bool(r.primary_domain),
    strategy: str(r.strategy) === "desktop" ? "desktop" : "mobile",
    ok: bool(r.ok),
    error: strOrNull(r.error),
    perf: numOrNull(r.perf),
    a11y: numOrNull(r.a11y),
    bp: numOrNull(r.bp),
    seo: numOrNull(r.seo),
    lab:
      lab && typeof lab === "object"
        ? {
            fcp_ms: numOrNull(lab.fcp_ms),
            lcp_ms: numOrNull(lab.lcp_ms),
            cls: numOrNull(lab.cls),
            tbt_ms: numOrNull(lab.tbt_ms),
            si_ms: numOrNull(lab.si_ms),
            tti_ms: numOrNull(lab.tti_ms),
          }
        : null,
    field:
      field && typeof field === "object"
        ? {
            lcp_ms: mapField(field.lcp_ms),
            inp_ms: mapField(field.inp_ms),
            cls: mapField(field.cls),
            fcp_ms: mapField(field.fcp_ms),
            ttfb_ms: mapField(field.ttfb_ms),
            overall: strOrNull(field.overall),
            origin_fallback: bool(field.origin_fallback),
          }
        : null,
    opportunities: json<Raw[]>(r.opportunities, []).map((o) => ({
      id: str(o?.id),
      title: str(o?.title),
      savings_ms: numOrNull(o?.savings_ms),
      savings_bytes: numOrNull(o?.savings_bytes),
      display: strOrNull(o?.display),
    })),
    failed_audits: json<Raw[]>(r.failed_audits, []).map((a) => ({ id: str(a?.id), title: str(a?.title), category: str(a?.category) })),
    lighthouse_version: strOrNull(r.lighthouse_version),
    captured_at: iso(r.captured_at),
  };
}

const SITE_PAGES: SitePage[] = ["home", "plp", "search", "pdp"];

export function mapSiteShot(r: Raw): SiteShotRow {
  const page = str(r.page) as SitePage;
  return {
    brand_id: str(r.brand_id),
    page: SITE_PAGES.includes(page) ? page : "home",
    device: str(r.device) === "mob" ? "mob" : "desk",
    url: str(r.url),
    fold_path: strOrNull(r.fold_path),
    full_path: strOrNull(r.full_path),
    blocked: bool(r.blocked),
    captured_at: iso(r.captured_at),
  };
}

export function mapSiteAudit(r: Raw): SiteAuditRow {
  const page = str(r.page);
  return {
    brand_id: str(r.brand_id),
    page: page === "plp" || page === "pdp" ? page : "home",
    url: str(r.url),
    http_status: numOrNull(r.http_status),
    blocked: bool(r.blocked),
    title: strOrNull(r.title),
    title_len: numOrNull(r.title_len),
    meta_desc: strOrNull(r.meta_desc),
    meta_desc_len: numOrNull(r.meta_desc_len),
    h1_count: numOrNull(r.h1_count),
    canonical: strOrNull(r.canonical),
    og_count: numOrNull(r.og_count),
    og_image: boolOrNull(r.og_image),
    twitter_card: boolOrNull(r.twitter_card),
    jsonld_types: strArr(r.jsonld_types),
    img_count: numOrNull(r.img_count),
    img_alt_pct: numOrNull(r.img_alt_pct),
    lazy_img_pct: numOrNull(r.lazy_img_pct),
    hreflang: numOrNull(r.hreflang),
    viewport_ok: boolOrNull(r.viewport_ok),
    noindex: boolOrNull(r.noindex),
    robots_has_sitemap: boolOrNull(r.robots_has_sitemap),
    sitemap_ok: boolOrNull(r.sitemap_ok),
    script_count: numOrNull(r.script_count),
    html_kb: numOrNull(r.html_kb),
    captured_at: iso(r.captured_at),
  };
}

const KW_GROUPS: KeywordGroup[] = ["seed", "brand", "category", "trend"];
const pick = <T extends string>(v: unknown, allowed: readonly T[]): T | null => (allowed.includes(String(v) as T) ? (String(v) as T) : null);

export function mapKeywordVolume(r: Raw): KeywordVolumeRow {
  const monthly = json<unknown[]>(r.monthly, []);
  return {
    client_id: str(r.client_id),
    keyword: str(r.keyword),
    country: str(r.country),
    language: str(r.language, "en"),
    volume: numOrNull(r.volume),
    monthly: (Array.isArray(monthly) ? monthly : [])
      .filter((m): m is Raw => Boolean(m) && typeof m === "object")
      .map((m) => ({ month: str(m.month), volume: num(m.volume) })),
    cpc_usd: numOrNull(r.cpc_usd),
    bid_low_usd: numOrNull(r.bid_low_usd),
    bid_high_usd: numOrNull(r.bid_high_usd),
    competition: pick(r.competition, ["LOW", "MEDIUM", "HIGH"] as const),
    competition_index: numOrNull(r.competition_index),
    difficulty: numOrNull(r.difficulty),
    intent: pick(r.intent, ["informational", "navigational", "commercial", "transactional"] as const),
    trend: pick(r.trend, ["rising", "falling", "flat"] as const),
    mom_change_pct: numOrNull(r.mom_change_pct),
    qoq_change_pct: numOrNull(r.qoq_change_pct),
    yoy_change_pct: numOrNull(r.yoy_change_pct),
    group: pick(r.group, KW_GROUPS) ?? "category",
    brand_id: strOrNull(r.brand_id),
    captured_at: iso(r.captured_at),
  };
}

export function mapIgWeekPost(r: Raw): IgWeekPostRow {
  return {
    shortcode: str(r.shortcode),
    brand_id: str(r.brand_id),
    owner_username: str(r.owner_username),
    is_collab: bool(r.is_collab),
    format: pick(r.format, ["reel", "carousel", "image"] as const) ?? "image",
    posted_at: iso(r.posted_at),
    likes: numOrNull(r.likes),
    comments: num(r.comments),
    plays: numOrNull(r.plays),
    caption: str(r.caption),
    hashtags: strArr(r.hashtags),
    url: str(r.url),
    image_path: strOrNull(r.image_path),
    child_count: num(r.child_count),
    paid_partnership: bool(r.paid_partnership),
    coauthors: strArr(r.coauthors),
    captured_at: iso(r.captured_at),
  };
}

const STICKERS: IgStorySticker[] = ["music", "link", "feed_post", "mention", "hashtag", "location", "poll", "question", "quiz", "countdown", "product", "other"];

export function mapIgStory(r: Raw): IgStoryRow {
  return {
    id: str(r.id),
    brand_id: str(r.brand_id),
    taken_at: iso(r.taken_at),
    media: str(r.media) === "video" ? "video" : "image",
    duration_s: numOrNull(r.duration_s),
    has_link: bool(r.has_link),
    link_url: strOrNull(r.link_url),
    stickers: strArr(r.stickers).map((k) => pick(k, STICKERS) ?? "other"),
    music: bool(r.music),
    paid_partnership: bool(r.paid_partnership),
    caption: str(r.caption),
    image_path: strOrNull(r.image_path),
    captured_at: iso(r.captured_at),
  };
}

export function mapShelf(r: Raw): ShelfRow {
  return {
    client_id: str(r.client_id),
    platform: str(r.platform),
    channel: str(r.channel) === "quick" ? "quick" : "ecom",
    query: str(r.query),
    rank: num(r.rank),
    product_id: strOrNull(r.product_id),
    name: str(r.name),
    brand_id: strOrNull(r.brand_id),
    brand_raw: strOrNull(r.brand_raw),
    pack_text: strOrNull(r.pack_text),
    grams: numOrNull(r.grams),
    price: numOrNull(r.price),
    mrp: numOrNull(r.mrp),
    discount_pct: numOrNull(r.discount_pct),
    available: bool(r.available),
    inventory: numOrNull(r.inventory),
    rating: numOrNull(r.rating),
    rating_count: numOrNull(r.rating_count),
    eta: strOrNull(r.eta),
    url: str(r.url),
    location: str(r.location),
    captured_at: iso(r.captured_at),
    image_path: strOrNull(r.image_path),
  };
}

export function latestBy<T extends { fetched_at: string }>(rows: T[], key: (r: T) => string): T[] {
  const newest = new Map<string, string>();
  for (const r of rows) {
    const k = key(r);
    const cur = newest.get(k);
    if (cur === undefined || r.fetched_at > cur) newest.set(k, r.fetched_at);
  }
  return rows.filter((r) => newest.get(key(r)) === r.fetched_at);
}

/** Rows of the newest captured_at per key. */
const REDDIT_THEMES = ["protein_claim", "listing_accuracy", "freshness", "price_value", "taste", "hostility", "product_love"] as const;
const REDDIT_SENTIMENTS = ["pos", "neg", "mixed", "neutral"] as const;

export function mapReddit(r: Raw): RedditRow {
  const sent = str(r.sentiment);
  return {
    id: str(r.id),
    brand_id: str(r.brand_id),
    kind: str(r.kind) === "post" ? "post" : "comment",
    thread_id: str(r.thread_id),
    thread_title: str(r.thread_title),
    community: str(r.community),
    text: str(r.text),
    upvotes: num(r.upvotes),
    comments: num(r.comments),
    created_at: iso(r.created_at),
    url: str(r.url),
    themes: strArr(r.themes).filter((t): t is RedditRow["themes"][number] => (REDDIT_THEMES as readonly string[]).includes(t)),
    sentiment: (REDDIT_SENTIMENTS as readonly string[]).includes(sent) ? (sent as RedditRow["sentiment"]) : "neutral",
    captured_at: iso(r.captured_at),
  };
}

export function latestCapture<T extends { captured_at: string }>(rows: T[], key: (r: T) => string): T[] {
  const newest = new Map<string, string>();
  for (const r of rows) {
    const k = key(r);
    const cur = newest.get(k);
    if (cur === undefined || r.captured_at > cur) newest.set(k, r.captured_at);
  }
  return rows.filter((r) => newest.get(key(r)) === r.captured_at);
}

/** Stored notes merged over the empty defaults (tolerates partial / older shapes). */
export function mapNotes(v: unknown): ClientNotes {
  const base = emptyNotes();
  const stored = json<Partial<ClientNotes> | null>(v, null);
  if (!stored || typeof stored !== "object") return base;
  return {
    ...base,
    ...stored,
    headline: { ...base.headline, ...(stored.headline ?? {}) },
  };
}

// ---------------------------------------------------------------------------
// query helpers
// ---------------------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
type Query = any; // a supabase-js filter builder (kept loose so the test fake fits)

function fail(where: string, error: { message?: string } | null | undefined): never {
  throw new Error(`supabase ${where}: ${error?.message ?? String(error)}`);
}

/**
 * Fetch every row of a query, 1000 at a time. `build` must return a fresh
 * builder with filters and a deterministic order applied.
 */
async function selectAll(where: string, build: () => Query): Promise<Raw[]> {
  const out: Raw[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build().range(from, from + PAGE - 1);
    if (error) fail(where, error);
    const rows = (data ?? []) as Raw[];
    out.push(...rows);
    if (rows.length < PAGE) return out;
  }
}

function chunks<T>(xs: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
}

/** selectAll over `column in values`, chunked. */
async function selectIn(
  db: SupabaseClient,
  table: string,
  column: string,
  values: string[],
  order: string[],
): Promise<Raw[]> {
  const out: Raw[] = [];
  for (const part of chunks([...new Set(values)], IN_CHUNK)) {
    out.push(
      ...(await selectAll(table, () => {
        let q: Query = db.from(table).select("*").in(column, part);
        for (const col of order) q = q.order(col, { ascending: true });
        return q;
      })),
    );
  }
  return out;
}

/** Newest row per brand, one small request per brand. */
async function latestPerBrand(db: SupabaseClient, table: string, brandIds: string[]): Promise<Raw[]> {
  const res = await Promise.all(
    brandIds.map(async (id) => {
      const { data, error } = await (db.from(table).select("*").eq("brand_id", id) as Query)
        .order("captured_at", { ascending: false })
        .range(0, 0);
      if (error) fail(table, error);
      return ((data ?? []) as Raw[])[0];
    }),
  );
  return res.filter((r): r is Raw => Boolean(r));
}

/** Newest captured_at date (YYYY-MM-DD) across sources. */
export function newestDay(stamps: (string | null | undefined)[]): string | null {
  let best: string | null = null;
  for (const s of stamps) {
    if (!s) continue;
    if (best === null || s > best) best = s;
  }
  return best ? best.slice(0, 10) : null;
}

// ---------------------------------------------------------------------------
// store
// ---------------------------------------------------------------------------

export function createSupabaseStore(db: SupabaseClient): SupabaseStore {
  async function getClientBySlug(slug: string): Promise<ClientRow | null> {
    const { data, error } = await (db.from("clients").select("*").eq("slug", slug) as Query).range(0, 0);
    if (error) fail("clients", error);
    const row = ((data ?? []) as Raw[])[0];
    return row ? mapClient(row) : null;
  }

  async function listBrands(clientId: string): Promise<BrandRow[]> {
    const saved = await selectAll("brands", () =>
      (db.from("brands").select("*").eq("client_id", clientId) as Query)
        .order("sort", { ascending: true })
        .order("name", { ascending: true }),
    );
    return saved.map(mapBrand);
  }

  async function getNotes(clientId: string): Promise<ClientNotes> {
    const { data, error } = await (db.from("client_notes").select("*").eq("client_id", clientId) as Query).range(0, 0);
    if (error) fail("client_notes", error);
    const row = ((data ?? []) as Raw[])[0];
    return mapNotes(row?.notes);
  }

  async function listRuns(clientId: string, limit = 50): Promise<RunRow[]> {
    const { data, error } = await (db.from("runs").select("*").eq("client_id", clientId) as Query)
      .order("started_at", { ascending: false })
      .range(0, Math.max(0, Math.min(limit, PAGE)) - 1);
    if (error) fail("runs", error);
    return ((data ?? []) as Raw[]).map(mapRun);
  }

  async function upsertRows(table: string, rows: object[], onConflict: string): Promise<void> {
    if (!(TABLES as readonly string[]).includes(table)) throw new Error(`supabase upsert: unknown table ${table}`);
    for (const part of chunks(rows, WRITE_CHUNK)) {
      const { error } = await db.from(table).upsert(part as Raw[], { onConflict, defaultToNull: false });
      if (error) fail(`upsert ${table}`, error);
    }
  }

  return {
    async listClients() {
      const rows = await selectAll("clients", () =>
        (db.from("clients").select("id,slug,name,active") as Query).order("name", { ascending: true }),
      );
      return rows.map((r) => ({ id: str(r.id), slug: str(r.slug), name: str(r.name), active: bool(r.active) }));
    },

    async getDataset(slug: string): Promise<Dataset | null> {
      const client = await getClientBySlug(slug);
      if (!client) return null;

      const brandRows = await selectAll("brands", () =>
        (db.from("brands").select("*").eq("client_id", client.id) as Query)
          .order("sort", { ascending: true })
          .order("name", { ascending: true }),
      );
      const brands = brandRows.map(mapBrand);
      const ids = brands.map((b) => b.id);

      const byClient = (table: string, order: string[]) => () => {
        let q: Query = db.from(table).select("*").eq("client_id", client.id);
        for (const col of order) q = q.order(col, { ascending: true });
        return q;
      };
      const [serpQueryRows, serpResultRows, trendSeriesRows, trendRegionRows, trendQueryRows, prospectRows] = await Promise.all([
        selectAll("serp_queries", byClient("serp_queries", ["keyword", "fetched_at"])),
        selectAll("serp_results", byClient("serp_results", ["keyword", "fetched_at", "position"])),
        selectAll("trend_series", byClient("trend_series", ["term", "fetched_at"])),
        selectAll("trend_regions", byClient("trend_regions", ["term", "fetched_at", "geo_code"])),
        selectAll("trend_queries", byClient("trend_queries", ["term", "fetched_at", "kind", "rank"])),
        selectAll("prospects", byClient("prospects", ["username"])),
      ]);
      const seo = {
        serpQueries: latestBy(serpQueryRows.map(mapSerpQuery), (r) => r.keyword),
        serpResults: latestBy(serpResultRows.map(mapSerpResult), (r) => r.keyword),
        trendSeries: latestBy(trendSeriesRows.map(mapTrendSeries), (r) => r.term),
        trendRegions: latestBy(trendRegionRows.map(mapTrendRegion), (r) => r.term),
        trendQueries: latestBy(trendQueryRows.map(mapTrendQuery), (r) => r.term),
        prospects: prospectRows.map(mapProspect),
      };

      const [gadRows, psiRows, shotRows, auditRows] = await Promise.all([
        selectIn(db, "google_ad_creatives", "brand_id", ids, ["creative_id"]),
        selectIn(db, "page_speed", "brand_id", ids, ["brand_id", "url", "strategy"]),
        selectIn(db, "site_shots", "brand_id", ids, ["brand_id", "page", "device"]),
        selectIn(db, "site_audits", "brand_id", ids, ["brand_id", "page"]),
      ]);
      const [kwRows, weekPostRows, storyRows, shelfRows, redditRows] = await Promise.all([
        selectAll("keyword_volumes", byClient("keyword_volumes", ["keyword", "captured_at"])),
        selectIn(db, "ig_week_posts", "brand_id", ids, ["posted_at", "shortcode"]),
        selectIn(db, "ig_stories", "brand_id", ids, ["taken_at", "id"]),
        selectAll("shelf_results", byClient("shelf_results", ["platform", "query", "captured_at", "rank"])),
        selectIn(db, "reddit_items", "brand_id", ids, ["created_at", "id"]),
      ]);
      const week = {
        keywordVolumes: latestCapture(kwRows.map(mapKeywordVolume), (r) => r.keyword),
        igWeekPosts: weekPostRows.map(mapIgWeekPost),
        igStories: storyRows.map(mapIgStory),
        shelf: latestCapture(shelfRows.map(mapShelf), (r) => `${r.platform}\u0000${r.query}`),
        reddit: redditRows.map(mapReddit),
      };
      const webAds = {
        googleAdCreatives: gadRows.map(mapGoogleAdCreative),
        pageSpeed: psiRows.map(mapPageSpeed),
        siteShots: shotRows.map(mapSiteShot),
        siteAudits: auditRows.map(mapSiteAudit),
        // Not stored in Supabase yet (demo dataset only): see scripts/build-demo-round8.ts.
        siteDeepAudits: [],
        aiPlatformShare: [],
      };

      const [igProfileRows, webRows, igPostRows, metaRows, googleRows, taggedRows, aiRows, runs, notes] =
        await Promise.all([
          latestPerBrand(db, "ig_profile_snapshots", ids),
          latestPerBrand(db, "web_snapshots", ids),
          selectIn(db, "ig_posts", "brand_id", ids, ["posted_at", "shortcode"]),
          selectIn(db, "meta_ads", "brand_id", ids, ["ad_archive_id"]),
          selectIn(db, "google_ads", "brand_id", ids, ["creative_id"]),
          selectIn(db, "tagged_posts", "brand_id", ids, ["brand_id", "id"]),
          selectAll("ai_answers", () =>
            (db.from("ai_answers").select("*").eq("client_id", client.id) as Query)
              .order("question", { ascending: true })
              .order("engine", { ascending: true })
              .order("id", { ascending: true }),
          ),
          listRuns(client.id, DATASET_RUNS),
          getNotes(client.id),
        ]);

      const igProfiles = igProfileRows.map(mapIgProfile);
      const web = webRows.map(mapWeb);
      const igPosts = igPostRows.map(mapIgPost);
      const metaAds = metaRows.map(mapMetaAd);
      const googleAds = googleRows.map(mapGoogleAd);
      const taggedPosts = taggedRows.map(mapTaggedPost);
      const aiAnswers = aiRows.map(mapAiAnswer);

      const usernames = taggedPosts.map((t) => t.owner_username).filter(Boolean);
      const creators = (await selectIn(db, "creators", "username", usernames, ["username"])).map(mapCreator);

      const asOf =
        newestDay([
          ...igProfiles.map((r) => r.captured_at),
          ...igPosts.map((r) => r.captured_at),
          ...metaAds.map((r) => r.captured_at),
          ...googleAds.map((r) => r.captured_at),
          ...aiAnswers.map((r) => r.captured_at),
          ...taggedPosts.map((r) => r.captured_at),
          ...web.map((r) => r.captured_at),
        ]) ?? new Date().toISOString().slice(0, 10);

      return {
        client,
        brands,
        igProfiles,
        igPosts,
        metaAds,
        googleAds,
        aiAnswers,
        taggedPosts,
        creators,
        web,
        ...seo,
        ...webAds,
        ...week,
        runs,
        notes,
        asOf,
      };
    },

    getClientBySlug,
    getNotes,
    listRuns,
    upsertRows,

    async saveNotes(clientId, notes, by) {
      const { error } = await db
        .from("client_notes")
        .upsert(
          [{ client_id: clientId, notes, updated_by: by, updated_at: new Date().toISOString() }],
          { onConflict: "client_id" },
        );
      if (error) fail("save notes", error);
    },

    async startRun(clientId, source, apifyRunId = null) {
      const run: RunRow = {
        id: randomUUID(),
        client_id: clientId,
        source,
        status: "running",
        apify_run_id: apifyRunId,
        items: 0,
        cost_usd: null,
        error: null,
        started_at: new Date().toISOString(),
        finished_at: null,
      };
      const { error } = await db.from("runs").upsert([run], { onConflict: "id" });
      if (error) fail("start run", error);
      return run;
    },

    async finishRun(runId, result) {
      const patch: Raw = { status: result.status, finished_at: new Date().toISOString() };
      if (result.items !== undefined) patch.items = result.items;
      if (result.cost_usd !== undefined) patch.cost_usd = result.cost_usd;
      if (result.error !== undefined) patch.error = result.error;
      if (result.apify_run_id !== undefined) patch.apify_run_id = result.apify_run_id;
      const { error } = await (db.from("runs").update(patch) as Query).eq("id", runId);
      if (error) fail("finish run", error);
    },

    async upsertClient(input) {
      const row: Raw = { ...input };
      delete row.created_at;
      if (!row.id) delete row.id; // matched on slug; new clients get a db-generated id
      if (!row.share_token) delete row.share_token;
      await upsertRows("clients", [row], "slug");
      const saved = await getClientBySlug(input.slug);
      if (!saved) throw new Error(`supabase upsert client: ${input.slug} not found after upsert`);
      return saved;
    },

    async upsertBrands(clientId, input) {
      const existing = await selectAll("brands", () =>
        (db.from("brands").select("id,name").eq("client_id", clientId) as Query).order("name", { ascending: true }),
      );
      const byName = new Map(existing.map((r) => [str(r.name), str(r.id)]));
      const rows = input.map((b, i) => ({
        ...b,
        id: b.id || byName.get(b.name) || randomUUID(),
        client_id: clientId,
        is_client: b.is_client ?? false,
        sort: b.sort ?? i,
        aliases: b.aliases ?? [],
      }));
      await upsertRows("brands", rows, "id");
      return listBrands(clientId);
    },

    listBrands,

    async deleteBrands(clientId, ids) {
      for (let i = 0; i < ids.length; i += IN_CHUNK) {
        const { error } = await (db.from("brands").delete() as Query)
          .eq("client_id", clientId)
          .in("id", ids.slice(i, i + IN_CHUNK));
        if (error) fail("delete brands", error);
      }
    },
  };
}
