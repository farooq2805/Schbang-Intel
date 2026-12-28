import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import type { IngestContext } from "../types";
import { aiAnswers, engineLabel, trackedBrandsNamed } from "./ai-answers";
import { creators, creatorsInput } from "./creators";
import { googleAds, headlinesOf } from "./google-ads";
import { igPosts } from "./ig-posts";
import { igProfiles, profileStats } from "./ig-profiles";
import { igTagged } from "./ig-tagged";
import { cleanLink, libraryUrl, metaAds } from "./meta-ads";

const root = path.resolve(__dirname, "../../..");
const sample = (f: string) => JSON.parse(readFileSync(path.join(root, "data/samples", f), "utf8")) as unknown[];
const demo = JSON.parse(readFileSync(path.join(root, "data/demo/yogabar/fixture-2026-12-21/dataset.json"), "utf8")) as Dataset;

const CAP = "2026-12-21T12:00:00.000Z";
const ctx = (extra: Partial<IngestContext> = {}): IngestContext => ({
  client: demo.client,
  brands: demo.brands,
  capturedAt: CAP,
  ...extra,
});
const me = demo.brands.find((b) => b.is_client)!;
const byHandle = (h: string) => demo.brands.find((b) => b.ig_handle === h)!;

test("ig_profiles: snapshot stats from latestPosts", () => {
  const { rows, media } = igProfiles.normalise(sample("ig_profiles.json"), ctx());
  assert.equal(media.length, 0);
  assert.equal(rows.length, 2, "error item skipped");
  const yb = rows.find((r) => r.brand_id === me.id)!;
  assert.deepEqual(
    { ...yb },
    {
      brand_id: me.id,
      captured_at: CAP,
      followers: 184908,
      posts_count: 1266,
      sample_n: 12,
      median_eng: 127.5,
      er: 0.069,
      video_share: 83,
      posts_per_week: 3.7,
      first_post_date: "2026-11-28",
      last_post_date: "2026-12-20",
    },
  );
  const te = rows.find((r) => r.brand_id === byHandle("true.elements").id)!;
  assert.equal(te.median_eng, 164.5, "hidden likes (-1) count as 0");
  assert.equal(te.er, 0.208);
  assert.equal(te.video_share, 83);
  assert.equal(te.posts_per_week, 4);
});

test("ig_profiles: buildInput and empty stats", () => {
  assert.deepEqual(igProfiles.buildInput(demo.client, demo.brands), { usernames: demo.brands.map((b) => b.ig_handle) });
  assert.equal(profileStats([], 100, CAP).sample_n, 0);
  assert.equal(profileStats([], 100, CAP).posts_per_week, 0);
});

test("ig_posts: details items -> rows, collab posts kept with the scraped brand", () => {
  const items = sample("postdet.json");
  const { rows, media } = igPosts.normalise(items, ctx({ followersByBrand: { [me.id]: 184908 } }));
  assert.equal(rows.length, 4);
  const co = rows.find((r) => r.shortcode === "DhAZt-7t6OA")!;
  assert.equal(co.brand_id, byHandle("ritebite_maxprotein").id, "collab post -> tracked co-author");
  assert.equal(co.owner_username, "goavolleyball");
  const twt = rows.find((r) => r.shortcode === "Dg7OZGYCv2O")!;
  assert.equal(twt.type, "Sidecar");
  assert.equal(twt.brand_id, byHandle("thewholetruthfoods").id);
  assert.equal(twt.child_count, 2);
  assert.equal(twt.plays, null);
  assert.equal(twt.duration_s, null);
  assert.equal(twt.likes, 485);
  assert.equal(twt.comments, 41);
  assert.equal(twt.latest_comments.length, 2);
  assert.equal(twt.posted_at, "2026-12-14T10:20:16.000Z");
  const reel = rows.find((r) => r.shortcode === "DgxI72NIrsO")!;
  assert.equal(reel.type, "Video");
  assert.equal(reel.plays, 19918);
  assert.equal(reel.music, "Ripped Jeans (Slowed + Reverb)");
  assert.equal(reel.followers_at_capture, 184908);
  assert.equal(rows.find((r) => r.shortcode === "DgSQJ_eofy5")!.music, null, "original audio -> null");
  assert.equal(media.length, 4);
  assert.ok(rows.every((r) => r.image_path === ""), "no CDN URL stored on the row");
  assert.match(media[0].url, /cdninstagram\.com/);

  // a posts run from a profile URL keeps the collab post with that brand
  const collab = { ...(items[3] as object), coauthorProducers: [], inputUrl: "https://www.instagram.com/yogabars.in/" };
  const r2 = igPosts.normalise([collab], ctx()).rows;
  assert.equal(igPosts.normalise([{ ...collab, inputUrl: "https://www.instagram.com/p/x/" }], ctx()).rows.length, 0, "untracked owner, no brand");
  assert.equal(r2.length, 1);
  assert.equal(r2[0].brand_id, me.id);
  assert.equal(r2[0].owner_username, "goavolleyball");
});

test("meta_ads: brand, destination link, format, page totals", () => {
  const { rows, media } = metaAds.normalise(sample("fb2.json"), ctx());
  assert.equal(rows.length, 5);
  const dco = rows.find((r) => r.ad_archive_id === "1889890055163725")!;
  assert.equal(dco.brand_id, byHandle("muscleblaze").id);
  assert.equal(dco.display_format, "DCO");
  assert.equal(dco.title, "Helps In Optimal Functioning Of   ✅Heart  ✅Brain  ✅Eyes", "template title -> first card");
  assert.ok(!dco.body.includes("{{"));
  assert.ok(dco.link_url && !dco.link_url.includes("{{"), "template params dropped");
  assert.match(dco.link_url!, /^https:\/\/mbl\.app\.link\/jjy3idoVuNb/);
  assert.equal(dco.page_total_active, 627);
  assert.equal(dco.page_total_capped, false);
  assert.equal(dco.start_date, "2025-02-11");
  assert.deepEqual(dco.platforms, ["Facebook", "Instagram", "Audience_Network", "Messenger"]);
  const img = rows.find((r) => r.ad_archive_id === "25162329396779019")!;
  assert.equal(img.brand_id, me.id);
  assert.equal(img.title, "Pure 25g Protein. No Junk. No Bloat.");
  assert.equal(img.page_total_active, 103);
  const kw = rows.find((r) => r.ad_archive_id === "2180846609146308")!;
  assert.equal(kw.page_name, "Bigbasket");
  assert.equal(kw.brand_id, byHandle("true.elements").id, "retailer ad stays with the searched brand");
  assert.equal(kw.page_total_capped, true, "keyword search total is a lower bound");
  assert.ok(media.length >= 3);
  assert.ok(rows.every((r) => r.image_path === null));
  assert.ok(rows.every((r) => r.library_url.startsWith("https://www.facebook.com/ads/library/?id=")));
});

test("meta_ads: library url + cleanLink", () => {
  const u = libraryUrl(me, "IN");
  assert.match(u, /view_all_page_id=336994479721509/);
  assert.match(libraryUrl({ ...me, meta_page_id: null }, "IN"), /q=Yogabars&search_type=keyword_exact_phrase/);
  assert.equal(cleanLink("https://l.facebook.com/l.php?u=https%3A%2F%2Fshop.example.com%2Fx%3Fa%3D1&h=zz"), "https://shop.example.com/x?a=1");
  assert.equal(cleanLink(""), null);
  const input = metaAds.buildInput(demo.client, demo.brands)!;
  assert.equal((input.urls as unknown[]).length, demo.brands.length);
});

test("google_ads: brand by searched domain, headlines de-duplicated", () => {
  const { rows, media } = googleAds.normalise(sample("gads_brand.json"), ctx());
  assert.equal(rows.length, 4);
  const video = rows.find((r) => r.format === "VIDEO")!;
  assert.equal(video.brand_id, me.id);
  assert.deepEqual(video.headlines, [
    "Light & easy to digest. Our fermented protein is dairy-free & gut-friendly",
    "Best Yeast Protein",
    "Tired of Bloating? Try This",
  ]);
  assert.ok(rows.some((r) => r.brand_id === byHandle("muscleblaze").id));
  assert.equal(media.length, rows.filter((r) => r.format === "IMAGE").length);
  assert.equal(rows[0].first_shown, "2026-06-30T16:06:59.077Z");
  assert.equal(rows[0].served_days, 9);
  assert.deepEqual(headlinesOf([{ headline: "A b" }, { headline: "a  B", description: "C" }]), ["A b", "C"]);
});

test("ai_answers: mentions, position, citations, others", () => {
  const { rows } = aiAnswers.normalise(sample("ai.json"), ctx());
  assert.equal(rows.length, 3);
  const [gpt, ppx, gem] = ["chatgpt", "perplexity", "gemini"].map((e) => rows.find((r) => r.engine === e)!);
  assert.equal(gpt.engine_label, "ChatGPT");
  assert.equal(gpt.client_mentioned, false);
  assert.equal(gpt.client_position, null);
  assert.ok(gpt.brands_named.includes("The Whole Truth"));
  assert.ok(!gpt.brands_named.includes(me.name));
  assert.deepEqual(gpt.others_named.slice(0, 3), ["Cosmix", "Origin Nutrition", "TrueBasics"]);
  assert.ok(!gpt.others_named.includes("The Whole Truth"));

  assert.equal(ppx.client_mentioned, true);
  assert.equal(ppx.client_position, 1);
  assert.equal(ppx.client_cited, true);
  assert.deepEqual(ppx.brands_named.slice(0, 2), [me.name, "MuscleBlaze"]);
  assert.ok(ppx.cited_domains.includes("yogabars.in"));
  assert.equal(ppx.engine_label, "Perplexity", "actor's '(API)' label not used");

  assert.equal(gem.client_mentioned, true);
  assert.equal(gem.client_position, 2);
  assert.equal(gem.client_cited, false);
  assert.ok(gem.answer_md.length > 100);
  assert.equal(new Set(rows.map((r) => r.id)).size, 3);
  assert.ok(rows.every((r) => r.client_id === demo.client.id));
});

test("ai_answers: tolerant of flattened Python-repr fields", () => {
  const flat = (sample("ai.json") as Record<string, unknown>[]).map((r) => ({
    ...r,
    brands_named: `[${(r.brands_named as string[]).map((b) => `'${b}'`).join(", ")}]`,
    cited_domains: JSON.stringify(r.cited_domains),
    brand_mentioned: r.brand_mentioned ? "True" : "False",
    brand_cited: r.brand_cited ? "True" : "False",
    sources: "None",
  }));
  const a = aiAnswers.normalise(sample("ai.json"), ctx()).rows;
  const b = aiAnswers.normalise(flat, ctx()).rows;
  assert.deepEqual(b, a);
});

test("ai_answers: text matching uses aliases and order of appearance", () => {
  const named = trackedBrandsNamed("Try MuscleBlaze, or a yogabar for snacks.", demo.brands);
  assert.deepEqual(named, ["MuscleBlaze", me.name]);
  assert.equal(engineLabel("google_ai_mode"), "Google AI Mode");
  assert.equal(engineLabel("new_engine"), "New Engine");
  const input = aiAnswers.buildInput(demo.client, demo.brands)!;
  assert.equal(input.brand, me.name);
  assert.deepEqual(input.queries, demo.client.ai_questions);
  assert.equal((input.competitors as string[]).length, demo.brands.length - 1);
});

test("ig_tagged: brand from inputUrl, paid partnerships, hidden likes", () => {
  const { rows } = igTagged.normalise(sample("tagged.json"), ctx());
  assert.equal(rows.length, 4);
  const paid = rows.find((r) => r.paid_partnership)!;
  assert.equal(paid.owner_username, "justjigs_");
  assert.equal(paid.brand_id, byHandle("ritebite_maxprotein").id);
  assert.equal(paid.plays, 480);
  const hidden = rows.find((r) => r.id === "4057095906796050778")!;
  assert.equal(hidden.likes, -1);
  assert.equal(hidden.product_type, "clips");
  assert.equal(rows.find((r) => r.product_type === "carousel_container")!.plays, 0);
  assert.deepEqual(igTagged.buildInput(demo.client, demo.brands), { username: demo.brands.map((b) => b.ig_handle), resultsLimit: 40 });
});

test("creators: profile rows", () => {
  const { rows } = creators.normalise(sample("creators.json"), ctx());
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    username: "wellnesswithsaum",
    full_name: "Saumya | Nutrition & Lifestyle Coach",
    followers: 3145,
    biography: rows[0].biography,
    business_category: "Personal Coach",
    verified: true,
    updated_at: CAP,
  });
  assert.equal(rows[1].business_category, null);
  assert.deepEqual(creatorsInput(["@A_b", ""]), { usernames: ["a_b"] });
});
