/**
 * The Dashboard view model: everything one client page renders, built by
 * `buildDashboard(dataset)` in lib/insights and rendered by components/dashboard.
 *
 * Shape and values follow the approved prototype exactly. The reference
 * output for the demo dataset is data/demo/yogabar/golden.json: for every key
 * listed in GOLDEN_KEYS, buildDashboard(demo) must deep-equal golden.json.
 *
 * Conventions kept from the prototype:
 * - Display strings are pre-formatted ("185K", "0.07%", "46 days").
 * - Bar widths are CSS percentages in `w` ("62%").
 * - `c` / `fill` / `style` / `card` / `row` carry inline CSS fragments
 *   (e.g. "background: #F8E800"), so the UI stays a thin renderer.
 * - "client" means the brand being audited (Yoga Bar in the demo). Nothing in
 *   lib/insights may hard-code a brand name: read it from the dataset.
 */

export interface Insight {
  h: string; // headline
  p: string; // body
  c: string; // accent colour, e.g. "#F80060"
}

export interface Seg {
  k: string; // label
  p: string; // display value ("64%" or a count)
  w: string; // CSS width
  c: string; // CSS fragment, "background: #..."
  n?: number;
}

export interface Leg {
  k: string;
  c: string;
}

export interface Metric {
  l: string;
  v: string;
}

/** A creative: Instagram post (src "ig"), Meta ad ("meta") or Google ad ("google"). */
export interface Item {
  id: string;
  src: "ig" | "meta" | "google";
  brand: string; // brand name
  image: string;
  logo: string;
  kind: string; // "Reel" | "Carousel" | "Image" | Meta format | "Display"
  kindKey: string; // "reel" | "carousel" | "image" | "ad" | "gad"
  title: string;
  text: string;
  date: string;
  dateLabel: string;
  eng: number; // sort key: interactions (ig) or days live (ads)
  engLabel: string;
  likes?: number;
  comments?: number;
  vsMed?: number;
  vsLabel?: string;
  top: boolean;
  er?: string;
  link: string;
  linkLabel: string;
  channel: string;
  tags: string[];
  metrics: Metric[];
  plays?: number;
  hasPlays: boolean;
  playsLabel?: string;
  theme: string;
  owner?: string;
  collab?: boolean;
  posted?: string;
  dow?: string;
  hour?: number;
  hashtags: string;
  mentions: string;
  audio: string;
  slides?: number;
  comm: { t: string }[];
  isIG: boolean;
  isVideo: boolean;
  watchLabel: string;
  days?: number;
}

export interface BrandRef {
  b: string; // brand name (key)
  short: string;
  logo: string;
}

export interface Comp {
  brand: string;
  short: string;
  logo: string;
  handle: string;
  pos: string;
  followers: string;
  er: string;
  ppw: string;
  reels: string;
  meta: string;
  google: string;
  gdays: string;
  ai: string;
  me: boolean;
  card: string;
  row: string;
  better?: string;
  borrow?: string;
  weak?: string;
  watch?: string;
  topPlays?: string;
  topLabel?: string;
}

export interface H2HRow {
  l: string;
  yv: string; // client value
  cv: string; // competitor value
  yw: string;
  cw: string;
  lead: string;
  ls: string;
}

export interface SocialBlock {
  stats: { l: string; v: string; s: string }[];
  themes: { t: string; n: string; v: string; w: string }[];
  pulse: Seg[];
  pulseN: string;
  week: { d: string; n: string; h: string; c: string }[];
  timing: string;
  sample: string;
}

export interface BrandBar {
  short: string;
  logo: string;
  v: string;
  w: string;
  er: string;
  fill: string;
}

export interface MetaRow {
  short: string;
  logo: string;
  n: string;
  fmt: Seg[];
  dest: Seg[];
  cta: string;
  plat: string;
  age: string;
  fresh: string;
  old: string;
  me: boolean;
  row: string;
}

export interface Gstat {
  brand: string;
  short: string;
  logo: string;
  n: string;
  mix: string;
  days: string;
  since: string;
  w: string;
}

export interface Gmix {
  short: string;
  logo: string;
  seg: Seg[];
  n: string;
}

export interface AiAnswerView {
  engine: string;
  named: string;
  client: string; // "Yoga Bar named" | "Yoga Bar missing"
  clientStyle: string;
  excerpt: string;
  sources: string;
}

export interface Qrow {
  i: number;
  q: string;
  cells: { label: string; style: string }[];
  hits: string;
  answers: AiAnswerView[];
}

export interface EngineScore {
  name: string;
  hits: number;
  of: number;
  pct: number;
  first: number;
  w: string;
}

export interface Sov {
  brand: string;
  short: string;
  logo: string;
  n: number;
  pct: string;
  w: string;
  fill: string;
  bold: string;
}

export interface Lost {
  q: string;
  eng: string;
  n: string;
  win: string;
  fix: string;
}

export interface InflRow {
  brand: string;
  short: string;
  logo: string;
  n: number;
  creators: number;
  speed: string;
  speedH: number;
  plays: string;
  playsN: number;
  med: string;
  medN: number;
  medF: string;
  paid: number;
  paidLabel: string;
  reach: string;
  reachN: number;
  cats: Seg[];
  tiers: Seg[];
  row: string;
  topCat: string;
  topCatN: number;
}

export interface InflStats {
  creators: number;
  posts: number;
  nano: string;
  paid: number;
  clientPlays: string;
  leaderX: string; // how many times more plays the top competitor's tags earned
  leader: string; // that competitor's short name
  shared: number;
  clientSpeed: string;
}

export interface CreatorView {
  u: string;
  name: string;
  ini: string;
  av: string;
  fol: string;
  folN: number;
  tier: string;
  cat: string;
  catDot: string;
  brands: string;
  brandList: string[];
  plays: string;
  playsN: number;
  ratio: string;
  ratioN: number;
  paid: string;
  paidStyle: string;
  link: string;
  post: string;
  cap: string;
  tagsClient: boolean;
  why?: string;
}

/** Sections that are not in the prototype's DATA object (they were inline HTML there). */
export interface ClientView {
  slug: string;
  name: string; // "Yoga Bar"
  short: string;
  logo: string;
  handle: string; // "@yogabars.in"
  colors: { primary: string; accent: string };
  asOf: string; // YYYY-MM-DD
  asOfLabel: string; // "21 Dec 2026"
  sources: string; // footer line
}

export interface StatTile {
  l: string;
  v: string;
  s: string;
  tone: "good" | "bad" | "neutral" | "accent";
}

export interface OverviewView {
  headline: { badge: string; title: string; accent: string; body: string };
  stats: StatTile[]; // hero tiles (AI answers, IG engagement, Meta ads, Google ads)
  winning: { v: string; t: string }[];
  losing: { v: string; t: string }[];
}

export interface WebView {
  /** Catalogue tiles from the website scan (product count). No company financials. */
  catalog: StatTile[];
  site: StatTile[]; // scripts, images, HTML KB, response time
  martech: { name: string; role: string }[];
  domain: string;
}

export interface PlanView {
  rows: { area: string; color: string; evidence: string; move: string; kpi: string; target: string; service: string }[];
  roadmap: { days: string; title: string; items: string[] }[];
}

// ---------------------------------------------------------------------------
// SEO & search screen (Dashboard.seo, built by lib/insights/seo.ts)
// Sources: Google India page one (serpQueries/serpResults) and Google Trends
// (trendSeries/trendRegions/trendQueries). Trends values are relative interest
// 0-100, never search volumes: label them that way in the UI.
// ---------------------------------------------------------------------------

/** Who a page-one result belongs to. client/competitor = a tracked brand's domain. */
export type SerpKind = "client" | "competitor" | "marketplace" | "publisher" | "other";

/** One of the top three organic results for a keyword. */
export interface SerpTop {
  pos: number; // 1, 2, 3
  domain: string;
  title: string;
  url: string;
  brandShort: string | null; // tracked brand short name when the domain is a brand's
  kind: SerpKind;
}

/** Where one tracked brand ranks for one keyword. */
export interface BrandRank {
  brand: string; // BrandRow.name
  short: string;
  logo: string;
  me: boolean; // the client
  rank: number | null; // best organic position on page one; null = not on page one
  url: string | null; // the ranking URL
  label: string; // "#3" or "Not on page 1"
}

/** A compact weekly interest line (Google Trends) with its momentum. */
export interface TrendSpark {
  term: string; // the Trends term the line comes from (may be a head term of the keyword)
  points: number[]; // weekly 0-100 values, oldest first
  labels: string[]; // week labels aligned with points
  avg: number; // mean of points, integer
  peak: { label: string; value: number };
  /** (mean of last 8 complete weeks / mean of the 8 before - 1) * 100, integer; null when not enough weeks or the prior mean is 0. */
  momentum: number | null;
  momentumLabel: string; // "+12%", "-4%", "n/a"
}

/** Opportunity score for a keyword, with the inputs shown so the number is traceable. */
export interface OpportunityScore {
  score: number; // 0-100
  label: "High" | "Medium" | "Low";
  inputs: { l: string; v: string; pts: number }[]; // e.g. { l: "Client rank", v: "Not on page 1", pts: 40 }
  note: string; // one plain sentence on what to do
}

export interface SeoKeywordRow {
  keyword: string;
  searchUrl: string; // Google search URL for the keyword (country from client)
  ranks: BrandRank[]; // one per tracked brand, client first, then BrandRow.sort
  clientRank: number | null;
  bestCompetitor: { short: string; rank: number } | null; // best-ranked competitor on page one
  top3: SerpTop[];
  /** Every organic result on page one, in position order (top3 is its first three). */
  page1?: SerpTop[];
  owners: { kind: SerpKind; n: number }[]; // page-one results by kind (counts)
  results: number; // organic results on page one
  paa: string[]; // People also ask
  related: string[]; // Related searches
  aiOverview: { shown: boolean; namesClient: boolean; brandsNamed: string[] }; // brand short names named in Google's AI Overview
  trend: TrendSpark | null; // when the keyword or its head term has a Trends series
  opportunity: OpportunityScore;
  /** Page one is mostly about something outside the category (e.g. a same-named app): flag it, draw no conclusions. */
  offTopic?: boolean;
}

/** A related query from Google Trends. */
export interface TrendQueryView {
  term: string; // the series it came from
  query: string;
  value: number;
  label: string; // "Breakout", "+400%", "100"
  breakout: boolean;
  brandShort: string | null; // tracked brand named in the query ("yoga bar oats" -> client short)
  w: string; // CSS width relative to the list's max (for bars)
}

export interface TrendTermView {
  term: string;
  spark: TrendSpark;
  states: { region: string; code: string; v: number; w: string }[]; // top states, highest first
  rising: TrendQueryView[];
  top: TrendQueryView[];
}

/** Brand-vs-brand Google search interest (one Trends comparison on a shared scale). */
export interface BrandInterestView {
  series: {
    term: string; // as searched: "yoga bar"
    brand: string | null; // BrandRow.name when the term is a tracked brand
    short: string;
    logo: string;
    me: boolean;
    color: string; // line colour (client primary for the client)
    avg: number; // Google's average over the period
    share: string; // avg / sum of avgs, "22%"
    momentum: number | null;
    momentumLabel: string;
  }[];
  points: { date: string; label: string; values: number[] }[]; // values align with series
  leader: string; // short name with the highest average
  states: { region: string; code: string; values: number[]; leader: string }[]; // per state, values align with series
  note: string; // "Relative interest on one 0-100 scale, not search volumes"
}

export interface SeoView {
  empty: boolean; // true when there is no SERP and no Trends data
  headline: { title: string; body: string };
  stats: StatTile[]; // hero tiles: keywords on page one, #1 positions, top-3 share, breakouts
  keywords: SeoKeywordRow[];
  /** Brand page-one share across all keywords. */
  sov: { brand: string; short: string; logo: string; me: boolean; page1: number; top3: number; first: number; of: number; w: string; fill: string }[];
  /** Domains that hold page one, most results first (marketplaces, publishers, brands). */
  domains: { domain: string; kind: SerpKind; brandShort: string | null; n: number; top3: number; best: number; w: string }[];
  trends: TrendTermView[];
  breakouts: TrendQueryView[]; // rising queries across all terms, Breakout first then by value
  brandInterest: BrandInterestView | null;
  paa: { q: string; keyword: string }[]; // de-duplicated People also ask questions
  insights: Insight[];
  method: { opportunity: string; momentum: string; kinds: string };
  sources: string; // "Google India page one (desktop, English) and Google Trends, India, past 12 months; pulled 22 Dec 2026 via Apify"
  asOfLabel: string; // "22 Dec 2026"
}

// ---------------------------------------------------------------------------
// Good-fit influencers (Dashboard.goodFit, built by lib/insights/prospects.ts)
// Creators found via the client's discovery hashtags who have not tagged any
// tracked brand. Rendered by components/dashboard/GoodFit.tsx.
// ---------------------------------------------------------------------------

export type ProspectTier = "nano" | "micro" | "mid" | "macro";

/** Tier labels by follower count. */
export const PROSPECT_TIERS: { k: ProspectTier; label: string; min: number }[] = [
  { k: "nano", label: "Nano <10K", min: 0 },
  { k: "micro", label: "Micro 10-100K", min: 10_000 },
  { k: "mid", label: "Mid 100K-1M", min: 100_000 },
  { k: "macro", label: "Macro 1M+", min: 1_000_000 },
];

export interface ProspectThumb {
  src: string; // local/stored image path
  url: string; // the Instagram post
  kind: string; // "Reel" | "Carousel" | "Image"
  plays: string | null; // "12.4K" for videos
  likes: string; // "1.2K" or "Hidden"
  caption: string; // first ~120 chars
}

export interface ProspectView {
  u: string; // username
  name: string;
  ini: string; // initials fallback when there is no picture
  link: string; // https://www.instagram.com/<u>/
  pic: string | null;
  thumbs: ProspectThumb[]; // up to 3 recent posts with stored images
  bio: string;
  category: string | null; // Instagram category ("Digital creator")
  verified: boolean;
  isBusiness: boolean;
  followers: number;
  followersLabel: string; // "223K"
  tier: ProspectTier;
  tierLabel: string; // "Mid 100K-1M"
  niche: string; // "Recipes" | "Fitness" | "Nutrition & health" | ... (read from bio, category and captions)
  nicheDot: string; // colour
  /** Median (likes + comments) of recent posts / followers * 100; null with no usable posts. */
  er: number | null;
  erLabel: string; // "2.4%"
  medPlays: number | null; // median plays of recent videos
  medPlaysLabel: string;
  postsPerWeek: number | null;
  postsPerWeekLabel: string;
  sampleN: number; // recent posts used for er / medPlays
  fit: number; // 0-100
  fitLabel: "Strong fit" | "Good fit" | "Worth a look";
  fitReasons: { t: string; pts: number }[]; // each traceable to the data: "3 of 12 recent posts are high-protein recipes"
  flags: { t: string; tone: "good" | "bad" | "neutral" }[]; // "Mentions @thewholetruthfoods in recent posts", "Business account"
  discoveredVia: string[]; // hashtags (no #)
  /** Why the creator sits in the collapsed "Also seen" list (fit below 40, outside the client's country); absent for the main list. */
  alsoSeen?: string;
  surfaced: {
    url: string;
    thumb: string | null;
    hashtag: string;
    plays: string | null;
    likes: string;
    caption: string;
    dateLabel: string; // "12 Dec 2026"
  } | null;
}

export interface GoodFitView {
  empty: boolean;
  prospects: ProspectView[]; // sorted by fit, highest first
  filters: {
    tiers: { k: ProspectTier; label: string; n: number }[];
    niches: { k: string; label: string; n: number; dot: string }[];
    hashtags: { k: string; label: string; n: number }[]; // "#overnightoats"
    sorts: { k: "fit" | "er" | "followers" | "plays"; label: string }[];
  };
  stats: StatTile[];
  insights: Insight[];
  method: { er: string; fit: string; tiers: string; excluded: string };
  source: string; // "Instagram reels for 6 hashtags and their owners' profiles, pulled 22 Dec 2026 via Apify"
}

// ---------------------------------------------------------------------------
// Shared pieces for the Google Ads, Site and Share-of-attention views
// (Dashboard.gads / .site / .attention; NOT in GOLDEN_KEYS).
//
// Genericity: lib/insights/golden.test.ts renames the client and a competitor
// and fails if an old name survives anywhere except under free-text keys
// (text, title, t, q, cap, excerpt, link, ...). So: scraped copy (ad headlines,
// page titles, quoted evidence) goes under `title` / `text` / `t`; everything
// else is built from BrandRow fields.
// ---------------------------------------------------------------------------

export type Level = "low" | "medium" | "high";

/** Where a number comes from: measured from the data, or an analyst/expert judgement. */
export type SourceTag = "measured" | "estimate";

/** A brand as a chart series. */
export interface BrandSeries {
  brand: string; // BrandRow.name
  short: string;
  logo: string;
  me: boolean; // the client
  color: string; // series colour (client primary for the client, a neutral SERIES colour otherwise)
}

/** A prescriptive move: do X -> expected outcome Y. */
export interface Action {
  title: string; // short imperative: "Put COD + price in every Search headline"
  why: string; // the evidence, one line, with numbers from the data
  do: string; // the concrete step
  outcome: string; // expected result, hedged ("more clicks from price shoppers"); never an invented number
  effort: Level;
  impact: Level;
  /** The number behind this action, when the builder has one (else the tab shows its headline metric). */
  proof?: { label: string; them: string; us: string; leader: string; usLabel?: string };
  /** Dedupe key shared with the same idea on other tabs ("meta:volume", "kw:whey protein"). */
  topic?: string;
}

/** A website fix (Site screen). */
export interface Fix {
  title: string;
  evidence: string; // "Mobile LCP 4.1 s (lab) vs 1.9 s for <competitor>"
  do: string;
  outcome: string;
  impact: Level;
  effort: Level;
  source: SourceTag;
  page?: SitePageKey; // the page it applies to, when one
  /** The number behind this fix ("Schema types 3/10 vs Whole Truth 6"), when the builder has one. */
  proof?: { label: string; them: string; us: string; leader: string; usLabel?: string };
}

/** A share of a whole (one brand within a channel), shares sum to 100 per channel. */
export interface ShareCell extends BrandSeries {
  n: number; // raw count / value behind the share
  v: string; // display of the raw value ("12 ads", "3 of 16 keywords")
  pct: number; // 0-100, integer, largest-remainder rounded so a channel sums to 100 (0 when the channel is empty)
  label: string; // "22%"
  w: string; // CSS width relative to 100% ("22%")
}

// ---------------------------------------------------------------------------
// Google Ads by platform (Dashboard.gads, lib/insights/gads.ts, rows: googleAdCreatives)
// Source: Google Ads Transparency Center, India, platform filters SEARCH /
// YOUTUBE / SHOPPING, latest up to 30 per platform per brand (capped
// samples, not totals). No spend, impressions or campaign type.
// ---------------------------------------------------------------------------

export type GadPlatformKey = "SEARCH" | "YOUTUBE" | "SHOPPING";
export type GadFormatKey = "TEXT" | "IMAGE" | "VIDEO";

export interface GadCount {
  k: string; // platform or format key
  label: string; // "Search", "YouTube", "Shopping" / "Text", "Image", "Video"
  n: number;
  pct: number; // share of the brand's sampled creatives, integer
  w: string; // CSS width
  capped?: boolean; // platform pull hit the 30 cap: real count is higher ("30+")
  display: string; // "30+", "12"
}

export interface GadBrandTotals extends BrandSeries {
  n: number; // unique creatives in the sample
  display: string; // "37" or "37+" when any platform was capped
  capped: boolean;
  byPlatform: GadCount[]; // SEARCH, YOUTUBE, SHOPPING order; a creative can count in several
  byFormat: GadCount[]; // TEXT, IMAGE, VIDEO order; sums to n
  medDays: number | null; // median served days
  maxDays: number;
  alwaysOn: number; // creatives served >= ALWAYS_ON_DAYS (see method)
  burst: number; // creatives served <= BURST_DAYS
  live: number; // last shown within 7 days of asOf
  newestLabel: string; // first_shown of the newest creative, "9 Dec 2026"
  empty: boolean; // no creatives found (e.g. brand runs no Google ads)
  emptyReason?: string; // "No ads found on its domains in the Transparency Center"
}

/** Served-days distribution per brand. */
export interface GadLongevity {
  buckets: { k: string; label: string; min: number; max: number | null }[]; // e.g. "1-7d", "8-30d", "31-90d", "91-365d", "1y+"
  rows: (BrandSeries & { counts: number[]; segs: Seg[]; alwaysOnPct: string; burstPct: string })[];
  note: string; // "Days served as Google reports them; burst = <= 14 days, always-on = 90+ days"
}

/** Creatives first shown per month, per brand (recency / launch cadence). */
export interface GadTimeline {
  months: { k: string; label: string }[]; // k "2026-06", label "Jun 26"; oldest first
  rows: (BrandSeries & { counts: number[] })[]; // counts align with months
  max: number; // largest single count (for bar scaling)
  note: string;
}

export interface GadCreativeView {
  id: string; // creative_id
  brand: string;
  short: string;
  logo: string;
  me: boolean;
  format: GadFormatKey;
  formatLabel: string;
  platforms: GadPlatformKey[];
  platformLabels: string[];
  image: string | null; // local /demo/... preview; null for text ads (render the copy as a search-ad card)
  title: string; // headline (scraped)
  text: string; // description (scraped)
  cta: string | null;
  dest: string | null; // landing host + path, "yogabars.in/collections/plant-protein"
  days: number;
  daysLabel: string; // "193 days"
  firstLabel: string; // "17 Dec 2025"
  lastLabel: string;
  live: boolean;
  link: string; // Transparency Center library URL
  video: string | null; // YouTube watch URL (link out only)
  variations: number;
  themes: string[]; // GadTheme.k values matched in the copy
}

/** A message / offer theme found in ad copy (search ads first of all). */
export interface GadTheme {
  k: string; // "discount" | "cod" | "protein_grams" | "price" | "free_shipping" | "no_sugar" | ...
  label: string; // "Discounts & % off"
  total: number; // creatives using it, all brands
  byBrand: (BrandSeries & { n: number; pct: number; label: string; w: string })[]; // pct of that brand's text creatives
  clientN: number;
  leader: string; // short name of the brand that uses it most (by pct)
  examples: { short: string; t: string }[]; // up to 3 headlines quoting it
}

export interface GoogleAdsView {
  empty: boolean;
  headline: { title: string; body: string };
  stats: StatTile[]; // 4 hero tiles
  brands: GadBrandTotals[]; // client first, then BrandRow.sort
  platforms: { k: GadPlatformKey; label: string; n: number }[]; // totals across brands
  formats: { k: GadFormatKey; label: string; n: number }[];
  longevity: GadLongevity;
  timeline: GadTimeline;
  gallery: GadCreativeView[]; // all creatives, client first then longest-served
  themes: GadTheme[]; // most used first
  insights: Insight[];
  actions: Action[]; // prescriptive: do X -> outcome Y
  notes: string[]; // honesty notes: cap, no spend/impressions/PMax labels, platform filter caveat, brands with no ads
  method: { alwaysOn: string; burst: string; themes: string };
  source: string; // "Google Ads Transparency Center, India, pulled 22 Dec 2026; latest up to 30 per platform per brand"
}

// ---------------------------------------------------------------------------
// Website: speed, screenshots, technical SEO (Dashboard.site, lib/insights/site.ts,
// rows: pageSpeed, siteShots, siteAudits). PageSpeed = Google's official API
// (lab = Lighthouse simulation, field = Chrome UX Report real users).
// ---------------------------------------------------------------------------

export type SitePageKey = "home" | "plp" | "search" | "pdp";
export type CheckState = "pass" | "warn" | "fail" | "na";
export type MetricState = "good" | "ni" | "poor" | "na"; // Google thresholds: good / needs improvement / poor

export interface LhScores {
  perf: number | null; // 0-100; null = "n/a" (audit failed or not run)
  a11y: number | null;
  bp: number | null;
  seo: number | null;
}

export interface CwvMetric {
  k: "lcp" | "inp" | "cls" | "fcp" | "ttfb" | "tbt" | "si";
  label: string; // "LCP"
  n: number | null; // ms, or unitless for CLS
  v: string; // "2.4 s", "0.04", "n/a"
  state: MetricState;
}

export interface SiteScorecard extends BrandSeries {
  url: string; // home page scored
  domain: string;
  blocked: boolean; // site refused automated capture
  mobile: LhScores; // home page
  desktop: LhScores;
  lab: CwvMetric[]; // mobile home lab metrics (LCP, TBT, CLS, FCP, SI)
  field: CwvMetric[]; // real-user metrics (LCP, INP, CLS, FCP, TTFB); [] when Google has no field data
  fieldOverall: string | null; // "FAST" | "AVERAGE" | "SLOW"
  fieldNote: string; // "Real users, last 28 days (Chrome UX Report)" / "No real-user data for this URL"
  pages: { page: SitePageKey; label: string; url: string; mobile: LhScores | null; desktop: LhScores | null }[];
  topOpportunities: { t: string; savings: string }[]; // mobile home, biggest savings first (scraped PSI titles under `t`)
  note?: string; // legacy domain note, n/a explanation
}

export interface SiteShotView extends BrandSeries {
  page: SitePageKey;
  pageLabel: string; // "Home", "Product listing", "Search: protein bar", "Product page"
  device: "desk" | "mob";
  fold: string | null; // local /demo/... path
  full: string | null;
  url: string;
  blocked: boolean;
}

export interface CheckDef {
  k: string; // "title" | "meta_desc" | "h1" | "canonical" | "og" | "jsonld" | "img_alt" | "lazy" | "viewport" | "sitemap" | "hreflang" | ...
  label: string; // "Meta description"
  why: string; // one line: why it matters
}

export interface CheckMatrix {
  checks: CheckDef[];
  rows: (BrandSeries & { cells: { k: string; state: CheckState; v: string }[]; pass: number; of: number })[]; // cells align with checks
  note: string; // which pages were read, MuscleBlaze-style blocked note
}

export interface SchemaMatrix {
  types: string[]; // JSON-LD @types found on any brand, most common first
  rows: (BrandSeries & { has: boolean[]; n: number; blocked: boolean })[]; // has aligns with types
  note: string;
}

/** Client vs competitors on one dimension. */
export interface SiteH2H {
  k: "speed" | "search" | "plp" | "ux" | "tech" | "schema";
  label: string; // "Speed", "Search", "Product listing", "UI/UX", "Technical SEO", "Schema"
  source: SourceTag;
  sourceLabel: string; // "Measured" | "Expert review, estimate"
  clientScore: number | null; // 0-100 on this dimension
  rows: (BrandSeries & { score: number | null; label: string; w: string })[]; // every brand, client first
  verdict: "ahead" | "behind" | "level" | "na";
  theyBetter: { short: string; t: string }[]; // what a competitor does better, with the evidence
  weBetter: { t: string }[]; // what the client does better
}

export interface SiteView {
  empty: boolean;
  headline: { title: string; body: string };
  stats: StatTile[];
  pages: { k: SitePageKey; label: string }[];
  scorecards: SiteScorecard[]; // client first
  shots: SiteShotView[];
  checks: CheckMatrix;
  schema: SchemaMatrix;
  h2h: SiteH2H[];
  fixes: Fix[]; // prescriptive, highest impact first
  insights: Insight[];
  notes: string[]; // n/a audits, legacy domains, blocked site, estimate labels
  method: { scores: string; cwv: string; checks: string; estimate: string };
  source: string;
}

// ---------------------------------------------------------------------------
// Share of attention (Dashboard.attention, lib/insights/attention.ts)
// One share per brand per channel, from rows the dataset already holds:
// googleAdCreatives (Search / YouTube / Shopping), metaAds, serpResults
// (organic top 3), igPosts / igProfiles (Instagram engagement), aiAnswers.
// ---------------------------------------------------------------------------

export type AttentionChannelKey = "gsearch" | "youtube" | "shopping" | "meta" | "organic" | "instagram" | "ai";

export interface AttentionChannel {
  k: AttentionChannelKey;
  label: string; // "Google Search ads"
  basis: string; // what is counted: "Search ads in sample (latest up to 30 per brand)"
  source: SourceTag;
  total: number;
  shares: ShareCell[]; // every brand, client first; pct sums to 100 (all 0 when empty)
  leader: string; // short name with the biggest share ("" when empty)
  clientPct: number;
  clientRank: number | null; // 1 = biggest share
  empty: boolean;
  note?: string; // cap / sample caveat
}

export interface AttentionView {
  empty: boolean;
  headline: { title: string; body: string };
  channels: AttentionChannel[];
  /** Equal-weight average of the non-empty channel shares per brand (sums to 100). */
  blended: (ShareCell & { rank: number })[];
  blendedNote: string; // "Equal-weight average of 7 channel shares. An index, not an audience number."
  gaps: { k: AttentionChannelKey; label: string; clientPct: number; leader: string; leaderPct: number }[]; // biggest client gaps first
  insights: Insight[];
  actions: Action[];
  notes: string[];
  source: string;
}

// ---------------------------------------------------------------------------
// This week on Instagram, keyword search volume, and the brand-vs-brand
// scoreboard (Dashboard.week / .kw / .versus; NOT in GOLDEN_KEYS).
// Built by lib/insights/week.ts, keywords.ts, versus.ts from
// igWeekPosts / igStories / igProfiles, keywordVolumes / serpResults, and the
// other computed views. Same genericity rule as above: scraped captions and
// keyword-free copy go under `text` / `title` / `t`; brand names only from BrandRow.
// ---------------------------------------------------------------------------

/** A screen a card can deep-link to (components/dashboard/types.ts ScreenKey minus overview / locked). */
export type DeepLink = "content" | "ads" | "shelf" | "ai" | "seo" | "comp" | "infl" | "web" | "plan";

export type WeekFormatKey = "reel" | "carousel" | "image";

/** A 7-day window. Derived from the capture date of igWeekPosts (this week = the 7 days ending on it). */
export interface WeekWindow {
  from: string; // YYYY-MM-DD
  to: string; // YYYY-MM-DD, inclusive
  label: string; // "16–22 Dec"
}

/** One brand's numbers for one week (own posts only; collabs are counted separately). */
export interface WeekNumbers {
  posts: number; // own posts (reel + carousel + image)
  byFormat: Record<WeekFormatKey, number>;
  collabs: number; // posts by other accounts with the brand as co-author
  eng: number; // visible likes + comments on own posts
  plays: number; // reel plays on own posts
  avgEng: number | null; // eng / posts; null with no posts
  engPer1k: number | null; // avgEng per 1,000 followers; null without followers or posts
  /** eng without posts flagged unusual (see WeekPostView.unusual); the ranking uses this. */
  engClean?: number;
  /** Own posts flagged unusual. */
  unusual?: number;
}

export interface WeekBrandStat extends BrandSeries {
  followers: number | null; // igProfiles
  rank: number; // 1 = dominant this week (by the builder's ranking, see WeekView.rankBasis)
  thisWeek: WeekNumbers;
  lastWeek: WeekNumbers;
  /** Week-on-week % change, integer; null when last week is 0 / missing. */
  wow: { posts: number | null; eng: number | null; plays: number | null; avgEng: number | null };
  wowLabel: { posts: string; eng: string; plays: string; avgEng: string }; // "+40%", "-12%", "new", "n/a"
  collabEng: number; // likes + comments on this week's collabs (shown apart from own eng)
  stories: number; // stories live at capture (a 24-hour snapshot, not a weekly count)
  hiddenLikes: number; // own posts this week with likes hidden (their likes count as 0 in eng)
  bestFormat: WeekFormatKey | null; // format with the highest avg engagement this week
}

/** One post as a visual card. */
export interface WeekPostView extends BrandSeries {
  shortcode: string;
  url: string;
  img: string | null; // "/demo/..." or Storage URL; null when no thumbnail
  format: WeekFormatKey;
  formatLabel: string; // "Reel", "Carousel (6)", "Image"
  postedAt: string; // ISO
  dayLabel: string; // "Sat 20 Dec"
  thisWeek: boolean;
  collab: boolean;
  owner: string; // posting handle (no @)
  paid: boolean;
  likes: number | null; // null = hidden
  comments: number;
  plays: number | null;
  eng: number; // visible likes + comments
  engPer1k: number | null; // eng per 1,000 brand followers
  multiple: number | null; // eng / the brand's own median eng over both weeks, 1 dp; null when the median is 0
  multipleLabel: string; // "34x median", "n/a"
  metricLabel: string; // headline metric for the card: "744K plays", "1.9K likes"
  text: string; // caption (scraped, quoted as-is)
  /** >= 20x the brand's median and comments under 0.1% of likes: set aside from rankings (a creative to study, not proof). */
  unusual?: boolean;
}

/** The brand that won the week, with the reason in plain words. */
export interface WeekDominant extends BrandSeries {
  title: string; // "<Brand> owned the week"
  reason: string; // "Most engagement (25.1K) and the biggest reel (744K plays)"
  stats: Metric[]; // 2-4 proof numbers
  post: WeekPostView | null; // its best post this week
}

/** Which format wins for one brand this week. */
export interface WeekFormatLeader extends BrandSeries {
  winner: WeekFormatKey | null;
  cells: { k: WeekFormatKey; label: string; posts: number; avgEng: number | null; avgLabel: string; best: boolean; w: string }[]; // w: CSS width vs the row max
}

export interface WeekStoryThumb {
  id: string;
  img: string | null;
  at: string; // ISO taken_at
  timeLabel: string; // "13:39"
  media: "image" | "video";
  stickers: string[]; // sticker kinds
  hasLink: boolean;
}

export interface WeekStoryBrand extends BrandSeries {
  n: number; // stories live at capture
  video: number;
  image: number;
  withLink: number;
  withMusic: number;
  withFeedPost: number; // reshared feed posts
  stickers: { k: string; n: number }[];
  spanHours: number | null; // hours between the first and last story (cadence), 1 dp
  cadenceLabel: string; // "15 in 2 h", "1 story", "none live"
  thumbs: WeekStoryThumb[];
}

export interface WeekStoriesPanel {
  empty: boolean;
  capturedLabel: string; // "Live at 22 Dec, 15:00 UTC (last 24 h)"
  brands: WeekStoryBrand[]; // every brand, client first
  leader: string; // short name with the most stories ("" when none)
  note: string; // "Instagram shows no public story views: counts, cadence and stickers only."
}

export interface WeekView {
  empty: boolean;
  thisWeek: WeekWindow;
  lastWeek: WeekWindow;
  headline: { title: string; body: string };
  rankBasis: string; // how `rank` / dominant is decided, one line
  brands: WeekBrandStat[]; // client first, then BrandRow.sort
  dominant: WeekDominant | null;
  formats: WeekFormatLeader[]; // one per brand
  formatTotals: { k: WeekFormatKey; label: string; posts: number; avgEng: number | null; avgLabel: string }[]; // all brands, this week
  outliers: WeekPostView[]; // this week, >= 2x the brand's median or top by engagement per follower, biggest first
  posts: WeekPostView[]; // every post this week (own + collab), newest first
  stories: WeekStoriesPanel;
  insights: Insight[];
  actions: Action[];
  notes: string[]; // samples, hidden likes, collabs counted apart
  source: string;
}

/** One keyword with Keyword Planner metrics, joined with page-one ranks where the keyword was also searched. */
export interface KeywordRowView {
  keyword: string; // lower-case search term
  group: "seed" | "brand" | "category" | "trend";
  groupLabel: string; // "Seed", "Brand term", "Category", "Trends query"
  brand: BrandSeries | null; // the tracked brand the keyword names (brand terms)
  volume: number | null; // avg monthly searches; null = Google had no data
  volumeLabel: string; // "110K", "no data"
  w: string; // CSS width vs the biggest keyword in the list
  cpc: number | null; // USD
  cpcLabel: string; // "$0.05", "n/a"
  competition: "LOW" | "MEDIUM" | "HIGH" | null; // ad competition
  competitionIndex: number | null;
  difficulty: number | null;
  intent: string | null;
  trend: "rising" | "falling" | "flat" | null;
  mom: number | null; // %
  yoy: number | null; // %
  yoyLabel: string; // "+82%", "n/a"
  spark: number[]; // monthly volumes, oldest first
  sparkMonths: string[]; // "YYYY-MM" aligned with spark
  /** Page-one top 3 for the keyword when it is in serpResults; [] when not searched. */
  top3: { pos: number; domain: string; short: string | null; me: boolean; color: string | null }[];
  serpTracked: boolean; // the keyword has page-one data
  clientRank: number | null; // client's best organic position on page one
  clientTop3: boolean;
  opportunity: boolean; // high volume and the client is not in the top 3
}

/** A group of related keywords (e.g. every "muesli" term) with total demand. */
export interface KeywordCluster {
  k: string; // stable id
  label: string; // head term: "muesli"
  keywords: number;
  volume: number; // sum of monthly volumes
  volumeLabel: string;
  share: number; // % of all keyword demand, integer
  w: string;
  top: { keyword: string; volume: number; volumeLabel: string }[]; // biggest first, up to 5
  clientTop3: number; // keywords in the cluster where the client is in the top 3 (of those with page-one data)
  tracked: number; // keywords in the cluster with page-one data
}

/** Monthly searches for a brand's own name and product terms: a brand-awareness proxy. */
export interface BrandDemand extends BrandSeries {
  volume: number; // sum over the brand's terms
  volumeLabel: string;
  share: number; // % of all tracked-brand search demand, integer
  w: string;
  rank: number;
  terms: { keyword: string; volume: number; volumeLabel: string }[]; // biggest first
  yoy: number | null; // volume-weighted yearly change of the brand's terms, integer %
  yoyLabel: string;
}

export interface KeywordOpportunity {
  keyword: string;
  volume: number;
  volumeLabel: string;
  intent: string | null;
  cpcLabel: string;
  leader: string | null; // short name / domain holding #1 when known
  clientRank: number | null;
  why: string;
  do: string;
  outcome: string;
}

/**
 * A labelled, user-adjustable scenario: "if X% of these searchers also ask an
 * AI assistant". NOT a measurement: no AI-assistant search volume is
 * published for this market.
 */
export interface AiSearchScenario {
  label: string; // "Scenario, not measured"
  basis: number; // monthly Google searches the scenario applies to
  basisLabel: string;
  defaultPct: number; // default share assumption, e.g. 10
  minPct: number;
  maxPct: number;
  stepPct: number;
  defaultResult: number; // basis * defaultPct / 100, rounded
  defaultResultLabel: string;
  note: string; // why it is a scenario
}

export interface KeywordView {
  empty: boolean;
  headline: { title: string; body: string };
  capturedLabel: string; // "22 Dec 2026"
  total: { volume: number; volumeLabel: string; keywords: number; noData: number }; // total addressable monthly searches (non-brand)
  seedTotal: { volume: number; volumeLabel: string; keywords: number };
  rows: KeywordRowView[]; // biggest volume first
  clusters: KeywordCluster[];
  brandDemand: BrandDemand[]; // every brand, biggest first
  opportunities: KeywordOpportunity[];
  ai: AiSearchScenario;
  insights: Insight[];
  actions: Action[];
  notes: string[];
  source: string; // "Google Keyword Planner, India, English, avg monthly searches; via Apify, 22 Dec 2026"
}

export type VersusChannelKey = "instagram" | "meta" | "gads" | "organic" | "branded" | "ai" | "speed" | "attention";

/** One brand's value on one channel of the scoreboard. */
export interface VersusCell extends BrandSeries {
  v: number | null; // raw value; null = no data
  label: string; // "25.1K eng", "12 ads", "n/a"
  rank: number | null; // 1 = best on this channel
  winner: boolean;
  w: string; // CSS width vs the channel's best
}

export interface VersusChannel {
  k: VersusChannelKey;
  label: string; // "Instagram this week"
  basis: string; // what is compared, one line
  source: SourceTag;
  higherIsBetter: boolean;
  cells: VersusCell[]; // every brand, client first
  winner: string; // short name of the leader ("" when empty)
  clientRank: number | null;
  clientLabel: string;
  gapLabel: string; // "Leader has 3.2x", "You lead", ""
  screen: DeepLink;
  empty: boolean;
}

/** One competitor's biggest edge over the client, with proof and a picture. */
export interface VersusEdge extends BrandSeries {
  channel: VersusChannelKey;
  title: string; // "<Brand> gets 3x your reel plays"
  proof: { label: string; them: string; us: string }; // the metric side by side
  img: string | null; // a post thumbnail, ad preview or site screenshot ("/demo/...")
  imgKind: "post" | "ad" | "site" | "none";
  text: string; // caption / headline of the pictured item (scraped, quoted as-is)
  why: string;
  do: string;
  outcome: string;
  screen: DeepLink;
  screenLabel: string; // "See the content"
}

export interface VersusHero extends BrandSeries {
  title: string; // "<Brand> won this week"
  body: string;
  stat: Metric;
  img: string | null;
  text: string; // caption of the pictured post (scraped)
  screen: DeepLink;
}

export interface VersusView {
  empty: boolean;
  headline: { title: string; body: string };
  channels: VersusChannel[];
  record: { wins: number; losses: number; channels: number; winLabels: string[]; lossLabels: string[]; ties?: number; tieLabels?: string[] }; // wins need a clear margin; ties = shared #1 or a thin margin
  overall: (BrandSeries & { rank: number; wins: number; avgRank: number | null })[]; // brands by channels won
  edges: VersusEdge[]; // one per competitor
  hero: VersusHero | null; // this week's winner
  insights: Insight[];
  actions: Action[];
  notes: string[];
  source: string;
}

// ---------------------------------------------------------------------------
// Digital shelf: e-commerce and quick commerce (Dashboard.shelf; NOT in
// GOLDEN_KEYS). Built by lib/insights/shelf.ts from Dataset.shelf. The shelf
// is physical availability online (Ehrenberg-Bass): who shows up in the first
// results for a category search, at what price, with how much social proof.
// One location, one moment, top-N results only: label it that way.
// ---------------------------------------------------------------------------

export type ShelfChannelKey = "quick" | "ecom";

/** One brand's (or "others") share of the top-N positions in one slice. */
export interface ShelfShareCell {
  key: string; // brand name, or "others"
  short: string;
  me: boolean;
  color: string;
  logo: string; // "" for others
  n: number; // positions held
  share: number; // % of positions in the slice, integer
  w: string; // CSS width
}

export interface ShelfSlice {
  k: string; // platform name or query text
  label: string;
  channel: ShelfChannelKey | null; // set for platform slices
  positions: number; // total positions captured in the slice
  cells: ShelfShareCell[]; // tracked brands (client first) then others
  leader: string; // short name of the tracked brand with the most positions ("" when none)
  clientShare: number; // %
  topOther: { name: string; n: number; share: number } | null; // biggest untracked brand inside "others"
}

/** One tracked brand's shelf scorecard across every platform and query. */
export interface ShelfBrandStat extends BrandSeries {
  positions: number;
  share: number; // % of all positions captured
  shareLabel: string;
  first3: number; // slices (platform x query) where the brand holds a top-3 position
  first3Of: number; // slices captured
  first3Label: string; // "7 of 18"
  avgBestRank: number | null; // mean over slices where present of the brand's best rank, 1 dp
  avgBestRankLabel: string;
  pricePer100g: number | null; // median INR per 100 g over listings with a parseable pack size
  pricePer100gLabel: string; // "₹62 /100 g", "n/a"
  priceListings: number; // listings behind the median
  discount: number | null; // median discount % off MRP over listings
  discountLabel: string;
  rating: number | null; // review-count-weighted mean rating
  ratingLabel: string;
  reviews: number; // sum of rating counts
  reviewsLabel: string;
  outOfStock: number; // listings shown unavailable
  listings: number;
  platforms: number; // platforms where present
  rank: number; // by share of shelf
}

/** Brand x platform presence grid. */
export interface ShelfCoverageRow extends BrandSeries {
  cells: { platform: string; channel: ShelfChannelKey; n: number; best: number | null; label: string }[]; // label "#2 · 4"
  platforms: number;
}

/** Quick commerce vs e-commerce split for one brand. */
export interface ShelfChannelSplit extends BrandSeries {
  quick: number; // % share of quick-commerce positions
  ecom: number; // % share of marketplace positions
  quickLabel: string;
  ecomLabel: string;
}

/** A product listing as a compact card (no CDN images: brand logo only). */
export interface ShelfListingView extends BrandSeries {
  platform: string;
  query: string;
  rank: number;
  title: string; // listing name (scraped, quoted as-is)
  priceLabel: string;
  per100gLabel: string;
  discountLabel: string;
  ratingLabel: string;
  available: boolean;
  url: string;
}

/** One brand in a "who owns the first 3 slots" cell; untracked brands carry tracked=false and a neutral colour. */
export interface ShelfSlot {
  rank: number;
  name: string; // tracked short name, or the untracked brand as listed
  tracked: boolean;
  me: boolean;
  color: string;
  logo: string; // "" for untracked
  title: string; // listing title (scraped)
  available: boolean;
}

/** Platform x query cell of the first-3 grid. */
export interface ShelfFirst3Cell {
  platform: string;
  query: string;
  slots: ShelfSlot[]; // ranks 1-3 as captured
  clientBest: number | null; // client's best rank in the slice (any of top N)
  clientSlots: number; // client slots among the first 3
}

export interface ShelfFirst3Row {
  query: string;
  cells: ShelfFirst3Cell[]; // in platform order
  clientSlots: number; // client slots among all first-3 slots of this query
  slots: number; // first-3 slots captured for this query
  owner: string; // name holding the most first-3 slots of this query (tracked or not)
}

/** Price per 100 g and discount for one brand within one query (dot plot). */
export interface ShelfPricePoint extends BrandSeries {
  per100g: number | null;
  per100gLabel: string;
  discount: number | null;
  discountLabel: string;
  listings: number;
}

export interface ShelfPriceRow {
  query: string;
  points: ShelfPricePoint[]; // tracked brands present in the query (client first)
  others: { per100g: number | null; per100gLabel: string; discount: number | null; discountLabel: string; listings: number };
  max: number; // axis max for per-100 g (rounded up)
  maxDiscount: number; // axis max for discount %
}

/** A tracked-brand listing shown unavailable at capture. */
export interface ShelfStockFlag extends BrandSeries {
  platform: string;
  query: string;
  rank: number;
  title: string;
  url: string;
}

/** An untracked brand that holds shelf positions (the real shelf rival in some categories). */
export interface ShelfRival {
  name: string;
  positions: number;
  share: number; // % of all positions
  first3: number; // first-3 slots held
  queries: string[]; // queries where it appears, biggest first
}

/** Hero tile. */
export interface ShelfTile {
  label: string;
  value: string;
  sub: string;
  tone: "good" | "bad" | "neutral";
}

export interface ShelfView {
  empty: boolean;
  headline: { title: string; body: string };
  tiles: ShelfTile[]; // verdict hero tiles
  capturedLabel: string; // "Bengaluru, 22 Dec, top 15 search results"
  topN: number; // positions captured per platform per query
  platforms: { k: string; channel: ShelfChannelKey; label: string }[];
  queries: string[];
  brands: ShelfBrandStat[]; // client first, then sort
  byPlatform: ShelfSlice[];
  byQuery: ShelfSlice[];
  coverage: ShelfCoverageRow[];
  split: ShelfChannelSplit[];
  priceLeaders: ShelfListingView[]; // first listings per query (who sits at #1)
  socialProof: (BrandSeries & { reviews: number; reviewsLabel: string; rating: number | null; ratingLabel: string; w: string })[]; // by reviews, biggest first
  reviewLeaders: (ShelfListingView & { reviews: number; reviewsLabel: string; tracked: boolean; w: string })[]; // most-rated listings, any brand
  first3: ShelfFirst3Row[]; // per query, platform x first 3 slots
  price: ShelfPriceRow[]; // per query
  stock: ShelfStockFlag[]; // tracked listings shown unavailable, by rank
  rivals: ShelfRival[]; // biggest untracked brands on the shelf
  insights: Insight[];
  moves: Move[]; // team "Quick-commerce/Marketplace", screen "shelf"
  actions: Action[];
  notes: string[];
  source: string;
}

// ---------------------------------------------------------------------------
// Reddit consumer pulse (Dashboard.reddit; NOT in GOLDEN_KEYS). Built by
// lib/insights/reddit.ts from Dataset.reddit. Public consumer opinion and
// allegations, never verified fact. No usernames anywhere. Shares are
// upvote-weighted (an item counts max(1, upvotes)).
// ---------------------------------------------------------------------------

export type RedditThemeKey = "protein_claim" | "listing_accuracy" | "freshness" | "price_value" | "taste" | "hostility" | "product_love";
export type RedditSentimentKey = "pos" | "neg" | "mixed" | "neutral";

/** One sentiment slice, upvote-weighted. */
export interface RedditSentSlice {
  k: RedditSentimentKey;
  label: string; // "Negative"
  pct: number; // integer %, slices sum to 100
  w: string; // "34%" bar width
  c: string; // fill colour
}

/** A short excerpt (<= 160 chars) of a post or comment, linking to its thread. */
export interface RedditQuote {
  text: string; // scraped excerpt, username-free
  upvotes: number;
  upvotesLabel: string; // "183"
  sentiment: RedditSentimentKey;
  kind: "post" | "comment";
  community: string; // "r/Fitness_India"
  date: string; // "31 Oct 2025"
  url: string; // the thread
}

export interface RedditThemeView {
  k: RedditThemeKey;
  label: string; // "Protein & label claims"
  count: number; // posts + comments tagged
  upvotes: number;
  share: number; // % of all upvotes in the capture that sit on this theme (themes overlap; shares do not sum to 100)
  shareLabel: string;
  w: string; // bar width relative to the biggest theme
  net: number; // net sentiment, -100..100, upvote-weighted
  mix: RedditSentSlice[];
  quotes: RedditQuote[]; // 1-2, most upvoted first
}

export interface RedditThreadView {
  id: string;
  title: string; // scraped thread title
  community: string;
  upvotes: number;
  upvotesLabel: string;
  comments: number;
  date: string; // "22 Oct 2025"
  url: string;
  sentiment: RedditSentimentKey;
  themes: string[]; // theme labels
}

export interface RedditView {
  empty: boolean;
  brand: string; // the brand the threads are about (short name)
  posts: number;
  comments: number;
  communities: string[]; // by upvotes
  upvotes: number;
  netSentiment: number; // -100..100, upvote-weighted
  netLabel: string; // "-38"
  mix: RedditSentSlice[];
  themes: RedditThemeView[]; // biggest share first
  threads: RedditThreadView[]; // by upvotes
  verdict: string; // one line
  risk: {
    level: Level; // reputation risk: high when net sentiment is clearly negative on heavily upvoted threads
    label: string; // "High"
    line: string; // "Label trust and listing accuracy carry 44% of upvoted talk, net -61."
    top: { k: RedditThemeKey; label: string; shareLabel: string; net: number }[]; // 2-3 worst themes
    quote: RedditQuote | null; // most upvoted negative excerpt
  };
  moves: Move[]; // screen "content"
  capturedLabel: string; // "7 threads, 80 comments, captured 22 Dec 2026"
  notes: string[];
  source: string;
}

// ---------------------------------------------------------------------------
// Boardroom view (Dashboard.board) and per-tab verdicts (Dashboard.tabs).
// NOT in GOLDEN_KEYS. Built by lib/insights/board.ts and tabs.ts from the
// other computed views. Frameworks, named lightly in labels:
//  - Share of Search as a leading indicator of market share (Les Binet);
//  - Excess Share of Voice = SOV minus share of market (Binet & Field). SOV
//    here is a COUNT of ads and posts (no spend is public): label it so;
//  - mental vs physical availability (Byron Sharp / Ehrenberg-Bass): the
//    digital shelf is physical availability online.
// Outcomes are stated in searches, rank, share or load time; never rupees.
// ---------------------------------------------------------------------------

/** The Schbang team that would implement a move. */
export type SchbangTeam =
  | "SEO"
  | "Performance marketing"
  | "Social"
  | "Tech/Web"
  | "Influencer"
  | "AI search/GEO"
  | "Quick-commerce/Marketplace"
  | "Community";

/** One implementable move: gap -> proof -> do -> metric moved. */
export interface Move {
  id: string; // stable slug
  title: string; // short imperative
  gap: string; // what rivals do that the client does not, one line
  proof: { label: string; them: string; us: string; leader: string; usLabel?: string }; // the number side by side; usLabel replaces "You" when the right cell is not the client's own value
  do: string; // the concrete step
  outcome: string; // the metric it moves, hedged; never an invented number, never rupees
  timeToImpact: string; // "2-4 weeks", "1 quarter"
  effort: Level;
  impact: Level;
  team: SchbangTeam;
  screen: DeepLink;
  /** Dedupe key: one idea, one move across the Overview and every tab ("meta:volume", "kw:whey protein"). */
  topic?: string;
  /** The rule behind `impact`, one line ("High: 100K+ searches a month addressable"). */
  impactBasis?: string;
  /** What happens after the client says yes: the first output. [NEED: Schbang confirm] until the agency words it. */
  nextStep?: string;
  /** Extra teams that run part of the move. */
  alsoTeams?: SchbangTeam[];
}

/** A fact with its source and date, for the "what you defend" and "if nothing changes" strips. */
export interface BoardFact {
  h: string; // the fact, one line, with its number
  source: string; // "Google Keyword Planner, 22 Dec 2026"
  screen: DeepLink;
}

/** A keyword where no tracked brand and no marketplace holds Google's top 3. */
export interface WhiteSpaceKeyword {
  keyword: string;
  volume: number;
  volumeLabel: string;
  holders: string[]; // top-3 domains
}

/** The single biggest threat, picked by rule (see BoardView.threat). */
export interface BoardThreat extends BrandSeries {
  h: string; // observed facts, one line
  facts: string[]; // 2-3 observed facts with numbers
  question: string; // the implication, framed as a question
  rule: string; // how this rival was picked
}

/** One brand's share on one market-share proxy. */
export interface ProxyCell extends BrandSeries {
  share: number; // %, integer
  label: string; // "34%"
  rank: number;
  w: string;
}

export interface ShareProxy {
  k: "search" | "voice" | "ai" | "shelf";
  label: string; // "Share of Search"
  basis: string; // what is counted, one line
  source: SourceTag;
  cells: ProxyCell[]; // every brand, client first
  leader: string; // short name
  clientShare: number;
  empty: boolean;
}

/** Share of Search trend from brand-term monthly volumes. */
export interface ShareTrend {
  months: string[]; // "YYYY-MM", oldest first (up to 12)
  series: (BrandSeries & { values: number[] })[]; // share % per month, aligned with months
  clientChange: number | null; // percentage points: last-3-month average minus first-3-month average
  clientChangeLabel: string; // "+7 pts", "n/a"
  changeBasis?: string; // "3-month average vs a year earlier"
  peak?: number; // client's highest monthly share in the window
  peakMonth?: string; // "YYYY-MM"
  latest?: number; // client's latest monthly share
}

/** Share of Voice vs Share of Search per brand (Excess Share of Voice). */
export interface SovVsSos extends BrandSeries {
  sov: number; // % of counted ads + posts
  sos: number; // % of brand-term searches
  excess: number; // sov - sos, percentage points
  excessLabel: string; // "+12 pts"
  quadrant: "investing" | "efficient" | "under-investing" | "at-risk"; // high/low SOV x high/low SOS vs the field mean
  quadrantLabel: string;
}

export interface DemandCapture {
  empty: boolean;
  categorySearches: number; // monthly non-brand searches in the tracked keyword set
  categorySearchesLabel: string;
  clientReach: number; // est. monthly searches reaching the client via top-3 organic positions (CTR benchmark)
  clientReachLabel: string;
  clientReachShare: number; // % of category searches
  best: (BrandSeries & { reach: number; reachLabel: string; share: number }) | null; // best rival
  ctrNote: string; // the labelled CTR benchmark curve used
  missed: { keyword: string; volume: number; volumeLabel: string; holder: string | null }[]; // biggest searches the client is not top 3 for
}

/** Where a rival out-executes the client, with proof and a picture. */
export interface OutExecution extends BrandSeries {
  gap: string; // "<Brand> holds 4x your quick-commerce shelf"
  proof: { label: string; them: string; us: string };
  img: string | null; // local image only ("/demo/...")
  imgKind: "post" | "ad" | "site" | "logo" | "none";
  text: string; // caption of the pictured item (scraped)
  screen: DeepLink;
  screenLabel: string;
}

export interface BoardKpi {
  label: string; // "Share of Search"
  current: string; // client's current value
  leader: string; // benchmark value with short name: "41% (Whole Truth)"; the next best when the client leads
  direction: "up" | "down"; // which way is good
  screen: DeepLink;
  /** "Leader" when a rival is ahead, "Next best" when the client leads, "Level with" when tied. */
  benchmarkLabel?: "Leader" | "Next best" | "Level with";
  /** A proposed target (labelled "target, not forecast" in notes): half the gap to the leader, or hold the lead. */
  target?: string;
}

export interface BoardView {
  empty: boolean;
  /** One-line SCR: situation, complication, resolution. */
  answer: { situation: string; complication: string; resolution: string; line: string };
  marketShare: {
    shareOfSearch: ShareProxy;
    sosTrend: ShareTrend;
    sovVsSos: SovVsSos[];
    sovBasis: string; // "Share of voice = counted active ads + this week's posts; no spend is public"
    shareOfAI: ShareProxy;
    shareOfShelf: ShareProxy;
  };
  demandCapture: DemandCapture;
  outExecution: OutExecution[];
  moves: Move[];
  kpis: BoardKpi[];
  notes: string[];
  source: string;
  /** Client strengths with evidence, shown before the gaps. */
  strengths?: BoardFact[];
  /** Keywords no brand or marketplace holds in Google's top 3 (computed from page one). */
  whiteSpace?: { keywords: WhiteSpaceKeyword[]; volume: number; volumeLabel: string; rule: string };
  /** "If nothing changes": observed gaps that stay open, with dates. No forecast. */
  inaction?: BoardFact[];
  /** The single biggest threat, chosen by rule. */
  threat?: BoardThreat | null;
}

/** The verdict strip at the top of a tab: one headline, a sub-line, a tone and the tab's moves. */
export interface TabVerdict {
  headline: string;
  sub: string;
  tone: "good" | "bad" | "warn" | "neutral";
  moves: Move[];
}

/** Screens a verdict can sit on. */
export type TabKey = "overview" | DeepLink;

export interface Dashboard {
  // --- keys checked against golden.json (GOLDEN_KEYS) ---
  items: Item[];
  qrows: Qrow[];
  eng: EngineScore[];
  sov: Sov[];
  domains: { d: string; n: number }[];
  gstat: Gstat[];
  ghead: string[];
  comp: Comp[];
  brands: BrandRef[];
  aiTotal: number;
  aiN: number;
  webIns: Insight[];
  legG: Leg[];
  social: Record<string, SocialBlock>; // keyed by brand name
  socialIns: Insight[];
  brandBars: BrandBar[];
  metaRows: MetaRow[];
  legF: Leg[];
  legD: Leg[];
  adsIns: Insight[];
  gmix: Gmix[];
  gIns: Insight[];
  hidden: { b: string; n: number }[];
  lost: Lost[];
  aiIns: Insight[];
  h2h: Record<string, H2HRow[]>; // keyed by competitor brand name
  inflRows: InflRow[];
  inflIns: Insight[];
  inflStats: InflStats;
  creators: CreatorView[];
  shared: CreatorView[];
  recruit: CreatorView[];
  legCat: Leg[];
  legTier: Leg[];
  // --- new sections ---
  client: ClientView;
  overview: OverviewView;
  web: WebView;
  plan: PlanView;
  seo: SeoView; // SEO & search screen (not in GOLDEN_KEYS)
  goodFit: GoodFitView; // Good-fit influencers on the Influencers screen (not in GOLDEN_KEYS)
  gads: GoogleAdsView; // Google Ads by platform on the Ads screen (not in GOLDEN_KEYS)
  site: SiteView; // Website speed, screenshots, technical SEO on the Web screen (not in GOLDEN_KEYS)
  attention: AttentionView; // Share of attention on the Overview screen (not in GOLDEN_KEYS)
  week: WeekView; // This week on Instagram, all formats + stories (Content screen; not in GOLDEN_KEYS)
  kw: KeywordView; // Keyword search volume (SEO screen; not in GOLDEN_KEYS)
  versus: VersusView; // Brand-vs-brand scoreboard for the competitor-first Overview (not in GOLDEN_KEYS)
  shelf: ShelfView; // E-com & quick commerce digital shelf (not in GOLDEN_KEYS)
  reddit: RedditView; // What shoppers say on Reddit (Content screen + Overview risk card; not in GOLDEN_KEYS)
  board: BoardView; // Boardroom answer, market-share proxies, demand capture, moves (not in GOLDEN_KEYS)
  tabs: Partial<Record<TabKey, TabVerdict>>; // verdict strip per screen (not in GOLDEN_KEYS)
}

export const GOLDEN_KEYS = [
  "items", "qrows", "eng", "sov", "domains", "gstat", "ghead", "comp", "brands", "aiTotal", "aiN",
  "webIns", "legG", "social", "socialIns", "brandBars", "metaRows", "legF", "legD", "adsIns", "gmix",
  "gIns", "hidden", "lost", "aiIns", "h2h", "inflRows", "inflIns", "inflStats", "creators", "shared",
  "recruit", "legCat", "legTier",
] as const satisfies readonly (keyof Dashboard)[];
