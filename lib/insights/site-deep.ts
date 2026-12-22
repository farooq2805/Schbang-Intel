import type {
  AuditArea,
  AuditAreaKey,
  AuditCell,
  AuditRow,
  BrandSeries,
  CheckDef,
  CheckState,
  Fix,
  Level,
  SiteDeepView,
} from "@/lib/model/dashboard";
import type { Dataset, PageSpeedRow, SiteDeepAuditRow } from "@/lib/model/rows";
import { dayMonYear, kfmt } from "./format";

/**
 * Four-part SEO audit for the Web screen (Dashboard.site.deep): schema markup,
 * technical, on-page and off-page. Pure: reads `ds.siteDeepAudits` (parsed
 * page HTML, robots.txt, sitemap), `ds.pageSpeed` (Google PageSpeed),
 * `ds.shelf` (marketplace search results) and `ds.serpResults` (Google top 10).
 * No brand names here: brands come from `ds.brands`.
 *
 * Honesty rules:
 * - A blocked site is "not read", never a fail.
 * - Product-level schema (Product, ratings, GTIN) is only judged where a
 *   product page was read or a Product node was found; otherwise "not read".
 * - Backlinks and authority are not measured (no Ahrefs / Semrush / Search
 *   Console access): the off-page area says so and only shows the signals the
 *   data has.
 * - Thresholds that are Schbang rules of thumb (script count, links) say so
 *   in the check's `why`.
 */

export type DeepSeries = BrandSeries & { id: string; website: string | null };

const PAGE_LABEL: Record<string, string> = { home: "Home", plp: "Product listing", pdp: "Product page" };
const PAGE_SHORT: Record<string, string> = { home: "home", plp: "listing", pdp: "product" };
const PAGE_ORDER = ["home", "plp", "pdp"];
const COMPARE = new Set(["home", "plp"]);
const RANK: Record<CheckState, number> = { fail: 3, warn: 2, pass: 1, na: 0 };
const LEVEL_RANK: Record<Level, number> = { high: 3, medium: 2, low: 1 };

/** Registrable-ish host: "www.example.com" -> "example.com". */
function host(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}
function list(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}
const bs = (s: BrandSeries): BrandSeries => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color });
const worst = (xs: CheckState[]): CheckState => xs.reduce<CheckState>((w, x) => (RANK[x] > RANK[w] ? x : w), "na");
const cell = (k: string, state: CheckState, v: string, t?: string): AuditCell => (t ? { k, state, v, t } : { k, state, v });
const na = (k: string, v = "not read"): AuditCell => ({ k, state: "na", v });
function score(cells: AuditCell[]): number | null {
  const s = cells.filter((c) => c.state !== "na");
  if (!s.length) return null;
  return Math.round((s.reduce((a, c) => a + (c.state === "pass" ? 1 : c.state === "warn" ? 0.5 : 0), 0) / s.length) * 100);
}
function hhmm(iso: string): string {
  const m = iso.match(/T(\d\d:\d\d)/);
  return `${dayMonYear(iso.slice(0, 10))}${m && m[1] !== "00:00" ? `, ${m[1]} UTC` : ""}`;
}

/** Per-page values joined for a multi-page cell: "81 / 81" plus "home 81, listing 81". */
function perPage<T>(rows: SiteDeepAuditRow[], get: (r: SiteDeepAuditRow) => T | null, fmt: (v: T) => string): { v: string; t: string } {
  const xs = rows.map((r) => ({ p: r.page, v: get(r) })).filter((x) => x.v !== null) as { p: string; v: T }[];
  const vals = xs.map((x) => fmt(x.v));
  const uniq = [...new Set(vals)];
  return { v: uniq.length === 1 ? uniq[0] : vals.join(" / "), t: xs.map((x) => `${PAGE_SHORT[x.p]} ${fmt(x.v)}`).join(", ") };
}

// ---------------------------------------------------------------------------
// check definitions
// ---------------------------------------------------------------------------

const SCHEMA_CHECKS: CheckDef[] = [
  { k: "org", label: "Organization + logo", why: "Tells Google who the brand is; feeds the knowledge panel and logo in results" },
  { k: "search", label: "Site search box (SearchAction)", why: "WebSite + SearchAction on the home page describes the store's search" },
  { k: "breadcrumb", label: "BreadcrumbList", why: "Shows the category path instead of a raw URL in Google results" },
  { k: "itemlist", label: "Listing markup (ItemList / CollectionPage)", why: "Describes a category page as a list of products" },
  { k: "product", label: "Product with price + stock", why: "Product + Offer (price, availability) is what shopping results read" },
  { k: "rating", label: "aggregateRating", why: "Star ratings in Google results need aggregateRating inside Product" },
  { k: "review", label: "review", why: "Individual reviews in markup back up the star rating" },
  { k: "gtin", label: "GTIN / barcode", why: "Lets Google match the product across shops and Shopping listings" },
  { k: "faq", label: "FAQPage", why: "Optional. Google now shows FAQ rich results mainly for government and health sites; still read by AI answers" },
  { k: "valid", label: "JSON-LD parses", why: "A block that is not valid JSON is ignored by Google" },
];

const TECH_CHECKS: CheckDef[] = [
  { k: "speed", label: "Mobile speed score (home)", why: "Google Lighthouse performance: 90+ good, 50-89 needs work, under 50 poor" },
  { k: "lcp", label: "LCP, lab (home, mobile)", why: "When the main image shows: 2.5 s or less is Google's 'good'" },
  { k: "inp", label: "INP, real users (home, mobile)", why: "Tap-to-response time from the Chrome UX Report: 200 ms or less is 'good'" },
  { k: "cls", label: "CLS, lab (home, mobile)", why: "How much the page jumps while loading: 0.1 or less is 'good'" },
  { k: "weight", label: "HTML size (KB)", why: "Under 500 KB passes; over 1 MB slows parsing on phones" },
  { k: "scripts", label: "<script> tags per page", why: "Each script costs download and main-thread time. Schbang rule of thumb: 100 or fewer passes, over 200 fails" },
  { k: "blocking", label: "Render-blocking files in <head>", why: "Stylesheets and scripts the browser must load before painting. 3 or fewer passes, over 8 fails" },
  { k: "third", label: "Third-party script hosts", why: "Every outside host is another connection and another point of failure. 3 or fewer passes" },
  { k: "https", label: "HTTPS", why: "Required for trust and a light ranking signal" },
  { k: "canonical", label: "Self-referencing canonical", why: "Stops filtered and tracking URLs splitting ranking signals" },
  { k: "index", label: "Indexable (no noindex)", why: "A noindex tag removes the page from Google" },
  { k: "robots", label: "robots.txt names the sitemap", why: "Helps crawlers find every product URL" },
  { k: "sitemap", label: "XML sitemap", why: "A readable sitemap gets new products indexed faster; URL count shown when every child sitemap was read" },
  { k: "ai", label: "AI crawlers allowed", why: "Blocking GPTBot, ClaudeBot or PerplexityBot in robots.txt keeps the site out of AI answers" },
  { k: "viewport", label: "Mobile viewport", why: "width=device-width, needed for mobile-friendly pages" },
];

const ONPAGE_CHECKS: CheckDef[] = [
  { k: "title", label: "Title length (chars)", why: "30-65 characters shows in full on Google; longer gets cut" },
  { k: "meta", label: "Meta description (chars)", why: "70-160 characters is used as the snippet; missing or long gets rewritten" },
  { k: "h1", label: "One text H1", why: "One H1 in words, not an image, tells Google and screen readers the page topic" },
  { k: "h2", label: "H2 sub-headings", why: "Two or more H2s break the page into topics Google can match to searches" },
  { k: "words", label: "Words of copy", why: "300+ visible words gives Google something to rank; under 150 is thin" },
  { k: "alt", label: "Image alt text", why: "Share of images with alt text: image search and accessibility (90%+ passes)" },
  { k: "links", label: "Internal links", why: "Links to other pages on the site spread ranking to products. Schbang rule of thumb: 30+ passes" },
  { k: "og", label: "Share image (og:image)", why: "Sets the picture when the page is shared on WhatsApp and social" },
  { k: "twitter", label: "Twitter / X card tags", why: "Controls the preview on X; minor" },
  { k: "lang", label: "Page language set", why: "<html lang> helps Google serve the right language" },
];

const OFFPAGE_CHECKS: CheckDef[] = [
  { k: "sameas", label: "Social profiles linked (sameAs)", why: "Organization sameAs links tie the site to the brand's profiles: an entity signal for Google and AI answers. 5+ passes" },
  { k: "markets", label: "Marketplaces listing the brand", why: "Platforms (of those searched) where the brand showed in category search results" },
  { k: "listings", label: "Marketplace search results held", why: "Results the brand held across the category searches; pass at 75%+ of the leader" },
  { k: "ratings", label: "Marketplace ratings", why: "Ratings on the listings found, summed: social proof that also feeds Google Shopping. Pass at 75%+ of the leader" },
  { k: "organic", label: "Own site in Google top 10", why: "Tracked searches where the brand's own site ranks on page one: the outcome links and authority buy. A quarter or more passes" },
];

const PRODUCT_PROPS: CheckDef[] = [
  { k: "name", label: "name", why: "Product name" },
  { k: "image", label: "image", why: "Product image" },
  { k: "description", label: "description", why: "Product description" },
  { k: "sku", label: "sku", why: "Stock-keeping unit" },
  { k: "brand", label: "brand", why: "Brand entity" },
  { k: "offers_price", label: "offers.price", why: "Price, needed for price in results" },
  { k: "offers_price_currency", label: "offers.priceCurrency", why: "Currency, needed with price" },
  { k: "offers_availability", label: "offers.availability", why: "In stock / out of stock" },
  { k: "aggregate_rating", label: "aggregateRating", why: "Star rating in results" },
  { k: "review", label: "review", why: "Individual reviews" },
  { k: "gtin", label: "gtin", why: "Barcode, for product matching" },
];

const NOT_MEASURED: SiteDeepView["notMeasured"] = [
  { t: "Referring domains and backlinks", why: "How many other sites link to each brand, and how fast that grows", tool: "Ahrefs, Semrush or Google Search Console (Links report, own site only)" },
  { t: "Domain authority / rating", why: "A third-party estimate of link strength; useful to compare brands, not a Google metric", tool: "Ahrefs Domain Rating or Semrush Authority Score" },
  { t: "Anchor text and link quality", why: "Whether links use category words and come from relevant sites", tool: "Ahrefs or Semrush" },
  { t: "Unlinked brand mentions", why: "Articles that name a brand without linking: the easiest links to win", tool: "Ahrefs Content Explorer, Brand24 or Google Alerts" },
  { t: "Lost and toxic links", why: "Links that dropped or could hurt trust", tool: "Ahrefs or Semrush" },
];

/** Hosts whose results are marketplaces or video, not editorial pages (generic platform domains). */
const NON_EDITORIAL = /(^|\.)(amazon|flipkart|bigbasket|blinkit|zeptonow|swiggy|jiomart|myntra|nykaa|youtube|facebook|instagram|wikipedia|reddit|quora|google)\./;
const AI_BOTS_NOTE = "GPTBot, ClaudeBot, PerplexityBot, Google-Extended";

// ---------------------------------------------------------------------------
// builder
// ---------------------------------------------------------------------------

export const EMPTY_DEEP: SiteDeepView = {
  empty: true,
  areas: [],
  product: { props: [], rows: [], note: "" },
  snippet: null,
  scripts: [],
  notMeasured: [],
  pagesRead: [],
  captured: "",
};

export function buildSiteDeep(ds: Dataset, all: DeepSeries[], speedFixes: Fix[]): SiteDeepView {
  const deep = ds.siteDeepAudits ?? [];
  if (!deep.length) return { ...EMPTY_DEEP };
  const pageSpeed = ds.pageSpeed ?? [];
  const shelf = ds.shelf ?? [];
  const serp = ds.serpResults ?? [];
  const brands = all.filter((s) => deep.some((r) => r.brand_id === s.id));
  const client = brands.find((s) => s.me) ?? brands[0];
  const rivals = brands.filter((s) => s.id !== client.id);

  const pagesOf = (id: string, compareOnly: boolean) =>
    deep
      .filter((r) => r.brand_id === id && (!compareOnly || COMPARE.has(r.page)))
      .sort((a, b) => PAGE_ORDER.indexOf(a.page) - PAGE_ORDER.indexOf(b.page));
  const readable = (id: string, compareOnly = true) => pagesOf(id, compareOnly).filter((r) => !r.blocked);
  const isBlocked = (id: string) => {
    const p = pagesOf(id, false);
    return p.length > 0 && p.every((r) => r.blocked);
  };
  const psi = (id: string, page: string, strategy: "mobile" | "desktop"): PageSpeedRow | undefined =>
    pageSpeed.find((r) => r.brand_id === id && r.page === page && r.strategy === strategy && r.primary_domain);

  const mkRows = (checks: CheckDef[], cellsFor: (s: DeepSeries, rows: SiteDeepAuditRow[]) => AuditCell[], allowBlocked = false): AuditRow[] =>
    brands.map((s) => {
      const blocked = isBlocked(s.id);
      const cells = blocked && !allowBlocked ? checks.map((c) => na(c.k, "blocked")) : cellsFor(s, readable(s.id));
      const read = cells.filter((c) => c.state !== "na");
      return { ...bs(s), blocked, cells, pass: read.filter((c) => c.state === "pass").length, of: read.length, score: score(cells) };
    });

  // ---- schema -------------------------------------------------------------
  const schemaCells = (s: DeepSeries): AuditCell[] => {
    const rows = readable(s.id, false); // product-level needs every page read
    const cmp = rows.filter((r) => COMPARE.has(r.page));
    const pdpRead = rows.some((r) => r.page === "pdp");
    const types = new Set(rows.flatMap((r) => r.jsonld_types));
    const prods = rows.filter((r) => r.product).map((r) => ({ page: r.page, p: r.product! }));
    const anyProp = (k: keyof NonNullable<SiteDeepAuditRow["product"]>) => prods.find((x) => x.p[k]);
    const productLevel = (k: string, has: { page: string } | undefined, label: string): AuditCell =>
      has
        ? cell(k, "pass", `on ${PAGE_SHORT[has.page]}`)
        : pdpRead || prods.length
          ? cell(k, "fail", "missing", `${label} not found on the ${list(rows.map((r) => PAGE_SHORT[r.page]))} pages read`)
          : na(k, "product page not read");
    const org = rows.find((r) => r.organization);
    const full = prods.find((x) => x.p.offers_price && x.p.offers_availability);
    return [
      org ? cell("org", org.organization_logo ? "pass" : "warn", org.organization_logo ? "with logo" : "no logo") : cell("org", "fail", "missing"),
      cmp.some((r) => r.website_search_action) ? cell("search", "pass", "yes") : cell("search", "fail", "missing"),
      (() => {
        const b = rows.find((r) => r.breadcrumb);
        return b ? cell("breadcrumb", "pass", `on ${PAGE_SHORT[b.page]}`) : cell("breadcrumb", "fail", "missing");
      })(),
      (() => {
        const plp = cmp.find((r) => r.page === "plp");
        if (!plp) return na("itemlist");
        const t = ["ItemList", "CollectionPage"].filter((x) => plp.jsonld_types.includes(x));
        return t.length ? cell("itemlist", "pass", t.join(" + ")) : cell("itemlist", "fail", "missing");
      })(),
      full
        ? cell("product", "pass", `on ${PAGE_SHORT[full.page]}`)
        : prods.length
          ? cell("product", "warn", "no price / stock", `Product node on the ${PAGE_SHORT[prods[0].page]} page without offers.price or availability`)
          : pdpRead
            ? cell("product", "fail", "missing")
            : na("product", "product page not read"),
      productLevel("rating", anyProp("aggregate_rating"), "aggregateRating"),
      productLevel("review", anyProp("review"), "review"),
      productLevel("gtin", anyProp("gtin"), "GTIN"),
      types.has("FAQPage") ? cell("faq", "pass", "yes") : cell("faq", "warn", "none"),
      (() => {
        const e = rows.reduce((a, r) => a + (r.jsonld_errors ?? 0), 0);
        const blocks = rows.reduce((a, r) => a + (r.jsonld_blocks ?? 0), 0);
        if (!blocks) return cell("valid", "fail", "no JSON-LD");
        return e ? cell("valid", "fail", `${e} broken`) : cell("valid", "pass", `${blocks} blocks, 0 errors`);
      })(),
    ];
  };

  // ---- technical ----------------------------------------------------------
  const techCells = (s: DeepSeries, rows: SiteDeepAuditRow[]): AuditCell[] => {
    const mh = psi(s.id, "home", "mobile");
    const ok = mh?.ok ? mh : undefined;
    const band = (k: "lcp" | "cls" | "inp", n: number | null | undefined): CheckState => {
      if (n === null || n === undefined) return "na";
      const t = { lcp: [2500, 4000], cls: [0.1, 0.25], inp: [200, 500] }[k];
      return n <= t[0] ? "pass" : n <= t[1] ? "warn" : "fail";
    };
    const ms = (n: number) => (n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`);
    const maxOf = (get: (r: SiteDeepAuditRow) => number | null) => {
      const xs = rows.map(get).filter((x): x is number => x !== null);
      return xs.length ? Math.max(...xs) : null;
    };
    const site = rows[0];
    const scripts = maxOf((r) => r.script_count);
    const blocking = maxOf((r) => (r.render_blocking_css === null ? null : r.render_blocking_css + (r.render_blocking_js ?? 0)));
    const hosts = [...new Set(rows.flatMap((r) => r.third_party_script_hosts))];
    const kb = maxOf((r) => r.html_kb);
    const perf = ok?.perf ?? null;
    const lcp = ok?.lab?.lcp_ms ?? null;
    const inp = ok?.field?.inp_ms?.p ?? null;
    const cls = ok?.lab?.cls ?? null;
    return [
      perf === null ? na("speed", mh ? "n/a" : "not run") : cell("speed", perf >= 90 ? "pass" : perf >= 50 ? "warn" : "fail", `${perf}/100`),
      lcp === null ? na("lcp", "n/a") : cell("lcp", band("lcp", lcp), ms(lcp)),
      inp === null ? na("inp", "no real-user data") : cell("inp", band("inp", inp), ms(inp)),
      cls === null ? na("cls", "n/a") : cell("cls", band("cls", cls), cls.toFixed(2)),
      kb === null
        ? na("weight")
        : cell("weight", kb < 500 ? "pass" : kb <= 1000 ? "warn" : "fail", `${kb.toLocaleString("en-US")}`, perPage(rows, (r) => r.html_kb, (v) => `${v} KB`).t),
      scripts === null
        ? na("scripts")
        : cell("scripts", scripts <= 100 ? "pass" : scripts <= 200 ? "warn" : "fail", `${scripts}`, perPage(rows, (r) => r.script_count, (v) => `${v}`).t),
      blocking === null
        ? na("blocking")
        : cell(
            "blocking",
            blocking <= 3 ? "pass" : blocking <= 8 ? "warn" : "fail",
            `${blocking}`,
            rows.map((r) => `${PAGE_SHORT[r.page]} ${r.render_blocking_css ?? 0} CSS + ${r.render_blocking_js ?? 0} JS`).join(", "),
          ),
      rows.length ? cell("third", hosts.length <= 3 ? "pass" : hosts.length <= 6 ? "warn" : "fail", `${hosts.length} hosts`, hosts.join(", ")) : na("third"),
      rows.length ? (rows.every((r) => r.https) ? cell("https", "pass", "yes") : cell("https", "fail", "no")) : na("https"),
      (() => {
        if (!rows.length) return na("canonical");
        if (rows.every((r) => r.canonical_self)) return cell("canonical", "pass", "self");
        return rows.some((r) => !r.canonical) ? cell("canonical", "fail", "missing") : cell("canonical", "warn", "points elsewhere");
      })(),
      rows.length ? (rows.some((r) => r.noindex) ? cell("index", "fail", "noindex found") : cell("index", "pass", "yes")) : na("index"),
      !site || site.robots_sitemaps === null ? na("robots") : site.robots_sitemaps > 0 ? cell("robots", "pass", "yes") : cell("robots", "fail", "no"),
      !site || !site.sitemap_kind
        ? na("sitemap")
        : site.sitemap_url_count !== null
          ? cell("sitemap", "pass", `${site.sitemap_url_count.toLocaleString("en-US")} URLs`, site.sitemap_url_count_note ?? undefined)
          : cell("sitemap", "pass", "found, not counted", site.sitemap_url_count_note ?? undefined),
      !site || site.robots_disallow_count === null
        ? na("ai")
        : site.robots_blocks_ai_bots.length
          ? cell("ai", "warn", `blocks ${site.robots_blocks_ai_bots.length}`, site.robots_blocks_ai_bots.join(", "))
          : cell("ai", "pass", "allowed", `None of ${AI_BOTS_NOTE} blocked`),
      rows.length ? (rows.every((r) => r.viewport_ok) ? cell("viewport", "pass", "ok") : cell("viewport", "fail", "missing")) : na("viewport"),
    ];
  };

  // ---- on-page ------------------------------------------------------------
  const onpageCells = (_s: DeepSeries, rows: SiteDeepAuditRow[]): AuditCell[] => {
    if (!rows.length) return ONPAGE_CHECKS.map((c) => na(c.k));
    const each = (k: string, get: (r: SiteDeepAuditRow) => number | null, st: (n: number) => CheckState, unit = ""): AuditCell => {
      const xs = rows.filter((r) => get(r) !== null);
      if (!xs.length) return na(k);
      const p = perPage(xs, get, (v) => `${v.toLocaleString("en-US")}${unit}`);
      return cell(k, worst(xs.map((r) => st(get(r)!))), p.v, p.t);
    };
    const h1State = (r: SiteDeepAuditRow): { s: CheckState; v: string } => {
      const n = r.h1_count ?? 0;
      if (n === 0) return { s: "fail", v: "none" };
      if (n > 1) return { s: "warn", v: `${n}` };
      return /^\[image\]/i.test(r.h1_text[0] ?? "") ? { s: "warn", v: "image only" } : { s: "pass", v: "1" };
    };
    const h1s = rows.map((r) => ({ r, ...h1State(r) }));
    const h1v = [...new Set(h1s.map((x) => x.v))];
    return [
      each("title", (r) => r.title_len, (n) => (n === 0 ? "fail" : n >= 30 && n <= 65 ? "pass" : n >= 20 && n <= 70 ? "warn" : "fail")),
      each("meta", (r) => r.meta_desc_len, (n) => (n === 0 ? "fail" : n >= 70 && n <= 160 ? "pass" : n <= 200 ? "warn" : "fail")),
      cell(
        "h1",
        worst(h1s.map((x) => x.s)),
        h1v.length === 1 ? h1v[0] : h1s.map((x) => x.v).join(" / "),
        h1s.map((x) => `${PAGE_SHORT[x.r.page]}: ${x.v}`).join(", "),
      ),
      each("h2", (r) => r.h2_count, (n) => (n >= 2 ? "pass" : n === 1 ? "warn" : "fail")),
      each("words", (r) => r.word_count, (n) => (n >= 300 ? "pass" : n >= 150 ? "warn" : "fail")),
      each("alt", (r) => r.img_alt_pct, (n) => (n >= 90 ? "pass" : n >= 60 ? "warn" : "fail"), "%"),
      each("links", (r) => r.internal_links, (n) => (n >= 30 ? "pass" : n >= 10 ? "warn" : "fail")),
      rows.every((r) => r.og_image) ? cell("og", "pass", "yes") : cell("og", "fail", rows.some((r) => r.og_image) ? "some pages" : "missing"),
      rows.every((r) => (r.twitter_tags ?? 0) > 0) ? cell("twitter", "pass", "yes") : cell("twitter", "warn", "missing"),
      rows.every((r) => r.lang) ? cell("lang", "pass", [...new Set(rows.map((r) => r.lang))].join(", ")) : cell("lang", "warn", "missing"),
    ];
  };

  // ---- off-page signals ---------------------------------------------------
  const platforms = [...new Set(shelf.map((r) => r.platform))];
  const domainsOf = (s: DeepSeries): Set<string> =>
    new Set(
      [host(s.website), ...deep.filter((r) => r.brand_id === s.id).map((r) => host(r.url)), ...pageSpeed.filter((r) => r.brand_id === s.id).map((r) => host(r.url))].filter(
        Boolean,
      ),
    );
  const searches = [...new Set(serp.map((r) => r.keyword))];
  const organic = (s: DeepSeries) => {
    const ds_ = domainsOf(s);
    const hits = serp.filter((r) => ds_.has(r.domain.replace(/^www\./, "")));
    return { n: new Set(hits.map((r) => r.keyword)).size, hits };
  };
  const listings = (id: string) => shelf.filter((r) => r.brand_id === id);
  const ratingSum = (id: string) => {
    const seen = new Map<string, number>();
    for (const r of listings(id)) if (r.rating_count) seen.set(`${r.platform}|${r.product_id}`, Math.max(seen.get(`${r.platform}|${r.product_id}`) ?? 0, r.rating_count));
    return [...seen.values()].reduce((a, b) => a + b, 0);
  };
  const maxListings = Math.max(0, ...brands.map((s) => listings(s.id).length));
  const maxRatings = Math.max(0, ...brands.map((s) => ratingSum(s.id)));
  const maxOrganic = Math.max(0, ...brands.map((s) => organic(s).n));
  const rel = (n: number, max: number): CheckState => (max <= 0 ? "na" : n >= 0.75 * max ? "pass" : n >= 0.25 * max ? "warn" : "fail");
  const offCells = (s: DeepSeries): AuditCell[] => {
    const rows = readable(s.id, false);
    const sameAs = rows.map((r) => r.organization_same_as).filter((x): x is number => x !== null);
    const sa = sameAs.length ? Math.max(...sameAs) : null;
    const plats = new Set(listings(s.id).map((r) => r.platform));
    const n = listings(s.id).length;
    const rs = ratingSum(s.id);
    const o = organic(s);
    return [
      isBlocked(s.id)
        ? na("sameas", "blocked")
        : sa === null
          ? cell("sameas", "fail", "none")
          : cell("sameas", sa >= 5 ? "pass" : sa >= 1 ? "warn" : "fail", `${sa} profiles`),
      platforms.length
        ? cell(
            "markets",
            plats.size === platforms.length ? "pass" : plats.size * 2 >= platforms.length ? "warn" : "fail",
            `${plats.size} of ${platforms.length}`,
            [...plats].join(", "),
          )
        : na("markets", "not measured"),
      shelf.length ? cell("listings", rel(n, maxListings), `${n} of ${shelf.length}`) : na("listings", "not measured"),
      shelf.length ? cell("ratings", rel(rs, maxRatings), rs ? kfmt(rs) : "0") : na("ratings", "not measured"),
      searches.length
        ? cell(
            "organic",
            o.n === 0 ? "fail" : o.n * 4 >= searches.length ? "pass" : "warn",
            `${o.n} of ${searches.length}`,
            o.hits.map((h) => `"${h.keyword}" #${h.position}`).join(", "),
          )
        : na("organic", "not measured"),
    ];
  };

  const schemaRows = mkRows(SCHEMA_CHECKS, (s) => schemaCells(s));
  const techRows = mkRows(TECH_CHECKS, (s, rows) => techCells(s, rows), true).map((r) => {
    // a blocked site still has Google's own PageSpeed run
    if (!r.blocked) return r;
    const keep = new Set(["speed", "lcp", "inp", "cls", "https"]);
    const cells = r.cells.map((c) => (keep.has(c.k) ? c : na(c.k, "blocked")));
    const read = cells.filter((c) => c.state !== "na");
    return { ...r, cells, pass: read.filter((c) => c.state === "pass").length, of: read.length, score: score(cells) };
  });
  const onRows = mkRows(ONPAGE_CHECKS, (s, rows) => onpageCells(s, rows));
  const offRows = mkRows(OFFPAGE_CHECKS, (s) => offCells(s), true);

  const rowOf = (rows: AuditRow[], s: DeepSeries) => rows.find((r) => r.brand === s.brand)!;
  const cellOf = (rows: AuditRow[], s: DeepSeries, k: string) => rowOf(rows, s).cells.find((c) => c.k === k)!;
  const passers = (rows: AuditRow[], k: string) => rivals.filter((s) => cellOf(rows, s, k).state === "pass");

  // ---- fixes ----------------------------------------------------------------
  const cRows = readable(client.id, false);
  const cPdp = cRows.find((r) => r.page === "pdp");
  const fix = (f: Omit<Fix, "source"> & { source?: Fix["source"] }): Fix => ({ source: "measured", ...f });

  const schemaFixes: Fix[] = [];
  {
    const cs = (k: string) => cellOf(schemaRows, client, k);
    const pr = cRows.find((r) => r.product)?.product ?? null;
    const missingProd = pr ? (["aggregate_rating", "review"] as const).filter((k) => !pr[k]) : [];
    if (pr && missingProd.length) {
      const who = passers(schemaRows, "rating");
      const has = (Object.keys(pr) as (keyof typeof pr)[]).filter((k) => pr[k]).length;
      schemaFixes.push(
        fix({
          title: "Put star ratings into Product schema",
          evidence: `Your product page's Product markup has ${has} of ${Object.keys(pr).length} properties but no ${list(missingProd.map((k) => (k === "aggregate_rating" ? "aggregateRating" : "review")))}${who.length ? `; ${list(who.map((s) => s.short))} ${who.length > 1 ? "show" : "shows"} aggregateRating` : ""}.`,
          do: "Have the review app write the rating and review count into the Product JSON-LD on every product page (snippet below), then test one URL in Google's Rich Results Test.",
          outcome: "Product pages become eligible for star ratings in Google results",
          impact: "high",
          effort: "low",
          area: "schema",
          page: "pdp",
          proof: { label: "aggregateRating in Product markup", them: who.length ? "yes" : "", us: "no", leader: who[0]?.short ?? "" },
        }),
      );
    }
    if (pr && !pr.gtin)
      schemaFixes.push(
        fix({
          title: "Add GTIN barcodes to products",
          evidence: `No gtin on your product page's Product markup${passers(schemaRows, "gtin").length ? "" : " (no rival page read has it either)"}.`,
          do: "Fill the barcode field for every variant in the store admin and emit it as gtin13 in Product JSON-LD (the snippet below does this).",
          outcome: "Google can match the product to Shopping listings and other sellers",
          impact: "medium",
          effort: "medium",
          area: "schema",
          page: "pdp",
        }),
      );
    if (cs("breadcrumb").state === "fail") {
      const who = passers(schemaRows, "breadcrumb");
      schemaFixes.push(
        fix({
          title: "Add BreadcrumbList to listing and product pages",
          evidence: `No BreadcrumbList on any of your ${cRows.length} pages read${who.length ? `; ${list(who.map((s) => s.short))} ${who.length > 1 ? "have" : "has"} it` : ""}.`,
          do: "Emit Home > Category > Product as BreadcrumbList JSON-LD in the listing and product templates.",
          outcome: "Google shows the category path under your result instead of a URL",
          impact: "medium",
          effort: "low",
          area: "schema",
          proof: who.length ? { label: "BreadcrumbList markup", them: "yes", us: "no", leader: who[0].short } : undefined,
        }),
      );
    }
    if (cs("itemlist").state === "fail") {
      const who = passers(schemaRows, "itemlist");
      schemaFixes.push(
        fix({
          title: "Mark up listing pages as ItemList",
          evidence: `Your product listing page carries no ItemList or CollectionPage markup${who.length ? `; ${list(who.map((s) => s.short))} ${who.length > 1 ? "do" : "does"}` : ""}.`,
          do: "Add CollectionPage with an ItemList of the product URLs shown on each collection page.",
          outcome: "Google reads the category page as a list of your products",
          impact: "low",
          effort: "low",
          area: "schema",
          page: "plp",
        }),
      );
    }
    if (cs("faq").state !== "pass" && passers(schemaRows, "faq").length) {
      const who = passers(schemaRows, "faq");
      schemaFixes.push(
        fix({
          title: "Add FAQPage where FAQs already show",
          evidence: `${list(who.map((s) => s.short))} ${who.length > 1 ? "mark" : "marks"} up FAQs; you do not.`,
          do: "Wrap existing product and category FAQs in FAQPage JSON-LD; write answers to the questions shoppers ask (ingredients, how to use, allergens).",
          outcome: "Clear question-answer pairs that AI answers can quote. Google rarely shows FAQ stars for shops now",
          impact: "low",
          effort: "low",
          area: "schema",
        }),
      );
    }
  }

  const techFixes: Fix[] = speedFixes.map((f) => ({ ...f, area: "speed" as const }));
  {
    const blk = cellOf(techRows, client, "blocking");
    const rbCovered = speedFixes.some((f) => /render-blocking/i.test(f.evidence));
    const rbFix = rbCovered ? techFixes.find((f) => /render-blocking/i.test(f.evidence)) : undefined;
    if (rbFix && blk.state !== "pass" && blk.state !== "na") {
      // same problem as Google's render-blocking audit: add the page-code count to that fix instead of a second card
      const best = rivals
        .map((s) => ({ s, c: cellOf(techRows, s, "blocking") }))
        .filter((x) => x.c.state !== "na")
        .sort((a, b) => Number(a.c.v) - Number(b.c.v))[0];
      rbFix.evidence = `${rbFix.evidence} The page code loads ${blk.t ?? blk.v} in <head>${best ? `; ${best.s.short} loads ${best.c.v} files` : ""}.`;
      if (best) rbFix.proof = { label: "Render-blocking files in <head>", them: best.c.v, us: blk.v, leader: best.s.short };
    } else if (blk.state === "fail" || blk.state === "warn") {
      const best = rivals
        .map((s) => ({ s, c: cellOf(techRows, s, "blocking") }))
        .filter((x) => x.c.state !== "na")
        .sort((a, b) => Number(a.c.v) - Number(b.c.v))[0];
      techFixes.push(
        fix({
          title: `Cut render-blocking files from ${blk.v} to 3`,
          evidence: `${blk.t ?? blk.v} in <head> before anything paints${best ? `; ${best.s.short} has ${best.c.v}` : ""}.`,
          do: "Inline the CSS the first screen needs, load the rest with media=print onload, and move app stylesheets out of <head>.",
          outcome: "Faster first paint on every template",
          impact: "medium",
          effort: "medium",
          area: "tech",
          proof: best ? { label: "Render-blocking files in <head>", them: best.c.v, us: blk.v, leader: best.s.short } : undefined,
        }),
      );
    }
    const third = cellOf(techRows, client, "third");
    if (third.state === "fail")
      techFixes.push(
        fix({
          title: "Trim third-party script hosts",
          evidence: `${third.v}: ${third.t}.`,
          do: "Drop tags you no longer use, and route the rest through the tag manager after page load.",
          outcome: "Fewer outside connections before the page is usable",
          impact: "low",
          effort: "low",
          area: "tech",
        }),
      );
    for (const k of ["canonical", "index", "robots", "viewport"]) {
      const c = cellOf(techRows, client, k);
      if (c.state !== "fail") continue;
      const def = TECH_CHECKS.find((x) => x.k === k)!;
      techFixes.push(
        fix({
          title: `Fix: ${def.label}`,
          evidence: `${def.label}: ${c.v}. ${def.why}.`,
          do: k === "index" ? "Remove the noindex tag from pages that should rank." : `Set ${def.label.toLowerCase()} on every template.`,
          outcome: def.why,
          impact: k === "index" ? "high" : "medium",
          effort: "low",
          area: "tech",
        }),
      );
    }
    const ai = cellOf(techRows, client, "ai");
    if (ai.state === "warn")
      techFixes.push(
        fix({
          title: "Let AI crawlers read the site",
          evidence: `robots.txt blocks ${ai.t}.`,
          do: "Remove the Disallow rules for AI answer crawlers unless there is a legal reason to keep them.",
          outcome: "Product pages can be cited in ChatGPT, Perplexity and Gemini answers",
          impact: "high",
          effort: "low",
          area: "tech",
        }),
      );
  }

  const onFixes: Fix[] = [];
  {
    const best = (k: string) =>
      rivals.map((s) => ({ s, c: cellOf(onRows, s, k) })).filter((x) => x.c.state === "pass")[0];
    const pages = (pred: (r: SiteDeepAuditRow) => boolean, val: (r: SiteDeepAuditRow) => string) =>
      cRows.filter(pred).map((r) => `${PAGE_SHORT[r.page]} ${val(r)}`);
    const longT = pages((r) => (r.title_len ?? 0) > 65, (r) => `${r.title_len}`);
    if (longT.length) {
      const b = best("title");
      onFixes.push(
        fix({
          title: "Shorten page titles to 60 characters",
          evidence: `Titles run ${list(longT)} characters; Google cuts at about 60${b ? `. ${b.s.short}: ${b.c.v}` : ""}.`,
          do: "Lead with the product or category and one benefit, end with the brand; drop the store tagline that repeats on every page.",
          outcome: "Titles show in full in search results",
          impact: "medium",
          effort: "low",
          area: "onpage",
          proof: b ? { label: "Title length, chars", them: b.c.v, us: longT.map((x) => x.split(" ")[1]).join(" / "), leader: b.s.short } : undefined,
        }),
      );
    }
    const badM = pages((r) => r.meta_desc_len !== null && (r.meta_desc_len === 0 || r.meta_desc_len > 160 || r.meta_desc_len < 70), (r) => `${r.meta_desc_len}`);
    if (badM.length)
      onFixes.push(
        fix({
          title: "Rewrite meta descriptions to 150-160 characters",
          evidence: `Meta descriptions: ${list(badM)} characters (70-160 is used as written).`,
          do: "One sentence of benefit plus one proof point per page; no keyword lists.",
          outcome: "Google more likely to show your snippet as written",
          impact: "low",
          effort: "low",
          area: "onpage",
        }),
      );
    const h1Bad = cRows.filter((r) => (r.h1_count ?? 0) !== 1 || /^\[image\]/i.test(r.h1_text[0] ?? ""));
    if (h1Bad.length) {
      const desc = h1Bad.map((r) =>
        (r.h1_count ?? 0) === 0 ? `the ${PAGE_SHORT[r.page]} page has none` : (r.h1_count ?? 0) > 1 ? `the ${PAGE_SHORT[r.page]} page has ${r.h1_count}` : `the ${PAGE_SHORT[r.page]} page's only H1 is the logo image`,
      );
      const b = best("h1");
      onFixes.push(
        fix({
          title: "Give every page one H1 in words",
          evidence: `${list(desc).replace(/^./, (c) => c.toUpperCase())}${b ? `. ${b.s.short} passes on every page read` : ""}.`,
          do: "Keep the logo as an image, not the H1. Render the category name as the listing page's H1 and a short promise line as the home page's H1.",
          outcome: "Clear topic signal for category searches; screen readers announce the page",
          impact: "medium",
          effort: "low",
          area: "onpage",
        }),
      );
    }
    const alt = cellOf(onRows, client, "alt");
    if (alt.state !== "pass" && alt.state !== "na") {
      const b = best("alt");
      onFixes.push(
        fix({
          title: "Write alt text for product images",
          evidence: `Only ${alt.t ?? alt.v} of images carry alt text${b ? `; ${b.s.short} ${b.c.v}` : ""}.`,
          do: "Use '<product> <flavour> <pack size>' as alt text in the product media fields; mark decorative images alt=\"\".",
          outcome: "Products can show in Google Images; accessibility score rises",
          impact: "medium",
          effort: "low",
          area: "onpage",
          proof: b ? { label: "Images with alt text", them: b.c.v, us: alt.v, leader: b.s.short } : undefined,
        }),
      );
    }
    const words = cellOf(onRows, client, "words");
    if (words.state === "fail" || words.state === "warn")
      onFixes.push(
        fix({
          title: "Add category copy to listing pages",
          evidence: `Visible copy: ${words.t ?? words.v} words.`,
          do: "Add 150-250 words under the product grid answering what the category is for and how to choose.",
          outcome: "More searches the page can match",
          impact: "medium",
          effort: "low",
          area: "onpage",
        }),
      );
  }

  const offFixes: Fix[] = [
    fix({
      title: "Measure backlinks before the next review",
      evidence: "Referring domains, authority and anchor text are not in this audit: they need Ahrefs, Semrush or Search Console access.",
      do: `Share Search Console access for the store (Links report) or add an Ahrefs / Semrush project for the ${brands.length} brand domains, so off-page can be scored.`,
      outcome: "Off-page moves from 'not measured' to a scored comparison",
      impact: "medium",
      effort: "low",
      area: "offpage",
      source: "estimate",
    }),
  ];
  {
    const org = cellOf(offRows, client, "organic");
    const editorial = serp.filter((r) => !NON_EDITORIAL.test(r.domain) && !brands.some((s) => domainsOf(s).has(r.domain.replace(/^www\./, ""))));
    const edCount = new Map<string, number>();
    for (const r of editorial) edCount.set(r.domain, (edCount.get(r.domain) ?? 0) + 1);
    const edDomains = [...edCount.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([d]) => d);
    const mk = serp.filter((r) => NON_EDITORIAL.test(r.domain)).length;
    if (searches.length && edDomains.length) {
      offFixes.unshift(
        fix({
          title: "Get named on the pages that rank for your searches",
          evidence: `Your own site ranks in the top 10 for ${org.v} tracked searches. Of ${serp.length} top-10 results, ${mk} are marketplaces, video or reference sites and ${editorial.length} sit on ${edDomains.length} other websites (e.g. ${edDomains.slice(0, 3).join(", ")}).`,
          do: "Go through those pages, pick the articles, listicles and expert blogs, and pitch samples and product data for inclusion with a link.",
          outcome: "Links from pages Google already trusts for these searches, and more brand mentions for AI answers to pick up",
          impact: "high",
          effort: "medium",
          area: "offpage",
          source: "measured",
          proof: { label: "Own site in Google top 10, tracked searches", them: String(maxOrganic), us: org.v.split(" ")[0], leader: "Best in set" },
        }),
      );
    }
    const sa = cellOf(offRows, client, "sameas");
    const bestSa = rivals.map((s) => ({ s, n: parseInt(cellOf(offRows, s, "sameas").v, 10) })).filter((x) => !Number.isNaN(x.n)).sort((a, b) => b.n - a.n)[0];
    if (sa.state !== "pass" || (bestSa && bestSa.n >= parseInt(sa.v, 10) + 3))
      offFixes.push(
        fix({
          title: "Link every official profile in Organization sameAs",
          evidence: `sameAs lists ${sa.v}${bestSa ? `; ${bestSa.s.short} lists ${bestSa.n}` : ""}.`,
          do: "Add Instagram, YouTube, LinkedIn, X, Facebook, Wikipedia (if any) and marketplace brand stores to sameAs.",
          outcome: "Google and AI answers tie the site to the brand's profiles",
          impact: "low",
          effort: "low",
          area: "offpage",
        }),
      );
  }

  const sortFix = (xs: Fix[]) =>
    [...xs].sort(
      (a, b) =>
        LEVEL_RANK[b.impact] - LEVEL_RANK[a.impact] || LEVEL_RANK[a.effort] - LEVEL_RANK[b.effort] || Number(a.source === "estimate") - Number(b.source === "estimate"),
    );

  // ---- areas ----------------------------------------------------------------
  const blockedShort = brands.filter((s) => isBlocked(s.id)).map((s) => s.short);
  /** Client vs the best rival, scored only on the checks both could be read on (like for like). */
  const verdict = (rows: AuditRow[], label: string, noun: string, measured: boolean): AuditArea["verdict"] => {
    const you = rowOf(rows, client);
    const pts = (c: AuditCell) => (c.state === "pass" ? 1 : c.state === "warn" ? 0.5 : 0);
    const cmp = rivals
      .map((s) => {
        const them = rowOf(rows, s);
        const idx = them.cells.map((c, i) => i).filter((i) => them.cells[i].state !== "na" && you.cells[i].state !== "na");
        if (!idx.length) return null;
        const sc = (r: AuditRow) => Math.round((idx.reduce((a, i) => a + pts(r.cells[i]), 0) / idx.length) * 100);
        const passN = (r: AuditRow) => idx.filter((i) => r.cells[i].state === "pass").length;
        return { r: them, n: idx.length, them: sc(them), us: sc(you), themPass: passN(them), usPass: passN(you) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.them - a.them || b.n - a.n);
    const best = cmp[0];
    if (!best) return { state: "na", you: you.score, best: null, bestShort: "", bestLogo: "", text: `${label}: not enough read to compare.` };
    const state = best.us >= best.them + 5 ? "ahead" : best.us <= best.them - 5 ? "behind" : "level";
    const basis = best.n === you.of ? `all ${best.n} checks` : `the ${best.n} checks both sites could be read on`;
    const tail = measured ? "" : " Signals only: links and authority are not measured.";
    const text =
      (state === "ahead"
        ? `You lead on ${noun}. On ${basis}, you pass ${best.usPass} and the strongest rival, ${best.r.short}, passes ${best.themPass}.`
        : state === "behind"
          ? `${best.r.short} leads on ${noun}. On ${basis}, they pass ${best.themPass} and you pass ${best.usPass}.`
          : `Level with ${best.r.short} on ${noun}. On ${basis}, you pass ${best.usPass} and they pass ${best.themPass}.`) + tail;
    return { state, you: best.us, best: best.them, bestShort: best.r.short, bestLogo: best.r.logo, text };
  };
  const blockedNote = blockedShort.length ? ` ${list(blockedShort)} blocked automated reads (HTTP 403), so shown as not read.` : "";
  const area = (k: AuditAreaKey, label: string, sub: string, checks: CheckDef[], rows: AuditRow[], fixes: Fix[], note: string, noun: string, measured = true): AuditArea => ({
    k,
    label,
    sub,
    measured,
    checks,
    rows,
    verdict: verdict(rows, label, noun, measured),
    fixes: sortFix(fixes),
    note,
  });

  const rivalPdp = rivals.some((s) => readable(s.id, false).some((r) => r.page === "pdp"));
  const areas: AuditArea[] = [
    area(
      "schema",
      "Schema markup",
      "Structured data (JSON-LD) Google and AI answers read for rich results",
      SCHEMA_CHECKS,
      schemaRows,
      schemaFixes,
      `All pages read per brand.${cPdp && !rivalPdp ? ` Only ${client.short}'s product page was read; rivals' product-level checks count only Product markup found on their home or listing page.` : ""}${blockedNote}`,
      "schema",
    ),
    area(
      "technical",
      "Technical",
      "Speed, page weight, scripts, crawling and indexing",
      TECH_CHECKS,
      techRows,
      techFixes,
      `Speed checks from Google PageSpeed (mobile home, one lab run; INP from real users). Page checks are the worse of home and product listing.${blockedNote.replace("so shown as not read", "so only Google's own speed run is shown")}`,
      "technical health",
    ),
    area(
      "onpage",
      "On-page",
      "Titles, headings, copy, images and links on each page",
      ONPAGE_CHECKS,
      onRows,
      onFixes,
      `Home and product listing pages; each cell shows both values (home / listing), the worse one sets the status.${cPdp ? ` ${client.short}'s product page is used in the fixes.` : ""}${blockedNote}`,
      "on-page basics",
    ),
    area(
      "offpage",
      "Off-page",
      "Links and authority are not measured yet; these are the signals the data does have",
      OFFPAGE_CHECKS,
      offRows,
      offFixes,
      `Marketplace columns from ${shelf.length} search results on ${platforms.length} platforms (${[...new Set(shelf.map((r) => r.query))].length} category searches). Google top 10 from ${searches.length} tracked searches. Backlinks not measured.`,
      "off-page signals",
      false,
    ),
  ];

  // ---- product props ----------------------------------------------------------
  const productRows = brands.map((s) => {
    const rows = readable(s.id, false);
    const best = rows
      .filter((r) => r.product)
      .sort((a, b) => Object.values(b.product!).filter(Boolean).length - Object.values(a.product!).filter(Boolean).length)[0];
    const pdpRead = rows.some((r) => r.page === "pdp");
    const blocked = isBlocked(s.id);
    const cells = PRODUCT_PROPS.map((p) =>
      best ? cell(p.k, best.product![p.k as keyof NonNullable<SiteDeepAuditRow["product"]>] ? "pass" : "fail", best.product![p.k as keyof NonNullable<SiteDeepAuditRow["product"]>] ? "yes" : "no") : na(p.k),
    );
    return {
      ...bs(s),
      blocked,
      pageLabel: blocked ? "blocked" : best ? PAGE_LABEL[best.page] : pdpRead ? "no Product markup" : "product page not read",
      found: !!best,
      cells,
      n: cells.filter((c) => c.state === "pass").length,
    };
  });

  // ---- snippet ------------------------------------------------------------------
  let snippet: SiteDeepView["snippet"] = null;
  const cProdRow = cRows.find((r) => r.page === "pdp") ?? cRows.find((r) => r.product);
  if (cProdRow) {
    const p = cProdRow.product;
    const has = (k: keyof NonNullable<SiteDeepAuditRow["product"]>) => !!p?.[k];
    const shopify = cRows.some((r) => r.third_party_script_hosts.includes("cdn.shopify.com")) || /\/products\//.test(cProdRow.url);
    const kept = PRODUCT_PROPS.filter((x) => has(x.k as keyof NonNullable<SiteDeepAuditRow["product"]>)).map((x) => x.label);
    const added = PRODUCT_PROPS.filter((x) => !has(x.k as keyof NonNullable<SiteDeepAuditRow["product"]>) && x.k !== "review").map((x) => x.label);
    const placeholders: string[] = [];
    let text: string;
    if (shopify) {
      placeholders.push(
        "gtin: fill each variant's Barcode field in the store admin; the line is skipped while it is blank",
        "aggregateRating: your review app must write the standard reviews.rating and reviews.rating_count product metafields (most Shopify review apps have a setting for this); the block is skipped until it does",
        "review: individual reviews are not added here; switch on your review app's own review markup",
        "Remove the theme's existing Product JSON-LD block so the page carries one Product node",
      );
      text = [
        "{% comment %} Product JSON-LD. Paste into the product template (main product section). {% endcomment %}",
        "{%- assign v = product.selected_or_first_available_variant -%}",
        '<script type="application/ld+json">',
        "{",
        '  "@context": "https://schema.org",',
        '  "@type": "Product",',
        '  "name": {{ product.title | json }},',
        '  "image": {{ product.featured_image | image_url: width: 1200 | prepend: "https:" | json }},',
        '  "description": {{ product.description | strip_html | strip | truncate: 500 | json }},',
        '  "sku": {{ v.sku | json }},',
        '  {%- if v.barcode != blank %}"gtin13": {{ v.barcode | json }},{% endif %}',
        '  "brand": { "@type": "Brand", "name": {{ product.vendor | json }} },',
        '  "offers": {',
        '    "@type": "Offer",',
        '    "url": {{ shop.url | append: v.url | json }},',
        '    "price": {{ v.price | divided_by: 100.0 | json }},',
        '    "priceCurrency": {{ cart.currency.iso_code | json }},',
        '    "availability": "https://schema.org/{% if v.available %}InStock{% else %}OutOfStock{% endif %}"',
        "  }{%- if product.metafields.reviews.rating_count.value > 0 -%},",
        '  "aggregateRating": {',
        '    "@type": "AggregateRating",',
        '    "ratingValue": {{ product.metafields.reviews.rating.value.rating | json }},',
        '    "bestRating": {{ product.metafields.reviews.rating.value.scale_max | json }},',
        '    "reviewCount": {{ product.metafields.reviews.rating_count.value | json }}',
        "  }",
        "  {%- endif %}",
        "}",
        "</script>",
      ].join("\n");
    } else {
      placeholders.push("Replace every <<FILL: ...>> with the product's own value from your catalogue; do not publish with placeholders left in");
      const F = (x: string) => `"<<FILL: ${x}>>"`;
      text = [
        '<script type="application/ld+json">',
        "{",
        '  "@context": "https://schema.org",',
        '  "@type": "Product",',
        `  "name": ${F("product name")},`,
        `  "image": ${F("absolute image URL")},`,
        `  "description": ${F("short description")},`,
        `  "sku": ${F("SKU")},`,
        `  "gtin13": ${F("13-digit barcode")},`,
        `  "brand": { "@type": "Brand", "name": ${F("brand name")} },`,
        `  "offers": { "@type": "Offer", "price": ${F("price, number only")}, "priceCurrency": "INR", "availability": "https://schema.org/InStock" },`,
        `  "aggregateRating": { "@type": "AggregateRating", "ratingValue": ${F("average rating")}, "reviewCount": ${F("number of reviews")} }`,
        "}",
        "</script>",
      ].join("\n");
    }
    snippet = {
      text,
      url: cProdRow.url,
      lang: shopify ? "liquid" : "json",
      kept,
      added,
      placeholders,
      note: shopify
        ? "Built for the store's Shopify theme: every value is a theme variable, filled per product at render time. Nothing is typed in by hand."
        : "Values are placeholders: fill them from the catalogue.",
    };
  }

  // ---- scripts ------------------------------------------------------------------
  const scripts = brands.map((s) => {
    const rows = readable(s.id);
    const max = (get: (r: SiteDeepAuditRow) => number | null) => {
      const xs = rows.map(get).filter((x): x is number => x !== null);
      return xs.length ? Math.max(...xs) : null;
    };
    return {
      ...bs(s),
      blocked: isBlocked(s.id),
      scripts: max((r) => r.script_count),
      external: max((r) => r.external_scripts),
      hosts: [...new Set(rows.flatMap((r) => r.third_party_script_hosts))].sort(),
      blockingCss: max((r) => r.render_blocking_css),
      blockingJs: max((r) => r.render_blocking_js),
    };
  });

  // ---- pages read -----------------------------------------------------------------
  const pagesRead = brands.map((s) => ({
    ...bs(s),
    pages: pagesOf(s.id, false).map((r) => ({
      label: PAGE_LABEL[r.page],
      url: r.url,
      status: r.blocked ? `blocked${r.http_status ? ` (HTTP ${r.http_status})` : ""}` : r.http_status ? `HTTP ${r.http_status}` : "read",
      ok: !r.blocked,
      when: hhmm(r.captured_at),
      title: r.title,
      text: r.h1_text,
    })),
  }));
  const times = deep.filter((r) => !r.blocked).map((r) => r.captured_at).sort();
  const captured = times.length
    ? `Page HTML, robots.txt and sitemaps read ${dayMonYear(times[0].slice(0, 10))}${times[0].slice(0, 10) !== times[times.length - 1].slice(0, 10) ? ` to ${dayMonYear(times[times.length - 1].slice(0, 10))}` : ""} (plain parsing, nothing executed)`
    : "";

  return {
    empty: false,
    areas,
    product: {
      props: PRODUCT_PROPS,
      rows: productRows,
      note: `Best Product node found per brand, from the pages read.${cPdp && !rivalPdp ? ` Rivals' product pages were not read, so their row reflects home and listing pages only.` : ""}`,
    },
    snippet,
    scripts,
    notMeasured: NOT_MEASURED,
    pagesRead,
    captured,
  };
}
