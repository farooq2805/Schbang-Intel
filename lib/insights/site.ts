import type {
  BrandSeries,
  CheckDef,
  CheckMatrix,
  CheckState,
  CwvMetric,
  Fix,
  Insight,
  Level,
  LhScores,
  MetricState,
  SchemaMatrix,
  SiteH2H,
  SitePageKey,
  SiteScorecard,
  SiteShotView,
  SiteView,
  StatTile,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, FieldMetric, PageSpeedRow, SiteAuditRow } from "@/lib/model/rows";
import { dayMonYear, mean } from "./format";
import { EMPTY_DEEP, buildSiteDeep } from "./site-deep";

/**
 * Website speed, screenshots and technical SEO (Web screen) from
 * `ds.pageSpeed`, `ds.siteShots` and `ds.siteAudits`, plus the analyst's
 * screenshot review (`ds.notes.siteReview`, optional) for the judgement
 * dimensions (site search, product listing, UI/UX). Pure: no I/O, no clock.
 * No brand names here: brands come from `ds.brands`, review copy from notes.
 *
 * Honesty rules:
 * - Lighthouse scores and lab metrics are one simulated run per URL and
 *   strategy (Google PageSpeed Insights); a failed run is "n/a", never 0.
 * - Field data is Chrome UX Report (real users, 28 days) and only shown
 *   when Google has it.
 * - Search / listing / UI-UX scores are expert-review estimates from
 *   screenshots and are labelled so.
 * - Comparisons use the pages every brand has (home + product listing);
 *   pages only the client was audited on are reported separately.
 */

// ---------------------------------------------------------------------------
// analyst review (ds.notes.siteReview)
// ---------------------------------------------------------------------------


/** Plain words for the schema types a shopper-facing title names. */
const SCHEMA_PLAIN: Record<string, string> = { AggregateRating: "ratings", BreadcrumbList: "breadcrumbs", ItemList: "lists", FAQPage: "FAQs" };

export type ReviewDimKey = "search" | "plp" | "ux";
export interface ReviewCriterion {
  k: string;
  label: string;
  act?: string; // fix title, imperative
  do: string;
  outcome: string;
  impact: Level;
  effort: Level;
}
export interface ReviewObs {
  t: string;
  good: boolean;
  k?: string; // the criterion it illustrates
}
export interface SiteReview {
  basis: string;
  dims: Partial<Record<ReviewDimKey, { page: SitePageKey; criteria: ReviewCriterion[] }>>;
  brands: Record<string, Partial<Record<ReviewDimKey, { pass: string[]; obs: ReviewObs[] }>>>; // keyed by brand id
}

function readReview(ds: Dataset): SiteReview | null {
  const r = (ds.notes as unknown as { siteReview?: SiteReview } | undefined)?.siteReview;
  return r && r.dims && r.brands ? r : null;
}

// ---------------------------------------------------------------------------
// constants
// ---------------------------------------------------------------------------

/** Competitor series colours: neutral greys, darkest first. */
const RIVAL_COLORS = ["#4A4A4A", "#7A7A7A", "#A3A3A3", "#C4C4C4", "#D9D9D9"];
const GOOD_C = "#0B5A23";
const BAD_C = "#B42318";
const WARN_C = "#B54708";

const PAGE_LABEL: Record<SitePageKey, string> = {
  home: "Home",
  plp: "Product listing",
  search: "Search results",
  pdp: "Product page",
};
const PAGE_ORDER: SitePageKey[] = ["home", "plp", "search", "pdp"];
/** Pages every brand is compared on (others are client-only extras). */
const COMPARE_PAGES = new Set(["home", "plp"]);

/** Google's thresholds: [good at or below, poor above]. */
const THRESH: Record<CwvMetric["k"], [number, number]> = {
  lcp: [2500, 4000],
  inp: [200, 500],
  cls: [0.1, 0.25],
  fcp: [1800, 3000],
  ttfb: [800, 1800],
  tbt: [200, 600],
  si: [3400, 5800],
};
const METRIC_LABEL: Record<CwvMetric["k"], string> = {
  lcp: "LCP",
  inp: "INP",
  cls: "CLS",
  fcp: "FCP",
  ttfb: "TTFB",
  tbt: "TBT",
  si: "Speed Index",
};

/** Structured-data types that earn rich results or help Google read a shop, in display order. */
const SCHEMA_CORE = [
  "Organization",
  "WebSite",
  "SearchAction",
  "BreadcrumbList",
  "CollectionPage",
  "ItemList",
  "Product",
  "Offer",
  "AggregateRating",
  "Review",
  "FAQPage",
];

const CHECKS: CheckDef[] = [
  { k: "title", label: "Title length", why: "30-65 characters shows in full on Google; longer gets cut" },
  { k: "meta_desc", label: "Meta description", why: "70-160 characters becomes the Google snippet; missing or long gets rewritten" },
  { k: "h1", label: "Single H1", why: "One H1 per page tells Google the page topic" },
  { k: "canonical", label: "Canonical", why: "Stops duplicate URLs splitting ranking signals" },
  { k: "og", label: "Open Graph", why: "Title + image for WhatsApp, Facebook and LinkedIn shares" },
  { k: "hreflang", label: "hreflang", why: "Only needed for multi-language or multi-country sites" },
  { k: "viewport", label: "Mobile viewport", why: "width=device-width, required for mobile-friendly pages" },
  { k: "img_alt", label: "Image alt text", why: "Share of images with alt text: image search and accessibility (90%+ passes)" },
  { k: "lazy", label: "Lazy-loaded images", why: "Share of images with loading=lazy: lighter first load (60%+ passes)" },
  { k: "robots", label: "robots.txt names sitemap", why: "Helps crawlers find every product URL" },
  { k: "sitemap", label: "Valid sitemap.xml", why: "A parseable sitemap gets new products indexed faster" },
  { k: "weight", label: "HTML size", why: "Under 500 KB of HTML passes; over 1 MB slows parsing on phones" },
];
const STATE_RANK: Record<CheckState, number> = { fail: 3, warn: 2, pass: 1, na: 0 };
const LEVEL_RANK: Record<Level, number> = { high: 3, medium: 2, low: 1 };

// ---------------------------------------------------------------------------
// formatting helpers
// ---------------------------------------------------------------------------

function fmtMs(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}
function fmtMetric(k: CwvMetric["k"], n: number | null): string {
  if (n === null) return "n/a";
  if (k === "cls") return n.toFixed(2);
  return fmtMs(n);
}
export function metricState(k: CwvMetric["k"], n: number | null): MetricState {
  if (n === null) return "na";
  const [good, poor] = THRESH[k];
  return n <= good ? "good" : n <= poor ? "ni" : "poor";
}
function fieldState(m: FieldMetric | null): MetricState {
  if (!m) return "na";
  const c = String(m.category).toUpperCase();
  return c === "FAST" ? "good" : c === "AVERAGE" ? "ni" : c === "SLOW" ? "poor" : "na";
}
const pctW = (n: number): string => `${Math.max(0, Math.min(100, Math.round(n)))}%`;
function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
function list(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

// ---------------------------------------------------------------------------
// building blocks
// ---------------------------------------------------------------------------

function seriesFor(ds: Dataset): Map<string, BrandSeries & { id: string; row: BrandRow }> {
  const out = new Map<string, BrandSeries & { id: string; row: BrandRow }>();
  const brands = [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  let rival = 0;
  for (const b of brands) {
    out.set(b.id, {
      id: b.id,
      row: b,
      brand: b.name,
      short: b.short,
      logo: b.logo_path ?? "",
      me: b.is_client,
      color: b.is_client ? ds.client.brand_colors.primary : RIVAL_COLORS[Math.min(rival++, RIVAL_COLORS.length - 1)],
    });
  }
  return out;
}
const bs = (s: BrandSeries): BrandSeries => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color });

function scores(r: PageSpeedRow | undefined): LhScores {
  if (!r || !r.ok) return { perf: null, a11y: null, bp: null, seo: null };
  return { perf: r.perf, a11y: r.a11y, bp: r.bp, seo: r.seo };
}

/** Primary-domain PSI row for a brand, page and strategy. */
function psi(ds: Dataset, brandId: string, page: string, strategy: "mobile" | "desktop"): PageSpeedRow | undefined {
  return ds.pageSpeed.find((r) => r.brand_id === brandId && r.page === page && r.strategy === strategy && r.primary_domain);
}

function labMetrics(r: PageSpeedRow | undefined): CwvMetric[] {
  const lab = r?.ok ? r.lab : null;
  const ks: [CwvMetric["k"], number | null][] = [
    ["lcp", lab?.lcp_ms ?? null],
    ["tbt", lab?.tbt_ms ?? null],
    ["cls", lab?.cls ?? null],
    ["fcp", lab?.fcp_ms ?? null],
    ["si", lab?.si_ms ?? null],
  ];
  return ks.map(([k, n]) => ({ k, label: METRIC_LABEL[k], n, v: fmtMetric(k, n), state: metricState(k, n) }));
}

function fieldMetrics(r: PageSpeedRow | undefined): CwvMetric[] {
  const f = r?.ok ? r.field : null;
  if (!f) return [];
  const ks: [CwvMetric["k"], FieldMetric | null][] = [
    ["lcp", f.lcp_ms],
    ["inp", f.inp_ms],
    ["cls", f.cls],
    ["fcp", f.fcp_ms],
    ["ttfb", f.ttfb_ms],
  ];
  return ks.filter(([, m]) => m !== null).map(([k, m]) => ({ k, label: METRIC_LABEL[k], n: m!.p, v: fmtMetric(k, m!.p), state: fieldState(m) }));
}

function opportunityLabel(o: PageSpeedRow["opportunities"][number]): string {
  if (o.savings_ms && o.savings_ms > 0) return `~${fmtMs(o.savings_ms)}`;
  const m = o.display?.match(/([\d,.]+\s*(KiB|MiB|KB|MB))/i);
  return m ? m[1] : (o.display ?? "");
}

function scorecard(ds: Dataset, s: BrandSeries & { id: string; row: BrandRow }): SiteScorecard {
  const mHome = psi(ds, s.id, "home", "mobile");
  const dHome = psi(ds, s.id, "home", "desktop");
  const field = fieldMetrics(mHome);
  const pageKeys = PAGE_ORDER.filter((p) => ds.pageSpeed.some((r) => r.brand_id === s.id && r.page === p && r.primary_domain));
  const pages = pageKeys.map((p) => {
    const m = psi(ds, s.id, p, "mobile");
    const d = psi(ds, s.id, p, "desktop");
    return {
      page: p,
      label: PAGE_LABEL[p],
      url: (m ?? d)?.url ?? "",
      mobile: m ? (m.ok ? scores(m) : null) : null,
      desktop: d ? (d.ok ? scores(d) : null) : null,
    };
  });
  const topOpportunities = (mHome?.ok ? mHome.opportunities : [])
    .filter((o) => (o.savings_ms ?? 0) > 0)
    .sort((a, b) => (b.savings_ms ?? 0) - (a.savings_ms ?? 0))
    .slice(0, 4)
    .map((o) => ({ t: o.title, savings: opportunityLabel(o) }));
  const notes: string[] = [];
  const failed = ds.pageSpeed.filter((r) => r.brand_id === s.id && r.primary_domain && !r.ok);
  for (const r of failed)
    notes.push(`Google could not finish the ${r.strategy} audit of the ${PAGE_LABEL[r.page as SitePageKey].toLowerCase()} (n/a).`);
  const legacy = ds.pageSpeed.filter((r) => r.brand_id === s.id && !r.primary_domain && r.ok && r.strategy === "mobile");
  for (const r of legacy)
    notes.push(
      `${domainOf(r.url)} (older domain) scores ${r.perf ?? "n/a"} on mobile; the shop scored here is ${domainOf(mHome?.url ?? dHome?.url ?? "")}.`,
    );
  const blocked = ds.siteShots.some((r) => r.brand_id === s.id && r.blocked) || ds.siteAudits.some((r) => r.brand_id === s.id && r.blocked);
  const url = mHome?.url ?? dHome?.url ?? s.row.website ?? "";
  return {
    ...bs(s),
    url,
    domain: domainOf(url),
    blocked,
    mobile: scores(mHome),
    desktop: scores(dHome),
    lab: labMetrics(mHome),
    field,
    fieldOverall: mHome?.ok && mHome.field?.overall ? String(mHome.field.overall) : null,
    fieldNote: field.length
      ? mHome?.field?.origin_fallback
        ? "Real users, last 28 days (Chrome UX Report, whole-site data)"
        : "Real users, last 28 days (Chrome UX Report)"
      : "No real-user data for this URL",
    pages,
    topOpportunities,
    ...(notes.length ? { note: notes.join(" ") } : {}),
  };
}

// ---------------------------------------------------------------------------
// technical SEO checks
// ---------------------------------------------------------------------------

function checkCell(k: string, a: SiteAuditRow): { state: CheckState; v: string } {
  switch (k) {
    case "title": {
      const n = a.title_len;
      if (n === null) return { state: "na", v: "n/a" };
      if (n === 0) return { state: "fail", v: "missing" };
      return { state: n >= 30 && n <= 65 ? "pass" : n <= 70 && n >= 20 ? "warn" : "fail", v: `${n} chars` };
    }
    case "meta_desc": {
      const n = a.meta_desc_len;
      if (n === null) return { state: "na", v: "n/a" };
      if (n === 0) return { state: "fail", v: "missing" };
      return { state: n >= 70 && n <= 160 ? "pass" : n <= 200 ? "warn" : "fail", v: `${n} chars` };
    }
    case "h1": {
      const n = a.h1_count;
      if (n === null) return { state: "na", v: "n/a" };
      return { state: n === 1 ? "pass" : n === 0 ? "fail" : "warn", v: n === 0 ? "none" : `${n}` };
    }
    case "canonical":
      return a.blocked ? { state: "na", v: "n/a" } : a.canonical ? { state: "pass", v: "set" } : { state: "fail", v: "missing" };
    case "og": {
      if (a.og_count === null) return { state: "na", v: "n/a" };
      if (a.og_count === 0) return { state: "fail", v: "none" };
      return a.og_image ? { state: "pass", v: `${a.og_count} tags` } : { state: "warn", v: "no og:image" };
    }
    case "hreflang":
      if (a.hreflang === null) return { state: "na", v: "n/a" };
      return a.hreflang > 0 ? { state: "pass", v: `${a.hreflang}` } : { state: "na", v: "not used" };
    case "viewport":
      return a.viewport_ok === null ? { state: "na", v: "n/a" } : a.viewport_ok ? { state: "pass", v: "ok" } : { state: "fail", v: "missing" };
    case "img_alt": {
      const n = a.img_alt_pct;
      if (n === null) return { state: "na", v: "n/a" };
      return { state: n >= 90 ? "pass" : n >= 60 ? "warn" : "fail", v: `${n}%` };
    }
    case "lazy": {
      const n = a.lazy_img_pct;
      if (n === null) return { state: "na", v: "n/a" };
      return { state: n >= 60 ? "pass" : n >= 30 ? "warn" : "fail", v: `${n}%` };
    }
    case "robots":
      return a.robots_has_sitemap === null
        ? { state: "na", v: "n/a" }
        : a.robots_has_sitemap
          ? { state: "pass", v: "yes" }
          : { state: "fail", v: "no" };
    case "sitemap":
      return a.sitemap_ok === null ? { state: "na", v: "n/a" } : a.sitemap_ok ? { state: "pass", v: "valid" } : { state: "fail", v: "invalid" };
    case "weight": {
      const n = a.html_kb;
      if (n === null) return { state: "na", v: "n/a" };
      return { state: n < 500 ? "pass" : n <= 1000 ? "warn" : "fail", v: `${n.toLocaleString("en-US")} KB` };
    }
    default:
      return { state: "na", v: "n/a" };
  }
}

/** Worst state across the brand's compared pages; v lists each page's value. */
function brandChecks(audits: SiteAuditRow[]): { k: string; state: CheckState; v: string }[] {
  return CHECKS.map((c) => {
    const cells = audits.map((a) => ({ page: a.page, ...checkCell(c.k, a) }));
    if (!cells.length) return { k: c.k, state: "na" as CheckState, v: "n/a" };
    const state = cells.reduce<CheckState>((w, x) => (STATE_RANK[x.state] > STATE_RANK[w] ? x.state : w), "na");
    const vals = [...new Set(cells.map((x) => x.v))];
    const v =
      vals.length === 1 ? vals[0] : cells.map((x) => `${PAGE_LABEL[x.page as SitePageKey].replace("Product listing", "Listing")} ${x.v}`).join(" · ");
    return { k: c.k, state, v };
  });
}

function checkScore(cells: { state: CheckState }[]): number | null {
  const scored = cells.filter((c) => c.state !== "na");
  if (!scored.length) return null;
  const pts = scored.reduce((s, c) => s + (c.state === "pass" ? 1 : c.state === "warn" ? 0.5 : 0), 0);
  return Math.round((pts / scored.length) * 100);
}

// ---------------------------------------------------------------------------
// view
// ---------------------------------------------------------------------------

const EMPTY: SiteView = {
  empty: true,
  headline: { title: "", body: "" },
  stats: [],
  pages: [],
  scorecards: [],
  shots: [],
  checks: { checks: [], rows: [], note: "" },
  schema: { types: [], rows: [], note: "" },
  h2h: [],
  fixes: [],
  insights: [],
  notes: [],
  method: { scores: "", cwv: "", checks: "", estimate: "" },
  source: "",
  deep: EMPTY_DEEP,
};

export function buildSite(ds: Dataset): SiteView {
  const pageSpeed = ds.pageSpeed ?? [];
  const siteShots = ds.siteShots ?? [];
  const siteAudits = ds.siteAudits ?? [];
  if (!pageSpeed.length && !siteShots.length && !siteAudits.length) return { ...EMPTY };
  const d: Dataset = { ...ds, pageSpeed, siteShots, siteAudits };

  const series = seriesFor(d);
  const all = [...series.values()];
  const client = all.find((s) => s.me) ?? all[0];
  const rivals = all.filter((s) => s.id !== client.id);
  const review = readReview(d);

  // --- scorecards -----------------------------------------------------------
  const card = new Map(all.filter((s) => pageSpeed.some((r) => r.brand_id === s.id)).map((s) => [s.id, scorecard(d, s)] as const));
  const scorecards = [...card.values()];

  // --- screenshots ----------------------------------------------------------
  const category = ds.client.category || "";
  const pageLabel = (p: SitePageKey): string => (p === "search" && category ? `Search: "${category}"` : PAGE_LABEL[p]);
  const shots: SiteShotView[] = [];
  for (const p of PAGE_ORDER) {
    for (const dev of ["desk", "mob"] as const) {
      for (const s of all) {
        const r = siteShots.find((x) => x.brand_id === s.id && x.page === p && x.device === dev);
        if (!r) continue;
        shots.push({
          ...bs(s),
          page: p,
          pageLabel: pageLabel(p),
          device: dev,
          fold: r.blocked ? null : r.fold_path,
          full: r.blocked ? null : r.full_path,
          url: r.url,
          blocked: r.blocked,
        });
      }
    }
  }
  const pages = PAGE_ORDER.filter((p) => siteShots.some((r) => r.page === p)).map((k) => ({ k, label: pageLabel(k) }));

  // --- technical checks (home + listing, every brand) -----------------------
  const auditsOf = (id: string, onlyCompare = true) =>
    siteAudits
      .filter((a) => a.brand_id === id && (!onlyCompare || COMPARE_PAGES.has(a.page)))
      .sort((a, b) => PAGE_ORDER.indexOf(a.page) - PAGE_ORDER.indexOf(b.page));
  const checkRows = all
    .filter((s) => siteAudits.some((a) => a.brand_id === s.id))
    .map((s) => {
      const aud = auditsOf(s.id);
      const blocked = aud.length > 0 && aud.every((a) => a.blocked);
      const cells = blocked ? CHECKS.map((c) => ({ k: c.k, state: "na" as CheckState, v: "blocked" })) : brandChecks(aud.filter((a) => !a.blocked));
      return {
        ...bs(s),
        id: s.id,
        blocked,
        cells,
        pass: cells.filter((c) => c.state === "pass").length,
        of: cells.filter((c) => c.state !== "na").length,
      };
    });
  const blockedBrands = checkRows.filter((r) => r.blocked);
  const checks: CheckMatrix = {
    checks: CHECKS,
    rows: checkRows.map((r) => ({ ...bs(r), cells: r.cells, pass: r.pass, of: r.of })),
    note: [
      "Read from each brand's home and product-listing HTML, robots.txt and sitemap.xml (plain parsing, nothing executed). Worst page shown.",
      blockedBrands.length ? `${list(blockedBrands.map((r) => r.short))} refused automated fetches (HTTP 403), so nothing could be read.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };

  // --- schema ---------------------------------------------------------------
  const typesOf = (id: string, onlyCompare = true): Set<string> => new Set(auditsOf(id, onlyCompare).flatMap((a) => a.jsonld_types));
  const schemaBrands = all.filter((s) => siteAudits.some((a) => a.brand_id === s.id));
  const typeCount = new Map<string, number>();
  for (const s of schemaBrands) for (const t of typesOf(s.id)) typeCount.set(t, (typeCount.get(t) ?? 0) + 1);
  const types = SCHEMA_CORE.filter((t) => typeCount.has(t) || ["Product", "AggregateRating", "BreadcrumbList", "FAQPage", "Offer"].includes(t)).sort(
    (a, b) => (typeCount.get(b) ?? 0) - (typeCount.get(a) ?? 0) || SCHEMA_CORE.indexOf(a) - SCHEMA_CORE.indexOf(b),
  );
  const schemaRows = schemaBrands.map((s) => {
    const aud = auditsOf(s.id);
    const blocked = aud.length > 0 && aud.every((a) => a.blocked);
    const have = typesOf(s.id);
    const has = types.map((t) => !blocked && have.has(t));
    return { ...bs(s), id: s.id, has, n: has.filter(Boolean).length, blocked };
  });
  const clientExtraPages = siteAudits.filter((a) => a.brand_id === client.id && !COMPARE_PAGES.has(a.page) && !a.blocked);
  const extraNote = clientExtraPages
    .map((a) => {
      const t = SCHEMA_CORE.filter((x) => a.jsonld_types.includes(x));
      const missing = ["AggregateRating", "Review", "BreadcrumbList"].filter((x) => !a.jsonld_types.includes(x));
      return `${client.short} ${PAGE_LABEL[a.page].toLowerCase()} (not compared, only the client's was read): ${t.length ? list(t) : "no core types"}${missing.length ? `; no ${list(missing)}` : ""}.`;
    })
    .join(" ");
  const schema: SchemaMatrix = {
    types,
    rows: schemaRows.map((r) => ({ ...bs(r), has: r.has, n: r.n, blocked: r.blocked })),
    note: [
      "JSON-LD @types found on the home and product-listing pages.",
      extraNote,
      blockedBrands.length ? `${list(blockedBrands.map((r) => r.short))}: blocked, not readable.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };

  // --- head to head -----------------------------------------------------------
  const speedScore = (id: string): number | null => {
    const xs = pageSpeed
      .filter((r) => r.brand_id === id && r.primary_domain && r.ok && COMPARE_PAGES.has(r.page) && r.perf !== null)
      .map((r) => r.perf!);
    return xs.length ? Math.round(mean(xs)) : null;
  };
  const techScore = (id: string): number | null => {
    const row = checkRows.find((r) => r.id === id);
    return row && !row.blocked ? checkScore(row.cells) : null;
  };
  const schemaScore = (id: string): number | null => {
    const row = schemaRows.find((r) => r.id === id);
    return row && !row.blocked && types.length ? Math.round((row.n / types.length) * 100) : null;
  };
  const reviewScore = (dim: ReviewDimKey, id: string): number | null => {
    const def = review?.dims[dim];
    const b = review?.brands[id]?.[dim];
    if (!def || !b || !def.criteria.length) return null;
    const pass = def.criteria.filter((c) => b.pass.includes(c.k)).length;
    return Math.round((pass / def.criteria.length) * 100);
  };

  const h2h: SiteH2H[] = [];
  const mk = (
    k: SiteH2H["k"],
    label: string,
    source: SiteH2H["source"],
    score: (id: string) => number | null,
    theyBetter: SiteH2H["theyBetter"],
    weBetter: SiteH2H["weBetter"],
  ): SiteH2H => {
    const rows = all.map((s) => {
      const v = score(s.id);
      return {
        ...bs(s),
        score: v,
        label:
          v === null
            ? scorecards.find((c) => c.brand === s.brand)?.blocked || checkRows.find((r) => r.id === s.id)?.blocked
              ? "blocked"
              : "n/a"
            : `${v}`,
        w: v === null ? "0%" : pctW(v),
      };
    });
    const cs = score(client.id);
    const best = Math.max(...rivals.map((s) => score(s.id) ?? -1));
    const verdict: SiteH2H["verdict"] = cs === null || best < 0 ? "na" : cs >= best + 5 ? "ahead" : cs <= best - 5 ? "behind" : "level";
    return {
      k,
      label,
      source,
      sourceLabel: source === "measured" ? "Measured" : "Expert review, estimate",
      clientScore: cs,
      rows,
      verdict,
      theyBetter: theyBetter.slice(0, 4),
      weBetter: weBetter.slice(0, 3),
    };
  };

  // speed: compare on mobile home / listing perf, lab LCP and real-user overall
  {
    const they: SiteH2H["theyBetter"] = [];
    const we: SiteH2H["weBetter"] = [];
    const metrics: { name: string; get: (id: string) => number | null; lower: boolean; fmt: (n: number) => string }[] = [
      { name: "mobile home speed score", get: (id) => psi(d, id, "home", "mobile")?.perf ?? null, lower: false, fmt: (n) => `${n}` },
      {
        name: "mobile listing speed score",
        get: (id) => (psi(d, id, "plp", "mobile")?.ok ? psi(d, id, "plp", "mobile")!.perf : null),
        lower: false,
        fmt: (n) => `${n}`,
      },
      {
        name: "mobile home LCP (lab)",
        get: (id) => (psi(d, id, "home", "mobile")?.ok ? (psi(d, id, "home", "mobile")!.lab?.lcp_ms ?? null) : null),
        lower: true,
        fmt: fmtMs,
      },
      { name: "mobile home INP (real users)", get: (id) => psi(d, id, "home", "mobile")?.field?.inp_ms?.p ?? null, lower: true, fmt: fmtMs },
    ];
    for (const m of metrics) {
      const cv = m.get(client.id);
      if (cv === null) continue;
      const better = rivals
        .map((s) => ({ s, v: m.get(s.id) }))
        .filter((x): x is { s: typeof client; v: number } => x.v !== null)
        .filter((x) => (m.lower ? x.v < cv * 0.9 : x.v >= cv + 5))
        .sort((a, b) => (m.lower ? a.v - b.v : b.v - a.v));
      if (better.length) they.push({ short: better[0].s.short, t: `${m.name} ${m.fmt(better[0].v)} vs your ${m.fmt(cv)}` });
      const others = rivals.map((s) => m.get(s.id)).filter((v): v is number => v !== null);
      if (others.length && others.every((v) => (m.lower ? cv < v : cv > v))) we.push({ t: `Best ${m.name} of the set: ${m.fmt(cv)}` });
    }
    const cf = card.get(client.id);
    if (cf?.field.length && cf.field.every((x) => x.k === "inp" || x.state === "good"))
      we.push({ t: `Real users: LCP, CLS, FCP all 'good' on mobile home (Chrome UX Report)` });
    h2h.push({ ...mk("speed", "Speed", "measured", speedScore, they, we), measures: "average of the home and listing page tests, mobile and desktop" });
  }

  // review dimensions
  const reviewDim = (dim: ReviewDimKey, k: SiteH2H["k"], label: string) => {
    const def = review?.dims[dim];
    if (!def) return;
    const mine = review!.brands[client.id]?.[dim];
    const they: SiteH2H["theyBetter"] = [];
    for (const s of rivals) {
      const r = review!.brands[s.id]?.[dim];
      if (!r) continue;
      for (const o of r.obs.filter((x) => x.good)) {
        // only where the client lacks it: skip observations tied to a criterion the client passes
        if (o.k && mine?.pass.includes(o.k)) continue;
        they.push({ short: s.short, t: o.t });
      }
    }
    // criteria the client fails that a rival passes, when no observation already covers that rival
    for (const c of def.criteria) {
      if (mine?.pass.includes(c.k)) continue;
      const who = rivals.filter((s) => review!.brands[s.id]?.[dim]?.pass.includes(c.k));
      if (who.length && !they.some((x) => x.short === who[0].short)) they.push({ short: who[0].short, t: c.label });
    }
    const we: SiteH2H["weBetter"] = (mine?.obs ?? []).filter((o) => o.good).map((o) => ({ t: o.t }));
    for (const c of def.criteria) {
      if (!mine?.pass.includes(c.k)) continue;
      const rivalsPass = rivals.filter((s) => review!.brands[s.id]?.[dim]?.pass.includes(c.k)).length;
      const reviewed = rivals.filter((s) => review!.brands[s.id]?.[dim]).length;
      if (reviewed && rivalsPass * 2 < reviewed) we.push({ t: `${c.label} (${reviewed - rivalsPass} of ${reviewed} rivals miss it)` });
    }
    h2h.push(mk(k, label, "estimate", (id) => reviewScore(dim, id), they, we));
  };
  reviewDim("search", "search", "Site search");
  reviewDim("plp", "plp", "Product listing");
  reviewDim("ux", "ux", "UI/UX");

  // technical SEO
  {
    const mine = checkRows.find((r) => r.id === client.id);
    const they: SiteH2H["theyBetter"] = [];
    const we: SiteH2H["weBetter"] = [];
    if (mine && !mine.blocked) {
      CHECKS.forEach((c, i) => {
        const cs = mine.cells[i];
        if (cs.state === "na") return;
        const better = checkRows
          .filter((r) => r.id !== client.id && !r.blocked && STATE_RANK[r.cells[i].state] < STATE_RANK[cs.state] && r.cells[i].state !== "na")
          .sort((a, b) => STATE_RANK[a.cells[i].state] - STATE_RANK[b.cells[i].state]);
        if (better.length) they.push({ short: better[0].short, t: `${c.label}: ${better[0].cells[i].v.replace(/ · /g, ", ")} vs your ${cs.v.replace(/ · /g, ", ")}` });
        const rivalsRead = checkRows.filter((r) => r.id !== client.id && !r.blocked && r.cells[i].state !== "na");
        if (cs.state === "pass" && rivalsRead.some((r) => r.cells[i].state !== "pass")) {
          we.push({
            t: `${c.label}: ${cs.v.replace(/ · /g, ", ")} (${rivalsRead.filter((r) => r.cells[i].state !== "pass").length} of ${rivalsRead.length} rivals fall short)`,
          });
        }
      });
    }
    h2h.push(mk("tech", "Technical SEO", "measured", techScore, they, we));
  }

  // schema
  {
    const mine = schemaRows.find((r) => r.id === client.id);
    const they: SiteH2H["theyBetter"] = [];
    const we: SiteH2H["weBetter"] = [];
    if (mine && !mine.blocked) {
      types.forEach((t, i) => {
        const others = schemaRows.filter((r) => r.id !== client.id && !r.blocked);
        if (!mine.has[i]) {
          const who = others.filter((r) => r.has[i]);
          if (who.length)
            they.push({ short: who[0].short, t: `${t} markup${who.length > 1 ? ` (also ${list(who.slice(1).map((w) => w.short))})` : ""}` });
        } else if (others.filter((r) => !r.has[i]).length * 2 > others.length) {
          we.push({ t: `${t} markup (${others.filter((r) => !r.has[i]).length} of ${others.length} rivals lack it)` });
        }
      });
    }
    h2h.push(mk("schema", "Schema", "measured", schemaScore, they, we));
  }

  // --- fixes ------------------------------------------------------------------
  const fixes: Fix[] = [];
  const clientPsi = pageSpeed.filter((r) => r.brand_id === client.id && r.primary_domain && r.ok);
  const bestRival = (get: (id: string) => number | null, lower: boolean) =>
    rivals
      .map((s) => ({ s, v: get(s.id) }))
      .filter((x): x is { s: typeof client; v: number } => x.v !== null)
      .sort((a, b) => (lower ? a.v - b.v : b.v - a.v))[0];

  // 1. slowest mobile LCP
  const worstLcp = clientPsi.filter((r) => r.strategy === "mobile" && r.lab?.lcp_ms != null).sort((a, b) => b.lab!.lcp_ms! - a.lab!.lcp_ms!)[0];
  if (worstLcp && worstLcp.lab!.lcp_ms! > THRESH.lcp[0]) {
    const lcp = worstLcp.lab!.lcp_ms!;
    const page = worstLcp.page as SitePageKey;
    const real = worstLcp.field?.lcp_ms ? `; real users see ${fmtMs(worstLcp.field.lcp_ms.p)} (p75)` : "";
    const ids = new Set(worstLcp.opportunities.map((o) => o.id));
    const steps = [
      "preload the first product image with fetchpriority=high and serve it as WebP/AVIF at phone width",
      ids.has("render-blocking-insight") ? "defer render-blocking CSS/JS" : "",
      ids.has("unused-javascript") ? "load third-party app scripts after first paint" : "",
    ].filter(Boolean);
    fixes.push({
      title: `Mobile ${PAGE_LABEL[page].toLowerCase()}: LCP ${fmtMs(lcp)} to under 2.5 s`,
      evidence: `Lab LCP ${fmtMs(lcp)} on ${domainOf(worstLcp.url)}${new URL(worstLcp.url).pathname} (Google 'good' is 2.5 s or less)${real}.`,
      do: `${steps.join("; ")}.`.replace(/^./, (c) => c.toUpperCase()),
      outcome: "Main image shows sooner on phones; LCP is a Core Web Vitals ranking signal",
      impact: lcp > THRESH.lcp[1] ? "high" : "medium",
      effort: "medium",
      source: "measured",
      page,
    });
  }
  // 2. render-blocking resources (largest estimated saving)
  const rb = clientPsi
    .flatMap((r) => r.opportunities.filter((o) => o.id === "render-blocking-insight" && (o.savings_ms ?? 0) > 0).map((o) => ({ r, o })))
    .sort((a, b) => (b.o.savings_ms ?? 0) - (a.o.savings_ms ?? 0));
  if (rb.length) {
    const pagesHit = [...new Set(rb.map((x) => PAGE_LABEL[x.r.page as SitePageKey].toLowerCase()))];
    fixes.push({
      title: `Unblock first paint: save ~${fmtMs(rb[0].o.savings_ms!)}`,
      evidence: `Google estimates ~${fmtMs(rb[0].o.savings_ms!)} lost to render-blocking CSS/JS on the ${list(pagesHit)} (${rb.length} audits).`,
      do: "Inline critical CSS, add defer/async to theme and app scripts, and drop unused app embeds from the theme <head>.",
      outcome: `First content appears up to ~${fmtMs(rb[0].o.savings_ms!)} earlier (Google's estimate) on every template`,
      impact: (rb[0].o.savings_ms ?? 0) >= 1000 ? "high" : "medium",
      effort: "medium",
      source: "measured",
    });
  }
  // 3. JavaScript weight
  const js = clientPsi
    .flatMap((r) => r.opportunities.filter((o) => o.id === "unused-javascript").map((o) => ({ r, o })))
    .sort((a, b) => Number((b.o.display ?? "").replace(/[^\d]/g, "")) - Number((a.o.display ?? "").replace(/[^\d]/g, "")))[0];
  const clientScripts = Math.max(0, ...siteAudits.filter((a) => a.brand_id === client.id && a.script_count !== null).map((a) => a.script_count!));
  const leanest = bestRival((id) => {
    const xs = siteAudits.filter((a) => a.brand_id === id && COMPARE_PAGES.has(a.page) && a.script_count !== null).map((a) => a.script_count!);
    return xs.length ? Math.max(...xs) : null;
  }, true);
  if (js && clientScripts) {
    const tbtWorst = Math.max(...clientPsi.filter((r) => r.strategy === "mobile").map((r) => r.lab?.tbt_ms ?? 0));
    fixes.push({
      title: "Cut unused JavaScript and app scripts",
      evidence: `${opportunityLabel(js.o)} of unused JS on the ${PAGE_LABEL[js.r.page as SitePageKey].toLowerCase()}; up to ${clientScripts} <script> tags per page${leanest && leanest.v < clientScripts ? ` vs ${leanest.v} on ${leanest.s.short}` : ""}; mobile blocking time up to ${fmtMs(tbtWorst)}.`,
      do: "Audit installed apps (reviews, chat, pop-ups, analytics); remove unused ones, load the rest on interaction, and split theme JS per template.",
      outcome: "Lower Total Blocking Time and INP: taps respond faster on mid-range phones",
      impact: "high",
      effort: "medium",
      source: "measured",
    });
  }
  // 4. real-user INP
  const inpWorst = clientPsi.filter((r) => r.strategy === "mobile" && r.field?.inp_ms).sort((a, b) => b.field!.inp_ms!.p - a.field!.inp_ms!.p)[0];
  if (inpWorst && inpWorst.field!.inp_ms!.p > THRESH.inp[0]) {
    const v = inpWorst.field!.inp_ms!.p;
    const best = bestRival((id) => psi(d, id, inpWorst.page, "mobile")?.field?.inp_ms?.p ?? null, true);
    fixes.push({
      title: `Real-user tap delay: INP ${fmtMs(v)} to under 200 ms`,
      evidence: `Chrome UX Report INP ${fmtMs(v)} (p75, mobile ${PAGE_LABEL[inpWorst.page as SitePageKey].toLowerCase()})${best && best.v < v ? `; ${best.s.short} ${fmtMs(best.v)}` : ""}. Google 'good' is 200 ms.`,
      do: "Break up long main-thread tasks, debounce variant/pack-size handlers, and lazy-start chat and review widgets.",
      outcome: "INP moves into Google's 'good' band: add-to-cart and pack-size taps feel instant",
      impact: v > THRESH.inp[1] ? "high" : "medium",
      effort: "medium",
      source: "measured",
      page: inpWorst.page as SitePageKey,
    });
  }
  // 5. layout shift
  const clsWorst = clientPsi.filter((r) => (r.lab?.cls ?? 0) > THRESH.cls[0]).sort((a, b) => b.lab!.cls! - a.lab!.cls!)[0];
  if (clsWorst) {
    fixes.push({
      title: `Stop layout jumps on the ${PAGE_LABEL[clsWorst.page as SitePageKey].toLowerCase()} (CLS ${clsWorst.lab!.cls!.toFixed(2)})`,
      evidence: `Lab CLS ${clsWorst.lab!.cls!.toFixed(2)} on ${clsWorst.strategy} (Google 'good' is 0.1 or less).`,
      do: "Give banners and product images fixed width/height (aspect-ratio) and reserve space for late-loading bars and pop-ups.",
      outcome: "No mis-taps from content jumping as the page loads; CLS under 0.1",
      impact: clsWorst.lab!.cls! > THRESH.cls[1] ? "medium" : "low",
      effort: "low",
      source: "measured",
      page: clsWorst.page as SitePageKey,
    });
  }
  for (const f of fixes) f.area = "speed";
  const speedFixes = fixes.map((f) => ({ ...f }));
  // 6. technical SEO failures
  const mineChecks = checkRows.find((r) => r.id === client.id);
  if (mineChecks && !mineChecks.blocked) {
    const TECH_FIX: Record<string, { title: string; do: string; outcome: string; impact: Level }> = {
      img_alt: {
        title: "Add alt text to product images",
        do: "Write alt text as '<product> <flavour> <pack size>' in the product media fields and theme image tags.",
        outcome: "Products can show in Google Images; Lighthouse accessibility score rises",
        impact: "medium",
      },
      title: {
        title: "Shorten page titles to 60 characters",
        do: "Lead with product or category + key benefit, end with the brand; drop repeated taglines.",
        outcome: "Titles show in full on Google instead of being cut",
        impact: "medium",
      },
      meta_desc: {
        title: "Rewrite meta descriptions to 150-160 characters",
        do: "One sentence of benefit + offer per page; no keyword lists.",
        outcome: "Google is more likely to use your snippet as written",
        impact: "low",
      },
      h1: {
        title: "Give every listing page one H1",
        do: "Render the collection name as the page's single H1 (e.g. the category keyword).",
        outcome: "Clearer topic signal for category searches",
        impact: "medium",
      },
      og: {
        title: "Add og:image to every page",
        do: "Set a default share image and per-product images in the theme.",
        outcome: "Rich previews when links are shared on WhatsApp and social",
        impact: "low",
      },
      lazy: {
        title: "Lazy-load below-the-fold images",
        do: "Add loading=lazy to images after the first screen (never to the hero).",
        outcome: "Lighter first load on phones",
        impact: "low",
      },
      weight: {
        title: "Trim HTML size",
        do: "Stop inlining large JSON and SVGs into the page; paginate long grids.",
        outcome: "Faster parsing on phones",
        impact: "low",
      },
      canonical: {
        title: "Add canonical tags",
        do: "Set a self-referencing canonical on every page.",
        outcome: "Duplicate URLs stop splitting ranking signals",
        impact: "medium",
      },
    };
    CHECKS.forEach((c, i) => {
      const cell = mineChecks.cells[i];
      const f = TECH_FIX[c.k];
      if (!f || (cell.state !== "fail" && cell.state !== "warn")) return;
      const better = checkRows.filter((r) => r.id !== client.id && !r.blocked && r.cells[i].state === "pass");
      fixes.push({
        title: f.title,
        evidence: `${c.label}: ${cell.v}${better.length ? `; ${better[0].short} ${better[0].cells[i].v}` : ""}. ${c.why}.`,
        do: f.do,
        outcome: f.outcome,
        impact: cell.state === "fail" ? f.impact : "low",
        effort: "low",
        source: "measured",
        proof: { label: c.label, them: better[0]?.cells[i].v ?? "", us: cell.v, leader: better[0]?.short ?? "" },
      });
    });
  }
  for (const f of fixes) f.area ??= "tech";
  // 7. schema gaps (title in plain words; the evidence names the schema types)
  {
    const mine = schemaRows.find((r) => r.id === client.id);
    if (mine && !mine.blocked) {
      const allTypes = new Set(siteAudits.filter((a) => a.brand_id === client.id).flatMap((a) => a.jsonld_types));
      const want = ["AggregateRating", "BreadcrumbList", "ItemList", "FAQPage"].filter((t) => !allTypes.has(t));
      if (want.length) {
        const who = want
          .map((t) => ({ t, by: schemaRows.filter((r) => r.id !== client.id && !r.blocked && r.has[types.indexOf(t)]).map((r) => r.short) }))
          .filter((x) => x.by.length);
        fixes.push({
          title: `Add ${list(want.map((t) => SCHEMA_PLAIN[t] ?? t))} to your page code`,
          evidence: `None of ${list(want)} found on your audited pages${who.length ? `; ${who.map((x) => `${list(x.by)} ${x.by.length > 1 ? "have" : "has"} ${x.t}`).join(", ")}` : ""}.`,
          do: "Emit AggregateRating + Review inside Product JSON-LD from the review app, BreadcrumbList on product and listing pages, ItemList on listings, FAQPage where FAQs show.",
          outcome: "Eligible for star ratings, breadcrumbs and FAQ rich results in Google; re-checked on the next audit.",
          impact: want.includes("AggregateRating") ? "high" : "medium",
          effort: "low",
          source: "measured",
          proof: (() => {
            const best = schemaRows.filter((r) => r.id !== client.id && !r.blocked).sort((a, b) => b.n - a.n)[0];
            return { label: `Schema types found, of ${types.length}`, them: best ? String(best.n) : "", us: String(mine.n), leader: best?.short ?? "" };
          })(),
        });
      }
    }
  }
  for (const f of fixes) f.area ??= "schema";
  // 8. expert-review gaps (estimate)
  if (review) {
    for (const dim of ["ux", "plp", "search"] as ReviewDimKey[]) {
      const def = review.dims[dim];
      const mine = review.brands[client.id]?.[dim];
      if (!def || !mine) continue;
      for (const c of def.criteria) {
        if (mine.pass.includes(c.k)) continue;
        const who = rivals.filter((s) => review.brands[s.id]?.[dim]?.pass.includes(c.k)).map((s) => s.short);
        const obs = mine.obs.find((o) => o.k === c.k && !o.good);
        fixes.push({
          title: c.act ?? c.label,
          evidence: `${obs ? `${obs.t}. ` : `Missing on your ${PAGE_LABEL[def.page].toLowerCase()}. `}${who.length ? `${list(who)} ${who.length > 1 ? "pass" : "passes"} this check in the review.` : "No rival passed this check in the review."}`,
          do: c.do,
          outcome: c.outcome,
          impact: c.impact,
          effort: c.effort,
          source: "estimate",
          page: def.page,
          proof: { label: `"${c.label}", expert review`, them: `${who.length} of ${rivals.length}`, us: "not yet", leader: "Rivals passing" },
          passBy: who,
        });
      }
    }
  }
  for (const f of fixes) f.area ??= "ux";
  fixes.sort(
    (a, b) =>
      LEVEL_RANK[b.impact] - LEVEL_RANK[a.impact] ||
      LEVEL_RANK[a.effort] - LEVEL_RANK[b.effort] ||
      Number(a.source === "estimate") - Number(b.source === "estimate"),
  );

  // --- four-part audit: when present, Technical SEO and Schema head-to-head use its like-for-like checks
  const deep = buildSiteDeep(
    d,
    all.map((s) => ({ ...bs(s), id: s.id, website: s.row.website ?? null })),
    speedFixes,
  );
  const deepArea = (k: "technical" | "schema") => (deep.empty ? undefined : deep.areas.find((a) => a.k === k));
  // The schema move quotes the same like-for-like score as the Schema markup tab, not the older type count.
  {
    const sv = deepArea("schema")?.verdict;
    if (sv && sv.best !== null && sv.you !== null)
      for (const f of fixes)
        if (f.proof?.label.startsWith("Schema types found")) f.proof = { label: "Schema score, like for like (0-100)", them: String(sv.best), us: String(sv.you), leader: sv.bestShort };
  }
  for (const [hk, ak] of [
    ["tech", "technical"],
    ["schema", "schema"],
  ] as const) {
    const a = deepArea(ak);
    const i = h2h.findIndex((h) => h.k === hk);
    if (!a || i < 0) continue;
    const you = a.rows.find((r) => r.me);
    if (!you) continue;
    const theyBetter: SiteH2H["theyBetter"] = [];
    const weBetter: SiteH2H["weBetter"] = [];
    a.checks.forEach((c, j) => {
      const mine = you.cells[j];
      const read = a.rows.filter((r) => !r.me && r.cells[j].state !== "na");
      if (mine.state === "fail" || mine.state === "warn") {
        const who = read.find((r) => r.cells[j].state === "pass");
        if (who) theyBetter.push({ short: who.short, t: `${c.label}: ${who.cells[j].v}; yours: ${mine.v}` });
      } else if (mine.state === "pass" && read.length >= 2 && read.filter((r) => r.cells[j].state !== "pass").length * 2 >= read.length) {
        weBetter.push({ t: `${c.label}: ${mine.v} (${read.filter((r) => r.cells[j].state !== "pass").length} of ${read.length} rivals fall short)` });
      }
    });
    h2h[i] = {
      ...h2h[i],
      clientScore: a.verdict.you,
      // Your row uses the like-for-like score from the audit tab (checks both you and the
      // leading rival could be read on), so the card and the tab show the same number.
      rows: a.rows.map((r) => {
        const sc = r.me && a.verdict.you !== null ? a.verdict.you : r.score;
        return { ...bs(r), score: sc, label: sc === null ? (r.blocked ? "blocked" : "n/a") : `${sc}`, w: sc === null ? "0%" : pctW(sc) };
      }),
      verdict: a.verdict.state,
      theyBetter: theyBetter.slice(0, 4),
      weBetter: weBetter.slice(0, 3),
    };
  }

  // --- stats, headline, insights ---------------------------------------------
  const mHome = card.get(client.id);
  const bestPerf = bestRival((id) => card.get(id)?.mobile.perf ?? null, false);
  const ahead = h2h.filter((h) => h.verdict === "ahead");
  const behind = h2h.filter((h) => h.verdict === "behind");
  const stats: StatTile[] = [];
  if (mHome) {
    stats.push({
      l: "Mobile speed, home",
      v: mHome.mobile.perf === null ? "n/a" : `${mHome.mobile.perf}/100`,
      s: bestPerf ? `Best rival ${bestPerf.v} (${bestPerf.s.short})` : "Lighthouse performance",
      tone: mHome.mobile.perf === null ? "neutral" : bestPerf && mHome.mobile.perf < bestPerf.v ? "bad" : "good",
    });
    stats.push({
      l: "Real users, mobile home",
      v: mHome.fieldOverall ? mHome.fieldOverall.charAt(0) + mHome.fieldOverall.slice(1).toLowerCase() : "No data",
      s: mHome.field.length
        ? `LCP ${mHome.field.find((m) => m.k === "lcp")?.v ?? "n/a"}, INP ${mHome.field.find((m) => m.k === "inp")?.v ?? "n/a"}`
        : "Chrome UX Report",
      tone: mHome.fieldOverall === "FAST" ? "good" : mHome.fieldOverall === "SLOW" ? "bad" : "neutral",
    });
  }
  const dTech = deepArea("technical")?.rows.find((r) => r.me);
  const dSchema = deepArea("schema");
  const dSchemaMine = dSchema?.rows.find((r) => r.me);
  if (dTech && dSchemaMine && dSchema) {
    stats.push({
      l: "Technical checks passed",
      v: `${dTech.pass}/${dTech.of}`,
      s: `${dTech.cells.filter((c) => c.state === "fail").length} failing`,
      tone: dTech.cells.some((c) => c.state === "fail") ? "bad" : "good",
    });
    stats.push({
      l: "Schema checks passed",
      v: `${dSchemaMine.pass}/${dSchemaMine.of}`,
      s: dSchema.verdict.bestShort ? `${dSchema.verdict.bestShort} leads like for like` : "",
      tone: dSchema.verdict.state === "behind" ? "bad" : "good",
    });
  } else if (mineChecks && !mineChecks.blocked) {
    stats.push({
      l: "Technical SEO checks",
      v: `${mineChecks.pass}/${mineChecks.of}`,
      s: `${mineChecks.cells.filter((c) => c.state === "fail").length} failing`,
      tone: mineChecks.cells.some((c) => c.state === "fail") ? "bad" : "good",
    });
  }
  const mineSchema = schemaRows.find((r) => r.id === client.id);
  if (!(dTech && dSchemaMine) && mineSchema && !mineSchema.blocked) {
    const top = [...schemaRows].filter((r) => !r.blocked && r.id !== client.id).sort((a, b) => b.n - a.n)[0];
    stats.push({
      l: "Schema types",
      v: `${mineSchema.n}/${types.length}`,
      s: top ? `${top.short} has ${top.n}` : "",
      tone: top && top.n > mineSchema.n ? "bad" : "good",
    });
  }
  stats.push({
    l: "Dimensions behind rivals",
    v: `${behind.length} of ${h2h.length}`,
    s: `${ahead.length} ahead, ${h2h.length - ahead.length - behind.length} level`,
    tone: behind.length > ahead.length ? "bad" : "good",
  });

  const level = h2h.filter((h) => h.verdict === "level");
  const headline = {
    title: behind.length
      ? `${client.short}'s website trails rivals on ${behind.length} of ${h2h.length} fronts`
      : ahead.length
        ? `${client.short}'s website leads rivals on ${ahead.length} of ${h2h.length} fronts`
        : `${client.short}'s website is level with rivals`,
    body: [
      behind.length ? `Behind: ${list(behind.map((h) => h.label))}.` : "",
      ahead.length ? `Ahead: ${list(ahead.map((h) => h.label))}.` : "",
      level.length ? `Level: ${list(level.map((h) => h.label))}.` : "",
      `${fixes.filter((f) => f.impact === "high").length} high-impact fixes below.`,
    ]
      .filter(Boolean)
      .join(" "),
  };

  const insights: Insight[] = [];
  const top3 = fixes.slice(0, 3);
  if (behind.length) {
    const h = behind[0];
    insights.push({
      h: `Behind on ${h.label}`,
      p: h.theyBetter
        .slice(0, 2)
        .map((x) => `${x.short}: ${x.t}`)
        .join(". "),
      c: BAD_C,
    });
  }
  if (ahead.length) {
    const h = ahead[0];
    insights.push({
      h: `Ahead on ${h.label}`,
      p:
        h.weBetter
          .slice(0, 2)
          .map((x) => x.t)
          .join(". ") || `${client.short} scores ${h.clientScore}`,
      c: GOOD_C,
    });
  }
  if (top3.length) insights.push({ h: "Fix first", p: top3.map((f) => f.title).join("; "), c: WARN_C });

  const notes: string[] = [];
  for (const c of scorecards) if (c.note) notes.push(`${c.short}: ${c.note}`);
  if (blockedBrands.length)
    notes.push(
      `${list(blockedBrands.map((r) => r.short))} blocked automated capture (HTTP 403): no screenshots or HTML checks; Google's own PageSpeed run still worked.`,
    );
  const capturedAt = [...pageSpeed, ...siteShots, ...siteAudits]
    .map((r) => r.captured_at)
    .sort()
    .at(-1);

  return {
    empty: false,
    headline,
    stats,
    pages,
    scorecards,
    shots,
    checks,
    schema,
    h2h,
    fixes,
    insights,
    notes,
    method: {
      scores:
        "Google PageSpeed Insights (Lighthouse), one run per page and device. Speed score = average performance on home + product listing, mobile and desktop.",
      cwv: "Bars use Google's thresholds (good / needs improvement / poor). Lab = simulated mid-range phone on 4G; field = Chrome UX Report, real users, 75th percentile, 28 days.",
      checks:
        "Technical SEO = share of checks passed on home + product listing (warn counts half). Schema = share of the listed JSON-LD types present.",
      estimate: review ? `Site search, listing and UI/UX = share of review criteria met. ${review.basis}` : "No expert review recorded.",
    },
    deep,
    source: `Google PageSpeed Insights API, page HTML and screenshots captured ${capturedAt ? dayMonYear(capturedAt.slice(0, 10)) : ""}`.trim(),
  };
}
