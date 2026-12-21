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
}

export const GOLDEN_KEYS = [
  "items", "qrows", "eng", "sov", "domains", "gstat", "ghead", "comp", "brands", "aiTotal", "aiN",
  "webIns", "legG", "social", "socialIns", "brandBars", "metaRows", "legF", "legD", "adsIns", "gmix",
  "gIns", "hidden", "lost", "aiIns", "h2h", "inflRows", "inflIns", "inflStats", "creators", "shared",
  "recruit", "legCat", "legTier",
] as const satisfies readonly (keyof Dashboard)[];
