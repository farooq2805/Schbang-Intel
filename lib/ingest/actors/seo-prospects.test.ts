import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset, ProspectRow, SerpResultRow, TrendQueryRow, TrendRegionRow } from "@/lib/model/rows";
import type { IngestContext } from "../types";
import { aiOverviewText, googleSearch, seoKeywords } from "./google-search";
import { brandIdForTerm, brandTerm, comparisonTerms, googleTrends, trendTerms, trendsInput } from "./google-trends";
import { discoveryHashtags, hashtagFromInputUrl, instagramHashtag, type HashtagHit } from "./instagram-hashtag";
import { isProspectCandidate, prospectExclusion, prospectImageKey, prospectUsernames, prospects, surfacedHit } from "./prospects";

const root = path.resolve(__dirname, "../../..");
const sample = (f: string) => JSON.parse(readFileSync(path.join(root, "data/samples", f), "utf8")) as unknown[];
const demo = JSON.parse(readFileSync(path.join(root, "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;
const AT = "2026-12-22T00:00:00.000Z";
const ctx: IngestContext = { client: demo.client, brands: demo.brands, capturedAt: AT };
const extra = <T,>(n: { extra?: { table: string; rows: object[] }[] }, t: string) => (n.extra?.find((x) => x.table === t)?.rows ?? []) as T[];

// ---------------------------------------------------------------- google search

test("google-search: input from client.seo_keywords, country from client", () => {
  assert.deepEqual(seoKeywords([" Protein  Bar", "protein bar", "", "Oats"]), ["protein bar", "oats"]);
  const input = googleSearch.buildInput(demo.client, demo.brands)!;
  assert.equal(input.countryCode, "in");
  assert.equal(input.maxPagesPerQuery, 1);
  assert.equal(String(input.queries).split("\n").length, demo.client.seo_keywords!.length);
  assert.equal(googleSearch.buildInput({ ...demo.client, seo_keywords: [] }, demo.brands), null);
  assert.equal(googleSearch.buildInput({ ...demo.client, seo_keywords: undefined }, demo.brands), null);
});

test("google-search: queries + organic results with domains; error items skipped", () => {
  const n = googleSearch.normalise(sample("serp.json"), ctx);
  assert.deepEqual(n.rows.map((r) => r.keyword).sort(), ["high protein peanut butter", "protein bar"]);
  const pb = n.rows.find((r) => r.keyword === "protein bar")!;
  assert.equal(pb.client_id, demo.client.id);
  assert.equal(pb.country, "IN");
  assert.equal(pb.fetched_at, AT);
  assert.ok(pb.people_also_ask.length > 0 && pb.people_also_ask.every((q) => q.endsWith("?")));
  const hp = n.rows.find((r) => r.keyword === "high protein peanut butter")!;
  assert.ok(hp.related_searches.length > 0);
  const results = extra<SerpResultRow>(n, "serp_results");
  assert.ok(results.length >= 10);
  for (const r of results) {
    assert.ok(r.domain && !r.domain.startsWith("www."), r.url);
    assert.ok(r.position >= 1);
    assert.ok(r.snippet.length <= 300);
  }
  const positions = results.filter((r) => r.keyword === "protein bar").map((r) => r.position);
  assert.equal(new Set(positions).size, positions.length, "one row per keyword x position");
  assert.equal(n.extra![0].onConflict, "client_id,keyword,position,fetched_at");
});

test("google-search: AI Overview highlight markers stripped", () => {
  assert.equal(aiOverviewText({ content: "Best is [Highlight start] Brand X [Highlight end]  for gym" }), "Best is Brand X for gym");
  assert.equal(aiOverviewText(null), null);
});

// ---------------------------------------------------------------- google trends

test("google-trends: head terms, brand comparison and input", () => {
  assert.deepEqual(trendTerms(["best protein bar in india", "protein bar", "rolled oats", "oats", "granola"]), ["protein bar", "oats", "granola"]);
  assert.equal(brandTerm({ name: "The Whole Truth", short: "Whole Truth" }), "the whole truth");
  assert.equal(brandTerm({ name: "RiteBite Max Protein", short: "RiteBite" }), "ritebite");
  const cmp = comparisonTerms(demo.brands);
  assert.equal(cmp[0], brandTerm(demo.brands.find((b) => b.is_client)!), "client first");
  assert.ok(cmp.length <= 5);
  const input = trendsInput(demo.client, demo.brands)!;
  const terms = input.searchTerms as string[];
  assert.equal(terms[terms.length - 1], cmp.join(","));
  assert.equal(input.geo, "IN");
  assert.equal(input.isMultiple, true);
  assert.ok(terms.length - 1 <= 10);
});

test("google-trends: series, regions with data only, top/rising queries with Breakout", () => {
  const n = googleTrends.normalise(sample("trends.json"), ctx);
  assert.equal(n.rows.length, 2);
  const single = n.rows.find((r) => !r.is_comparison)!;
  assert.deepEqual(single.terms, ["protein bar"]);
  assert.deepEqual(single.brand_ids, []);
  assert.equal(single.points.length, 12);
  assert.match(single.points[0].date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(single.points[single.points.length - 1].partial, true);
  assert.equal(single.averages.length, 1, "single-term average computed from the points");
  const cmp = n.rows.find((r) => r.is_comparison)!;
  assert.equal(cmp.terms.length, 5);
  assert.deepEqual(cmp.averages, [29, 21, 70, 2, 10], "Google's own averages kept");
  assert.deepEqual(cmp.brand_ids, cmp.terms.map((t) => brandIdForTerm(t, demo.brands)));
  assert.equal(cmp.brand_ids[0], demo.brands.find((b) => b.is_client)!.id);
  assert.ok(cmp.points.every((p) => p.values.length === 5));

  const regions = extra<TrendRegionRow>(n, "trend_regions");
  assert.ok(regions.length > 0);
  assert.ok(regions.every((r) => /^IN-/.test(r.geo_code) && r.values.some((v) => v > 0)));
  assert.ok(regions.filter((r) => r.term === cmp.term).every((r) => r.values.length === 5));

  const qs = extra<TrendQueryRow>(n, "trend_queries");
  const rising = qs.filter((q) => q.kind === "rising" && q.term === "protein bar");
  assert.ok(rising.some((q) => q.formatted === "Breakout" && q.value > 5000));
  assert.ok(rising.some((q) => /^\+\d+%$/.test(q.formatted)));
  assert.deepEqual(rising.map((q) => q.rank), rising.map((_, i) => i + 1));
  assert.ok(qs.some((q) => q.kind === "top"));
});

// ---------------------------------------------------------------- hashtags + prospects

test("instagram-hashtag: input from client.discovery_hashtags; reels keep their hashtag", () => {
  assert.deepEqual(discoveryHashtags({ discovery_hashtags: ["#OvernightOats", "overnightoats", "bad tag!"] }), ["overnightoats"]);
  assert.equal(hashtagFromInputUrl("https://www.instagram.com/explore/tags/fitfoodindia"), "fitfoodindia");
  const input = instagramHashtag.buildInput(demo.client, demo.brands)!;
  assert.deepEqual(input.hashtags, demo.client.discovery_hashtags);
  assert.equal(input.resultsType, "reels");
  assert.equal(instagramHashtag.table, "", "hits are not stored");
  const hits = instagramHashtag.normalise(sample("ig_hashtag.json"), ctx).rows;
  assert.equal(hits.length, 4);
  assert.ok(hits.every((h) => h.hashtag && h.owner && h.timestamp));
  assert.ok(hits.every((h) => h.plays && h.plays > 0));
});

test("prospects: exclusion rules", () => {
  assert.equal(prospectExclusion({ followers: 50_000, category: "Digital creator", bio: "Healthy recipes" }), null);
  assert.match(prospectExclusion({ followers: 50_000, category: "Food & Drink", bio: "" })!, /category/);
  assert.match(prospectExclusion({ followers: 50_000, category: null, bio: "Flavoured makhana. DM to order." })!, /sells/);
  assert.match(prospectExclusion({ followers: 80_000, category: null, bio: "Your favourite local Cafe" })!, /sells/);
  assert.match(prospectExclusion({ followers: 4_999, category: null, bio: "" })!, /5000/);
  assert.equal(isProspectCandidate({ followers: 90_000, category: null, bio: "Cuisine | Events | Cafes | Local Businesses" }), true);
  assert.equal(isProspectCandidate({ followers: 90_000, category: null, bio: "", private: true }), false);
});

test("prospects: usernames skip tracked/known accounts, best reel first, capped", () => {
  const hits = instagramHashtag.normalise(sample("ig_hashtag.json"), ctx).rows as HashtagHit[];
  const names = prospectUsernames(hits, ["arch.eat"]);
  assert.ok(!names.includes("arch.eat"));
  assert.equal(names[0], "fitoorfitnessbyprakhar", "4.2M-play reel ranks first");
  assert.equal(prospectUsernames(hits, [], 1).length, 1);
  assert.equal(surfacedHit(hits, "fitoorfitnessbyprakhar")!.plays, 4183856, "most-played reel is the surfaced post");
});

test("prospects: profile -> ProspectRow; brands/cafes/small accounts dropped; images via media refs", () => {
  const hits = instagramHashtag.normalise(sample("ig_hashtag.json"), ctx).rows as HashtagHit[];
  const n = prospects.normalise(sample("prospects.json"), { ...ctx, hashtagHits: hits });
  assert.deepEqual(n.rows.map((r) => r.username), ["fitoorfitnessbyprakhar"], "cafe, food brand and <5K account excluded");
  const p: ProspectRow = n.rows[0];
  assert.equal(p.client_id, demo.client.id);
  assert.equal(p.profile_url, "https://www.instagram.com/fitoorfitnessbyprakhar/");
  assert.ok(p.followers >= 5000);
  assert.deepEqual(p.discovered_via, ["fitfoodindia"]);
  assert.equal(p.surfaced_post?.plays, 4183856);
  assert.equal(p.recent_posts.length, 4);
  const ts = p.recent_posts.map((x) => x.timestamp);
  assert.deepEqual(ts, [...ts].sort().reverse(), "newest first");
  assert.ok(p.recent_posts.every((x) => x.caption.length <= 500 && Array.isArray(x.mentions)));
  // media: pic + 3 thumbs + surfaced reel, no CDN URL kept on the rows
  const ids = n.media.map((m) => m.id).sort();
  assert.deepEqual(ids, ["pic", "post0", "post1", "post2", "reel"].map((k) => prospectImageKey("fitoorfitnessbyprakhar", k)).sort());
  assert.equal(prospectImageKey("arch.eat", "pic"), "arch_eat_pic");
  assert.equal(p.pic_path, null);
  assert.ok(!/cdninstagram|fbcdn/.test(JSON.stringify(n.rows)));
  // the refs point at the objects in the row, so saving fills the row
  for (const m of n.media) m.row[m.field] = `/m/${m.id}.jpg`;
  assert.equal(p.pic_path, "/m/fitoorfitnessbyprakhar_pic.jpg");
  assert.equal(p.surfaced_post?.thumb_path, "/m/fitoorfitnessbyprakhar_reel.jpg");
  assert.equal(p.recent_posts.filter((x) => x.thumb_path).length, 3);
});

test("prospects: tracked brand handles are never prospects", () => {
  const brand = demo.brands[0];
  const item = { ...(sample("prospects.json")[0] as Record<string, unknown>), username: brand.ig_handle };
  assert.equal(prospects.normalise([item], ctx).rows.length, 0);
});
