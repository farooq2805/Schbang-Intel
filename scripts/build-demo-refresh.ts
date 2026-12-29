/**
 * Refreshes the demo dataset (data/demo/<slug>/dataset.json) from one recorded
 * Apify bundle, using the live normalisers in lib/ingest/actors, so the demo
 * rows are what ingestion would store. Offline: reads the bundle, never calls
 * Apify or the network. Re-runnable: refreshed tables are rebuilt from the
 * bundle every time; every other table is left byte for byte as it is.
 *
 *   npx tsx scripts/build-demo-refresh.ts <bundle-dir> [slug] [--dry-run] [--prospects]
 *
 * <bundle-dir> holds one JSON array per run plus runs.json (one entry per run:
 * name, actor, runId, status, items, chargedUsd, startedAt, finishedAt):
 *   01_ig_profiles.json         apify~instagram-profile-scraper (tracked brands)  -> igProfiles
 *   02_ig_posts.json            apify~instagram-scraper (posts since a date)       -> igPosts, igWeekPosts
 *   03_ig_tagged.json           apify~instagram-tagged-scraper                     -> taggedPosts
 *   04_meta_ads.json            curious_coder~facebook-ads-library-scraper         -> metaAds
 *   06_google_search.json       apify~google-search-scraper                        -> serpQueries, serpResults
 *   07_ai_answers.json          hyperbach~ai-search-answers                        -> aiAnswers
 *   08_google_trends.json       apify~google-trends-scraper                        -> trendSeries, trendRegions, trendQueries
 *   09_creators_prospects.json  apify~instagram-profile-scraper (creators + prospects) -> creators, prospects
 *   10_creators.json            optional follow-up profiles of tagged-post owners 09 did not cover -> creators
 *   11_google_ads_<P>.json      silva95gustavo~google-ads-scraper, one pull per platform filter
 *                               (P = SEARCH, YOUTUBE, SHOPPING)                   -> googleAdCreatives, googleAds
 *   12_google_ads_all.json      optional all-format pull by domain (no platform filter) -> googleAds
 *   media/<key>.jpg             optional downloaded images, key as in media_manifest*.json
 *                               (ig_p_<shortcode>, meta_<ad_archive_id>, prospect_<username>_pic, gads_<creativeId>)
 *
 * Rules:
 * - A run whose status is not SUCCEEDED (or whose file is missing) leaves its
 *   tables as they were, with their old captured_at, so the UI's dates stay honest.
 * - Each refreshed row's captured_at / fetched_at / updated_at is its run's finishedAt
 *   (a creator profiled by 10_creators gets 10's, a Google creative the newest pull it appeared in).
 * - Google Ads are rebuilt only from the by-platform pulls 11_google_ads_<P>, all three present and
 *   each as deep as the screens label ("latest up to 30 per platform", GOOGLE_MIN_PER_URL):
 *   googleAdCreatives = the three pulls merged by creative (see gad-creatives.ts); googleAds =
 *   12_google_ads_all when present, else the same three pulls, through the googleAds normaliser.
 *   A creative this pull read no copy for keeps the copy an earlier capture read for the same
 *   creative id (copy belongs to the creative; served dates and captured_at stay this pull's).
 *   A pull's brand is the brand whose domain or website host (brands, pageSpeed, siteShots,
 *   siteAudits) matches its searched domain; per domain only the majority advertiser is kept.
 *   The older single pull 05_google_ads.json is never applied: capped lower and de-duplicated
 *   across platforms, it would read as fewer ads and a wrong platform split.
 * - Stories are not in the bundle: igStories stay as they were.
 * - New tagged posts replace the old ones only when the profile runs (09_creators_prospects, plus an
 *   optional follow-up 10_creators.json) cover MIN_CREATOR_COVERAGE of their owners: the influencer
 *   screen would otherwise show unprofiled creators as 0-follower accounts. creators are the profiled
 *   owners of the tagged posts in use. prospects stay as they were unless --prospects (see below).
 * - Images: never a CDN URL. A row gets a local /demo/<slug>/... image when the
 *   bundle's media/ dir has it (copied as JPEG), or when the same post / ad /
 *   prospect post already has a local file from an earlier capture; else it stays
 *   empty (igPosts: "", others: null). Google text ads get no image. Every path
 *   written is checked to exist. Tagged posts get /demo/<slug>/tagged/<shortCode>.jpg
 *   (media key tag_<shortCode>) and creators /demo/<slug>/creators/<username>.jpg
 *   (media key creator_<username>_pic), else null.
 * - asOf = the date of the newest refreshed run.
 *
 * Bundle files are untrusted third-party content: parsed as data (JSON.parse),
 * never executed; nothing they say is acted on.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type {
  BrandRow,
  CreatorRow,
  Dataset,
  GoogleAdCreativeRow,
  GoogleAdRow,
  IgPostRow,
  IgWeekFormat,
  IgWeekPostRow,
  ProspectRow,
  RunRow,
  SourceKey,
} from "@/lib/model/rows";
import { aiAnswers } from "@/lib/ingest/actors/ai-answers";
import { creators } from "@/lib/ingest/actors/creators";
import { googleAds } from "@/lib/ingest/actors/google-ads";
import { googleSearch } from "@/lib/ingest/actors/google-search";
import { googleTrends } from "@/lib/ingest/actors/google-trends";
import { igPosts } from "@/lib/ingest/actors/ig-posts";
import { igProfiles } from "@/lib/ingest/actors/ig-profiles";
import { igTagged } from "@/lib/ingest/actors/ig-tagged";
import type { HashtagHit } from "@/lib/ingest/actors/instagram-hashtag";
import { metaAds } from "@/lib/ingest/actors/meta-ads";
import { prospects } from "@/lib/ingest/actors/prospects";
import type { IngestContext, MediaRef } from "@/lib/ingest/types";
import { normHandle } from "@/lib/ingest/util";
import { GAD_CAP } from "@/lib/insights/gads";
import { spliceKey } from "./dataset-file";
import { HASHED_KEYS, withImageHashes } from "./image-hash";
import { buildGadCreatives, ERROR_PREVIEW_SHA256, GAD_PLATFORMS, majorityAdvertiser, searchedHost, type GadPull } from "./gad-creatives";

const CAPTION_MAX = 500;
/** The Google screens label counts as "latest up to GAD_CAP per platform"; a pull capped lower is not applied. */
const GOOGLE_MIN_PER_URL = GAD_CAP;
/** Share of tagged-post owners that must have a fresh profile before new tagged posts replace the old ones. */
const MIN_CREATOR_COVERAGE = 0.9;

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const num = (v: unknown): number => numOrNull(v) ?? 0;
const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Raw[]) : []);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

interface RunInfo {
  name: string;
  actor: string;
  runId: string | null;
  status: string;
  items: number;
  chargedUsd: number | null;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  input?: Raw;
}

/** Bundle file stem -> run-log source. */
const RUN_SOURCE: Record<string, SourceKey> = {
  "01_ig_profiles": "ig_profiles",
  "02_ig_posts": "ig_posts",
  "03_ig_tagged": "ig_tagged",
  "04_meta_ads": "meta_ads",
  "05_google_ads": "google_ads",
  "06_google_search": "serp",
  "07_ai_answers": "ai_answers",
  "08_google_trends": "trends",
  "09_creators_prospects": "creators",
  "10_creators": "creators",
  "11_google_ads_SEARCH": "google_ads",
  "11_google_ads_YOUTUBE": "google_ads",
  "11_google_ads_SHOPPING": "google_ads",
  "12_google_ads_all": "google_ads",
};

const isJpeg = (file: string) => {
  const h = readFileSync(file).subarray(0, 3);
  return h[0] === 0xff && h[1] === 0xd8 && h[2] === 0xff;
};

function main() {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const [bundle, slug = "yogabar"] = args.filter((a) => !a.startsWith("--"));
  if (!bundle) throw new Error("usage: tsx scripts/build-demo-refresh.ts <bundle-dir> [slug] [--dry-run] [--prospects]");
  const root = process.cwd();
  const file = path.join(root, "data", "demo", slug, "dataset.json");
  const raw0 = readFileSync(file, "utf8");
  const ds = JSON.parse(raw0) as Dataset;
  const pub = path.join(root, "public");
  const served = (p: string) => existsSync(path.join(pub, p));

  const runs = JSON.parse(readFileSync(path.join(bundle, "runs.json"), "utf8")) as RunInfo[];
  const runOf = (name: string) => runs.find((r) => r.name === name);
  /** Items of a successful run, or null (table kept). */
  const itemsOf = (name: string): unknown[] | null => {
    const r = runOf(name);
    const f = path.join(bundle, `${name}.json`);
    if (!r || r.status !== "SUCCEEDED" || !r.finishedAt || !existsSync(f)) return null;
    const v: unknown = JSON.parse(readFileSync(f, "utf8"));
    return Array.isArray(v) ? v : null;
  };
  const ctxOf = (name: string, extra: Partial<IngestContext> = {}): IngestContext => ({
    client: ds.client,
    brands: ds.brands,
    capturedAt: new Date(runOf(name)!.finishedAt!).toISOString(),
    ...extra,
  });

  // ---- images: bundle media first, then a local file from an earlier capture
  const mediaDir = path.join(bundle, "media");
  const fromBundle = (key: string, rel: string): string | null => {
    const src = path.join(mediaDir, `${key}.jpg`);
    if (!existsSync(src) || !isJpeg(src)) return null;
    if (!dry) {
      mkdirSync(path.dirname(path.join(pub, rel)), { recursive: true });
      copyFileSync(src, path.join(pub, rel));
    }
    return `/${rel}`;
  };
  const known = (p: string | null | undefined) => (p && p.startsWith(`/demo/${slug}/`) && served(p) ? p : null);
  // Earlier local images by post shortcode / ad id (the current dataset and the frozen fixture).
  const fixtureFile = path.join(root, "data", "demo", slug, "fixture-2026-12-21", "dataset.json");
  const older: Dataset[] = [ds, ...(existsSync(fixtureFile) ? [JSON.parse(readFileSync(fixtureFile, "utf8")) as Dataset] : [])];
  const postImg = new Map<string, string>();
  const adImg = new Map<string, string>();
  const prospectThumb = new Map<string, string>(); // shortcode -> thumb
  const prospectPic = new Map<string, string>(); // username -> pic
  for (const o of older) {
    for (const p of o.igPosts ?? []) if (known(p.image_path) && !postImg.has(p.shortcode)) postImg.set(p.shortcode, p.image_path);
    for (const p of o.igWeekPosts ?? []) if (known(p.image_path) && !postImg.has(p.shortcode)) postImg.set(p.shortcode, p.image_path!);
    for (const a of o.metaAds ?? []) if (known(a.image_path) && !adImg.has(a.ad_archive_id)) adImg.set(a.ad_archive_id, a.image_path!);
    for (const p of o.prospects ?? []) {
      if (known(p.pic_path) && !prospectPic.has(p.username)) prospectPic.set(p.username, p.pic_path!);
      for (const x of [p.surfaced_post, ...p.recent_posts]) if (x && known(x.thumb_path) && !prospectThumb.has(x.shortcode)) prospectThumb.set(x.shortcode, x.thumb_path!);
    }
  }
  const postImage = (shortcode: string): string | null =>
    fromBundle(`ig_p_${shortcode}`, `demo/${slug}/week/p_${shortcode}.jpg`) ?? postImg.get(shortcode) ?? known(`/demo/${slug}/week/p_${shortcode}.jpg`);

  const out: Partial<Dataset> = {};
  const report: string[] = [];
  const kept: string[] = [];
  const by = (rows: { brand_id: string }[]) => ds.brands.map((b) => `${b.short} ${rows.filter((r) => r.brand_id === b.id).length}`).join(", ");
  const imgCount = (xs: (string | null | undefined)[]) => `${xs.filter(Boolean).length}/${xs.length} images`;

  // ---- Instagram profiles
  let followersByBrand: Record<string, number> = Object.fromEntries(ds.igProfiles.map((p) => [p.brand_id, p.followers]));
  const prof = itemsOf("01_ig_profiles");
  if (prof) {
    const n = igProfiles.normalise(prof, ctxOf("01_ig_profiles"));
    out.igProfiles = n.rows;
    followersByBrand = Object.fromEntries(n.rows.map((p) => [p.brand_id, p.followers]));
    report.push(`igProfiles ${ds.igProfiles.length} -> ${n.rows.length}`);
  } else kept.push("igProfiles");

  // ---- Instagram posts (detail) and this week / last week
  const posts = itemsOf("02_ig_posts");
  if (posts) {
    const ctx = ctxOf("02_ig_posts", { followersByBrand });
    const n = igPosts.normalise(posts, ctx);
    const rows: IgPostRow[] = n.rows.map((r) => ({ ...r, image_path: postImage(r.shortcode) ?? "" }));
    rows.sort((a, b) => sortOf(a.brand_id) - sortOf(b.brand_id) || b.posted_at.localeCompare(a.posted_at));
    out.igPosts = rows;
    report.push(`igPosts ${ds.igPosts.length} -> ${rows.length} (${by(rows)}; ${imgCount(rows.map((r) => r.image_path))})`);

    // Week windows as lib/insights/week.ts computes them: 7 days ending on the capture date, and the 7 before.
    const end = ctx.capturedAt.slice(0, 10);
    const from = addDays(end, -13);
    const week = weekPosts(arr(posts), ctx.capturedAt, from, postImage);
    out.igWeekPosts = week.rows;
    report.push(
      `igWeekPosts ${(ds.igWeekPosts ?? []).length} -> ${week.rows.length} (${from} to ${end}; ${by(week.rows)}; ${week.rows.filter((r) => r.is_collab).length} collabs; ` +
        `${imgCount(week.rows.map((r) => r.image_path))}; ${week.before} older posts left out)`,
    );
  } else kept.push("igPosts", "igWeekPosts");

  // ---- tagged posts and the creators who posted them
  // The influencer screen needs each owner's profile (followers, bio): an owner without one would
  // read as a 0-follower creator. So new tagged posts are applied only when the profile runs
  // (09_creators_prospects, plus an optional follow-up 10_creators.json) cover their owners.
  const tagged = itemsOf("03_ig_tagged");
  const profiles = itemsOf("09_creators_prospects");
  const followUp = itemsOf("10_creators");
  const allProfiles = [...(profiles ?? []), ...(followUp ?? [])];
  if (tagged) {
    const n = igTagged.normalise(tagged, ctxOf("03_ig_tagged"));
    const owners = [...new Set(n.rows.map((r) => normHandle(r.owner_username)).filter(Boolean))];
    const profiled = new Set(allProfiles.map((p) => normHandle((p as Raw).username)));
    const covered = owners.filter((o) => profiled.has(o)).length;
    if (owners.length && covered / owners.length >= MIN_CREATOR_COVERAGE) {
      out.taggedPosts = n.rows;
      report.push(`taggedPosts ${ds.taggedPosts.length} -> ${n.rows.length} (${by(n.rows)}; ${owners.length} owners)`);
    } else {
      kept.push(
        `taggedPosts (03_ig_tagged: ${n.rows.length} posts by ${owners.length} owners, only ${covered} of them profiled; ` +
          `applying needs profiles for ${Math.round(MIN_CREATOR_COVERAGE * 100)}%: add them as 10_creators.json and re-run)`,
      );
    }
  } else kept.push("taggedPosts");

  if (profiles) {
    const ctx = ctxOf("09_creators_prospects");
    const owners = new Set((out.taggedPosts ?? ds.taggedPosts).map((t) => normHandle(t.owner_username)).filter(Boolean));
    const ownersOf = (xs: unknown[]) => xs.filter((p) => owners.has(normHandle((p as Raw).username)));
    // Each profile carries its own run's time; a creator in both runs keeps the later (10_creators) profile.
    const later = followUp ? creators.normalise(ownersOf(followUp), ctxOf("10_creators")).rows : [];
    const laterNames = new Set(later.map((c) => normHandle(c.username)));
    const fresh = [...creators.normalise(ownersOf(profiles), ctx).rows.filter((c) => !laterNames.has(normHandle(c.username))), ...later];
    const have = new Set(fresh.map((c) => normHandle(c.username)));
    // Owners this run did not profile keep their earlier row (and its updated_at).
    const carried: CreatorRow[] = ds.creators.filter((c) => owners.has(normHandle(c.username)) && !have.has(normHandle(c.username)));
    out.creators = [...fresh, ...carried];
    report.push(`creators ${ds.creators.length} -> ${out.creators.length} (${fresh.length} profiled ${ctx.capturedAt.slice(0, 10)}${later.length ? ` (${later.length} of them by 10_creators)` : ""}, ${carried.length} carried from earlier; ${[...owners].filter((o) => !have.has(o) && !carried.some((c) => normHandle(c.username) === o)).length} owners without a profile)`);

    // Prospects: only with --prospects. The good-fit screen labels the hashtag reels and the
    // owners' profiles with one date, and the bundle has no new hashtag scan, so by default the
    // earlier rows stay. With --prospects: the earlier list, re-profiled; hashtag hits (surfaced
    // reel, discovered_via) rebuilt from the stored rows.
    if (!args.includes("--prospects")) kept.push("prospects (no new hashtag scan in the bundle; pass --prospects to re-profile the earlier list)");
    else {
      const prev = new Map((ds.prospects ?? []).map((p) => [p.username, p]));
      const creatorNames = new Set(out.creators.map((c) => normHandle(c.username)));
      const hits: HashtagHit[] = [...prev.values()].flatMap((p) =>
        p.discovered_via.map((tag) => ({
          hashtag: tag,
          owner: p.username,
          owner_full_name: p.full_name,
          shortcode: p.surfaced_post?.shortcode ?? "",
          url: p.surfaced_post?.url ?? "",
          type: "Video" as const,
          plays: p.surfaced_post?.plays ?? null,
          likes: p.surfaced_post?.likes ?? -1,
          comments: p.surfaced_post?.comments ?? 0,
          caption: p.surfaced_post?.caption ?? "",
          timestamp: p.surfaced_post?.timestamp ?? "",
          image_url: null,
          paid_partnership: false,
        })),
      ).filter((h) => h.shortcode);
      const pro = prospects.normalise(
        profiles.filter((p) => prev.has(normHandle((p as Raw).username)) && !creatorNames.has(normHandle((p as Raw).username))),
        { ...ctx, hashtagHits: hits },
      );
      applyProspectImages(pro.rows, pro.media, slug, fromBundle, prospectPic, prospectThumb);
      for (const r of pro.rows) {
        const old = prev.get(r.username)!;
        if (!r.surfaced_post && old.surfaced_post) r.surfaced_post = old.surfaced_post;
        if (r.surfaced_post && !r.surfaced_post.thumb_path) r.surfaced_post.thumb_path = known(old.surfaced_post?.thumb_path);
      }
      const rows = pro.rows.sort((a, b) => b.followers - a.followers || a.username.localeCompare(b.username));
      const dropped = [...prev.keys()].filter((u) => !rows.some((r) => r.username === u));
      out.prospects = rows;
      const pimgs = rows.flatMap((p) => [p.pic_path, p.surfaced_post?.thumb_path ?? null, ...p.recent_posts.slice(0, 3).map((x) => x.thumb_path)]);
      report.push(`prospects ${(ds.prospects ?? []).length} -> ${rows.length} (${dropped.length ? `dropped: ${dropped.length} no longer pass the prospect rules or now tagged a brand` : "none dropped"}; ${pimgs.filter(Boolean).length} images)`);
    }
  } else kept.push("creators", "prospects");

  // ---- tagged-post thumbnails and creator profile pictures: bundle media (tag_<shortCode>,
  // creator_<username>_pic), else the earlier local file. Applied to the rows in use; a kept table
  // is rewritten only when an image is new.
  {
    const tagImg = new Map<string, string>();
    const creatorPic = new Map<string, string>();
    for (const o of older) {
      for (const t of o.taggedPosts ?? []) if (t.short_code && known(t.image_path) && !tagImg.has(t.short_code)) tagImg.set(t.short_code, t.image_path!);
      for (const c of o.creators ?? []) if (known(c.pic_path) && !creatorPic.has(normHandle(c.username))) creatorPic.set(normHandle(c.username), c.pic_path!);
    }
    const safe = (s: string) => /^[A-Za-z0-9._-]+$/.test(s) && !s.startsWith(".");
    const tagRows = (out.taggedPosts ?? ds.taggedPosts).map((t) => {
      const sc = t.short_code;
      const img = sc && safe(sc) ? (fromBundle(`tag_${sc}`, `demo/${slug}/tagged/${sc}.jpg`) ?? tagImg.get(sc) ?? known(`/demo/${slug}/tagged/${sc}.jpg`)) : null;
      return { ...t, image_path: img };
    });
    const creatorRows = (out.creators ?? ds.creators).map((c) => {
      const u = normHandle(c.username);
      const pic = u && safe(u) ? (fromBundle(`creator_${c.username}_pic`, `demo/${slug}/creators/${u}.jpg`) ?? fromBundle(`creator_${u}_pic`, `demo/${slug}/creators/${u}.jpg`) ?? creatorPic.get(u) ?? known(`/demo/${slug}/creators/${u}.jpg`)) : null;
      return { ...c, pic_path: pic };
    });
    const changed = <T,>(a: T[], b: T[], k: keyof T) => a.some((x, i) => (x[k] ?? null) !== (b[i]?.[k] ?? null));
    if (out.taggedPosts || changed(tagRows, ds.taggedPosts, "image_path")) out.taggedPosts = tagRows;
    if (out.creators || changed(creatorRows, ds.creators, "pic_path")) out.creators = creatorRows;
    report.push(`tagged-post images ${imgCount(tagRows.map((t) => t.image_path))}; creator pictures ${imgCount(creatorRows.map((c) => c.pic_path))}`);
  }

  // ---- Meta ads
  const meta = itemsOf("04_meta_ads");
  if (meta) {
    const n = metaAds.normalise(meta, ctxOf("04_meta_ads"));
    for (const r of n.rows) r.image_path = fromBundle(`meta_${r.ad_archive_id}`, `demo/${slug}/meta/${r.ad_archive_id}.jpg`) ?? adImg.get(r.ad_archive_id) ?? null;
    out.metaAds = n.rows;
    const own = n.rows.filter((a) => ds.brands.some((b) => b.id === a.brand_id && b.meta_page_name && b.meta_page_name.toLowerCase() === a.page_name.toLowerCase()));
    report.push(`metaAds ${ds.metaAds.length} -> ${n.rows.length} (${by(n.rows)}; ${own.length} on a tracked brand's own page; ${imgCount(n.rows.map((r) => r.image_path))})`);
  } else kept.push("metaAds");

  // ---- Google Ads: by-platform pulls, applied only when all three are there and as deep as the screens' labels say
  const gNames = GAD_PLATFORMS.map((p) => `11_google_ads_${p}`);
  const shallow = gNames.filter((n) => (numOrNull(runOf(n)?.input?.resultsLimit) ?? GOOGLE_MIN_PER_URL) < GOOGLE_MIN_PER_URL);
  const gItems = gNames.map((n) => itemsOf(n));
  if (gItems.every(Boolean) && !shallow.length) {
    const brandByHost = brandHosts(ds);
    const isErrorPreview = (f: string) => ERROR_PREVIEW_SHA256.has(createHash("sha256").update(readFileSync(f)).digest("hex"));
    const earlierGad = new Map<string, string>();
    for (const o of older) for (const a of [...(o.googleAdCreatives ?? []), ...o.googleAds]) if (known(a.image_path) && !earlierGad.has(a.creative_id)) earlierGad.set(a.creative_id, a.image_path!);
    /**
     * Image or video creative: an earlier local file of the same creative (kept as is: the frozen
     * fixture may show it), else this bundle's download. Text ads: none.
     */
    const gadImage = (id: string, format: string): string | null => {
      if (format.toUpperCase() === "TEXT") return null;
      const earlier = earlierGad.get(id) ?? known(`/demo/${slug}/gads/${id}.jpg`);
      if (earlier) return earlier;
      const src = path.join(mediaDir, `gads_${id}.jpg`);
      return existsSync(src) && !isErrorPreview(src) ? fromBundle(`gads_${id}`, `demo/${slug}/gads/${id}.jpg`) : null;
    };
    const pulls: GadPull[] = GAD_PLATFORMS.map((p, i) => ({ platform: p, items: gItems[i]!, capturedAt: ctxOf(gNames[i]).capturedAt }));
    const cr = buildGadCreatives(pulls, brandByHost, (id, raw) => gadImage(id, str(raw.format)));
    // Copy is a property of the creative: when this pull carries none for a creative (no OCR), the
    // copy an earlier capture read for the same creative id is kept. Served dates stay this pull's.
    const earlierCopy = new Map<string, GoogleAdCreativeRow>();
    // The earliest read wins, so a re-run over a dataset that already carries copy keeps the true read date.
    const readAt = (r: GoogleAdCreativeRow) => r.copy_captured_at ?? r.captured_at;
    for (const o of older)
      for (const r of o.googleAdCreatives ?? []) {
        if (!(r.headlines.length || r.descriptions.length)) continue;
        const had = earlierCopy.get(r.creative_id);
        if (!had || readAt(r) < readAt(had)) earlierCopy.set(r.creative_id, r);
      }
    let carriedCopy = 0;
    for (const r of cr.rows) {
      const e = earlierCopy.get(r.creative_id);
      if (r.headlines.length || r.descriptions.length || !e) continue;
      Object.assign(r, { headline: e.headline, description: e.description, headlines: [...e.headlines], descriptions: [...e.descriptions] });
      r.click_url ??= e.click_url;
      r.cta ??= e.cta;
      r.copy_captured_at = e.copy_captured_at ?? e.captured_at;
      carriedCopy++;
    }
    out.googleAdCreatives = cr.rows;
    const plat = GAD_PLATFORMS.map((p) => `${p} ${cr.rows.filter((r) => r.platforms.includes(p)).length}`).join(", ");
    const visual = cr.rows.filter((r) => r.format !== "TEXT");
    report.push(
      `googleAdCreatives ${(ds.googleAdCreatives ?? []).length} -> ${cr.rows.length} (${by(cr.rows)}; ${plat}; ` +
        `${imgCount(visual.map((r) => r.image_path))} for image / video creatives; copy on ${cr.rows.filter((r) => r.headlines.length || r.descriptions.length).length} (${carriedCopy} carried from an earlier capture of the same creative); dropped other advertisers: ${[...cr.dropped].map(([k, v]) => `${k || "?"} ${v}`).join(", ") || "none"})`,
    );

    // googleAds: the all-format pull when the bundle has one, else the three platform pulls.
    const all = itemsOf("12_google_ads_all");
    const sources = all ? [{ items: all, capturedAt: ctxOf("12_google_ads_all").capturedAt }] : pulls;
    const ga = googleAdsFrom(sources, brandByHost);
    const crById = new Map(cr.rows.map((r) => [r.creative_id, r]));
    for (const r of ga) {
      r.image_path = gadImage(r.creative_id, r.format);
      const c = crById.get(r.creative_id);
      if (!r.headlines.length && c) r.headlines = [...new Map([...c.headlines, ...c.descriptions].map((x) => [x.toLowerCase(), x])).values()];
    }
    out.googleAds = ga;
    report.push(
      `googleAds ${ds.googleAds.length} -> ${ga.length} (${all ? "12_google_ads_all" : "the three platform pulls merged"}; ${by(ga)}; ` +
        `${imgCount(ga.filter((r) => r.format === "IMAGE").map((r) => r.image_path))} for image ads)`,
    );
  } else if (shallow.length) {
    kept.push(`googleAds, googleAdCreatives (${shallow.join(", ")} capped below the ${GOOGLE_MIN_PER_URL} per platform the Google screens label; not applied)`);
  } else {
    kept.push(`googleAds, googleAdCreatives (needs all of ${gNames.join(", ")}; 05_google_ads is never applied, see the header)`);
  }

  // ---- SEO: Google page one and Google Trends
  const serp = itemsOf("06_google_search");
  if (serp) {
    const n = googleSearch.normalise(serp, ctxOf("06_google_search"));
    out.serpQueries = n.rows;
    out.serpResults = (n.extra?.find((x) => x.table === "serp_results")?.rows ?? []) as Dataset["serpResults"];
    report.push(`serpQueries ${ds.serpQueries.length} -> ${n.rows.length} (${n.rows.filter((q) => q.ai_overview).length} with an AI Overview), serpResults ${ds.serpResults.length} -> ${out.serpResults.length}`);
  } else kept.push("serpQueries", "serpResults");

  const trends = itemsOf("08_google_trends");
  if (trends) {
    const n = googleTrends.normalise(trends, ctxOf("08_google_trends"));
    const extra = (t: string) => n.extra?.find((x) => x.table === t)?.rows ?? [];
    out.trendSeries = n.rows;
    out.trendRegions = extra("trend_regions") as Dataset["trendRegions"];
    out.trendQueries = extra("trend_queries") as Dataset["trendQueries"];
    report.push(`trendSeries ${ds.trendSeries.length} -> ${n.rows.length}, trendRegions ${ds.trendRegions.length} -> ${out.trendRegions.length}, trendQueries ${ds.trendQueries.length} -> ${out.trendQueries.length}`);
  } else kept.push("trendSeries", "trendRegions", "trendQueries");

  // ---- AI answers
  const ai = itemsOf("07_ai_answers");
  if (ai) {
    const n = aiAnswers.normalise(ai, ctxOf("07_ai_answers"));
    const order = new Map(ds.client.ai_questions.map((q, i) => [q, i]));
    const eng = new Map(ds.client.ai_engines.map((e, i) => [e, i]));
    n.rows.sort((a, b) => (order.get(a.question) ?? 99) - (order.get(b.question) ?? 99) || (eng.get(a.engine) ?? 9) - (eng.get(b.engine) ?? 9));
    const missing = ds.client.ai_questions.filter((q) => !n.rows.some((r) => r.question === q));
    out.aiAnswers = n.rows;
    report.push(`aiAnswers ${ds.aiAnswers.length} -> ${n.rows.length} (client named in ${n.rows.filter((r) => r.client_mentioned).length}${missing.length ? `; questions without an answer: ${missing.length}` : ""})`);
  } else kept.push("aiAnswers");

  // ---- run log: this bundle's runs (incl. failed starts) are added to the earlier ones
  const newRuns: RunRow[] = [];
  for (const r of runs) {
    const source = RUN_SOURCE[r.name.replace(/_rejected$/, "")];
    if (!source) continue;
    const ok = r.status === "SUCCEEDED";
    newRuns.push({
      id: `run-${r.runId ?? r.name}`,
      client_id: ds.client.id,
      source,
      status: ok ? "succeeded" : "failed",
      apify_run_id: r.runId ?? null,
      items: r.items ?? 0,
      cost_usd: r.chargedUsd ?? (ok ? null : 0),
      error: ok ? null : (r.error ?? r.status).split("\n")[0].slice(0, 200),
      started_at: r.startedAt ?? r.finishedAt ?? "",
      finished_at: r.finishedAt ?? null,
    });
  }
  const ids = new Set(newRuns.map((r) => r.id));
  out.runs = [...ds.runs.filter((r) => !ids.has(r.id)), ...newRuns];

  // ---- asOf: date of the newest refreshed run
  const ends = runs.filter((r) => r.status === "SUCCEEDED" && r.finishedAt).map((r) => r.finishedAt!.slice(0, 10)).sort();
  const asOf = ends.at(-1) ?? ds.asOf;

  // ---- every image path written must exist
  const missingImg = imagePaths({ ...ds, ...out } as Dataset).filter((p) => !served(p));
  if (missingImg.length && !dry) throw new Error(`image paths missing under public/: ${missingImg.slice(0, 5).join(", ")}`);
  const cdn = JSON.stringify(out).match(/https?:\/\/[^"]*(cdninstagram|fbcdn|googlesyndication)[^"]*/);
  if (cdn) throw new Error(`CDN URL in refreshed rows: ${cdn[0].slice(0, 80)}`);

  // ---- image_hash on every refreshed creative row (the demo has no ingest to write it)
  for (const k of HASHED_KEYS) {
    const rows = (out as Record<string, unknown>)[k];
    if (Array.isArray(rows)) (out as Record<string, unknown>)[k] = withImageHashes(rows as { image_path?: string | null }[], pub);
  }

  let text = raw0;
  for (const [k, v] of Object.entries(out)) text = spliceKey(text, k, v);
  text = spliceKey(text, "asOf", asOf);
  JSON.parse(text);
  if (!dry) writeFileSync(file, text);

  console.log(`${slug}: asOf ${ds.asOf} -> ${asOf}${dry ? " (dry run: dataset not written)" : ""}`);
  for (const l of report) console.log(`  refreshed ${l}`);
  for (const k of kept) console.log(`  kept ${k}`);
  console.log(`  runs ${ds.runs.length} -> ${out.runs.length}`);

  function sortOf(brandId: string) {
    return ds.brands.find((b) => b.id === brandId)?.sort ?? 99;
  }

  function weekPosts(items: Raw[], capturedAt: string, from: string, image: (sc: string) => string | null) {
    const byHandle = new Map<string, string>();
    for (const b of ds.brands) if (b.ig_handle) byHandle.set(b.ig_handle.toLowerCase(), b.id);
    const rows: IgWeekPostRow[] = [];
    const seen = new Set<string>();
    let before = 0;
    for (const r of items) {
      const shortcode = str(r.shortCode);
      const handle = (/instagram\.com\/([^/?#]+)/.exec(str(r.inputUrl))?.[1] ?? "").toLowerCase();
      const brand_id = byHandle.get(handle);
      if (!shortcode || !/^[\w-]+$/.test(shortcode) || seen.has(shortcode) || !brand_id) continue;
      const posted = new Date(str(r.timestamp));
      if (Number.isNaN(posted.getTime())) continue;
      if (posted.toISOString().slice(0, 10) < from) {
        before++;
        continue;
      }
      seen.add(shortcode);
      const owner = str(r.ownerUsername).toLowerCase();
      const type = str(r.type);
      const format: IgWeekFormat = type === "Video" ? "reel" : type === "Sidecar" ? "carousel" : "image";
      const likes = numOrNull(r.likesCount);
      rows.push({
        shortcode,
        brand_id,
        owner_username: owner,
        is_collab: owner !== handle,
        format,
        posted_at: posted.toISOString(),
        likes: likes === null || likes < 0 ? null : likes,
        comments: Math.max(0, num(r.commentsCount)),
        plays: format === "reel" ? numOrNull(r.videoPlayCount) : null,
        caption: str(r.caption).slice(0, CAPTION_MAX),
        hashtags: (Array.isArray(r.hashtags) ? r.hashtags : []).filter((h): h is string => typeof h === "string"),
        url: str(r.url),
        image_path: image(shortcode),
        child_count: format === "carousel" ? arr(r.childPosts).length : 0,
        paid_partnership: r.paidPartnership === true,
        coauthors: arr(r.coauthorProducers)
          .map((c) => str(c.username).toLowerCase())
          .filter((u) => u && u !== owner),
        captured_at: capturedAt,
      });
    }
    rows.sort((a, b) => a.posted_at.localeCompare(b.posted_at) || a.shortcode.localeCompare(b.shortcode));
    return { rows, before };
  }
}

/** Fills prospect images: bundle media (profile pictures), else the earlier local file of the same post / person. */
function applyProspectImages(
  rows: ProspectRow[],
  media: MediaRef[],
  slug: string,
  fromBundle: (key: string, rel: string) => string | null,
  pics: Map<string, string>,
  thumbs: Map<string, string>,
) {
  for (const ref of media) {
    if (ref.field === "pic_path") {
      const r = ref.row as unknown as ProspectRow;
      r.pic_path = fromBundle(`prospect_${r.username}_pic`, `demo/${slug}/prospects/${ref.id}.jpg`) ?? pics.get(r.username) ?? null;
    } else if (ref.field === "thumb_path") {
      const p = ref.row as { shortcode?: string; thumb_path: string | null };
      p.thumb_path = (p.shortcode && thumbs.get(p.shortcode)) || null;
    }
  }
  for (const r of rows) r.pic_path ??= null;
}

/** Searched host -> brand: each brand's domain plus the hosts of its audited / captured website pages. */
function brandHosts(ds: Dataset): Map<string, BrandRow> {
  const host = (u: string) => {
    try {
      return new URL(u.includes("://") ? u : `https://${u}`).hostname.replace(/^www\./, "").toLowerCase();
    } catch {
      return "";
    }
  };
  const m = new Map<string, BrandRow>();
  for (const b of ds.brands) if (b.domain) m.set(host(b.domain), b);
  for (const r of [...(ds.pageSpeed ?? []), ...(ds.siteShots ?? []), ...(ds.siteAudits ?? [])]) {
    const b = ds.brands.find((x) => x.id === r.brand_id);
    const h = host(r.url);
    if (b && h && !m.has(h)) m.set(h, b);
  }
  m.delete("");
  return m;
}

/**
 * Transparency Center items -> GoogleAdRow through the live googleAds normaliser, one call per
 * searched domain with that domain as the brand's (so a brand's second shop domain maps to it).
 * Only each domain's majority advertiser is kept; a creative in several pulls is one row with
 * the widest served window and the newest capture time.
 */
function googleAdsFrom(sources: { items: unknown[]; capturedAt: string }[], brandByHost: Map<string, BrandRow>): GoogleAdRow[] {
  const raws = sources.flatMap((s) => s.items.filter((x): x is Raw => Boolean(x) && typeof x === "object" && !(x as Raw).error));
  const uniq = new Map<string, Raw>();
  for (const r of raws) if (str(r.creativeId) && !uniq.has(str(r.creativeId))) uniq.set(str(r.creativeId), r);
  const owner = majorityAdvertiser([...uniq.values()].map((r) => ({ domain: searchedHost(r.startUrl), advertiser: str(r.advertiserName) })));
  const rows = new Map<string, GoogleAdRow>();
  for (const s of sources) {
    const byHost = new Map<string, Raw[]>();
    for (const r of s.items as Raw[]) {
      if (!r || typeof r !== "object") continue;
      const h = searchedHost(r.startUrl);
      if (!brandByHost.has(h) || str(r.advertiserName) !== owner.get(h)) continue;
      byHost.set(h, [...(byHost.get(h) ?? []), r]);
    }
    for (const [h, items] of byHost) {
      const brand = brandByHost.get(h)!;
      const n = googleAds.normalise(items, { client: { country: "" } as Dataset["client"], brands: [{ ...brand, domain: h }], capturedAt: s.capturedAt });
      for (const r of n.rows) {
        const cur = rows.get(r.creative_id);
        if (!cur) {
          rows.set(r.creative_id, r);
          continue;
        }
        if (r.first_shown < cur.first_shown) cur.first_shown = r.first_shown;
        if (r.last_shown > cur.last_shown) cur.last_shown = r.last_shown;
        cur.served_days = Math.max(cur.served_days, r.served_days);
        if (r.captured_at > cur.captured_at) cur.captured_at = r.captured_at;
        for (const x of r.headlines) if (!cur.headlines.some((y) => y.toLowerCase() === x.toLowerCase())) cur.headlines.push(x);
      }
    }
  }
  const sort = new Map([...brandByHost.values()].map((b) => [b.id, b.sort]));
  return [...rows.values()].sort(
    (a, b) => (sort.get(a.brand_id) ?? 0) - (sort.get(b.brand_id) ?? 0) || b.last_shown.localeCompare(a.last_shown) || a.creative_id.localeCompare(b.creative_id),
  );
}

/** Every local image path a dataset references. */
function imagePaths(d: Dataset): string[] {
  return [
    ...d.brands.map((b) => b.logo_path),
    ...d.igPosts.map((p) => p.image_path),
    ...(d.igWeekPosts ?? []).map((p) => p.image_path),
    ...(d.igStories ?? []).map((s) => s.image_path),
    ...d.metaAds.map((a) => a.image_path),
    ...d.googleAds.map((a) => a.image_path),
    ...(d.googleAdCreatives ?? []).map((a) => a.image_path),
    ...(d.siteShots ?? []).flatMap((s) => [s.fold_path, s.full_path]),
    ...(d.shelf ?? []).map((s) => s.image_path),
    ...(d.prospects ?? []).flatMap((p) => [p.pic_path, p.surfaced_post?.thumb_path, ...p.recent_posts.map((x) => x.thumb_path)]),
    ...(d.taggedPosts ?? []).map((t) => t.image_path),
    ...(d.creators ?? []).map((c) => c.pic_path),
  ].filter((p): p is string => Boolean(p));
}

main();
