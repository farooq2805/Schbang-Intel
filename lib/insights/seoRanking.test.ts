import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { buildSeo } from "./seo";
import { monogram, signalsOf, siteTypeOf } from "./seoRanking";

const ds = JSON.parse(readFileSync(join(process.cwd(), "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const rk = buildSeo(ds).ranking;

test("site and page types follow the published rules", () => {
  const r = (domain: string, url: string, title: string) => siteTypeOf({ domain, url, title }, null);
  assert.deepEqual(r("www.amazon.in", "https://www.amazon.in/protein-bars/s?k=protein+bars", "Protein Bars"), { site: "marketplace", page: "category" });
  assert.deepEqual(r("www.youtube.com", "https://www.youtube.com/watch?v=x", "Oats recipe"), { site: "publisher", page: "video" });
  assert.deepEqual(r("en.wikipedia.org", "https://en.wikipedia.org/wiki/Oat", "Oat"), { site: "publisher", page: "reference" });
  assert.deepEqual(r("example.com", "https://example.com/best-bars/", "10 Best Protein Bars in India"), { site: "review", page: "article" });
  assert.deepEqual(r("shop.example", "https://shop.example/collections/oats", "Rolled oats"), { site: "brand", page: "category" });
  assert.deepEqual(r("example.com", "https://example.com/recipes/best-cookies", "The Best Cookie Recipe"), { site: "publisher", page: "article" });
  assert.equal(monogram("lbbstatic.lbb.in"), "L");
  assert.equal(monogram("goodhomes.co.in"), "G");
  assert.equal(monogram("blog.fabindia.com"), "F");
});

test("signals are only what is visible on the result", () => {
  const s = signalsOf({ url: "https://x.in/products/best-protein-bar-in-india", title: "https://x.in/products/best-pro...", snippet: "No information is available for this page." }, "best protein bar in india", "brand", "product", null, null);
  assert.deepEqual(s.map((x) => x.k), ["slug", "nodesc"]);
  const e = signalsOf({ url: "https://y.in/c/oats", title: "Buy Oats Online", snippet: "" }, "oats", "brand", "category", null, null);
  assert.deepEqual(e.map((x) => x.k), ["exact"]);
});

test("every captured result is classified and the tracked brands' own pages are found", () => {
  assert.equal(rk.N, (ds.serpQueries ?? []).length);
  assert.equal(rk.results, (ds.serpResults ?? []).length);
  for (const q of rk.queries) for (const r of q.results) assert.ok(r.signals.every((s) => s.label.length > 0));
  const own = rk.queries.flatMap((q) => q.results.filter((r) => r.brandId).map((r) => [q.keyword, r.brandId, r.pos]));
  const client = ds.brands.find((b) => b.is_client)!;
  // each own-site ranking in the matrix matches a result on that brand's domain
  for (const [kw, id, pos] of own) {
    const cell = rk.matrix.find((m) => m.keyword === kw)!.cells.find((c) => c.brandId === id)!;
    assert.equal(cell.kind, "own");
    assert.equal(cell.pos, pos);
  }
  const me = rk.leaders.find((l) => l.me)!;
  assert.equal(me.brandId, client.id);
  assert.equal(me.own, own.filter(([, id]) => id === client.id).length);
});

test("listing and named cells come from titles or snippets that name the brand", () => {
  for (const m of rk.matrix) {
    const q = rk.queries.find((x) => x.keyword === m.keyword)!;
    for (const c of m.cells) {
      if (c.kind === "listing") assert.ok(q.results.some((r) => r.pos === c.pos && r.site === "marketplace" && r.namedIds.includes(c.brandId)));
      if (c.kind === "named") assert.ok(q.results.some((r) => r.pos === c.pos && r.namedIds.includes(c.brandId)));
      if (c.kind === "none") assert.equal(c.pos, null);
    }
  }
});

test("volumes are Keyword Planner's or 'not measured', never estimated", () => {
  const vol = new Map((ds.keywordVolumes ?? []).map((k) => [k.keyword, k.volume]));
  for (const q of rk.queries) {
    assert.equal(q.volume, vol.get(q.keyword) ?? null);
    if (q.volume === null) assert.equal(q.volumeLabel, "Volume not measured");
  }
});

test("clusters cover every search once, and off-topic searches get no play", () => {
  const all = rk.clusters.flatMap((c) => c.keywords).sort();
  assert.deepEqual(all, rk.queries.map((q) => q.keyword).sort());
  for (const c of rk.clusters) {
    assert.ok(c.steps.length >= 1);
    if (c.intent === "offtopic") assert.equal(c.evidence, null);
  }
});
