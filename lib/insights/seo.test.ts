import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { BrandRow, Dataset } from "@/lib/model/rows";
import {
  buildSeo,
  domainClassifier,
  isOffTopic,
  momentum,
  opportunityScore,
  seoAsOf,
  seriesForKeyword,
  type OpportunityInput,
} from "./seo";

const dir = join(process.cwd(), "data/demo/yogabar");
const dataset = JSON.parse(readFileSync(join(dir, "fixture-2026-12-21", "dataset.json"), "utf8")) as Dataset;
const out = buildSeo(dataset);

function brand(p: Partial<BrandRow>): BrandRow {
  return {
    id: p.id ?? "b",
    client_id: "c",
    name: p.name ?? "Brand",
    short: p.short ?? p.name ?? "Brand",
    is_client: p.is_client ?? false,
    sort: p.sort ?? 1,
    ig_handle: p.ig_handle ?? null,
    website: null,
    domain: p.domain ?? null,
    meta_page_name: null,
    meta_page_id: null,
    aliases: p.aliases ?? [],
    logo_path: null,
  };
}

// ---------------------------------------------------------------------------
// classifiers
// ---------------------------------------------------------------------------

test("seo: domain classifier", () => {
  const brands = [
    brand({ id: "a", name: "Acme Foods", short: "Acme", is_client: true, domain: "acmefoods.in", sort: 0 }),
    brand({ id: "b", name: "Zen Bars Max Protein", short: "Zen", domain: "zenbars.com" }),
    brand({ id: "c", name: "Pure Elements", short: "Pure Elements", domain: "pureelements.co.in" }),
  ];
  const c = domainClassifier(brands);
  assert.equal(c("acmefoods.in").kind, "client");
  assert.equal(c("shop.acmefoods.in").kind, "client");
  assert.equal(c("www.zenbars.com").brand?.short, "Zen");
  assert.equal(c("maxprotein.in").brand?.short, "Zen", "a 2+ word run of the brand name");
  assert.equal(c("pure-elements.com").brand?.short, "Pure Elements", "hyphenated brand-name domain");
  assert.equal(c("proteinsnacks.in").kind, "other", "generic words never identify a brand");
  assert.equal(c("amazon.in").kind, "marketplace");
  assert.equal(c("www.flipkart.com").kind, "marketplace");
  assert.equal(c("m.youtube.com").kind, "publisher");
  assert.equal(c("en.wikipedia.org").kind, "publisher");
  assert.equal(c("someblog.com", "10 Best Protein Bars in India").kind, "publisher");
  assert.equal(c("somestore.in", "Buy Best Granola Online").kind, "other", "shop titles are not articles");
  assert.equal(c("somestore.in", "Granola 500g").kind, "other");
});

test("seo: off-topic page one", () => {
  const vocab = new Set(["protein", "breakfast", "snack", "oats"]);
  const app = Array.from({ length: 8 }, (_, i) => ({ title: `Granola AI notes app review ${i}`, snippet: "Meeting notes that write themselves" }));
  assert.equal(isOffTopic(app, vocab), true);
  const food = app.map((r, i) => (i < 5 ? { title: "Granola with oats", snippet: "a breakfast snack" } : r));
  assert.equal(isOffTopic(food, vocab), false);
});

test("seo: keyword -> Trends series (exact, else head term)", () => {
  const s = (term: string) => ({ ...dataset.trendSeries[0], term, terms: [term], is_comparison: false });
  const series = [s("protein bar"), s("peanut butter"), s("high protein"), s("oats")];
  assert.equal(seriesForKeyword("protein bar", series)?.term, "protein bar");
  assert.equal(seriesForKeyword("best protein bar in india", series)?.term, "protein bar");
  assert.equal(seriesForKeyword("high protein peanut butter", series)?.term, "peanut butter", "ties go to the head noun");
  assert.equal(seriesForKeyword("rolled oats", series)?.term, "oats");
  assert.equal(seriesForKeyword("granola", series), null);
});

// ---------------------------------------------------------------------------
// momentum and opportunity
// ---------------------------------------------------------------------------

test("seo: momentum = last 8 complete weeks vs prior 8, partial week dropped", () => {
  const pts = [
    ...Array.from({ length: 8 }, () => ({ values: [50] })),
    ...Array.from({ length: 8 }, () => ({ values: [60] })),
    { values: [5], partial: true },
  ];
  assert.equal(momentum(pts), 20);
  assert.equal(momentum(pts.slice(0, 10)), null, "fewer than 16 weeks");
  assert.equal(momentum([...Array.from({ length: 8 }, () => ({ values: [0] })), ...pts.slice(8)]), null, "prior mean 0");
  assert.equal(momentum([...pts.slice(0, 8).map(() => ({ values: [1, 40] })), ...pts.slice(8, 16).map(() => ({ values: [1, 30] }))], 1), -25);
});

test("seo: opportunity score inputs add up and are capped when off-topic", () => {
  const base: OpportunityInput = {
    clientRank: null,
    competitorRank: { short: "Zen", rank: 2 },
    interest: 80,
    momentum: 25,
    rising: 4,
    breakouts: 2,
    offTopic: false,
    clientShort: "Acme",
  };
  const o = opportunityScore(base);
  assert.equal(o.score, 40 + 15 + 16 + 15 + 8);
  assert.equal(o.label, "High");
  assert.equal(o.inputs.reduce((a, b) => a + b.pts, 0), o.score);
  assert.equal(o.inputs[0].l, "Acme rank");

  const top = opportunityScore({ ...base, clientRank: 1, competitorRank: null, interest: null, momentum: null, rising: 0, breakouts: 0 });
  assert.equal(top.score, 0);
  assert.equal(top.label, "Low");

  const mid = opportunityScore({ ...base, clientRank: 5, momentum: -25, rising: 0, breakouts: 0 });
  assert.equal(mid.score, 25 + 15 + 16 + 0);
  assert.equal(mid.label, "Medium");

  const off = opportunityScore({ ...base, offTopic: true });
  assert.equal(off.score, 30);
  assert.equal(off.inputs.reduce((a, b) => a + b.pts, 0), 30);
});

// ---------------------------------------------------------------------------
// the demo dataset
// ---------------------------------------------------------------------------

test("seo: demo view is complete and honest", () => {
  assert.equal(out.empty, false);
  assert.equal(out.keywords.length, dataset.serpQueries.length);
  assert.equal(out.stats.length, 4);
  assert.ok(out.insights.length >= 4 && out.insights.length <= 6);
  assert.equal(out.asOfLabel, "22 Dec 2026");
  assert.equal(seoAsOf(dataset), "2026-12-22");
  assert.match(out.sources, /not search volumes/);
  assert.match(out.sources, /states are shown/);
  // every row has one rank per brand, client first
  for (const k of out.keywords) {
    assert.equal(k.ranks.length, dataset.brands.length);
    assert.equal(k.ranks[0].me, true);
    assert.equal(k.top3.length, Math.min(3, k.results));
    assert.equal(new Set(k.related.map((r) => r.toLowerCase())).size, k.related.length, "related searches de-duplicated");
    assert.ok(k.opportunity.score >= 0 && k.opportunity.score <= 100);
  }
  // the client's own domain ranking shows up as a client rank
  const cl = dataset.brands.find((b) => b.is_client)!;
  const clientHit = dataset.serpResults.find((r) => r.domain === cl.domain);
  if (clientHit) assert.equal(out.keywords.find((k) => k.keyword === clientHit.keyword)?.clientRank, clientHit.position);
  // at least one keyword is flagged off-topic and its PAA is not used as content ideas
  const off = out.keywords.filter((k) => k.offTopic);
  assert.ok(off.length >= 1);
  for (const k of off) assert.ok(!out.paa.some((p) => p.keyword === k.keyword));
  // breakouts first, de-duplicated
  const firstNon = out.breakouts.findIndex((b) => !b.breakout);
  assert.ok(out.breakouts.slice(firstNon).every((b) => !b.breakout));
  assert.equal(new Set(out.breakouts.map((b) => b.query.toLowerCase())).size, out.breakouts.length);
  // brand interest shares add to ~100 and the client is marked
  assert.ok(out.brandInterest);
  const sum = out.brandInterest!.series.reduce((a, s) => a + parseInt(s.share, 10), 0);
  assert.ok(sum >= 98 && sum <= 102);
  assert.equal(out.brandInterest!.series.filter((s) => s.me).length, 1);
  // states are ranked
  for (const t of out.trends) for (let i = 1; i < t.states.length; i++) assert.ok(t.states[i - 1].v >= t.states[i].v);
});

test("seo: empty dataset gives an empty view", () => {
  const e = structuredClone(dataset);
  e.serpQueries = [];
  e.serpResults = [];
  e.trendSeries = [];
  e.trendRegions = [];
  e.trendQueries = [];
  const v = buildSeo(e);
  assert.equal(v.empty, true);
  assert.equal(v.keywords.length, 0);
  assert.equal(v.brandInterest, null);
});

// ---------------------------------------------------------------------------
// genericity: rename every brand; no old name may leak
// ---------------------------------------------------------------------------

test("seo: generic over brand names (no hard-coded brands)", () => {
  const ds = structuredClone(dataset);
  const oldNames = new Set<string>();
  ds.brands.forEach((b, i) => {
    for (const n of [b.name, b.short, ...(b.aliases ?? [])]) oldNames.add(n);
    const nn = `Brand${String.fromCharCode(65 + i)}x`;
    const oldDomain = b.domain;
    const newDomain = `${nn.toLowerCase()}.example`;
    b.name = `${nn} Foods`;
    b.short = nn;
    b.aliases = [];
    b.ig_handle = nn.toLowerCase();
    b.meta_page_name = null;
    b.logo_path = `/logos/${nn}.png`;
    b.domain = newDomain;
    // ids are opaque; rename them too so an id that spells the old name cannot pass for a leak
    const oldId = b.id;
    b.id = `id-${i}`;
    for (const a of ds.siteDeepAudits ?? []) if (a.brand_id === oldId) a.brand_id = b.id;
    for (const s of ds.trendSeries) s.brand_ids = s.brand_ids.map((x) => (x === oldId ? b.id : x));
    for (const k of ds.keywordVolumes ?? []) if (k.brand_id === oldId) k.brand_id = b.id;
    for (const r of ds.serpResults) {
      if (oldDomain && (r.domain === oldDomain || r.domain.endsWith(`.${oldDomain}`))) {
        r.domain = newDomain;
        r.url = `https://${newDomain}/`;
      }
    }
  });
  // scrub old names from free text the insights quote, and map the comparison terms
  const scrub = (s: string) => {
    let t = s;
    for (const n of oldNames) t = t.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), "someone");
    return t;
  };
  for (const r of ds.serpResults) {
    r.title = scrub(r.title);
    r.snippet = scrub(r.snippet);
    r.domain = scrub(r.domain).replace(/\s+/g, "");
    r.url = scrub(r.url);
  }
  for (const q of ds.serpQueries) {
    q.ai_overview = q.ai_overview ? scrub(q.ai_overview) : null;
    q.people_also_ask = q.people_also_ask.map(scrub);
    q.related_searches = q.related_searches.map(scrub);
  }
  for (const q of ds.trendQueries) {
    q.query = scrub(q.query);
  }
  for (const s of ds.trendSeries) {
    if (s.is_comparison) {
      s.terms = s.brand_ids.map((id, i) => ds.brands.find((b) => b.id === id)?.short.toLowerCase() ?? `term${i}`);
      const old = s.term;
      s.term = s.terms.join(",");
      for (const r of ds.trendRegions) if (r.term === old) r.term = s.term;
      for (const q of ds.trendQueries) if (q.term === old) q.term = s.term;
    }
  }
  ds.client.name = "Acme Client";
  const v = buildSeo(ds);
  const text = JSON.stringify(v);
  for (const n of oldNames) {
    if (n.length < 4) continue;
    assert.ok(!new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text), `leaked "${n}"`);
  }
  const client = ds.brands.find((b) => b.is_client)!;
  assert.match(v.headline.title, new RegExp(`^${client.short} `));
  assert.equal(v.keywords[0].ranks[0].short, client.short);
  assert.ok(v.brandInterest?.series.some((s) => s.me && s.short === client.short));
  // the renamed client keeps its rank via its (renamed) domain
  assert.deepEqual(
    v.keywords.map((k) => k.clientRank),
    out.keywords.map((k) => k.clientRank),
  );
});
