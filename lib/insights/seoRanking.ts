/**
 * "Who ranks for your category" (SeoView.ranking): every captured Google
 * page-one result, classified by transparent rules, with the signals we can
 * observe on it, plus where each tracked brand shows up (own site, a
 * marketplace listing, a third-party page that names it, the AI Overview).
 *
 * Pure and generic: brands, domains and keywords come from the dataset; the
 * only constants are site-type rules (platform labels, URL path patterns).
 *
 * Honesty rules:
 * - Signals are what is visible on the result (title, URL, site, schema we
 *   audited), never Google's stated reasons. The UI says so.
 * - Search volume is Keyword Planner's when the keyword was measured, else
 *   "not measured". Nothing is estimated.
 */
import type {
  Insight,
  PresenceCell,
  SeoClusterView,
  SeoLeaderRow,
  SeoRankingView,
  SerpPageType,
  SerpQueryView,
  SerpResultView,
  SerpSignalView,
  SerpSiteType,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, SerpResultRow, SiteDeepAuditRow } from "@/lib/model/rows";
import { escapeRegExp } from "@/lib/scoring";
import { dayMonYear, mean, pyFixed } from "./format";
import { vfmt } from "./keywords";

// ---------------------------------------------------------------------------
// rules
// ---------------------------------------------------------------------------

/** Shopping platforms (any label of the host). */
const MARKET = new Set([
  "amazon", "flipkart", "jiomart", "bigbasket", "blinkit", "zepto", "swiggy", "healthkart", "nykaa", "myntra",
  "tatacliq", "1mg", "netmeds", "meesho", "snapdeal", "dmart", "nutrabay", "pharmeasy", "ajio", "firstcry",
]);
const VIDEO = new Set(["youtube", "vimeo", "dailymotion"]);
const FORUM = new Set(["reddit", "quora"]);
const REFERENCE = new Set(["wikipedia", "ncbi", "nih", "harvard", "sciencedirect", "webmd", "mayoclinic", "wholegrainscouncil"]);
const MEDIA = new Set([
  "facebook", "instagram", "pinterest", "medium", "linkedin", "x", "twitter", "healthline", "bbcgoodfood", "foodnetwork",
  "hindustantimes", "indiatoday", "timesofindia", "ndtv", "thehindu", "indianexpress", "livemint", "economictimes",
  "news18", "firstpost", "vogue", "cosmopolitan", "lbb", "lbbstatic", "tripadvisor", "zomato", "guardian",
]);
/** Platforms with a logo in the UI's PLATFORMS table. */
const PLATFORM_LABELS = ["amazon", "flipkart", "bigbasket", "youtube", "reddit", "facebook", "instagram", "swiggy", "blinkit", "zepto"];

/** List or review titles: "Best …", "Top 10 …", "10 Best …", "… Review", "… vs …". */
const LIST_TITLE = /\b(best|top\s*\d+|\d+\s+(best|top|amazing|healthy|easy)|reviews?|vs\.?|compared?)\b/i;
/** Article-style titles: guides, recipes, questions. */
const ARTICLE_TITLE = /\b(how to|guide|recipes?|benefits|what (is|are)|nutrition|types|according to|ways)\b|\?/i;
const NO_DESC = /^no information is available for this page\.?$/i;

const SITE_LABEL: Record<SerpSiteType, string> = {
  brand: "Brand store",
  marketplace: "Marketplace",
  review: "List / review",
  publisher: "Publisher / blog",
  other: "Other",
};
const PAGE_LABEL: Record<SerpPageType, string> = {
  home: "Home page",
  category: "Category page",
  product: "Product page",
  article: "Article",
  video: "Video",
  forum: "Forum thread",
  reference: "Reference page",
};
const INTENT_LABEL: Record<SerpQueryView["intent"], string> = {
  shop: "Shopping searches",
  lists: "Best-of searches",
  learn: "Learn-about searches",
  brand: "Brand-store searches",
  mixed: "Mixed searches",
  offtopic: "Off-topic page one",
};

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const bareHost = (d: string): string => d.toLowerCase().replace(/^(www\d?|m)\./, "");
const labelsOf = (host: string): string[] => bareHost(host).split(".");
const norm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(/\s+/)
    .map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w))
    .join(" ");
const QUERY_STOP = new Set(["in", "for", "the", "a", "of", "to", "and", "with", "on", "india"]);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const pctOf = (n: number, d: number): string => `${d ? Math.round((n / d) * 100) : 0}%`;

function pathOf(url: string): { path: string; search: string } {
  try {
    const u = new URL(url);
    return { path: u.pathname.toLowerCase(), search: u.search.toLowerCase() };
  } catch {
    return { path: "", search: "" };
  }
}

/** 1-2 letter monogram from the domain's name label: "amazon.in" -> "A", "goodeatseveryday.com" -> "G". */
export function monogram(domain: string): string {
  const ls = labelsOf(domain);
  const name = ls.length >= 3 && ls[ls.length - 2].length <= 3 ? ls[ls.length - 3] : ls[Math.max(0, ls.length - 2)];
  return (name?.[0] ?? "?").toUpperCase();
}

function brandsNamed(text: string, brands: BrandRow[]): BrandRow[] {
  if (!text) return [];
  return brands.filter((b) =>
    [b.name, b.short, ...(b.aliases ?? [])]
      .filter((n) => n && n.length >= 3)
      .some((n) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(n)}(?![\\p{L}\\p{N}])`, "iu").test(text)),
  );
}

/** Site type by rules, in order: tracked brand, marketplace, video/forum/reference/media, list title, store URL, article, other. */
export function siteTypeOf(
  r: Pick<SerpResultRow, "domain" | "url" | "title">,
  trackedBrand: BrandRow | null,
): { site: SerpSiteType; page: SerpPageType } {
  const ls = labelsOf(r.domain);
  const { path, search } = pathOf(r.url);
  // Google sometimes shows the URL as the title: that is not a title to classify on.
  const title = /^https?:\/\//i.test(r.title ?? "") ? "" : (r.title ?? "");
  const has = (set: Set<string>) => ls.some((l) => set.has(l));
  const page = pageTypeOf(r, ls, path, search, title);
  if (trackedBrand) return { site: "brand", page };
  if (has(MARKET)) return { site: "marketplace", page };
  if (has(VIDEO) || has(FORUM) || has(REFERENCE)) return { site: "publisher", page };
  if (has(MEDIA)) return { site: LIST_TITLE.test(title) ? "review" : "publisher", page };
  if (LIST_TITLE.test(title) && !/^\s*(buy|shop|order)\b/i.test(title) && !/\b(recipes?|how to)\b/i.test(title)) return { site: "review", page };
  if (page === "product" || page === "category" || /^\s*(buy|shop|order)\b/i.test(title)) return { site: "brand", page };
  if (page === "article" || ARTICLE_TITLE.test(title)) return { site: "publisher", page };
  return { site: "other", page };
}

function pageTypeOf(r: Pick<SerpResultRow, "url" | "title">, ls: string[], path: string, search: string, title: string): SerpPageType {
  if (ls.some((l) => VIDEO.has(l))) return "video";
  if (ls.some((l) => FORUM.has(l)) || /\/(fb-answers|answers|community|forum)\//.test(path)) return "forum";
  if (ls.some((l) => REFERENCE.has(l)) || /\/(glossary|topics|wiki)\//.test(path)) return "reference";
  if (/\/(products?|dp|p|pd|itm)\//.test(path) || /\/p\/itm/.test(path)) return "product";
  if (/\/(blogs?|articles?|news|story|stories|guides?|recipes?|lifestyle|food-stories|food-features|how-to)(\/|$)/.test(path)) return "article";
  if (/\/(collections?|categories|category|c|b|pc|q|best-sellers|stores|shop|nutrition-supplement)(\/|$)/.test(path) || /\/s$/.test(path) || /[?&](k|rh|node)=/.test(search)) return "category";
  if (/\.html$/.test(path) && /[A-Z][a-z]+-\d+\.html$/.test(r.url)) return "category";
  if (path === "/" || path === "") return "home";
  if (LIST_TITLE.test(title) || ARTICLE_TITLE.test(title)) return "article";
  return "article";
}

/** Signals visible on the result. `audit` = our website audit of this exact URL, when we have one. */
export function signalsOf(
  r: Pick<SerpResultRow, "url" | "title" | "snippet">,
  keyword: string,
  site: SerpSiteType,
  page: SerpPageType,
  own: BrandRow | null,
  audit: SiteDeepAuditRow | null,
): SerpSignalView[] {
  const out: SerpSignalView[] = [];
  const rawTitle = /^https?:\/\//i.test(r.title ?? "") ? "" : (r.title ?? "");
  const title = norm(rawTitle);
  const q = norm(keyword);
  const { path } = pathOf(r.url);
  const slug = norm(path.replace(/[/_-]+/g, " "));
  const qWords = q.split(" ").filter((w) => w && !QUERY_STOP.has(w));
  if (own) out.push({ k: "own", label: `${own.short}'s own site`, tone: "plus" });
  if (q && ` ${title} `.includes(` ${q} `)) out.push({ k: "exact", label: "Title carries the exact search", tone: "plus" });
  else if (q && ` ${slug} `.includes(` ${q} `)) out.push({ k: "slug", label: "URL carries the exact search", tone: "plus" });
  else if (qWords.length && qWords.every((w) => ` ${title} ${slug} `.includes(` ${w} `)))
    out.push({ k: "words", label: "Title or URL has every word of the search", tone: "plus" });
  if (LIST_TITLE.test(rawTitle) && page !== "category") out.push({ k: "list", label: "List or comparison format", tone: "plus" });
  const year = rawTitle.match(/\b20\d\d\b/);
  if (year) out.push({ k: "dated", label: `Dated ${year[0]} in the title`, tone: "plus" });
  if (/\bindia\b/i.test(keyword) && /\bindia\b/i.test(`${r.title} ${r.snippet}`)) out.push({ k: "local", label: "Names India, as the search does", tone: "plus" });
  if (site === "marketplace" && page === "category") out.push({ k: "shelf", label: "Marketplace page listing many products", tone: "plus" });
  if (page === "reference") out.push({ k: "reference", label: "Reference or research source", tone: "plus" });
  if (page === "video") out.push({ k: "video", label: "Video result", tone: "plus" });
  if (page === "forum") out.push({ k: "forum", label: "Forum or Q&A thread", tone: "plus" });
  if (audit && !audit.blocked) {
    const schema: string[] = [];
    if (audit.faq) schema.push("FAQ");
    if (audit.product?.aggregate_rating) schema.push("rating");
    if (audit.breadcrumb) schema.push("breadcrumb");
    if (audit.product && !audit.product.aggregate_rating) schema.push("product");
    if (schema.length) out.push({ k: "schema", label: `Page has ${schema.join(", ")} schema (our audit)`, tone: "plus" });
    if (audit.h1_count === 0) out.push({ k: "weak", label: "No H1 heading on the page (our audit)", tone: "note" });
  }
  if (NO_DESC.test((r.snippet ?? "").trim())) out.push({ k: "nodesc", label: "Google shows no description for it", tone: "note" });
  return out;
}

function auditFor(url: string, brandId: string | null, audits: SiteDeepAuditRow[]): SiteDeepAuditRow | null {
  if (!brandId) return null;
  const p = pathOf(url).path.replace(/\/+$/, "");
  return audits.find((a) => a.brand_id === brandId && pathOf(a.url).path.replace(/\/+$/, "") === p) ?? null;
}

function intentOf(mix: Map<SerpSiteType, number>, n: number, offTopic: boolean): SerpQueryView["intent"] {
  if (offTopic) return "offtopic";
  const g = (k: SerpSiteType) => mix.get(k) ?? 0;
  if (g("marketplace") >= n / 2) return "shop";
  if (g("review") >= n / 3 && g("review") >= g("marketplace")) return "lists";
  if (g("review") + g("publisher") >= n / 2) return "learn";
  if (g("brand") >= n / 2) return "brand";
  return "mixed";
}

// ---------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------

export interface RankingInput {
  ds: Dataset;
  brands: BrandRow[]; // client first
  keywords: { keyword: string; offTopic: boolean; paa: string[]; aiOverview: string | null }[]; // display order
  classify: (domain: string, title?: string) => { brand: BrandRow | null };
}

export function buildRanking({ ds, brands, keywords, classify }: RankingInput): SeoRankingView {
  const results = ds.serpResults ?? [];
  const audits = ds.siteDeepAudits ?? [];
  const client = brands.find((b) => b.is_client) ?? brands[0];
  const cShort = client?.short ?? ds.client.name;
  const vol = new Map((ds.keywordVolumes ?? []).filter((k) => !k.not_measured).map((k) => [k.keyword.toLowerCase().trim(), k.volume]));
  const capturedDays = results.map((r) => r.fetched_at.slice(0, 10)).sort();
  const asOfLabel = dayMonYear(capturedDays[capturedDays.length - 1] ?? ds.asOf);

  // -------- per query --------
  const queries: SerpQueryView[] = keywords.map((k) => {
    const rs = results.filter((r) => r.keyword === k.keyword).sort((a, b) => a.position - b.position);
    const views: SerpResultView[] = rs.map((r) => {
      const own = classify(r.domain, r.title).brand;
      const { site, page } = siteTypeOf(r, own);
      const ls = labelsOf(r.domain);
      const platform = PLATFORM_LABELS.find((p) => ls.includes(p)) ?? null;
      const named = brandsNamed(`${r.title} ${r.snippet}`, brands).filter((b) => b.id !== own?.id);
      return {
        pos: r.position,
        domain: bareHost(r.domain),
        mono: monogram(r.domain),
        platform,
        url: r.url,
        title: r.title,
        text: NO_DESC.test((r.snippet ?? "").trim()) ? "" : r.snippet ?? "",
        site,
        siteLabel: own ? own.short : SITE_LABEL[site],
        page,
        pageLabel: PAGE_LABEL[page],
        brandId: own?.id ?? null,
        me: !!own?.is_client,
        namedIds: named.map((b) => b.id),
        signals: signalsOf(r, k.keyword, site, page, own, auditFor(r.url, own?.id ?? null, audits)),
      };
    });
    const mixM = new Map<SerpSiteType, number>();
    for (const v of views) mixM.set(v.site, (mixM.get(v.site) ?? 0) + 1);
    const mix = [...mixM.entries()].map(([site, n]) => ({ site, n })).sort((a, b) => b.n - a.n);
    const intent = intentOf(mixM, views.length, k.offTopic);
    const v = vol.get(k.keyword.toLowerCase().trim());
    const tracked = views.filter((x) => x.brandId);
    const aiNamed = brandsNamed(k.aiOverview ?? "", brands);
    const g = (s: SerpSiteType) => mixM.get(s) ?? 0;
    const read =
      intent === "offtopic"
        ? `Page one is about something other than the category; ignore it for now.`
        : (intent === "shop"
            ? `Stores hold page one: ${g("marketplace")} of ${views.length} results are marketplace pages.`
            : intent === "lists"
              ? `List and review pages decide this one: ${g("review")} of ${views.length} results rank brands for the shopper.`
              : intent === "learn"
              ? `Google answers with advice: ${g("review") + g("publisher")} of ${views.length} results are articles, videos, lists or reference pages.`
              : intent === "brand"
                ? `Brand stores compete head on: ${g("brand")} of ${views.length} results are brand sites.`
                : `No single kind of site dominates: ${mix.map((m) => `${m.n} ${SITE_LABEL[m.site].toLowerCase()}`).join(", ")}.`) +
          (tracked.length
            ? ` ${tracked.map((t) => `${t.siteLabel} #${t.pos}`).join(", ")} on its own site.`
            : " No tracked brand's own site is on page one.");
    return {
      keyword: k.keyword,
      offTopic: k.offTopic,
      volume: v ?? null,
      volumeLabel: typeof v === "number" ? `${vfmt(v)} a month` : "Volume not measured",
      results: views,
      mix,
      intent,
      intentLabel: INTENT_LABEL[intent],
      read,
      paa: k.paa.length,
      aiOverview: !!k.aiOverview,
      aiNamedIds: aiNamed.map((b) => b.id),
    };
  });

  // -------- presence matrix --------
  const matrix = queries.map((q) => ({
    keyword: q.keyword,
    offTopic: q.offTopic,
    cells: brands.map((b): PresenceCell => {
      const ai = q.aiNamedIds.includes(b.id);
      const own = q.results.find((r) => r.brandId === b.id);
      if (own) return { brandId: b.id, kind: "own", pos: own.pos, label: `#${own.pos}`, ai };
      const listing = q.results.find((r) => r.site === "marketplace" && r.namedIds.includes(b.id));
      if (listing) return { brandId: b.id, kind: "listing", pos: listing.pos, label: `via ${listing.domain} #${listing.pos}`, ai };
      const named = q.results.find((r) => r.namedIds.includes(b.id));
      if (named) return { brandId: b.id, kind: "named", pos: named.pos, label: `named on #${named.pos}`, ai };
      return { brandId: b.id, kind: "none", pos: null, label: "Not on page one", ai };
    }),
  }));
  const onTopicRows = matrix.filter((m) => !m.offTopic);

  // -------- leaderboard --------
  const leaders: SeoLeaderRow[] = brands
    .map((b) => {
      const cells = onTopicRows.map((m) => ({ kw: m.keyword, c: m.cells.find((c) => c.brandId === b.id)! }));
      const own = cells.filter((x) => x.c.kind === "own");
      const ownViews = queries.flatMap((q) => q.results.filter((r) => r.brandId === b.id && !q.offTopic).map((r) => ({ q, r })));
      const pageCount = new Map<string, number>();
      for (const { r } of ownViews) pageCount.set(r.pageLabel, (pageCount.get(r.pageLabel) ?? 0) + 1);
      const pages = [...pageCount.entries()].map(([l, n]) => (n > 1 ? `${l} ×${n}` : l)).join(", ") || "None";
      const best = [...own].sort((a, b2) => (a.c.pos ?? 99) - (b2.c.pos ?? 99))[0];
      const sig = new Map<string, number>();
      for (const { r } of ownViews) for (const s of r.signals) if (s.k !== "own" && s.tone === "plus") sig.set(s.label, (sig.get(s.label) ?? 0) + 1);
      const topSig = [...sig.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 2).map(([l, n]) => {
          const lc = l.charAt(0).toLowerCase() + l.slice(1);
          return ownViews.length > 1 ? `${lc} (${n} of ${ownViews.length})` : lc;
        });
      const listings = cells.filter((x) => x.c.kind === "listing").length;
      const named = cells.filter((x) => x.c.kind === "named").length;
      const ai = cells.filter((x) => x.c.ai).length;
      const why = own.length
        ? `Ranks with ${ownViews.length === 1 ? `a ${ownViews[0].r.pageLabel.toLowerCase()}` : ownViews.map((x) => `${x.r.pageLabel.toLowerCase()}s`).filter((v, i, a) => a.indexOf(v) === i).join(" and ")}${topSig.length ? `: ${topSig.join("; ")}` : ""}.`
        : listings || named
          ? `No own page ranks. Shows up through ${[listings ? plural(listings, "marketplace listing") : "", named ? plural(named, "third-party page") : ""].filter(Boolean).join(" and ")} that name it.`
          : "Not on page one in any form.";
      return {
        brandId: b.id,
        short: b.short,
        logo: b.logo_path ?? "",
        me: b.is_client,
        own: own.length,
        avgPos: own.length ? pyFixed(mean(own.map((x) => x.c.pos as number)), 1) : null,
        best: best ? { keyword: best.kw, pos: best.c.pos as number } : null,
        pages,
        listings,
        named,
        ai,
        reach: cells.filter((x) => x.c.kind !== "none" || x.c.ai).length,
        why,
      };
    })
    .sort((a, b) => b.own - a.own || Number(a.avgPos ?? 99) - Number(b.avgPos ?? 99) || b.reach - a.reach || a.short.localeCompare(b.short));

  // -------- mix across everything (on-topic) --------
  const onTopicQ = queries.filter((q) => !q.offTopic);
  const total = onTopicQ.reduce((a, q) => a + q.results.length, 0);
  const mixAll = new Map<SerpSiteType, number>();
  for (const q of onTopicQ) for (const r of q.results) mixAll.set(r.site, (mixAll.get(r.site) ?? 0) + 1);
  const trackedN = onTopicQ.reduce((a, q) => a + q.results.filter((r) => r.brandId).length, 0);
  const mixTotal = [...mixAll.entries()]
    .map(([site, n]) => ({ site, n, pct: pctOf(n, total) }))
    .sort((a, b) => b.n - a.n);

  // -------- sites --------
  const siteM = new Map<string, SeoRankingView["sites"][number]>();
  for (const q of onTopicQ)
    for (const r of q.results) {
      const e = siteM.get(r.domain) ?? { domain: r.domain, mono: r.mono, platform: r.platform, site: r.site, siteLabel: r.siteLabel, brandId: r.brandId, me: r.me, n: 0, top3: 0, best: 99, w: "0%" };
      e.n += 1;
      if (r.pos <= 3) e.top3 += 1;
      e.best = Math.min(e.best, r.pos);
      siteM.set(r.domain, e);
    }
  const siteList = [...siteM.values()].sort((a, b) => b.n - a.n || b.top3 - a.top3 || a.best - b.best || a.domain.localeCompare(b.domain)).slice(0, 10);
  const siteMax = siteList[0]?.n ?? 0;
  const sites = siteList.map((x) => ({ ...x, w: `${siteMax ? Math.round((x.n / siteMax) * 100) : 0}%` }));

  // -------- clusters + prescriptions --------
  const clientPlp = audits.find((a) => a.brand_id === client?.id && a.page === "plp" && !a.blocked) ?? null;
  const clientEvidence = clientPlp
    ? [
        clientPlp.h1_count === 0 ? "no H1 heading" : null,
        clientPlp.breadcrumb === false ? "no breadcrumb schema" : null,
        clientPlp.faq === false ? "no FAQ schema" : null,
      ].filter(Boolean)
    : [];
  const evidenceLine = clientPlp && clientEvidence.length ? `${cShort}'s audited category page has ${clientEvidence.join(", ")} (website audit, ${dayMonYear(clientPlp.captured_at.slice(0, 10))}).` : null;
  const winnerWithSchema = queries
    .flatMap((q) => q.results.filter((r) => r.brandId && !r.me && r.signals.some((s) => s.k === "schema")).map((r) => ({ q, r })))
    .sort((a, b) => a.r.pos - b.r.pos)[0];

  const ORDER: SerpQueryView["intent"][] = ["shop", "lists", "learn", "brand", "mixed", "offtopic"];
  const clusters: SeoClusterView[] = ORDER.map((intent): SeoClusterView | null => {
    const qs = queries.filter((q) => q.intent === intent);
    if (!qs.length) return null;
    const measured = qs.filter((q) => q.volume !== null);
    const sum = measured.reduce((a, q) => a + (q.volume ?? 0), 0);
    const holdersM = new Map<string, number>();
    for (const q of qs) for (const r of q.results) if (!r.me) holdersM.set(r.domain, (holdersM.get(r.domain) ?? 0) + 1);
    const holders = [...holdersM.entries()].map(([domain, n]) => ({ domain, n })).sort((a, b) => b.n - a.n || a.domain.localeCompare(b.domain)).slice(0, 4);
    const rs = qs.flatMap((q) => q.results);
    const n = rs.length;
    const cnt = (f: (r: SerpResultView) => boolean) => rs.filter(f).length;
    const exact = cnt((r) => r.signals.some((s) => s.k === "exact" || s.k === "slug" || s.k === "words"));
    const lists = cnt((r) => r.site === "review");
    const videos = cnt((r) => r.page === "video");
    const cats = cnt((r) => r.page === "category");
    const paa = qs.reduce((a, q) => a + q.paa, 0);
    const kwList = qs.map((q) => `“${q.keyword}”`).slice(0, 3).join(", ");
    const namedCount = new Map<string, number>();
    for (const r of rs) if (r.site === "review") for (const id of r.namedIds) namedCount.set(id, (namedCount.get(id) ?? 0) + 1);
    const listNamed = brands.filter((b) => namedCount.has(b.id)).map((b) => [b, namedCount.get(b.id) as number] as const);
    const clientHolds = qs.flatMap((q) => q.results.filter((r) => r.me).map((r) => ({ q, r })));
    const listDomains = [...new Set(rs.filter((r) => r.site === "review").map((r) => r.domain))].slice(0, 3);
    const marketDomains = [...new Set(rs.filter((r) => r.site === "marketplace").map((r) => r.domain))].slice(0, 2);
    let diagnosis = "";
    let steps: string[] = [];
    if (intent === "shop") {
      diagnosis = `${cnt((r) => r.site === "marketplace")} of ${n} results are marketplace pages, ${cats} are category or search pages. Google sends these searches to shelves, so the listing is the landing page.`;
      steps = [
        `Put the search words in ${cShort}'s listing titles on ${marketDomains.join(" and ") || "the marketplaces that rank"} (titles that rank here carry them: ${exact} of ${n}).`,
        `Build a ${cShort} category page per search (${kwList}) with the search in the title and the H1, so the brand site can sit next to the shelf.`,
        `Grow ratings on the listings that already show for these searches; they are what a shopper sees first.`,
      ];
    } else if (intent === "lists") {
      diagnosis = `${lists} of ${n} results are list or review pages (Best…, Top 10…). These searches ask for a ranking, so the brands the lists name are the ones a reader sees.`;
      steps = [
        listDomains.length ? `Get onto the lists that already rank: ${listDomains.join(", ")}. Send samples, a nutrition fact sheet and a reason to include ${cShort}.` : `Publish a fair comparison guide; lists rank here.`,
        `Publish ${cShort}'s own dated comparison page for ${kwList} that answers the ${paa} People also ask questions shown on these searches.`,
        listNamed.length
          ? `The ranking lists here name ${listNamed.map(([b, k]) => `${b.short} ${k}×`).join(", ")}. ${listNamed.some(([b]) => b.is_client) ? `Close the gap on the lists that skip ${cShort}.` : `${cShort} is on none of them yet.`}`
          : `None of the ranking lists names a tracked brand yet: the first brand to get listed owns the answer.`,
      ];
    } else if (intent === "learn") {
      const refs = cnt((r) => r.page === "reference");
      diagnosis = `${videos} videos, ${refs} reference pages and ${cnt((r) => r.page === "article")} articles out of ${n}. Most results teach rather than sell, so a useful answer is the way in.`;
      steps = [
        videos ? `Make one short recipe or explainer video per search: YouTube holds ${videos} of these ${n} results.` : `Publish one explainer per search with a clear answer in the first lines.`,
        `Publish ${cShort} guides for ${kwList} that answer the ${paa} People also ask questions word for word, with nutrition facts per serving.`,
        `Link each guide to the matching ${cShort} category page so the reader who is ready to buy has one click to make.`,
      ];
    } else if (intent === "brand") {
      diagnosis = `${cnt((r) => r.site === "brand")} of ${n} results are brand stores, mostly ${cats ? "category pages" : "product pages"}. The best-matched store page wins.`;
      steps = [
        `Give ${cShort}'s category page the search in its title and H1 (${kwList}).`,
        winnerWithSchema
          ? `Add FAQ and breadcrumb schema: ${winnerWithSchema.r.siteLabel}'s #${winnerWithSchema.r.pos} page for “${winnerWithSchema.q.keyword}” carries schema we could read.`
          : `Add FAQ and breadcrumb schema to the category page.`,
        `Link the page from the main menu and from product pages so it gathers internal links.`,
      ];
    } else if (intent === "mixed") {
      diagnosis = `No kind of site holds half the page: ${lists} lists, ${cnt((r) => r.site === "marketplace")} marketplace pages, ${cnt((r) => r.site === "brand")} brand stores, ${cnt((r) => r.site === "publisher")} articles or videos out of ${n}.`;
      steps = [
        `Cover both sides: a ${cShort} category page for the shoppers and a guide for the researchers (${kwList}).`,
        `Answer the ${paa} People also ask questions on the guide.`,
        listDomains.length ? `Pitch the list pages that rank: ${listDomains.join(", ")}.` : `Check the listing titles on marketplaces carry the search.`,
      ];
    } else {
      diagnosis = `Page one is mostly about something else (for example a same-named app or tool).`;
      steps = [`Skip for SEO. Target a longer search that makes the food meaning clear.`];
    }
    if (clientHolds.length && intent !== "offtopic") {
      const h = clientHolds[0];
      steps = [
        `Defend #${h.r.pos} for “${h.q.keyword}”: ${h.r.signals.some((s) => s.k === "weak") ? "give the page a real H1 with the search words, " : ""}add FAQ and breadcrumb schema, and refresh the copy.`,
        ...steps.slice(0, 2),
      ];
    }
    return {
      intent,
      label: INTENT_LABEL[intent],
      keywords: qs.map((q) => q.keyword),
      volumeLabel: measured.length ? `${vfmt(sum)} searches a month across ${plural(measured.length, "search", "searches")}${measured.length < qs.length ? ` (${qs.length - measured.length} not measured)` : ""}` : "Volume not measured",
      holders,
      diagnosis,
      steps,
      evidence: intent === "offtopic" ? null : evidenceLine,
    };
  }).filter((c): c is SeoClusterView => !!c);

  // -------- insights --------
  const insights: Insight[] = [];
  const leader = leaders[0];
  const me = leaders.find((l) => l.me);
  if (total) {
    insights.push({
      h: `Tracked brands own ${trackedN} of ${total} page-one results`,
      p: `Across ${plural(onTopicQ.length, "category search", "category searches")}: ${mixTotal.map((m) => `${SITE_LABEL[m.site].toLowerCase()} ${m.n}`).join(", ")} (brand stores include the ${trackedN} tracked-brand pages). Most of page one belongs to sites that sell or review the category, not to the brands.`,
      c: "#FF6428",
    });
  }
  const ownAll = onTopicQ.flatMap((q) => q.results.filter((r) => r.brandId));
  const ownCat = ownAll.filter((r) => r.page === "category").length;
  const ownMatch = ownAll.filter((r) => r.signals.some((s) => s.k === "exact" || s.k === "slug" || s.k === "words")).length;
  const tied = leader ? leaders.filter((l) => l.own === leader.own).length : 0;
  if (leader && me && leader.own > 0) {
    insights.push({
      h:
        tied > 1
          ? `${tied} brands tie at ${plural(leader.own, "own-site ranking")} each`
          : leader.me
            ? `${cShort} has the most own-site rankings`
            : `${leader.short} ranks on ${plural(leader.own, "search", "searches")}, ${cShort} on ${me.own}`,
      p: `${leaders.filter((l) => l.own).map((l) => `${l.short} ${l.best ? `#${l.best.pos} for “${l.best.keyword}”` : ""}`).join("; ")}. ${ownCat} of ${ownAll.length} own-site rankings are category pages and ${ownMatch} have the search words in the title or URL.`,
      c: tied > 1 ? "#FF6428" : leader.me ? "#006C10" : "#DC3C3D",
    });
  }
  if (me) {
    insights.push({
      h: `${cShort} shows up on ${me.reach} of ${onTopicQ.length} searches in some form`,
      p: `Own site on ${me.own}, through a marketplace listing that names it on ${me.listings}, named by another page on ${me.named}, in Google's AI Overview on ${me.ai}. Listings and mentions count as visibility but send the click elsewhere.`,
      c: me.reach >= onTopicQ.length / 2 ? "#006C10" : "#FF6428",
    });
  }

  return {
    N: queries.length,
    results: queries.reduce((a, q) => a + q.results.length, 0),
    queries,
    brands: brands.map((b) => ({ id: b.id, short: b.short, logo: b.logo_path ?? "", me: b.is_client })),
    matrix,
    leaders,
    clusters,
    mixTotal,
    sites,
    insights,
    method:
      "Site type: a tracked brand's own domain; marketplaces (Amazon, Flipkart, JioMart, BigBasket, HealthKart and other shopping platforms); " +
      "publishers (YouTube, Reddit, Quora, Wikipedia, research and news sites, and article pages: blogs, recipes, guides); " +
      "list / review (titles such as Best…, Top 10…, …review, …vs…); other brand stores (product, collection or category URLs, or titles starting Buy/Shop). " +
      "Page type comes from the URL path. A brand is \"named\" when its name appears in a result's title or Google's snippet. " +
      "Volumes are Google Keyword Planner averages where the keyword was measured.",
    caveat: `Google India page one, desktop, English, captured ${asOfLabel}: one snapshot of ${queries.reduce((a, q) => a + q.results.length, 0)} organic results (7 to 9 per search, ads and shopping boxes not counted). The reasons shown are signals we can see on each result, not Google's stated reasons. Rankings move daily and differ by location.`,
  };
}
