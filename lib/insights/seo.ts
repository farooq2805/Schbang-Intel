/**
 * SEO & search view (Dashboard.seo): Google page-one rankings, People also
 * ask, related searches and Google Trends for the client's category keywords.
 * Pure: reads only the dataset (no clock; dates come from the rows / ds.asOf).
 * Nothing here names a brand, keyword or date: the client, competitors and
 * keywords all come from the dataset.
 *
 * Honesty rules baked in:
 * - Rankings are Google page one (desktop, English) in the client's country
 *   on the fetch date: one snapshot, not an average.
 * - Trends values are relative interest (0-100), never search volumes.
 * - A page one that is mostly about something else (e.g. a same-named app)
 *   is flagged "off-topic" and its opportunity score is capped.
 */
import type {
  BrandInterestView,
  BrandRank,
  Insight,
  OpportunityScore,
  SeoKeywordRow,
  SeoView,
  SerpKind,
  SerpTop,
  StatTile,
  TrendQueryView,
  TrendSpark,
  TrendTermView,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, SerpResultRow, TrendQueryRow, TrendSeriesRow } from "@/lib/model/rows";
import { dayMonYear, mean, pyFixed } from "./format";
import { escapeRegExp } from "@/lib/scoring";
import { buildRanking } from "./seoRanking";

// ---------------------------------------------------------------------------
// constants
// ---------------------------------------------------------------------------

const GOOD = "#006C10";
const WARN = "#FF6428";
const BAD = "#DC3C3D";
const INK = "#0B0A0B";
/** Competitor colours for brand-interest charts: neutral greys, darkest first. */
const RIVAL_COLORS = ["#4A4A4A", "#7A7A7A", "#A3A3A3", "#C4C4C4", "#D9D9D9"];

/** Shopping platforms, matched on the first label of the domain (amazon.in, amazon.com). */
export const MARKETPLACES = new Set([
  "amazon", "flipkart", "jiomart", "bigbasket", "blinkit", "zepto", "swiggy", "healthkart", "nykaa", "myntra",
  "tatacliq", "1mg", "netmeds", "meesho", "snapdeal", "dmart", "nutrabay", "pharmeasy", "ajio", "firstcry",
]);

/** Video, reference, forum, social and news sites (first label of the domain). */
const PUBLISHER_LABELS = new Set([
  "youtube", "wikipedia", "reddit", "quora", "facebook", "instagram", "pinterest", "medium", "linkedin", "x",
  "twitter", "healthline", "webmd", "ncbi", "nih", "harvard", "sciencedirect", "bbcgoodfood", "foodnetwork",
  "hindustantimes", "indiatoday", "timesofindia", "ndtv", "thehindu", "indianexpress", "livemint", "economictimes",
  "news18", "firstpost", "vogue", "cosmopolitan", "lbb", "tripadvisor", "zomato",
]);
/** Article-style titles: lists, reviews, guides, recipes, questions. */
const ARTICLE_TITLE = /\b(best|top\s*\d+|\d+\s+(best|easy|healthy)|review|reviews|recipe|recipes|how to|guide|benefits|vs\.?|what (is|are)|nutrition|according to)\b|\?/i;

/** Words that carry no category meaning (for the off-topic check and query tokens). */
const STOP = new Set(
  (
    "best india indian for the and with near what which how are buy online healthy high weight loss price prices " +
    "review reviews free does good better should daily make made from your that this have much many when why who " +
    "than more most list brand brands top easy without while only work also just like into over under about after " +
    "before here there they them their then some such very will would could can get got you our all any each every " +
    "other another same new now one two three four five day days time times way ways use used using know need want " +
    "here home page site official shop store stores order deals deal offer offers rs inr"
  ).split(/\s+/),
);

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

const compact = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const stem = (w: string): string => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
function tokens(s: string): string[] {
  return (s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length >= 4 && !STOP.has(w)).map(stem);
}
/** De-duplicates strings case-insensitively, keeping the first spelling and order. */
function uniq(xs: string[]): string[] {
  const seen = new Set<string>();
  return xs.filter((x) => {
    const k = x.toLowerCase().trim();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
const w100 = (v: number, max: number): string => `${max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0}%`;
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const signed = (n: number): string => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}%`;

/** Host without "www." / "m." prefixes. */
function bareHost(domain: string): string {
  return domain.toLowerCase().replace(/^(www\d?|m)\./, "");
}
/** Every label of the host except the last one or two (TLDs): "blog.fabindia.com" -> ["blog", "fabindia"]. */
function nameLabels(domain: string): string[] {
  const parts = bareHost(domain).split(".");
  const tldN = parts.length >= 3 && parts[parts.length - 2].length <= 3 ? 2 : 1;
  return parts.slice(0, Math.max(1, parts.length - tldN));
}

function countryName(code: string): string {
  const c = (code || "").toUpperCase();
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c;
  } catch {
    return c;
  }
}

/** Newest fetched day across the SEO rows, else ds.asOf. */
export function seoAsOf(ds: Dataset): string {
  const days = [...(ds.serpQueries ?? []), ...(ds.trendSeries ?? [])].map((r) => r.fetched_at.slice(0, 10)).sort();
  return days[days.length - 1] ?? ds.asOf;
}

// ---------------------------------------------------------------------------
// domain classification
// ---------------------------------------------------------------------------

/** Generic words that cannot identify a brand on their own (a domain "proteinsnacks.in" is not a brand). */
const GENERIC_NAME_WORDS = new Set([
  "the", "a", "an", "and", "of", "foods", "food", "snacks", "snack", "protein", "bar", "bars", "health", "healthy",
  "nutrition", "natural", "organic", "india", "store", "shop", "official", "co", "company", "brand", "products",
]);

/** Compact names a domain label may carry for a brand: short, name, aliases, handle, and 2+ word runs of the name. */
function brandNameKeys(b: BrandRow): Set<string> {
  const keys = new Set<string>();
  const add = (s: string | null | undefined) => {
    const k = compact(s ?? "");
    if (k.length >= 5 && !GENERIC_NAME_WORDS.has(k)) keys.add(k);
  };
  add(b.short);
  add(b.name);
  for (const a of b.aliases ?? []) add(a);
  if (b.ig_handle) add(b.ig_handle.replace(/\.(in|co|com)$/i, ""));
  if (b.domain) add(nameLabels(b.domain).join(""));
  const words = b.name.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    for (let j = i + 2; j <= words.length; j++) {
      const run = words.slice(i, j);
      if (run.every((w) => GENERIC_NAME_WORDS.has(w.toLowerCase()))) continue;
      add(run.join(""));
    }
  }
  return keys;
}

export interface DomainClassifier {
  (domain: string, title?: string): { kind: SerpKind; brand: BrandRow | null };
}

/**
 * Classifies a page-one domain. client/competitor: the brand's own domain (or
 * a subdomain), or a domain whose name is the brand's name ("true-elements.com").
 * marketplace: a shopping platform. publisher: video, reference, forum, news
 * or an article-style page. other: everything else (mostly other brands' shops).
 */
export function domainClassifier(brands: BrandRow[]): DomainClassifier {
  const keyed = brands.map((b) => ({ b, keys: brandNameKeys(b), domain: b.domain ? bareHost(b.domain) : null }));
  return (domain: string, title = "") => {
    const host = bareHost(domain);
    for (const { b, domain: bd } of keyed) {
      if (bd && (host === bd || host.endsWith(`.${bd}`))) return { kind: b.is_client ? "client" : "competitor", brand: b };
    }
    const label = compact(nameLabels(host).join(""));
    const last = compact(nameLabels(host).slice(-1)[0] ?? "");
    for (const { b, keys } of keyed) {
      if (keys.has(label) || keys.has(last)) return { kind: b.is_client ? "client" : "competitor", brand: b };
    }
    const labels = bareHost(host).split(".");
    if (labels.some((l) => MARKETPLACES.has(l))) return { kind: "marketplace", brand: null };
    if (labels.some((l) => PUBLISHER_LABELS.has(l))) return { kind: "publisher", brand: null };
    if (ARTICLE_TITLE.test(title) && !/^\s*(buy|shop|order)\b/i.test(title)) return { kind: "publisher", brand: null };
    return { kind: "other", brand: null };
  };
}

/** Brands named in a text (name, short or alias, word boundaries, case-insensitive). */
function brandsInText(text: string, brands: BrandRow[]): BrandRow[] {
  if (!text) return [];
  return brands.filter((b) =>
    [b.name, b.short, ...(b.aliases ?? [])]
      .filter((n) => n && n.length >= 3)
      .some((n) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(n)}(?![\\p{L}\\p{N}])`, "iu").test(text)),
  );
}

// ---------------------------------------------------------------------------
// Trends
// ---------------------------------------------------------------------------

/**
 * Momentum: (mean of the last 8 complete weeks / mean of the 8 weeks before
 * - 1) * 100, rounded. Partial (current) weeks are dropped. null when fewer
 * than 16 complete weeks or the prior mean is 0.
 */
export function momentum(points: { values: number[]; partial?: boolean }[], i = 0): number | null {
  const full = points.filter((p) => !p.partial).map((p) => p.values[i] ?? 0);
  if (full.length < 16) return null;
  const last = mean(full.slice(-8));
  const prior = mean(full.slice(-16, -8));
  if (!prior) return null;
  return Math.round((last / prior - 1) * 100);
}

function sparkOf(s: TrendSeriesRow, i = 0): TrendSpark {
  const pts = s.points;
  const values = pts.map((p) => p.values[i] ?? 0);
  let peakI = 0;
  values.forEach((v, k) => {
    if (v > values[peakI]) peakI = k;
  });
  const m = momentum(pts, i);
  return {
    term: s.terms[i] ?? s.term,
    points: values,
    labels: pts.map((p) => p.label),
    avg: s.averages[i] ?? Math.round(mean(values)),
    peak: { label: pts[peakI]?.label ?? "", value: values[peakI] ?? 0 },
    momentum: m,
    momentumLabel: m === null ? "n/a" : signed(m),
  };
}

/**
 * The single-term series for a keyword: the exact term, else the longest
 * term whose words all appear in the keyword (ties: the one nearer the end,
 * the head noun in English). "best protein bar in india" -> "protein bar".
 */
export function seriesForKeyword(keyword: string, series: TrendSeriesRow[]): TrendSeriesRow | null {
  const singles = series.filter((s) => !s.is_comparison);
  const k = keyword.toLowerCase().trim();
  const exact = singles.find((s) => s.term.toLowerCase() === k);
  if (exact) return exact;
  const kw = k.split(/\s+/).map(stem);
  let best: { s: TrendSeriesRow; n: number; at: number } | null = null;
  for (const s of singles) {
    const tw = s.term.toLowerCase().split(/\s+/).map(stem);
    // contiguous match
    let at = -1;
    for (let i = 0; i + tw.length <= kw.length; i++) {
      if (tw.every((w, j) => kw[i + j] === w)) at = i;
    }
    if (at < 0) continue;
    if (!best || tw.length > best.n || (tw.length === best.n && at > best.at)) best = { s, n: tw.length, at };
  }
  return best?.s ?? null;
}

function queryView(q: TrendQueryRow, brands: BrandRow[], max: number): TrendQueryView {
  const breakout = /breakout/i.test(q.formatted);
  const b = brandsInText(q.query, brands)[0] ?? null;
  return {
    term: q.term,
    query: q.query,
    value: q.value,
    label: breakout ? "Breakout" : q.formatted || String(q.value),
    breakout,
    brandShort: b?.short ?? null,
    w: breakout ? "100%" : w100(q.value, max),
  };
}

function queryList(rows: TrendQueryRow[], brands: BrandRow[], n: number): TrendQueryView[] {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank).slice(0, n);
  const max = Math.max(0, ...sorted.filter((q) => !/breakout/i.test(q.formatted)).map((q) => q.value));
  return sorted.map((q) => queryView(q, brands, max));
}

// ---------------------------------------------------------------------------
// opportunity score
// ---------------------------------------------------------------------------

export interface OpportunityInput {
  clientRank: number | null;
  competitorRank: { short: string; rank: number } | null;
  interest: number | null; // Trends average 0-100, null when no series
  momentum: number | null;
  rising: number; // rising queries on the keyword's Trends term
  breakouts: number;
  offTopic: boolean;
  clientShort: string;
}

/** Points per input. Max: gap 40 + competitor 15 + interest 20 + momentum 15 + rising 10 = 100. */
export const OPPORTUNITY_METHOD =
  "Score out of 100 = client gap (40 if the client is not on page one, 25 at #4-10, 10 at #2-3, 0 at #1) " +
  "+ competitor proof (15 when a tracked competitor is on page one) + interest level (Trends average × 0.2, max 20) " +
  "+ momentum (last 8 weeks vs prior 8, -25% or worse = 0, +25% or better = 15) " +
  "+ rising queries (1 point each, 3 per Breakout, max 10). Off-topic page ones are capped at 30. " +
  "High is 60 or more, Medium 40-59, Low under 40.";

export function opportunityScore(x: OpportunityInput): OpportunityScore {
  const gap = x.clientRank === null ? 40 : x.clientRank >= 4 ? 25 : x.clientRank >= 2 ? 10 : 0;
  const comp = x.competitorRank ? 15 : 0;
  const interest = x.interest === null ? 0 : Math.round(Math.max(0, Math.min(100, x.interest)) * 0.2);
  const mom = x.momentum === null ? 0 : Math.round(((Math.max(-25, Math.min(25, x.momentum)) + 25) / 50) * 15);
  const rise = Math.min(10, x.rising - x.breakouts + x.breakouts * 3);
  const inputs: OpportunityScore["inputs"] = [
    { l: `${x.clientShort} rank`, v: x.clientRank === null ? "Not on page 1" : `#${x.clientRank}`, pts: gap },
    {
      l: "Competitor on page 1",
      v: x.competitorRank ? `${x.competitorRank.short} #${x.competitorRank.rank}` : "None",
      pts: comp,
    },
    { l: "Interest (Trends avg)", v: x.interest === null ? "No Trends series" : `${x.interest}/100`, pts: interest },
    { l: "Momentum", v: x.momentum === null ? "n/a" : signed(x.momentum), pts: mom },
    {
      l: "Rising queries",
      v: x.rising ? `${x.rising}${x.breakouts ? `, ${x.breakouts} Breakout` : ""}` : "None",
      pts: Math.max(0, rise),
    },
  ];
  let score = inputs.reduce((a, b) => a + b.pts, 0);
  if (x.offTopic) {
    inputs.push({ l: "Page 1 off-topic", v: "Capped at 30", pts: Math.min(0, 30 - score) });
    score = Math.min(score, 30);
  }
  score = Math.max(0, Math.min(100, score));
  const label: OpportunityScore["label"] = score >= 60 ? "High" : score >= 40 ? "Medium" : "Low";
  return { score, label, inputs, note: "" };
}

// ---------------------------------------------------------------------------
// off-topic check
// ---------------------------------------------------------------------------

/**
 * Category vocabulary for one keyword: words (4+ letters, no stop words) from
 * the client's category, its other keywords, AI questions, Trends queries and
 * the other keywords' People also ask / related searches, minus the keyword's
 * own words (a same-named app matches those by definition).
 */
function categoryVocab(ds: Dataset, keyword: string): Set<string> {
  const own = new Set(tokens(keyword));
  const src: string[] = [ds.client.category ?? "", ...(ds.client.ai_questions ?? [])];
  for (const q of ds.serpQueries ?? []) {
    src.push(q.keyword);
    if (q.keyword !== keyword) src.push(...q.people_also_ask, ...q.related_searches);
  }
  for (const t of ds.trendQueries ?? []) src.push(t.query);
  const v = new Set<string>();
  for (const s of src) for (const w of tokens(s)) if (!own.has(w)) v.add(w);
  return v;
}

/** Off-topic: fewer than 40% (and fewer than 2) of the results share a category word beyond the keyword itself. */
export function isOffTopic(results: Pick<SerpResultRow, "title" | "snippet">[], vocab: Set<string>): boolean {
  if (results.length < 3) return false;
  const hits = results.filter((r) => tokens(`${r.title} ${r.snippet}`).some((w) => vocab.has(w))).length;
  return hits < Math.max(2, Math.ceil(results.length * 0.4));
}

// ---------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------

const KIND_ORDER: SerpKind[] = ["client", "competitor", "marketplace", "publisher", "other"];

export function buildSeo(ds: Dataset): SeoView {
  const queries = ds.serpQueries ?? [];
  const results = ds.serpResults ?? [];
  const series = ds.trendSeries ?? [];
  const regions = ds.trendRegions ?? [];
  const tqueries = ds.trendQueries ?? [];
  const asOfIso = seoAsOf(ds);
  const asOfLabel = dayMonYear(asOfIso);

  const brands = [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  const client = brands.find((b) => b.is_client) ?? brands[0];
  const cShort = client?.short || ds.client.name;
  const colors = ds.client.brand_colors;
  const country = (queries[0]?.country || ds.client.country || "").toUpperCase();
  const countryLabel = countryName(country);
  const classify = domainClassifier(brands);

  // order keywords as the client configured them, then any others
  const order = new Map((ds.client.seo_keywords ?? []).map((k, i) => [k.toLowerCase(), i]));
  const qs = [...queries].sort(
    (a, b) => (order.get(a.keyword) ?? 1e6) - (order.get(b.keyword) ?? 1e6) || a.keyword.localeCompare(b.keyword),
  );

  const risingByTerm = new Map<string, TrendQueryRow[]>();
  for (const q of tqueries) {
    if (q.kind !== "rising") continue;
    risingByTerm.set(q.term, [...(risingByTerm.get(q.term) ?? []), q]);
  }

  // -------- keywords --------
  const keywords: SeoKeywordRow[] = qs.map((q) => {
    const rs = results.filter((r) => r.keyword === q.keyword).sort((a, b) => a.position - b.position);
    const cls = rs.map((r) => ({ r, ...classify(r.domain, r.title) }));
    const ranks: BrandRank[] = brands.map((b) => {
      const hit = cls.find((c) => c.brand?.id === b.id);
      return {
        brand: b.name,
        short: b.short,
        logo: b.logo_path ?? "",
        me: b.is_client,
        rank: hit ? hit.r.position : null,
        url: hit ? hit.r.url : null,
        label: hit ? `#${hit.r.position}` : "Not on page 1",
      };
    });
    const clientRank = ranks.find((r) => r.me)?.rank ?? null;
    const comp = ranks
      .filter((r) => !r.me && r.rank !== null)
      .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0];
    const bestCompetitor = comp ? { short: comp.short, rank: comp.rank as number } : null;
    const page1: SerpTop[] = cls.map((c) => ({
      pos: c.r.position,
      domain: bareHost(c.r.domain),
      title: c.r.title,
      url: c.r.url,
      brandShort: c.brand?.short ?? null,
      kind: c.kind,
    }));
    const top3 = page1.slice(0, 3);
    const owners = KIND_ORDER.map((kind) => ({ kind, n: cls.filter((c) => c.kind === kind).length })).filter((o) => o.n > 0);
    const ov = q.ai_overview ?? "";
    const named = brandsInText(ov, brands);
    const s = seriesForKeyword(q.keyword, series);
    const trend = s ? sparkOf(s) : null;
    const rising = s ? (risingByTerm.get(s.term) ?? []) : [];
    const breakouts = rising.filter((r) => /breakout/i.test(r.formatted)).length;
    const offTopic = isOffTopic(rs, categoryVocab(ds, q.keyword));
    const opportunity = opportunityScore({
      clientRank,
      competitorRank: bestCompetitor,
      interest: trend ? trend.avg : null,
      momentum: trend ? trend.momentum : null,
      rising: rising.length,
      breakouts,
      offTopic,
      clientShort: cShort,
    });
    const nMarket = cls.filter((c) => c.kind === "marketplace").length;
    const top1 = top3[0];
    opportunity.note = offTopic
      ? `Page one is mostly about something other than the category on ${asOfLabel}; check search intent before writing for it.`
      : clientRank === 1
        ? `${cShort} holds #1. Keep the page fresh and answer the People also ask questions on it.`
        : clientRank !== null
          ? `${cShort} is #${clientRank}; ${top1?.brandShort ?? top1?.domain ?? "another site"} holds #1. Improve the ranking page's title and depth.`
          : bestCompetitor
            ? `${bestCompetitor.short} ranks #${bestCompetitor.rank} and ${cShort} is not on page one. A ${cShort} page built for this search can compete.`
            : nMarket >= Math.ceil(rs.length / 2)
              ? `Marketplaces hold ${nMarket} of ${rs.length} results. Strengthen ${cShort}'s marketplace listings and publish a buying guide.`
              : `No tracked brand ranks. A guide that answers the People also ask questions is the opening.`;
    return {
      keyword: q.keyword,
      searchUrl: `https://www.google.com/search?q=${encodeURIComponent(q.keyword)}${country ? `&gl=${country.toLowerCase()}` : ""}&hl=en`,
      ranks,
      clientRank,
      bestCompetitor,
      top3,
      page1,
      owners,
      results: rs.length,
      paa: uniq(q.people_also_ask),
      related: uniq(q.related_searches),
      aiOverview: { shown: !!q.ai_overview, namesClient: named.some((b) => b.is_client), brandsNamed: named.map((b) => b.short) },
      trend,
      opportunity,
      offTopic,
    };
  });

  const N = keywords.length;
  const onTopic = keywords.filter((k) => !k.offTopic);

  // -------- page-one share per brand --------
  const sov = brands.map((b) => {
    const rk = keywords.map((k) => k.ranks.find((r) => r.brand === b.name)?.rank ?? null);
    const page1 = rk.filter((r) => r !== null).length;
    return {
      brand: b.name,
      short: b.short,
      logo: b.logo_path ?? "",
      me: b.is_client,
      page1,
      top3: rk.filter((r) => r !== null && r <= 3).length,
      first: rk.filter((r) => r === 1).length,
      of: N,
      w: w100(page1, N),
      fill: b.is_client ? colors.accent : "#BDBDBD",
    };
  });

  // -------- domains --------
  const dmap = new Map<string, { domain: string; kind: SerpKind; brandShort: string | null; n: number; top3: number; best: number }>();
  for (const r of results) {
    const host = bareHost(r.domain);
    const c = classify(r.domain, r.title);
    const e = dmap.get(host) ?? { domain: host, kind: c.kind, brandShort: c.brand?.short ?? null, n: 0, top3: 0, best: 99 };
    e.n += 1;
    if (r.position <= 3) e.top3 += 1;
    e.best = Math.min(e.best, r.position);
    dmap.set(host, e);
  }
  const dsorted = [...dmap.values()].sort((a, b) => b.n - a.n || b.top3 - a.top3 || a.best - b.best || a.domain.localeCompare(b.domain));
  const dmax = dsorted[0]?.n ?? 0;
  const domains = dsorted.slice(0, 12).map((d) => ({ ...d, w: w100(d.n, dmax) }));

  // -------- trends (single terms) --------
  const singles = series.filter((s) => !s.is_comparison);
  const trends: TrendTermView[] = singles
    .map((s) => {
      const rg = regions.filter((r) => r.term === s.term).map((r) => ({ region: r.region, code: r.geo_code, v: r.values[0] ?? 0 }));
      rg.sort((a, b) => b.v - a.v || a.region.localeCompare(b.region));
      const top = rg.filter((r) => r.v > 0).slice(0, 10);
      const vmax = top[0]?.v ?? 0;
      return {
        term: s.term,
        spark: sparkOf(s),
        states: top.map((r) => ({ ...r, w: w100(r.v, vmax) })),
        rising: queryList(tqueries.filter((q) => q.term === s.term && q.kind === "rising"), brands, 10),
        top: queryList(tqueries.filter((q) => q.term === s.term && q.kind === "top"), brands, 10),
      };
    })
    .sort((a, b) => b.spark.avg - a.spark.avg || a.term.localeCompare(b.term));

  // -------- breakouts (rising across all series, de-duplicated) --------
  const seen = new Map<string, TrendQueryRow>();
  for (const q of tqueries) {
    if (q.kind !== "rising") continue;
    const k = q.query.toLowerCase().trim();
    const prev = seen.get(k);
    const qb = /breakout/i.test(q.formatted);
    const pb = prev ? /breakout/i.test(prev.formatted) : false;
    if (!prev || (qb && !pb) || (qb === pb && q.value > prev.value)) seen.set(k, q);
  }
  const allRising = [...seen.values()];
  const rmax = Math.max(0, ...allRising.filter((q) => !/breakout/i.test(q.formatted)).map((q) => q.value));
  const breakouts = allRising
    .map((q) => queryView(q, brands, rmax))
    .sort((a, b) => Number(b.breakout) - Number(a.breakout) || b.value - a.value || a.query.localeCompare(b.query));

  // -------- brand interest (comparison) --------
  const cmp = series.find((s) => s.is_comparison && s.terms.length > 1) ?? null;
  let brandInterest: BrandInterestView | null = null;
  if (cmp) {
    const sum = cmp.averages.reduce((a, b) => a + b, 0);
    let rivalI = 0;
    const ser = cmp.terms.map((term, i) => {
      const id = cmp.brand_ids[i] ?? null;
      const b = (id && brands.find((x) => x.id === id)) || brandsInText(term, brands).find((x) => compact(x.name) === compact(term) || compact(x.short) === compact(term)) || null;
      const m = momentum(cmp.points, i);
      const me = !!b?.is_client;
      return {
        term,
        brand: b?.name ?? null,
        short: b?.short ?? term,
        logo: b?.logo_path ?? "",
        me,
        color: me ? colors.accent : RIVAL_COLORS[Math.min(rivalI++, RIVAL_COLORS.length - 1)],
        avg: cmp.averages[i] ?? 0,
        share: sum ? `${pyFixed(((cmp.averages[i] ?? 0) / sum) * 100, 0)}%` : "0%",
        momentum: m,
        momentumLabel: m === null ? "n/a" : signed(m),
      };
    });
    const leaderI = ser.reduce((bi, s, i) => (s.avg > ser[bi].avg ? i : bi), 0);
    const states = regions
      .filter((r) => r.term === cmp.term)
      .map((r) => {
        const li = r.values.reduce((bi, v, i) => (v > r.values[bi] ? i : bi), 0);
        return { region: r.region, code: r.geo_code, values: r.values, leader: ser[li]?.short ?? "" };
      })
      // Google's order; regions where fewer than 3 terms register are too thin to compare
      .filter((r) => r.values.filter((v) => v > 0).length >= Math.min(3, cmp.terms.length));
    brandInterest = {
      series: ser,
      points: cmp.points.map((p) => ({ date: p.date, label: p.label, values: p.values })),
      leader: ser[leaderI]?.short ?? "",
      states,
      note: `Relative Google search interest on one 0-100 scale (100 = the busiest week for any of these terms), ${countryLabel}, ${cmp.time_range}. Not search volumes.`,
    };
  }

  // -------- PAA --------
  const paaSeen = new Set<string>();
  const paa: { q: string; keyword: string }[] = [];
  for (const k of keywords) {
    if (k.offTopic) continue;
    for (const p of k.paa) {
      const key = p.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (!key || paaSeen.has(key)) continue;
      paaSeen.add(key);
      paa.push({ q: p, keyword: k.keyword });
    }
  }

  // -------- headline numbers --------
  const clientRows = keywords.filter((k) => k.clientRank !== null);
  const avgPos = clientRows.length ? mean(clientRows.map((k) => k.clientRank as number)) : null;
  const clientFirst = keywords.filter((k) => k.clientRank === 1).length;
  const totalResults = keywords.reduce((a, k) => a + k.results, 0);
  const kindTotal = (kind: SerpKind) => keywords.reduce((a, k) => a + (k.owners.find((o) => o.kind === kind)?.n ?? 0), 0);
  const nMarket = kindTotal("marketplace");
  const nBrandResults = kindTotal("client") + kindTotal("competitor");
  const firstByKind = (kind: SerpKind) => keywords.filter((k) => k.top3[0]?.kind === kind).length;
  const nBreakout = breakouts.filter((b) => b.breakout).length;
  const clientInterest = brandInterest?.series.find((s) => s.me) ?? null;
  const leaderSeries = brandInterest ? [...brandInterest.series].sort((a, b) => b.avg - a.avg)[0] : null;

  const stats: StatTile[] = [
    {
      l: `Keywords with ${cShort} on page one`,
      v: `${clientRows.length}/${N}`,
      s:
        avgPos === null
          ? "Not on page one for any"
          : clientRows.length === 1
            ? `#${clientRows[0].clientRank} for “${clientRows[0].keyword}”`
            : `Average position #${pyFixed(avgPos, 1)}`,
      tone: clientRows.length >= N / 2 ? "good" : clientRows.length >= N / 4 || clientRows.some((r) => r.clientRank === 1) ? "neutral" : "bad",
    },
    {
      l: `#1 positions held by ${cShort}`,
      v: String(clientFirst),
      s: `Marketplaces hold #1 on ${firstByKind("marketplace")}`,
      tone: clientFirst ? "accent" : "bad",
    },
    clientInterest && leaderSeries
      ? {
          l: "Google Trends brand interest (relative)",
          v: clientInterest.share,
          s: leaderSeries.me ? `${cShort} leads the set` : `${leaderSeries.short} leads at ${leaderSeries.share}`,
          tone: leaderSeries.me ? "good" : "neutral",
        }
      : {
          l: "Page-one results on marketplaces",
          v: totalResults ? `${pyFixed((nMarket / totalResults) * 100, 0)}%` : "0%",
          s: `${nMarket} of ${totalResults} results`,
          tone: "neutral",
        },
    {
      l: "Breakout searches",
      v: String(nBreakout),
      s: `${plural(allRising.length, "rising query", "rising queries")} across ${plural(new Set(allRising.map((q) => q.term)).size, "term")}`,
      tone: nBreakout ? "accent" : "neutral",
    },
  ];

  const headline = {
    title: N
      ? `${cShort} is on Google's page one for ${clientRows.length} of ${N} category searches`
      : `${cShort} search interest on Google Trends`,
    body: [
      N
        ? `Marketplaces hold ${nMarket} of ${totalResults} page-one results; the tracked brands' own sites hold ${nBrandResults}.`
        : "",
      leaderSeries && clientInterest
        ? leaderSeries.me
          ? `On Google Trends ${cShort} gets the most brand interest in the set (${clientInterest.share}, a relative index, not volume).`
          : `On Google Trends ${leaderSeries.short} gets the most brand interest (${leaderSeries.share}); ${cShort} has ${clientInterest.share} (a relative index, not volume).`
        : "",
      nBreakout ? `${plural(nBreakout, "search", "searches")} hit Breakout on Google Trends in the past year.` : "",
    ]
      .filter(Boolean)
      .join(" "),
  };

  // -------- insights --------
  const insights: Insight[] = [];
  if (N && clientRows.length) {
    const list = clientRows
      .sort((a, b) => (a.clientRank ?? 99) - (b.clientRank ?? 99))
      .slice(0, 4)
      .map((k) => `“${k.keyword}” (#${k.clientRank})`)
      .join(", ");
    insights.push({
      h: `${cShort} ranks for ${plural(clientRows.length, "keyword")} of ${N}`,
      p: `On page one for ${list}. ${N - clientRows.length} category searches show no ${cShort} page at all.`,
      c: clientRows.length >= N / 2 ? GOOD : WARN,
    });
  } else if (N) {
    insights.push({
      h: `${cShort} is not on page one for any of ${N} keywords`,
      p: `None of ${cShort}'s pages appear in Google's top results for these category searches on ${asOfLabel}.`,
      c: BAD,
    });
  }
  const gaps = onTopic.filter((k) => k.clientRank === null && k.bestCompetitor);
  if (gaps.length) {
    insights.push({
      h: `Competitors rank where ${cShort} doesn't: ${plural(gaps.length, "keyword")}`,
      p: gaps
        .slice(0, 4)
        .map((k) => `${k.bestCompetitor!.short} is #${k.bestCompetitor!.rank} for “${k.keyword}”`)
        .join("; ") + `. ${cShort} has no page-one result on these.`,
      c: BAD,
    });
  }
  if (totalResults && nMarket) {
    const mdom = domains.filter((d) => d.kind === "marketplace")[0];
    insights.push({
      h: `Marketplaces hold ${pyFixed((nMarket / totalResults) * 100, 0)}% of page one`,
      p: `${nMarket} of ${totalResults} page-one results are marketplace listings${mdom ? `, ${mdom.n} of them on ${mdom.domain}` : ""}. Marketplaces are #1 on ${plural(firstByKind("marketplace"), "keyword")}: listing titles and reviews there are part of SEO.`,
      c: WARN,
    });
  }
  if (brandInterest && clientInterest && leaderSeries) {
    insights.push({
      h: leaderSeries.me
        ? `${cShort} leads Google Trends brand interest at ${clientInterest.share}`
        : `${leaderSeries.short} gets ${leaderSeries.share} of Google Trends brand interest`,
      p: `${brandInterest.series.map((s) => `${s.short} ${s.share}`).join(", ")} of the set's average Google interest over ${cmp?.time_range ?? "the period"}. ${cShort}'s last 8 weeks vs the 8 before: ${clientInterest.momentumLabel}. Relative interest, not volumes.`,
      c: leaderSeries.me ? GOOD : WARN,
    });
  }
  const bk = breakouts.filter((b) => b.breakout);
  if (bk.length) {
    const own = bk.filter((b) => b.brandShort === cShort);
    const other = bk.filter((b) => !b.brandShort);
    insights.push({
      h: `${plural(bk.length, "Breakout search", "Breakout searches")} in the category`,
      p:
        (own.length ? `${plural(own.length, "names", "name")} ${cShort}: ${own.slice(0, 2).map((b) => `“${b.query}”`).join(", ")}. ` : "") +
        (other.length
          ? `Breakouts that name no tracked brand: ${other.slice(0, 4).map((b) => `“${b.query}”`).join(", ")}. Breakout means growth above 5,000% from a small base.`
          : ""),
      c: own.length ? GOOD : WARN,
    });
  }
  const moving = trends.filter((t) => t.spark.momentum !== null).sort((a, b) => (b.spark.momentum ?? 0) - (a.spark.momentum ?? 0));
  if (moving.length >= 2) {
    const up = moving[0];
    const down = moving[moving.length - 1];
    const nDown = moving.filter((t) => (t.spark.momentum ?? 0) < 0).length;
    const where = up.states[0] ? ` “${up.term}” is searched most in ${up.states.slice(0, 3).map((s) => s.region).join(", ")}.` : "";
    insights.push(
      nDown === moving.length
        ? {
            h: `All ${moving.length} category terms dipped vs the 8 weeks before`,
            p: `Last 8 complete weeks vs the 8 before, Google Trends ${countryLabel}: from ${up.spark.momentumLabel} (“${up.term}”) to ${down.spark.momentumLabel} (“${down.term}”). A category-wide dip, so compare brands on share, not on raw interest.${where}`,
            c: BAD,
          }
        : {
            h: `“${up.term}” searches ${up.spark.momentum! >= 0 ? "up" : "down"} ${Math.abs(up.spark.momentum!)}%`,
            p: `Last 8 complete weeks vs the 8 before, Google Trends ${countryLabel}. Weakest: “${down.term}” at ${down.spark.momentumLabel}.${where}`,
            c: (up.spark.momentum ?? 0) > 0 ? GOOD : WARN,
          },
    );
  }
  const off = keywords.filter((k) => !onTopic.includes(k));
  if (off.length && insights.length < 6) {
    insights.push({
      h: `${plural(off.length, "keyword")} with an off-topic page one`,
      p: `Page one for ${off.map((k) => `“${k.keyword}”`).join(", ")} is mostly about something else on ${asOfLabel}. Its scores are capped and no conclusions are drawn from it.`,
      c: INK,
    });
  }

  const singleRange = singles[0]?.time_range ?? cmp?.time_range ?? "past 12 months";
  const sources = [
    N ? `Google ${countryLabel} page one (desktop, English) on ${asOfLabel}` : "",
    series.length ? `Google Trends, ${countryLabel}, ${singleRange}, weekly` : "",
  ]
    .filter(Boolean)
    .join("; ")
    .concat(`. Captured ${asOfLabel}. Trends values are relative interest (0-100), not search volumes; city detail was not available, so states are shown.`);

  return {
    empty: !queries.length && !series.length,
    headline,
    stats,
    keywords,
    sov,
    domains,
    trends,
    breakouts,
    brandInterest,
    paa,
    insights: insights.slice(0, 6),
    method: {
      opportunity: OPPORTUNITY_METHOD,
      momentum:
        "Momentum = mean of the last 8 complete weeks / mean of the 8 weeks before, minus 1. The current, partial week is left out.",
      kinds:
        `${cShort} and competitors: the brand's own domain, or a domain carrying the brand's name. Marketplaces: shopping platforms. ` +
        "Publishers: video, reference, forum, news and article-style pages (Best…, Top 10…, recipes, reviews). Other: everything else, mostly other brands' stores.",
    },
    sources,
    asOfLabel,
    ranking: buildRanking({
      ds,
      brands,
      classify,
      keywords: qs.map((q) => ({
        keyword: q.keyword,
        offTopic: keywords.find((k) => k.keyword === q.keyword)?.offTopic ?? false,
        paa: uniq(q.people_also_ask),
        aiOverview: q.ai_overview ?? null,
      })),
    }),
  };
}
