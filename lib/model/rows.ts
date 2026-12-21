/**
 * Database row types. One interface per Supabase table (see
 * supabase/migrations/001_schema.sql). Ingestion (lib/ingest) writes these
 * rows from Apify actor output; insights (lib/insights) read them through a
 * `Dataset` and build the `Dashboard` view model. Column names are snake_case
 * to match Postgres one to one.
 *
 * Dates: `*_at` are ISO-8601 timestamps (UTC). `*_date` are YYYY-MM-DD.
 * Images: `image_path` is a path the app can serve: a Supabase Storage public
 * URL in live mode, or `/demo/<client>/<file>` for the demo dataset. Never an
 * Instagram/Facebook CDN URL (those expire within days).
 */

export interface ClientRow {
  id: string; // uuid
  slug: string; // url segment: /c/<slug>
  name: string; // "Yoga Bar"
  share_token: string; // secret for client links: /c/<slug>?t=<token>
  brand_colors: {
    primary: string;
    accent: string;
    /** Optional highlight shades for the client's rows/cards; derived from `primary` when absent. */
    tint?: string; // light row background, Yoga Bar: #FFFBD6
    border?: string; // card border on a primary background, Yoga Bar: #E5D600
  }; // Yoga Bar: #F8E800 / #F80060
  ai_questions: string[]; // buyer questions asked to the AI engines
  ai_engines: string[]; // e.g. ["chatgpt", "perplexity", "gemini"]
  country: string; // "IN"
  category?: string | null; // what the client sells, used in copy: "protein bar" -> "protein-bar search"
  active: boolean;
  created_at: string;
}

/** The client's own brand and each competitor. Exactly one row per client has is_client = true. */
export interface BrandRow {
  id: string; // uuid
  client_id: string;
  name: string; // "RiteBite Max Protein"
  short: string; // "RiteBite"
  is_client: boolean;
  sort: number; // display order; client first
  ig_handle: string | null; // "yogabars.in" (no @)
  website: string | null; // "https://www.yogabars.in"
  domain: string | null; // "yogabars.in" (Google Ads Transparency lookup + AI citations)
  meta_page_name: string | null; // page name in the Meta Ad Library, e.g. "Max Protein Snacks"
  meta_page_id: string | null;
  aliases: string[]; // extra names AI answers may use: ["Yogabar", "Yoga Bars"]
  logo_path: string | null;
}

/** One Apify (or internal) job. Used for the admin run log and cost tracking. */
export interface RunRow {
  id: string;
  client_id: string;
  source: SourceKey;
  status: "queued" | "running" | "succeeded" | "failed";
  apify_run_id: string | null;
  items: number;
  cost_usd: number | null;
  error: string | null;
  started_at: string;
  finished_at: string | null;
}

export type SourceKey =
  | "ig_profiles"
  | "ig_posts"
  | "meta_ads"
  | "google_ads"
  | "ai_answers"
  | "ig_tagged"
  | "creators"
  | "website";

/** Instagram profile stats at capture time, computed from the profile's latest posts (usually 12). */
export interface IgProfileSnapshotRow {
  brand_id: string;
  captured_at: string;
  followers: number;
  posts_count: number;
  sample_n: number; // posts used for the stats below
  median_eng: number; // median likes + comments over the sample
  er: number; // median_eng / followers * 100, rounded to 3 dp (0.069 = 0.069 %)
  video_share: number; // % of sample that is video, integer (83)
  posts_per_week: number; // sample_n / days between oldest sample post and capture date * 7, 1 dp
  first_post_date: string; // oldest post in sample
  last_post_date: string; // newest post in sample
}

/** A brand's Instagram post with full detail (apify~instagram-scraper, resultsType "posts"/"details"). */
export interface IgPostRow {
  shortcode: string; // primary key
  brand_id: string;
  type: "Video" | "Sidecar" | "Image";
  caption: string;
  posted_at: string; // ISO UTC
  likes: number; // -1 when hidden
  comments: number;
  plays: number | null; // videoPlayCount; null for non-video
  duration_s: number | null;
  url: string;
  image_path: string;
  owner_username: string; // differs from the brand handle for collab posts
  hashtags: string[];
  mentions: string[];
  music: string | null; // song name, null = original audio
  child_count: number; // carousel slides
  latest_comments: { text: string; owner: string | null }[];
  pinned: boolean;
  followers_at_capture: number; // brand followers when captured (for ER)
  captured_at: string;
}

/** Meta Ad Library ad (curious_coder~facebook-ads-library-scraper). */
export interface MetaAdRow {
  ad_archive_id: string; // primary key
  brand_id: string;
  page_name: string;
  title: string;
  body: string;
  display_format: string; // raw: IMAGE | VIDEO | DCO | DPA | CAROUSEL | ...
  cta_text: string | null;
  link_url: string | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  platforms: string[]; // ["Facebook","Instagram",...]
  image_path: string | null; // null when no creative image was saved
  library_url: string;
  page_total_active: number | null; // the scraper's `total` for the page (active ads), when known
  page_total_capped: boolean; // true when the library only reported a lower bound
  captured_at: string;
}

/** Google Ads Transparency creative (silva95gustavo~google-ads-scraper). */
export interface GoogleAdRow {
  creative_id: string; // primary key
  brand_id: string;
  advertiser_id: string;
  advertiser_name: string;
  format: "IMAGE" | "TEXT" | "VIDEO" | string;
  first_shown: string; // ISO
  last_shown: string; // ISO
  served_days: number;
  library_url: string;
  image_path: string | null;
  headlines: string[]; // variation headlines + descriptions, de-duplicated
  captured_at: string;
}

/** One AI engine's answer to one buyer question (hyperbach~ai-search-answers). */
export interface AiAnswerRow {
  id: string;
  client_id: string;
  question: string;
  engine: string; // "chatgpt" | "perplexity" | "gemini"
  engine_label: string; // "ChatGPT"
  answer_md: string;
  client_mentioned: boolean;
  client_position: number | null; // 1 = named first among brands
  client_cited: boolean;
  brands_named: string[]; // tracked brands named, in order (brand `name`s)
  others_named: string[]; // untracked brands / products named
  cited_domains: string[];
  captured_at: string;
}

/** A post by anyone that tagged a tracked brand (apify~instagram-tagged-scraper). */
export interface TaggedPostRow {
  id: string; // post id, primary key with brand_id
  brand_id: string;
  short_code: string;
  owner_username: string;
  product_type: string; // "clips" | "carousel_container" | "feed" | ...
  posted_at: string;
  plays: number; // 0 when not a video
  likes: number; // -1 when hidden
  paid_partnership: boolean;
  caption: string;
  url: string;
  captured_at: string;
}

/** A creator's Instagram profile (apify~instagram-profile-scraper). */
export interface CreatorRow {
  username: string; // primary key
  full_name: string;
  followers: number;
  biography: string;
  business_category: string | null;
  verified: boolean;
  updated_at: string;
}

/** Homepage scan of a brand website (internal fetcher, no Apify). */
export interface WebSnapshotRow {
  brand_id: string;
  captured_at: string;
  url: string;
  html_kb: number;
  script_tags: number;
  image_tags: number;
  response_ms: number;
  martech: { name: string; role: string }[];
  products_count: number | null; // Shopify /products.json count when available
  products_by_year?: Record<string, number> | null; // products created per calendar year (Shopify created_at), when available
}

/** Everything insights need for one client. */
export interface Dataset {
  client: ClientRow;
  brands: BrandRow[];
  igProfiles: IgProfileSnapshotRow[]; // latest per brand
  igPosts: IgPostRow[];
  metaAds: MetaAdRow[];
  googleAds: GoogleAdRow[];
  aiAnswers: AiAnswerRow[];
  taggedPosts: TaggedPostRow[];
  creators: CreatorRow[];
  web: WebSnapshotRow[]; // latest per brand
  runs: RunRow[];
  notes: import("./notes").ClientNotes;
  /** Reference "today" for day counts (capture date). Insights never call Date.now(). */
  asOf: string; // YYYY-MM-DD
}
