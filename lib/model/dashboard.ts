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
  stats: StatTile[]; // 5 hero tiles
  winning: { v: string; t: string }[];
  losing: { v: string; t: string }[];
}

export interface WebView {
  finance: StatTile[];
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
}

export const GOLDEN_KEYS = [
  "items", "qrows", "eng", "sov", "domains", "gstat", "ghead", "comp", "brands", "aiTotal", "aiN",
  "webIns", "legG", "social", "socialIns", "brandBars", "metaRows", "legF", "legD", "adsIns", "gmix",
  "gIns", "hidden", "lost", "aiIns", "h2h", "inflRows", "inflIns", "inflStats", "creators", "shared",
  "recruit", "legCat", "legTier",
] as const satisfies readonly (keyof Dashboard)[];
