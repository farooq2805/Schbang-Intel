/**
 * Adds the SEO & search rows and the good-fit influencer prospects to the demo
 * dataset (data/demo/yogabar/dataset.json) from recorded Apify output, using
 * the same normalisers as live ingestion (lib/ingest/actors). Offline: never
 * calls Apify.
 *
 *   npx tsx scripts/build-demo-seo.ts <raw-dir> [slug]
 *
 * <raw-dir> holds serp.json, serp_in.json, trends.json, tags.json, tag_in.json,
 * profiles.json and prospect_images/<key>.jpg (key = prospectImageKey()).
 * Images of kept prospects are copied to public/demo/<slug>/prospects/<key>.jpg.
 * Re-running replaces the new arrays; every other byte of the dataset is untouched.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { googleSearch } from "@/lib/ingest/actors/google-search";
import { googleTrends } from "@/lib/ingest/actors/google-trends";
import { instagramHashtag, type HashtagHit } from "@/lib/ingest/actors/instagram-hashtag";
import { prospects } from "@/lib/ingest/actors/prospects";
import type { IngestContext } from "@/lib/ingest/types";

const FETCHED_AT = "2026-12-22T00:00:00.000Z";

function main() {
  const [rawDir, slug = "yogabar"] = process.argv.slice(2);
  if (!rawDir) throw new Error("usage: tsx scripts/build-demo-seo.ts <raw-dir> [slug]");
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  const read = (f: string) => JSON.parse(readFileSync(path.join(rawDir, f), "utf8")) as unknown;
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset & Record<string, unknown>;

  const serpIn = read("serp_in.json") as { queries: string };
  const tagIn = read("tag_in.json") as { hashtags: string[] };
  ds.client.seo_keywords = serpIn.queries.split("\n").map((q) => q.trim()).filter(Boolean);
  ds.client.discovery_hashtags = tagIn.hashtags;

  const ctx: IngestContext = { client: ds.client, brands: ds.brands, capturedAt: FETCHED_AT };

  const serp = googleSearch.normalise(read("serp.json") as unknown[], ctx);
  const trends = googleTrends.normalise(read("trends.json") as unknown[], ctx);
  const extra = (n: { extra?: { table: string; rows: object[] }[] }, t: string) => n.extra?.find((x) => x.table === t)?.rows ?? [];

  const hits = instagramHashtag.normalise(read("tags.json") as unknown[], ctx).rows as HashtagHit[];
  const known = new Set(ds.creators.map((c) => c.username.toLowerCase()));
  const pro = prospects.normalise(read("profiles.json") as unknown[], { ...ctx, hashtagHits: hits });
  const kept = new Set(pro.rows.filter((r) => !known.has(r.username)).map((r) => r.username));

  // Images: local copies stand in for media storage.
  const outDir = path.join(root, "public", "demo", slug, "prospects");
  mkdirSync(outDir, { recursive: true });
  let copied = 0;
  for (const ref of pro.media) {
    const owner = (ref.row as { username?: string }).username;
    const src = path.join(rawDir, "prospect_images", `${ref.id}.jpg`);
    const rowOwner = owner ?? pro.rows.find((r) => r.recent_posts.includes(ref.row as never) || r.surfaced_post === (ref.row as never))?.username;
    if (!rowOwner || !kept.has(rowOwner) || !existsSync(src)) continue;
    copyFileSync(src, path.join(outDir, `${ref.id}.jpg`));
    ref.row[ref.field] = `/demo/${slug}/prospects/${ref.id}.jpg`;
    copied++;
  }

  // Splice into the file text so the existing rows keep their exact formatting
  // (the fixture was written by Python json.dump, indent=1: floats like 104.0).
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown, pad: string) => JSON.stringify(v, null, 1).replace(/\n/g, "\n" + pad);
  text = text.replace(/\n {2}"seo_keywords": [\s\S]*?,(?=\n {2}"active": )/, "");
  text = text.replace(/\n "serpQueries": [\s\S]*?,(?=\n "runs": )/, "");
  const clientAt = text.indexOf('\n  "active": ');
  if (clientAt < 0) throw new Error("client.active not found");
  text =
    text.slice(0, clientAt) +
    `\n  "seo_keywords": ${ind(ds.client.seo_keywords, "  ")},\n  "discovery_hashtags": ${ind(ds.client.discovery_hashtags, "  ")},` +
    text.slice(clientAt);
  const blocks: [string, unknown][] = [
    ["serpQueries", serp.rows],
    ["serpResults", extra(serp, "serp_results")],
    ["trendSeries", trends.rows],
    ["trendRegions", extra(trends, "trend_regions")],
    ["trendQueries", extra(trends, "trend_queries")],
    ["prospects", pro.rows.filter((r) => kept.has(r.username)).sort((a, b) => b.followers - a.followers || a.username.localeCompare(b.username))],
  ];
  const runsAt = text.indexOf('\n "runs": ');
  if (runsAt < 0) throw new Error("runs not found");
  text = text.slice(0, runsAt) + "\n" + blocks.map(([k, v]) => ` "${k}": ${ind(v, " ")}`).join(",\n") + "," + text.slice(runsAt);
  JSON.parse(text); // still valid
  writeFileSync(file, text);
  console.log(
    `${slug}: ${serp.rows.length} keywords, ${extra(serp, "serp_results").length} results, ${trends.rows.length} trend series, ` +
      `${extra(trends, "trend_regions").length} regions, ${extra(trends, "trend_queries").length} related queries, ` +
      `${kept.size} prospects (from ${(read("profiles.json") as unknown[]).length} profiles), ${copied} images`,
  );
}

main();
