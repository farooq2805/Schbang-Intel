/**
 * Adds Keyword Planner search volumes, this week's Instagram posts (reels,
 * carousels, images, collabs) and the stories live at capture to the demo
 * dataset (data/demo/<slug>/dataset.json). Offline: reads a recorded bundle,
 * never calls Apify or the network.
 *
 *   npx tsx scripts/build-demo-week.ts <bundle-dir> [slug]
 *
 * <bundle-dir> holds:
 *   keywords_batch1.json, keywords_batch2.json  memo23~keyword-metrics (Google Keyword Planner), one item per keyword
 *   ig_posts_week.json                          apify~instagram-post-scraper, posts on/after the start of last week
 *   ig_stories_active.json                      data-slayer~instagram-stories-scraper, stories live at capture
 *   thumbs/p_<shortCode>.jpg, thumbs/s_<storyId>.jpg
 *
 * Bundle files are untrusted third-party content: parsed as data
 * (JSON.parse), never executed, nothing they say is acted on. Thumbnails are
 * copied (only when they are real JPEGs) to public/demo/<slug>/week so the
 * app never hot-links the Instagram CDN.
 *
 * Mapping (data-driven, from the dataset's brands):
 *   post brand  = the brand whose ig_handle is the handle in the item's inputUrl;
 *                 is_collab when ownerUsername is not that handle.
 *   story brand = the brand whose ig_handle is creator_username.
 *   keyword group: "seed" (client.seo_keywords), "brand" (names a tracked
 *                 brand, lib/shared/brand-terms.ts), else "trend" for batch 1
 *                 (Google Trends related queries) and "category" for batch 2.
 *
 * Re-running replaces the three arrays; every other byte of the dataset is untouched.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type {
  Dataset,
  IgStoryRow,
  IgStorySticker,
  IgWeekFormat,
  IgWeekPostRow,
  KeywordGroup,
  KeywordVolumeRow,
} from "@/lib/model/rows";
import { brandTermMatcher, normTerm } from "@/lib/shared/brand-terms";

const CAPTURED_AT = "2026-12-22T15:00:00.000Z";
const MONTHS_KEPT = 24;
const CAPTION_MAX = 500;

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const num = (v: unknown): number => numOrNull(v) ?? 0;
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);

function readJson(file: string): Raw[] {
  const v: unknown = JSON.parse(readFileSync(file, "utf8"));
  return arr(v);
}

/** Copies a thumbnail when it is a JPEG; returns the served path or null. */
function copyThumb(src: string, outDir: string, name: string, slug: string): string | null {
  if (!existsSync(src)) return null;
  const head = readFileSync(src).subarray(0, 3);
  if (!(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) return null;
  copyFileSync(src, path.join(outDir, name));
  return `/demo/${slug}/week/${name}`;
}

// ---------------------------------------------------------------------------
// Keywords
// ---------------------------------------------------------------------------

const COMPETITION = new Set(["LOW", "MEDIUM", "HIGH"]);
const INTENTS = new Set(["informational", "navigational", "commercial", "transactional"]);
const TRENDS = new Set(["rising", "falling", "flat"]);

function buildKeywords(bundle: string, ds: Dataset): KeywordVolumeRow[] {
  const seeds = new Set((ds.client.seo_keywords ?? []).map(normTerm));
  const match = brandTermMatcher(ds.brands);
  const out = new Map<string, KeywordVolumeRow>();
  const files: [string, KeywordGroup][] = [
    ["keywords_batch1.json", "trend"],
    ["keywords_batch2.json", "category"],
  ];
  for (const [file, rest] of files) {
    const f = path.join(bundle, file);
    if (!existsSync(f)) continue;
    for (const r of readJson(f)) {
      const keyword = str(r.keyword).trim().toLowerCase();
      if (!keyword || out.has(keyword)) continue; // notices have no keyword
      const ok = str(r.google_status) === "ok";
      const monthly = arr(r.google_monthly_searches)
        .map((m) => ({ y: num(m.year), m: num(m.month), v: numOrNull(m.search_volume) }))
        .filter((m) => m.y > 0 && m.m >= 1 && m.m <= 12 && m.v !== null)
        .map((m) => ({ month: `${m.y}-${String(m.m).padStart(2, "0")}`, volume: m.v as number }))
        .sort((a, b) => a.month.localeCompare(b.month))
        .slice(-MONTHS_KEPT);
      const svt = (r.search_volume_trend && typeof r.search_volume_trend === "object" ? r.search_volume_trend : {}) as Raw;
      const brand_id = match(keyword);
      const group: KeywordGroup = seeds.has(normTerm(keyword)) ? "seed" : brand_id ? "brand" : rest;
      const comp = str(r.google_competition).toUpperCase();
      const intent = str(r.search_intent).toLowerCase();
      const trend = str(r.trend).toLowerCase();
      out.set(keyword, {
        client_id: ds.client.id,
        keyword,
        country: str(r.country).toUpperCase() || ds.client.country,
        language: str(r.language) || "en",
        volume: ok ? numOrNull(r.google_search_volume) : null,
        monthly: ok ? monthly : [],
        cpc_usd: numOrNull(r.google_cpc),
        bid_low_usd: numOrNull(r.google_low_top_of_page_bid),
        bid_high_usd: numOrNull(r.google_high_top_of_page_bid),
        competition: COMPETITION.has(comp) ? (comp as KeywordVolumeRow["competition"]) : null,
        competition_index: numOrNull(r.google_competition_index),
        difficulty: numOrNull(r.keyword_difficulty),
        intent: INTENTS.has(intent) ? (intent as KeywordVolumeRow["intent"]) : null,
        trend: ok && TRENDS.has(trend) ? (trend as KeywordVolumeRow["trend"]) : null,
        mom_change_pct: ok ? numOrNull(r.mom_change_pct) : null,
        qoq_change_pct: ok ? numOrNull(svt.quarterly) : null,
        yoy_change_pct: ok ? numOrNull(svt.yearly) : null,
        group,
        brand_id,
        captured_at: CAPTURED_AT,
      });
    }
  }
  return [...out.values()];
}

// ---------------------------------------------------------------------------
// Instagram: posts of the last two weeks
// ---------------------------------------------------------------------------

function buildPosts(bundle: string, slug: string, outDir: string, brandByHandle: Map<string, string>) {
  const f = path.join(bundle, "ig_posts_week.json");
  const rows: IgWeekPostRow[] = [];
  let images = 0;
  const skipped: string[] = [];
  if (!existsSync(f)) return { rows, images, skipped };
  const seen = new Set<string>();
  for (const r of readJson(f)) {
    const shortcode = str(r.shortCode);
    const handle = (/instagram\.com\/([^/?#]+)/.exec(str(r.inputUrl))?.[1] ?? "").toLowerCase();
    const brand_id = brandByHandle.get(handle);
    if (!shortcode || !/^[\w-]+$/.test(shortcode) || seen.has(shortcode) || !brand_id) {
      skipped.push(shortcode || "(no shortcode)");
      continue;
    }
    seen.add(shortcode);
    const owner = str(r.ownerUsername).toLowerCase();
    const type = str(r.type);
    const format: IgWeekFormat = type === "Video" ? "reel" : type === "Sidecar" ? "carousel" : "image";
    const likes = numOrNull(r.likesCount);
    const image_path = copyThumb(path.join(bundle, "thumbs", `p_${shortcode}.jpg`), outDir, `p_${shortcode}.jpg`, slug);
    if (image_path) images++;
    rows.push({
      shortcode,
      brand_id,
      owner_username: owner,
      is_collab: owner !== handle,
      format,
      posted_at: new Date(str(r.timestamp)).toISOString(),
      likes: likes === null || likes < 0 ? null : likes,
      comments: Math.max(0, num(r.commentsCount)),
      plays: format === "reel" ? numOrNull(r.videoPlayCount) : null,
      caption: str(r.caption).slice(0, CAPTION_MAX),
      hashtags: (Array.isArray(r.hashtags) ? r.hashtags : []).filter((h): h is string => typeof h === "string"),
      url: str(r.url),
      image_path,
      child_count: format === "carousel" ? arr(r.childPosts).length : 0,
      paid_partnership: r.paidPartnership === true,
      coauthors: arr(r.coauthorProducers)
        .map((c) => str(c.username).toLowerCase())
        .filter((u) => u && u !== owner),
      captured_at: CAPTURED_AT,
    });
  }
  rows.sort((a, b) => a.posted_at.localeCompare(b.posted_at) || a.shortcode.localeCompare(b.shortcode));
  return { rows, images, skipped };
}

// ---------------------------------------------------------------------------
// Instagram: stories live at capture
// ---------------------------------------------------------------------------

/** Raw sticker fields -> sticker kind (a field counts when it is a non-empty array). */
const STICKER_FIELDS: [string, IgStorySticker][] = [
  ["story_music_stickers", "music"],
  ["story_feed_media", "feed_post"],
  ["reel_mentions", "mention"],
  ["story_bloks_stickers", "mention"],
  ["story_hashtags", "hashtag"],
  ["story_locations", "location"],
  ["story_polls", "poll"],
  ["story_questions", "question"],
  ["story_quizs", "quiz"],
  ["story_countdowns", "countdown"],
  ["story_product_items", "product"],
  ["story_link_stickers", "link"],
];

function buildStories(bundle: string, slug: string, outDir: string, brandByHandle: Map<string, string>) {
  const f = path.join(bundle, "ig_stories_active.json");
  const rows: IgStoryRow[] = [];
  let images = 0;
  if (!existsSync(f)) return { rows, images };
  for (const r of readJson(f)) {
    const id = str(r.id) || String(numOrNull(r.id) ?? "");
    const brand_id = brandByHandle.get(str(r.creator_username).toLowerCase());
    if (!/^\d+$/.test(id) || !brand_id || rows.some((x) => x.id === id)) continue;
    const kinds = new Set<IgStorySticker>();
    for (const [field, kind] of STICKER_FIELDS) if (Array.isArray(r[field]) && (r[field] as unknown[]).length) kinds.add(kind);
    const has_link = r.has_link === true || Boolean(strOrNull(r.story_link_url));
    if (has_link) kinds.add("link");
    const music = kinds.has("music") || Boolean(r.music_metadata);
    if (music) kinds.add("music");
    const takenTs = numOrNull(r.taken_at);
    const image_path = copyThumb(path.join(bundle, "thumbs", `s_${id}.jpg`), outDir, `s_${id}.jpg`, slug);
    if (image_path) images++;
    rows.push({
      id,
      brand_id,
      taken_at: takenTs ? new Date(takenTs * 1000).toISOString() : new Date(str(r.taken_at_date)).toISOString(),
      media: num(r.media_type) === 2 || r.is_video === true ? "video" : "image",
      duration_s: numOrNull(r.video_duration),
      has_link,
      link_url: strOrNull(r.story_link_url),
      stickers: [...kinds].sort(),
      music,
      paid_partnership: r.is_paid_partnership === true,
      caption: (strOrNull(r.caption_text) ?? "").slice(0, CAPTION_MAX),
      image_path,
      captured_at: CAPTURED_AT,
    });
  }
  rows.sort((a, b) => a.taken_at.localeCompare(b.taken_at) || a.id.localeCompare(b.id));
  return { rows, images };
}

// ---------------------------------------------------------------------------

function main() {
  const [bundle, slug = "yogabar"] = process.argv.slice(2);
  if (!bundle) throw new Error("usage: tsx scripts/build-demo-week.ts <bundle-dir> [slug]");
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset;

  const brandByHandle = new Map<string, string>();
  for (const b of ds.brands) if (b.ig_handle) brandByHandle.set(b.ig_handle.toLowerCase(), b.id);
  const outDir = path.join(root, "public", "demo", slug, "week");
  mkdirSync(outDir, { recursive: true });

  const keywords = buildKeywords(bundle, ds);
  const posts = buildPosts(bundle, slug, outDir, brandByHandle);
  const stories = buildStories(bundle, slug, outDir, brandByHandle);

  // Splice into the file text so the existing rows keep their exact formatting
  // (indent=1). The blocks go right after "web" (before "googleAdCreatives",
  // else before "serpQueries" / "runs"), outside the ranges that
  // build-demo-web-ads.ts and build-demo-seo.ts rewrite.
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown, pad: string) => JSON.stringify(v, null, 1).replace(/\n/g, "\n" + pad);
  text = text.replace(/\n "keywordVolumes": [\s\S]*?\n "igStories": [\s\S]*?,(?=\n "(?:googleAdCreatives|serpQueries|runs)": )/, "");
  const blocks: [string, unknown][] = [
    ["keywordVolumes", keywords],
    ["igWeekPosts", posts.rows],
    ["igStories", stories.rows],
  ];
  let at = -1;
  for (const k of ["googleAdCreatives", "serpQueries", "runs"]) {
    at = text.indexOf(`\n "${k}": `);
    if (at >= 0) break;
  }
  if (at < 0) throw new Error("googleAdCreatives / serpQueries / runs not found");
  text = text.slice(0, at) + "\n" + blocks.map(([k, v]) => ` "${k}": ${ind(v, " ")}`).join(",\n") + "," + text.slice(at);
  JSON.parse(text); // still valid
  writeFileSync(file, text);

  const by = (rows: { brand_id: string }[]) => ds.brands.map((b) => `${b.short} ${rows.filter((r) => r.brand_id === b.id).length}`).join(", ");
  const groups = ["seed", "brand", "category", "trend"].map((g) => `${g} ${keywords.filter((k) => k.group === g).length}`).join(", ");
  console.log(`${slug}: keywordVolumes ${keywords.length} (${groups}; ${keywords.filter((k) => k.volume === null).length} without data)`);
  console.log(`  brand terms: ${keywords.filter((k) => k.brand_id).map((k) => `${k.keyword} -> ${k.brand_id}`).join("; ")}`);
  console.log(`  igWeekPosts ${posts.rows.length} (${by(posts.rows)}; ${posts.rows.filter((r) => r.is_collab).length} collabs), ${posts.images} thumbnails`);
  if (posts.skipped.length) console.log(`  skipped posts: ${posts.skipped.join(", ")}`);
  console.log(`  igStories ${stories.rows.length} (${by(stories.rows)}), ${stories.images} thumbnails`);
}

main();
