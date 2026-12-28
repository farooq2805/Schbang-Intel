# Demo dataset: yogabar

**Since 28 Dec 2026 the 21 Dec capture described below is frozen in `fixture-2026-12-21/dataset.json`** (the golden fixture; tests read it). `dataset.json` is the served demo, refreshed by `scripts/build-demo-refresh.ts` (see the last section). The rest of this section describes the fixture.

`dataset.json` is a complete `Dataset` (`lib/model/rows.ts`, notes in `lib/model/notes.ts`) for the demo client, captured on 21 Dec 2026 (`asOf: "2026-12-21"`). It is built from the prototype's recorded Apify outputs by a builder script kept outside the repo (`scratchpad/build_fixture.py`), so it carries exactly the data the prototype used. `golden.json` is the prototype's final view data; `buildDashboard(dataset)` must reproduce it (see `lib/insights/golden.test.ts`).

Served by `lib/data/demo-store.ts` when Supabase is not configured. Images live in `public/demo/yogabar/` and are referenced as `/demo/yogabar/<file>`.

## Ids

| Thing | Id |
|---|---|
| client | `c-yogabar`, slug `yogabar`, share token `demo` |
| brands | `b-yogabar` (client, sort 0), `b-wholetruth`, `b-muscleblaze`, `b-ritebite`, `b-trueelements` |
| AI answers | `ai-<question index>-<engine>` |
| runs | `run-demo-1` … `run-demo-8` (synthetic run log, one per source, no cost) |

## Rows and the prototype

| Table | Rows | Source | Notes |
|---|---|---|---|
| igProfiles | 5 | `ig_summary.json` | `median_eng`, `er`, `video_share`, `posts_per_week`, first/last post date stored as the prototype computed them (sample = latest 12 posts). |
| igPosts | 28 | `posts_files.json` + `postdet.json` | Client: latest 12 posts. Competitors: their top 4 of the latest 12 (the prototype's sample note: "numbers skew high"). `likes`/`comments` come from `posts_files.json` (a few differ by 1–6 from `postdet.json`; the prototype used these). `music` is null for "Original audio" or no song; `plays`/`duration_s` null for non-video. `latest_comments` text is unstripped. |
| metaAds | 93 | `fb2.json` then `fb.json`, de-duplicated by `ad_archive_id` in that order | Order is the prototype's de-dup order (it matters for tie-breaks such as the most common CTA). 72 ads are on a tracked brand's own page (`page_name === brand.meta_page_name`); the other 21 are retailer/other advertisers (Bigbasket, HyugaLife, Snapmint, …) that the keyword searches returned; they carry the `brand_id` of the brand whose search found them. **Insights must filter brand ads by `page_name === meta_page_name`**; the others feed the "retailers are bidding in your category" insight. `body` is cut to 300 characters, as the prototype's `ads.json` did. Catalogue titles that were template placeholders (`{{product.name}}`) are stored as `""`. `platforms` are title-cased (`Audience_Network`). `image_path` set for the 25 ads with a saved creative (`a0.jpg`–`a24.jpg`). |
| googleAds | 145 | `gads_brand.json` | All rows (29 client, 57 The Whole Truth, 59 MuscleBlaze; RiteBite and True Elements have none). `headlines` = de-duplicated variation headlines + descriptions (the prototype shows only those ≤ 60 chars, first 6). `image_path` for the 13 creatives in `gimg_files.json` that have a file (`g7`, `g9`, `g13` have none). |
| aiAnswers | 24 | `ai_rows.json` + `ai.json` | 8 questions × 3 engines; row order as in `ai_rows.json`, `client.ai_questions` in first-appearance order. `answer_md` is the full answer from `ai.json` (`ai_rows.json` held a 700-char prefix; the prototype shows the first 360 chars after stripping `[n]`, `**` and `#`). `client_mentioned` = actor's `brand_mentioned` OR client name in `brands_named` (the prototype's rule; 15 of 24). `brands_named` is the actor's list as-is (the client may be missing from it while `client_mentioned` is true). `engine_label` is the clean name (ChatGPT, Perplexity, Gemini). |
| taggedPosts | 105 | `tagged.json` | Brand from the input URL. `plays` = `videoPlayCount` or `igPlayCount` or 0. `paid_partnership` is the raw flag only (1 post); the prototype also treats captions with `#ad`, `#sponsored`, `#collab`, `#paidpartnership` as paid (3 in total): do that in insights. Two posts tag two brands, so `(id, brand_id)` is the key. |
| creators | 100 | `creators.json` | Only the `CreatorRow` columns. 96 are owners of tagged posts; 4 extra profiles were scraped and are unused. |
| web | 1 | prototype's homepage scan of yogabars.in | `html_kb` 683, `script_tags` 246, `image_tags` 174, `response_ms` 670, martech list of 6, `products_count` 58 (Shopify `products.json`). No competitor web rows (the prototype had none). |

## Meta "ads live" counts (`page_total_active`, `page_total_capped`)

`page_total_active` is the scraper's `total` for the search that returned the ad. `page_total_capped` is `true` when that search was a **keyword** search (`q=<brand>`): its total counts every ad naming the brand, retailers included, so it is not a page count. The prototype's "Meta ads live" figure is reproduced by:

> for a brand's own-page ads, take the max `page_total_active` of rows with `page_total_capped = false`; if there are none, take the max of the capped rows and show it with `*`.

This gives 103, 754\*, 627, 137\*, 16 (the prototype's footnote: "*counts are ads that name the brand, including retailer ads"). The builder asserts it.

## What the rows cannot express

These prototype figures or texts have no column; they are either in `notes` or must stay as computed or copy in insights:

- **Notes (analyst copy, in `notes`)**: overview headline, winning/losing figures, positioning, competitor profiles (better/borrow/weak/watch), "What the website data says" cards (`webInsights`, incl. "12 of 22 ads point to quick commerce"; company financials were removed on purpose and are never shown), growth plan, 90-day roadmap, footer sources.
- `notes.aiFixes` holds a fix for **every** question the client loses on at least one engine (5), keyed by exact question text. The prototype matched its fix table by 30-char prefix and fell back to "Publish answer-style content for this question and earn citations on the sources above." for unmatched questions; that fallback is stored explicitly for those questions. Keep the fallback in code for new questions.
- "Products on yogabars.in: 20 added in 2025": `products_count` holds only the total (58); the per-year split (from Shopify `created_at`) is not stored.
- "Server response 0.67 s from our test location", "Homepage HTML before images and scripts": shown from `web` row; the sub-labels ("heavy for mobile") are copy.
- Hard-coded prototype copy with no notes field (port as computed text or generic copy): Google insights ("Bursts, not always-on" with 3×/12×, "RiteBite and True Elements are absent"), the fourth social insight (RiteBite volleyball backlash), the third AI insight (ChatGPT ranks you first least often), the "Pure 25g Protein. No Junk. has run 325" mention, Meta stat tiles ("Catalogue + dynamic ads 82%, 18 of 22", "Ads that lead with protein grams 6 of 12", "Longest-running ad 325 days"), the influencer "SCHBANG MOVE" text and the "All RiteBite. Yoga Bar: none" sub-label, and the overview stat sub-labels ("#1 of 5 brands", "MuscleBlaze runs 627", "median 46 days live").
- Google "57+/59+": the prototype marked a brand's count with `+` when it had ≥ 55 ads (the pull stopped near 60). There is no per-row cap flag; use that threshold.
- The prototype's "Plays vs followers" and ER per post use `followers_at_capture`; comment themes, post themes, tags ("why it works"), creator category and tier are computed in insights from captions, comments and creator bios.

## Rebuild

```bash
python3 -I /tmp/claude-0/s/958940456073/scratchpad/build_fixture.py
npx tsx --test lib/data/demo-store.test.ts
```

## SEO & search and good-fit influencers (added 22 Dec 2026)

Built by `scripts/build-demo-seo.ts` from Apify output pulled on 22 Dec 2026, using the live normalisers in `lib/ingest/actors/` (so the demo rows are exactly what ingestion would store):

```bash
npx tsx scripts/build-demo-seo.ts <raw-dir>   # raw-dir: serp.json, serp_in.json, trends.json, tags.json, tag_in.json, profiles.json, prospect_images/
```

The script only splices the new arrays (and the two client fields) into the file text; every other byte is unchanged, so `golden.json` and `asOf` (`2026-12-21`) are untouched. Re-running replaces the spliced parts. New rows carry `fetched_at: "2026-12-22T00:00:00.000Z"`; use the rows' `fetched_at` (not `asOf`) for "pulled on" labels of these sections.

| Field / table | Rows | Source | Notes |
|---|---|---|---|
| `client.seo_keywords` | 16 | `serp_in.json` | Category keywords, as searched (lower-case). |
| `client.discovery_hashtags` | 6 | `tag_in.json` | Without `#`. |
| serpQueries | 16 | `serp.json` (apify/google-search-scraper, Google India, English, desktop, page 1) | People also ask (4 each), related searches (only some keywords have them), AI Overview text (markers stripped, 1,500 chars). No search volumes. |
| serpResults | 132 | same | One row per keyword x organic position (7-9 per keyword). `domain` = host without `www.` (`amazon.in`, `thewholetruthfoods.com`). Brand ownership is not stored: match `domain` to `BrandRow.domain`. The "granola" page is mostly about the Granola AI notes app (AI-tool directories, not food); some titles are bare URLs because Google showed no title. |
| trendSeries | 9 | `trends.json` (apify/google-trends-scraper, IN, past 12 months, weekly) | 8 single terms + 1 comparison (`yoga bar,the whole truth,muscleblaze,ritebite,true elements`, `brand_ids` mapped to the 5 brands, Google averages [29,21,70,2,10]). 53 weekly points each, the last (20-26 Dec 2026) is `partial`. Single-term `averages` = mean of the complete weeks, rounded. Values are relative interest (0-100), not volumes. |
| trendRegions | 295 | same, `interestBySubregion` | States/UTs with data only. City detail came back all zeros (Google withholds it), so it is not stored. |
| trendQueries | 344 | same, `relatedQueries_top` / `_rising` | `formatted` is Google's label: "100", "+400%", "Breakout" (value then > 5,000, e.g. 71100). |
| prospects | 21 | `tags.json` (150 reels, 6 hashtags) + `profiles.json` (41 shortlisted owners) | Kept by `isProspectCandidate` (lib/ingest/actors/prospects.ts): not a brand/cafe/store/magazine (business category or selling bio), not private, >= 5,000 followers, not a tracked brand or an existing creator. Not filtered by country (fit scoring is an insights job). `recent_posts` newest first, up to 12; Instagram's profile scraper returns no play counts for them (`plays` null), so plays come only from `surfaced_post` (the creator's most-played hashtag reel). |

Images: `public/demo/yogabar/prospects/<key>.jpg` (83 files), key = `prospectImageKey(username, kind)` = username with `.` -> `_`, then `_pic`, `_post0`..`_post2` (the first three posts in profile-grid order) or `_reel` (the surfaced reel). Not every creator has every image; missing ones are `null`.

## Reddit consumer pulse (`reddit`)

Built offline by `npx tsx scripts/build-demo-reddit.ts <bundle-dir> yogabar` from `reddit_yogabar.json` (Apify `trudax~reddit-scraper-lite`, keyword search, captured 22 Dec 2026). The run stopped when its credit ran out: **7 posts + 84 comments, all about the client; no competitor threads**, so the dashboard makes no rival comparison from Reddit. 4 empty or deleted comments are skipped (87 rows).

- Public consumer opinion and allegations, never verified fact. **No usernames**: author fields are dropped and `u/name` mentions in text become "a user". `url` is always the thread URL.
- `themes` and `sentiment` come from the keyword rules documented in `lib/shared/reddit-classify.ts` (protein & label claims, app listing vs pack, expiry & freshness, price & value, taste & texture, community hostility, product love; lexicon sentiment pos / neg / mixed / neutral). A post's clearly positive or negative title decides its sentiment; a theme-less negative or mixed reply inherits its thread's lead theme.
- The script splices only the `reddit` array (before `runs`); every other byte is unchanged.

## Refresh of 28 Dec 2026 (`dataset.json`)

Built offline by `npx tsx scripts/build-demo-refresh.ts <bundle7-dir> yogabar` from the Apify runs of 28 Dec 2026 (bundle7: one JSON per run plus `runs.json`), with the live normalisers in `lib/ingest/actors`. `asOf` is `2026-12-28`. Refreshed rows carry their run's finish time as `captured_at` / `fetched_at` / `updated_at`; every table the script does not refresh keeps its rows and dates byte for byte.

- Refreshed: igProfiles, igPosts (posts since 14 Dec, all brands), igWeekPosts (15-28 Dec), metaAds (page search per brand + exact-phrase keyword searches, count cap 500: a capped sample; MuscleBlaze 30 of the 861 its page reports), aiAnswers, serpQueries / serpResults, trendSeries / trendRegions / trendQueries, creators (the owners of the kept 21 Dec tagged posts, re-profiled; the 4 unused extra profiles dropped).
- Kept from before: taggedPosts (21 Dec: the 28 Dec tagged run's owners were not profiled, so applying it would show unknown creators as 0-follower accounts), googleAds (21 Dec) and googleAdCreatives (22 Dec: the 28 Dec pull was capped at 11 per platform URL and de-duplicated across platforms, below the 30 per platform the Google screens label), igStories (22 Dec), prospects (22 Dec: the bundle has no new hashtag scan and the good-fit screen dates reels and profiles together; `--prospects` re-profiles them anyway), and every non-Apify table.
- Images: the image hosts were not reachable, so only posts / ads / prospect posts that already had a local file from an earlier capture have one; the rest are empty (`""` for igPosts, else `null`) and the UI shows "Image not captured". Put downloaded images in `<bundle>/media/<key>.jpg` (keys as in `media_manifest.json`: `ig_p_<shortcode>`, `meta_<ad_archive_id>`) and re-run to fill them.
- `notes` (analyst copy) is unchanged and was written against the 21 Dec numbers.
