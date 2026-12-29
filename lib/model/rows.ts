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
  image_hash?: string | null; // SHA-1 (hex) of the stored image bytes, set at ingest; null/absent when not hashed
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
  image_hash?: string | null; // SHA-1 (hex) of the stored image bytes, set at ingest; null/absent when not hashed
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
  /** Stored thumbnail ("/demo/<client>/tagged/<short_code>.jpg" or a Storage URL); absent / null when not captured. */
  image_path?: string | null;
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
  /** Stored profile picture ("/demo/<client>/creators/<username>.jpg" or a Storage URL); absent / null when not captured. */
  pic_path?: string | null;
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

// ---------------------------------------------------------------------------
// Google Ads by platform, website speed, screenshots and technical SEO
// (supabase/migrations/003_gads_site.sql; demo rows: scripts/build-demo-web-ads.ts)
// ---------------------------------------------------------------------------

/** Google Ads Transparency Center platform filter the creative was found under. */
export type GadPlatform = "SEARCH" | "YOUTUBE" | "SHOPPING";
export type GadFormat = "TEXT" | "IMAGE" | "VIDEO";

/**
 * One Google Ads Transparency creative, pulled per platform
 * (silva95gustavo~google-ads-scraper, region IN, platform filter
 * SEARCH / YOUTUBE / SHOPPING, results capped at 30 per domain per platform:
 * counts are "latest up to 30 per platform", never totals). A creative found
 * under several platform filters is one row with several `platforms`.
 * Transparency Center has no spend, impressions or campaign type (Performance
 * Max / Demand Gen are not labelled). Separate from `GoogleAdRow` (the older
 * all-format pull the golden output is built from). Primary key creative_id.
 */
export interface GoogleAdCreativeRow {
  creative_id: string;
  brand_id: string;
  advertiser_id: string;
  advertiser_name: string; // legal entity, e.g. "Sproutlife Foods private Limited"
  format: GadFormat;
  platforms: GadPlatform[]; // platform filters it appeared under, in SEARCH, YOUTUBE, SHOPPING order
  first_shown: string; // ISO
  last_shown: string; // ISO
  served_days: number; // Google's numServedDays
  headline: string; // first variation's headline ("" when none, e.g. image-only)
  description: string; // first variation's description / body ("" when none)
  headlines: string[]; // every distinct variation headline
  descriptions: string[]; // every distinct variation description / body
  variations: number; // variations Google listed
  click_url: string | null; // first variation's landing URL as shown ("www.yogabars.in/")
  cta: string | null; // "Shop Now" when Google exposes one
  video_url: string | null; // YouTube watch URL for video creatives (a link, never embedded media)
  image_path: string | null; // local preview "/demo/<client>/gads/<creative_id>.jpg" or stored URL; null for text ads
  image_hash?: string | null; // SHA-1 (hex) of the stored image bytes, set at ingest; null/absent when not hashed
  library_url: string; // adstransparency.google.com creative page
  captured_at: string;
  copy_captured_at?: string; // when the copy was read, if an earlier capture of the same creative supplied it
}

export type SitePage = "home" | "plp" | "search" | "pdp";
export type CwvCategory = "FAST" | "AVERAGE" | "SLOW";

/** A real-user (CrUX) percentile with Google's category. */
export interface FieldMetric {
  p: number; // 75th percentile: ms, or unitless for CLS
  category: CwvCategory | string;
}

/**
 * One Google PageSpeed Insights run (official API; Lighthouse lab data plus
 * Chrome UX Report field data when Google has enough traffic). One row per
 * brand x url x strategy. `ok` false = Google did not finish the audit: show
 * "n/a", never a zero.
 */
export interface PageSpeedRow {
  brand_id: string;
  page: "home" | "plp" | "pdp";
  url: string;
  final_url: string | null;
  /** false for a brand's legacy / secondary domain (e.g. an old domain that is not the main shop). */
  primary_domain: boolean;
  strategy: "mobile" | "desktop";
  ok: boolean;
  error: string | null;
  /** Lighthouse category scores 0-100; null when not reported. */
  perf: number | null;
  a11y: number | null;
  bp: number | null; // best practices
  seo: number | null;
  /** Lab metrics (simulated load). */
  lab: {
    fcp_ms: number | null;
    lcp_ms: number | null;
    cls: number | null;
    tbt_ms: number | null;
    si_ms: number | null; // speed index
    tti_ms: number | null;
  } | null;
  /** Real-user field data (CrUX, 28 days); null when Google has none for the URL. */
  field: {
    lcp_ms: FieldMetric | null;
    inp_ms: FieldMetric | null;
    cls: FieldMetric | null;
    fcp_ms: FieldMetric | null;
    ttfb_ms: FieldMetric | null;
    overall: CwvCategory | string | null;
    origin_fallback: boolean; // true = whole-site data, not this URL
  } | null;
  opportunities: { id: string; title: string; savings_ms: number | null; savings_bytes: number | null; display: string | null }[];
  failed_audits: { id: string; title: string; category: string }[];
  lighthouse_version: string | null;
  captured_at: string;
}

/**
 * Screenshot of one page on one device. fold = first screen (1280x800 desktop,
 * 390x844 mobile); full = whole page downscaled. `blocked` = the site refused
 * automated capture (paths are then null). Primary key (brand_id, page, device).
 */
export interface SiteShotRow {
  brand_id: string;
  page: SitePage; // search = on-site search for the category term
  device: "desk" | "mob";
  url: string;
  fold_path: string | null; // "/demo/<client>/site/<file>.jpg"
  full_path: string | null;
  blocked: boolean;
  captured_at: string;
}

/**
 * Technical SEO read of one page's raw HTML (plain parsing, nothing executed),
 * plus the domain's robots.txt / sitemap.xml. `blocked` = the site refused the
 * fetch (http_status 403): every measured field is then null.
 * Primary key (brand_id, page).
 */
export interface SiteAuditRow {
  brand_id: string;
  page: "home" | "plp" | "pdp";
  url: string;
  http_status: number | null;
  blocked: boolean;
  title: string | null;
  title_len: number | null;
  meta_desc: string | null;
  meta_desc_len: number | null; // 0 = missing
  h1_count: number | null;
  canonical: string | null;
  og_count: number | null; // og:* meta tags
  og_image: boolean | null;
  twitter_card: boolean | null;
  jsonld_types: string[]; // distinct JSON-LD @type values, sorted
  img_count: number | null;
  img_alt_pct: number | null; // % of <img> with non-empty alt, integer
  lazy_img_pct: number | null; // % of <img> with loading="lazy", integer
  hreflang: number | null; // count of hreflang alternate links
  viewport_ok: boolean | null; // has width=device-width
  noindex: boolean | null;
  robots_has_sitemap: boolean | null; // robots.txt names a Sitemap:
  sitemap_ok: boolean | null; // sitemap.xml parsed as <urlset> / <sitemapindex>
  script_count: number | null;
  html_kb: number | null;
  captured_at: string;
}

/** Which properties a page's Product JSON-LD carries (first Product node with the most properties). */
export interface ProductSchemaProps {
  name: boolean;
  image: boolean;
  description: boolean;
  sku: boolean;
  brand: boolean;
  offers_price: boolean;
  offers_price_currency: boolean;
  offers_availability: boolean;
  aggregate_rating: boolean;
  review: boolean;
  gtin: boolean; // gtin, gtin8, gtin12, gtin13 or gtin14 (mpn not counted)
}

/**
 * Deep technical / on-page / off-page read of one brand page from its raw HTML
 * (scripts/build-demo-round8.ts). Everything here is parsed from the captured
 * HTML, robots.txt and sitemap.xml; nothing is estimated. When the site refused
 * the request (`blocked`), every measured field is null and `http_status` says why.
 */
export interface SiteDeepAuditRow {
  brand_id: string;
  page: "home" | "plp" | "pdp";
  url: string;
  http_status: number | null; // null = reused capture whose status was not recorded (body was a full page)
  blocked: boolean; // the site refused automated access (e.g. 403 bot challenge)
  block_reason: string | null; // e.g. "HTTP 403 bot challenge (Cloudflare 'Just a moment')"
  source: string; // which capture the HTML came from, e.g. "capture 22 Dec 2026 19:10 UTC"
  // structured data (schema.org JSON-LD)
  jsonld_blocks: number | null; // <script type="application/ld+json"> count
  jsonld_types: string[]; // distinct @type values, sorted
  jsonld_errors: number | null; // blocks that failed to parse as JSON
  product: ProductSchemaProps | null; // null = no Product node
  breadcrumb: boolean | null;
  faq: boolean | null;
  organization: boolean | null;
  organization_logo: boolean | null;
  organization_same_as: number | null; // sameAs profile links on Organization
  website_search_action: boolean | null; // WebSite with potentialAction SearchAction (sitelinks search box)
  microdata_itemtypes: string[]; // schema.org itemtype values found as microdata, sorted
  // on-page
  title: string | null;
  title_len: number | null;
  meta_desc_len: number | null; // 0 = missing
  h1_count: number | null;
  h1_text: string[]; // up to 3, trimmed to 120 chars (scraped copy)
  h2_count: number | null;
  word_count: number | null; // visible text words outside script/style/nav/header/footer
  img_count: number | null;
  img_alt_pct: number | null; // % of <img> with non-empty alt
  internal_links: number | null; // <a href> to the same registrable host
  external_links: number | null;
  canonical: string | null;
  canonical_self: boolean | null; // canonical equals the fetched URL (ignoring query and trailing slash)
  hreflang: number | null;
  og_tags: number | null;
  og_image: boolean | null;
  twitter_tags: number | null;
  robots_meta: string | null; // content of <meta name="robots">, as found
  noindex: boolean | null;
  // technical
  html_kb: number | null;
  script_count: number | null; // <script> tags (inline + external)
  external_scripts: number | null; // <script src>
  third_party_script_hosts: string[]; // distinct hosts of <script src> outside the site's own domain, sorted
  render_blocking_css: number | null; // <link rel=stylesheet> in <head> without media=print / preload
  render_blocking_js: number | null; // <script src> in <head> without async / defer / type=module
  preconnect_hints: number | null; // <link rel=preconnect|dns-prefetch>
  viewport_ok: boolean | null;
  https: boolean;
  lang: string | null; // <html lang>
  // site-level (same on every page of a brand)
  robots_txt_status: number | null;
  robots_disallow_count: number | null; // Disallow lines for User-agent: *
  robots_sitemaps: number | null; // Sitemap: lines
  robots_blocks_ai_bots: string[]; // AI crawler user-agents (GPTBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot...) given Disallow: /
  sitemap_status: number | null;
  sitemap_kind: "index" | "urlset" | null;
  sitemap_children: number | null; // child sitemaps in an index
  sitemap_url_count: number | null; // URLs counted; null = children not fetched
  sitemap_url_count_note: string | null; // how the count was made, e.g. "sum of 6 child sitemaps"
  captured_at: string; // ISO
}

/**
 * AI chatbot market share for one country and month, from StatCounter Global
 * Stats (scripts/build-demo-round8.ts). StatCounter measures referral visits
 * from chatbots to the websites in its tracking network, not chatbot usage or
 * users; label it that way.
 */
export interface AiPlatformShareRow {
  platform: string; // as StatCounter names it ("ChatGPT", "Google Gemini", "Perplexity", ...)
  share_pct: number; // 0-100, as published
  month: string; // YYYY-MM
  partial: boolean; // true = the month was still running at capture
  region: string; // e.g. "India"
  source: string; // "StatCounter Global Stats, AI chatbot market share"
  source_url: string;
  captured_at: string; // ISO
}

// ---------------------------------------------------------------------------
// Keyword search volume (Google Keyword Planner) and this week on Instagram
// (supabase/migrations/004_week_keywords.sql; demo rows: scripts/build-demo-week.ts)
// ---------------------------------------------------------------------------

/** Which list a keyword came from: the client's seed keywords, a tracked brand's name, a category term, or a Google Trends related query. */
export type KeywordGroup = "seed" | "brand" | "category" | "trend";

/**
 * The SEO keyword universe in five tiers: the client's own brand and product
 * searches, generic category needs, product-type searches, the tracked
 * competitors' own brand and product searches (not "x vs client"), and shelf
 * rivals (untracked brands that take top shelf slots). Set from the tiered seed
 * list or the Keyword Planner round a row was exported in; when absent,
 * lib/insights/keywordTiers.ts derives it from the dataset.
 */
export type KeywordTier = "brand" | "generic" | "product" | "competitor" | "shelf-rival";

/**
 * Google Keyword Planner metrics for one keyword in one country (via Apify
 * memo23~keyword-metrics). `volume` is Google's average monthly searches
 * (Keyword Planner rounds into buckets: 880, 1,000, 1,300, ...); null when
 * Google returned no data. There is NO measured AI-assistant search volume:
 * any AI figure must be a labelled, user-adjustable scenario built on `volume`.
 * Primary key (client_id, keyword, captured_at).
 */
export interface KeywordVolumeRow {
  client_id: string;
  keyword: string; // lower-case, as requested: "protein bar"
  country: string; // "IN"
  language: string; // "en"
  volume: number | null; // avg monthly searches (last 12 months), null = no data
  monthly: { month: string; volume: number }[]; // "YYYY-MM", oldest first (last 24 months at most)
  cpc_usd: number | null; // Google's suggested CPC
  bid_low_usd: number | null; // top-of-page bid, low range
  bid_high_usd: number | null; // top-of-page bid, high range
  competition: "LOW" | "MEDIUM" | "HIGH" | null; // ad competition (advertisers bidding), not SEO difficulty
  competition_index: number | null; // 0-100
  difficulty: number | null; // keyword difficulty 0-100 (provider estimate)
  intent: "informational" | "navigational" | "commercial" | "transactional" | null;
  trend: "rising" | "falling" | "flat" | null; // provider's label
  mom_change_pct: number | null; // last month vs the month before, %
  qoq_change_pct: number | null; // %, provider's quarterly change
  yoy_change_pct: number | null; // %, provider's yearly change
  group: KeywordGroup;
  brand_id: string | null; // set when the keyword names a tracked brand (group "brand")
  captured_at: string; // ISO
  /** Keyword Planner's range when the account has no active spend ("1K – 10K"); `volume` is then null. Optional (scripts/import-keyword-planner.ts). */
  volume_range?: string | null;
  /** Where the row came from, e.g. "Keyword Planner export, 22 Dec 2026". Optional. */
  source?: string | null;
  /** Tier from the tiered seed list or the Keyword Planner round (scripts/import-keyword-tiers.ts, import-keyword-planner.ts). Optional. */
  tier?: KeywordTier | null;
  /**
   * true = a planned seed keyword not looked up in Keyword Planner yet: `volume`
   * is null and nothing is estimated. Cleared when an export with the keyword is
   * imported. These rows feed only the tier view (counts of what is missing).
   */
  not_measured?: boolean;
}

/** Instagram feed format: Reel (clips), carousel (Sidecar) or single image. */
export type IgWeekFormat = "reel" | "carousel" | "image";

/**
 * One Instagram post from the last two weeks of a tracked brand's grid
 * (apify~instagram-post-scraper, posts on/after the start of last week).
 * `is_collab` = posted by another account with the brand as co-author: count
 * separately, never as the brand's own output. Primary key shortcode.
 */
export interface IgWeekPostRow {
  shortcode: string;
  brand_id: string;
  owner_username: string; // the posting account (differs from the brand handle for collabs)
  is_collab: boolean;
  format: IgWeekFormat;
  posted_at: string; // ISO UTC
  likes: number | null; // null = hidden by the owner
  comments: number;
  plays: number | null; // reel plays; null for carousels / images
  caption: string; // first 500 chars
  hashtags: string[];
  url: string;
  image_path: string | null; // "/demo/<client>/week/p_<shortcode>.jpg" or a Storage URL; null when not captured
  image_hash?: string | null; // SHA-1 (hex) of the stored image bytes, set at ingest; null/absent when not hashed
  child_count: number; // carousel slides (0 otherwise)
  paid_partnership: boolean;
  coauthors: string[]; // co-author handles other than the owner
  captured_at: string;
}

/** A sticker or overlay seen on a story. */
export type IgStorySticker = "music" | "link" | "feed_post" | "mention" | "hashtag" | "location" | "poll" | "question" | "quiz" | "countdown" | "product" | "other";

/**
 * One story live on a tracked brand's profile at capture (stories last 24 h,
 * so this is a snapshot of one day, not a week). Instagram exposes NO public
 * story views: show count, cadence, format, stickers and links only.
 * Primary key id.
 */
export interface IgStoryRow {
  id: string;
  brand_id: string;
  taken_at: string; // ISO UTC
  media: "image" | "video";
  duration_s: number | null;
  has_link: boolean;
  link_url: string | null;
  stickers: IgStorySticker[]; // distinct kinds present
  music: boolean;
  paid_partnership: boolean;
  caption: string; // "" when none
  image_path: string | null; // "/demo/<client>/week/s_<id>.jpg" or a Storage URL; null when not captured
  captured_at: string;
}

/** Digital-shelf platform family: 10-30 minute quick commerce vs next-day marketplaces. */
export type ShelfChannel = "quick" | "ecom";

/**
 * One product in a platform's search results for a category query at one
 * delivery location and moment (quickcommerceapi~quickcommerce-prices,
 * mode=search, top N per platform per query). The digital shelf is
 * physical availability online: who is on the first screen, at what price,
 * with how much social proof. No sponsored flag is captured.
 * Primary key (client_id, platform, query, rank, captured_at).
 */
export interface ShelfRow {
  client_id: string;
  platform: string; // as captured, e.g. "BlinkIt", "Zepto", "Swiggy", "BigBasket", "Amazon", "Flipkart"
  channel: ShelfChannel;
  query: string; // the category search, e.g. "protein bar"
  rank: number; // 1-based position in that platform's results
  product_id: string | null;
  name: string; // listing title as shown (scraped copy)
  brand_id: string | null; // tracked brand matched from brand_raw / name; null = other brand
  brand_raw: string | null; // the platform's brand field as captured
  pack_text: string | null; // pack size text as captured ("350 g", "6 x 52g")
  grams: number | null; // total pack weight parsed from pack_text; null when not parseable or implausible
  price: number | null; // selling price, INR
  mrp: number | null; // INR
  discount_pct: number | null; // off MRP, 0-100
  available: boolean;
  inventory: number | null; // units in stock, when the platform shows it
  rating: number | null; // 0-5
  rating_count: number | null;
  eta: string | null; // delivery promise as shown ("10 mins", "Thu, 24 Dec")
  url: string;
  location: string; // human label, e.g. "HSR Layout, Bengaluru 560102"
  captured_at: string; // ISO
  /** Local product image (/demo/... or Storage URL), downloaded at build time; null = not downloaded. Never a platform CDN URL. */
  image_path?: string | null;
}

/** Reddit: which kind of item a row is. */
export type RedditKind = "post" | "comment";
/** Lexicon sentiment of one Reddit item (lib/shared/reddit-classify.ts). "neutral" = no lexicon hit. */
export type RedditSentiment = "pos" | "neg" | "mixed" | "neutral";
/** Keyword-rule themes (lib/shared/reddit-classify.ts documents every rule). */
export type RedditTheme = "protein_claim" | "listing_accuracy" | "freshness" | "price_value" | "taste" | "hostility" | "product_love";

/**
 * One public Reddit post or comment about a tracked brand (Apify
 * trudax~reddit-scraper-lite, keyword search). Public consumer opinion and
 * allegations, never verified fact. No usernames are stored, ever.
 * Primary key (id).
 */
export interface RedditRow {
  id: string; // Reddit fullname: "t3_..." post, "t1_..." comment
  brand_id: string; // the tracked brand the thread is about
  kind: RedditKind;
  thread_id: string; // the post's fullname ("t3_..."); a post's own id
  thread_title: string; // scraped title of the thread
  community: string; // "r/Fitness_India"
  text: string; // scraped body (post: title + body), first 2000 chars; usernames and u/ mentions removed
  upvotes: number;
  comments: number; // post: comment count; comment: direct replies
  created_at: string; // ISO UTC
  url: string; // the thread URL (link target for quotes)
  themes: RedditTheme[];
  sentiment: RedditSentiment;
  captured_at: string; // ISO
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
  /** Google Ads by platform (latest up to 30 per platform per brand). Stores default this to []. */
  googleAdCreatives: GoogleAdCreativeRow[];
  /** PageSpeed Insights runs, screenshots and technical SEO reads. Stores default these to []. */
  pageSpeed: PageSpeedRow[];
  siteShots: SiteShotRow[];
  siteAudits: SiteAuditRow[];
  /** Deep schema / on-page / technical read per brand page. Stores default this to []. */
  siteDeepAudits: SiteDeepAuditRow[];
  /** StatCounter AI chatbot market share by month for the client's country. Stores default this to []. */
  aiPlatformShare: AiPlatformShareRow[];
  /** Keyword Planner search volumes. Stores default this to []. */
  keywordVolumes: KeywordVolumeRow[];
  /** Instagram posts of the last two weeks (this week + last week) and stories live at capture. Stores default these to []. */
  igWeekPosts: IgWeekPostRow[];
  igStories: IgStoryRow[];
  /** Digital shelf: e-commerce and quick-commerce search results. Stores default this to []. */
  shelf: ShelfRow[];
  /** Reddit posts and comments about tracked brands. Stores default this to []. */
  reddit: RedditRow[];
  runs: RunRow[];
  notes: import("./notes").ClientNotes;
  /** Reference "today" for day counts (capture date). Insights never call Date.now(). */
  asOf: string; // YYYY-MM-DD
}
