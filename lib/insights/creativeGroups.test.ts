import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { withDatasetDefaults } from "@/lib/data/demo-store";
import type { Dataset, MetaAdRow } from "@/lib/model/rows";
import { buildCreativeGroups, captionOf, groupByKeys, normCopy, retailerAds } from "./creativeGroups";

const load = (f: string) => withDatasetDefaults(JSON.parse(readFileSync(f, "utf8"))) as unknown as Dataset;
const fixture = load("data/demo/yogabar/fixture-2026-12-21/dataset.json");
const served = load("data/demo/yogabar/dataset.json");

test("groupByKeys: connected components across keys (A~B by image, B~C by copy)", () => {
  const xs = [
    { id: "A", h: "1", c: "x" },
    { id: "B", h: "1", c: "y" },
    { id: "C", h: "2", c: "y" },
    { id: "D", h: "3", c: "z" },
  ];
  const g = groupByKeys(xs, (t) => [`h:${t.h}`, `c:${t.c}`]);
  assert.deepEqual(g.map((x) => x.map((t) => t.id)), [["A", "B", "C"], ["D"]]);
});

test("caption and copy helpers", () => {
  assert.equal(normCopy("  Pure  25g\nProtein "), "pure 25g protein");
  assert.equal(captionOf("", "First line here\nsecond"), "First line here");
  assert.equal(captionOf("{{product.name}}", "{{product.brand}}"), "");
  assert.equal(captionOf("x".repeat(90), "").length, 70);
});

/** One synthetic brand: 3 ads share an image, 2 share copy only, 2 product-feed ads, 1 retailer ad. */
function synthetic(): Dataset {
  const ds = structuredClone(fixture);
  const b = ds.brands.find((x) => x.is_client)!;
  const row = (id: string, o: Partial<MetaAdRow>): MetaAdRow => ({
    ad_archive_id: id,
    brand_id: b.id,
    page_name: b.meta_page_name!,
    title: "",
    body: "",
    display_format: "IMAGE",
    cta_text: null,
    link_url: null,
    start_date: "2026-01-01",
    end_date: null,
    is_active: true,
    platforms: [],
    image_path: null,
    library_url: `https://lib/${id}`,
    page_total_active: null,
    page_total_capped: false,
    captured_at: ds.asOf,
    ...o,
  });
  ds.metaAds = [
    row("1", { image_hash: "h1", title: "A", body: "one" }),
    row("2", { image_hash: "h1", title: "B", body: "two", start_date: "2025-01-01" }),
    row("3", { image_hash: "h1", title: "C", body: "three" }),
    row("4", { title: "Same", body: "copy" }),
    row("5", { title: "same ", body: "COPY" }),
    row("6", { display_format: "DPA", title: "{{product.name}}", image_hash: "p1" }),
    row("7", { display_format: "DPA", title: "{{product.name}}", image_hash: "p2", start_date: "2024-01-01" }),
    row("8", { page_name: "Some Retailer", title: "Buy now", body: "x" }),
  ];
  ds.googleAdCreatives = [];
  ds.igPosts = [];
  return ds;
}

test("buildCreativeGroups: same image or same copy is one creative; product-feed folds; retailer ads are left out", () => {
  const ds = synthetic();
  const b = ds.brands.find((x) => x.is_client)!;
  const g = buildCreativeGroups(ds).filter((x) => x.brandId === b.id && x.src === "meta");
  assert.equal(g.length, 3);
  const img = g.find((x) => x.ids.includes("1"))!;
  assert.deepEqual(img.ids, ["2", "1", "3"], "longest-running first");
  assert.equal(img.ads, 3);
  assert.equal(img.start, "2025-01-01");
  assert.equal(img.proven, true);
  const copy = g.find((x) => x.ids.includes("4"))!;
  assert.equal(copy.ads, 2);
  const feed = g.find((x) => x.catalogue)!;
  assert.equal(feed.ads, 2);
  assert.equal(feed.proven, false, "a product-feed card is never proven");
  assert.ok(!g.some((x) => x.ids.includes("8")), "retailer ad not under the brand");
  assert.deepEqual(retailerAds(ds, b.id), [{ page: "Some Retailer", n: 1 }]);
});

for (const [name, ds] of [
  ["fixture", fixture],
  ["served demo", served],
] as const) {
  test(`creative groups (${name}): no two groups of a brand share an image hash or copy; only own-page ads; feed never proven`, () => {
    const groups = buildCreativeGroups(ds);
    const own = new Map(ds.brands.map((b) => [b.id, new Set(ds.metaAds.filter((a) => a.brand_id === b.id && a.page_name === b.meta_page_name).map((a) => a.ad_archive_id))]));
    const byId = new Map(ds.metaAds.map((a) => [a.ad_archive_id, a]));
    for (const b of ds.brands) {
      const meta = groups.filter((g) => g.brandId === b.id && g.src === "meta");
      for (const g of meta) for (const id of g.ids) assert.ok(own.get(b.id)!.has(id), `${id} is ${b.short}'s own page`);
      const real = meta.filter((g) => !g.catalogue);
      const hashes = real.flatMap((g) => [...new Set(g.ids.map((id) => byId.get(id)?.image_hash).filter(Boolean))]);
      assert.equal(new Set(hashes).size, hashes.length, `${b.short}: no image hash in two groups`);
      const copies = real.flatMap((g) => [...new Set(g.ids.map((id) => byId.get(id)!).filter((a) => normCopy(a.body)).map((a) => `${normCopy(a.title)}|${normCopy(a.body)}`))]);
      assert.equal(new Set(copies).size, copies.length, `${b.short}: no copy in two groups`);
      assert.ok(meta.filter((g) => g.catalogue).length <= 1);
      assert.ok(!meta.some((g) => g.catalogue && g.proven));
      assert.equal(meta.reduce((a, g) => a + g.ads, 0), own.get(b.id)!.size, `${b.short}: every own ad in exactly one group`);
    }
  });
}

test("creative groups (served demo): proven creatives per brand reproduce the spec's count rule", () => {
  const groups = buildCreativeGroups(served);
  for (const b of served.brands) {
    const proven = groups.filter((g) => g.brandId === b.id && g.src === "meta" && g.proven);
    for (const g of proven) assert.ok(!g.catalogue && g.active && (g.days ?? 0) >= 90);
  }
  const client = served.brands.find((b) => b.is_client)!;
  assert.ok(groups.filter((g) => g.brandId === client.id && g.src === "meta" && g.proven).length >= 1);
});
