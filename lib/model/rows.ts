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
  /** Category keywords for Google page-one rankings and Google Trends (SEO & search screen). Default []. */
  seo_keywords?: string[];
  /** Instagram hashtags (no #) scanned for good-fit creators the client has not worked with. Default []. */
  discovery_hashtags?: string[];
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
  | "website"
  | "serp" // apify/google-search-scraper -> serp_queries + serp_results
  | "trends" // apify/google-trends-scraper -> trend_series + trend_regions + trend_queries
  | "ig_hashtag" // apify/instagram-hashtag-scraper: category reels whose owners become prospect candidates
  | "prospects"; // apify/instagram-profile-scraper on those owners -> prospects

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

// ---------------------------------------------------------------------------
// SEO & search (Google page one + Google Trends)
// ---------------------------------------------------------------------------

/**
 * One Google search for one keyword (apify/google-search-scraper, page 1,
 * desktop, country from client.country). Holds the per-keyword extras; the
 * organic results are SerpResultRow. Primary key (client_id, keyword, fetched_at).
 * No search volumes: Google does not return them here.
 */
export interface SerpQueryRow {
  client_id: string;
  keyword: string; // lower-case, as searched: "protein bar"
  country: string; // "IN"
  people_also_ask: string[]; // questions in the order Google showed them
  related_searches: string[]; // "Related searches" titles, in order
  total_results: number | null; // Google's "about N results" when the actor returned it
  ai_overview: string | null; // Google AI Overview text when shown (first 1,500 chars), else null
  fetched_at: string; // ISO
}

/**
 * One organic result on page one: one row per keyword x position (1 = top).
 * Paid results and shopping units are not stored. Primary key
 * (client_id, keyword, position, fetched_at). Brand ownership is not stored:
 * insights match `domain` against BrandRow.domain (same or subdomain).
 */
export interface SerpResultRow {
  client_id: string;
  keyword: string;
  position: number; // organic position as Google numbered it, 1-based
  url: string;
  domain: string; // registrable host without "www.": "amazon.in", "thewholetruthfoods.com"
  title: string;
  snippet: string; // description, first 300 chars
  fetched_at: string; // ISO
}

/** One week of Google Trends interest. `values` align with TrendSeriesRow.terms. */
export interface TrendPoint {
  date: string; // YYYY-MM-DD, first day of the week
  label: string; // Google's label: "Dec 21 – 27, 2025"
  values: number[]; // 0-100, relative to the peak of this series (not search volumes)
  partial?: boolean; // true for the current, incomplete week
}

/**
 * Google Trends interest over time (apify/google-trends-scraper, past 12
 * months, weekly). Either one keyword (`terms.length === 1`) or a comparison of
 * several terms on one shared 0-100 scale (the brand-vs-brand comparison:
 * client + competitor names). Primary key (client_id, term, fetched_at).
 */
export interface TrendSeriesRow {
  client_id: string;
  term: string; // key: the term, or the comparison terms joined with "," ("yoga bar,the whole truth,...")
  terms: string[]; // ["protein bar"] or the compared terms in order
  is_comparison: boolean;
  /** For a comparison: BrandRow.id per term (null when a term is not a tracked brand). [] for single terms. */
  brand_ids: (string | null)[];
  geo: string; // "IN"
  time_range: string; // "past 12 months"
  points: TrendPoint[]; // oldest first (53 weekly points for 12 months)
  /** Mean interest per term: Google's own averages for a comparison; for a single term, the mean of `points` rounded to an integer. */
  averages: number[];
  fetched_at: string; // ISO
}

/**
 * Interest by state/region for one series (Google's interestBySubregion; city
 * detail is withheld by Google for these terms). `values` align with the
 * series' `terms`; 0-100 relative to the top region. Primary key
 * (client_id, term, geo_code, fetched_at).
 */
export interface TrendRegionRow {
  client_id: string;
  term: string; // TrendSeriesRow.term
  region: string; // "Karnataka"
  geo_code: string; // "IN-KA"
  values: number[];
  fetched_at: string;
}

/**
 * Related queries for one series. `top`: most searched alongside the term
 * (value 0-100). `rising`: biggest growth over the period; value is the %
 * increase, and Google shows "Breakout" for growth above 5,000 % (value is
 * then Google's raw number, e.g. 71100). Primary key
 * (client_id, term, kind, query, fetched_at).
 */
export interface TrendQueryRow {
  client_id: string;
  term: string; // TrendSeriesRow.term
  kind: "top" | "rising";
  rank: number; // 1-based order Google listed it in
  query: string;
  value: number;
  formatted: string; // as Google shows it: "100", "+400%", "Breakout"
  fetched_at: string;
}

// ---------------------------------------------------------------------------
// Good-fit influencers (prospects the client has not worked with)
// ---------------------------------------------------------------------------

/** A post on a prospect's profile (latestPosts of apify/instagram-profile-scraper). */
export interface ProspectPost {
  url: string;
  shortcode: string;
  thumb_path: string | null; // stored image (first 3 posts only), else null
  type: "Video" | "Sidecar" | "Image";
  likes: number; // -1 when hidden
  comments: number;
  plays: number | null; // video views; null for non-video
  caption: string; // first 500 chars
  timestamp: string; // ISO UTC
  mentions: string[]; // handles without @
  hashtags: string[]; // without #
  paid_partnership: boolean;
}

/** The hashtag reel that surfaced the prospect (their most-played one when several). */
export interface ProspectSurfacedPost {
  url: string;
  shortcode: string;
  hashtag: string; // without #
  thumb_path: string | null;
  plays: number | null;
  likes: number; // -1 when hidden
  comments: number;
  caption: string; // first 500 chars
  timestamp: string; // ISO UTC
}

/**
 * A creator found through the client's discovery hashtags who is not a
 * tracked brand and not already in `creators` (has not tagged a tracked
 * brand). Brands, cafes, stores, magazines and accounts under 5,000
 * followers are excluded at ingest (see lib/ingest/actors/prospects.ts,
 * `isProspectCandidate`). Primary key (client_id, username).
 */
export interface ProspectRow {
  client_id: string;
  username: string; // no @
  full_name: string;
  bio: string;
  followers: number;
  following: number;
  posts_count: number;
  verified: boolean;
  is_business: boolean;
  category: string | null; // Instagram business category: "Digital creator", "Doctor", ...
  external_url: string | null;
  profile_url: string; // https://www.instagram.com/<username>/
  pic_path: string | null; // stored profile picture
  discovered_via: string[]; // hashtags (no #) whose reels surfaced this creator
  surfaced_post: ProspectSurfacedPost | null;
  recent_posts: ProspectPost[]; // newest first, up to 12
  fetched_at: string; // ISO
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
  /** SEO & search: latest capture per keyword / term. Stores default these to []. */
  serpQueries: SerpQueryRow[];
  serpResults: SerpResultRow[];
  trendSeries: TrendSeriesRow[];
  trendRegions: TrendRegionRow[];
  trendQueries: TrendQueryRow[];
  /** Good-fit influencer prospects. Stores default this to []. */
  prospects: ProspectRow[];
  runs: RunRow[];
  notes: import("./notes").ClientNotes;
  /** Reference "today" for day counts (capture date). Insights never call Date.now(). */
  asOf: string; // YYYY-MM-DD
}
