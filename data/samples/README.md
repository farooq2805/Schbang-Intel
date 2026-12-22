# Recorded Apify samples

Small, trimmed copies of real actor output captured on 21 Dec 2026 (SEO, Trends,
hashtag and prospect samples: 22 Dec 2026) for the demo client. The normaliser tests in `lib/ingest/actors/*.test.ts` and
`lib/ingest/refresh.test.ts` run against these files, so tests never call Apify.

Trimming: 2-5 items per actor, nested lists shortened (child posts, comments,
cards, sources), long `latestPosts` captions cut to 200 characters, and query
strings removed from Instagram/Facebook/Google CDN URLs (they are signed and
expire anyway). Field names and value shapes are otherwise untouched.

| File | Actor | Normaliser | Notes |
|---|---|---|---|
| `ig_profiles.json` | `apify~instagram-profile-scraper` | `actors/ig-profiles.ts` | Real profile items for two brands (all 12 `latestPosts` kept so the snapshot stats can be checked; one has hidden likes, `-1`) plus one `not_found` error item. A raw profile item did exist, so nothing was synthesised. |
| `postdet.json` | `apify~instagram-scraper` (`resultsType: "posts"` with post URLs = details) | `actors/ig-posts.ts` | Carousel, reel with licensed music, reel with original audio, collab reel owned by a creator with a tracked brand as co-author. |
| `fb2.json` | `curious_coder~facebook-ads-library-scraper` | `actors/meta-ads.ts` | Four ads from page searches (`view_all_page_id`: DCO with `{{template}}` title/link, IMAGE, VIDEO, DPA) and one retailer ad from a keyword search (`q=`, total is a lower bound). |
| `gads_brand.json` | `silva95gustavo~google-ads-scraper` | `actors/google-ads.ts` | IMAGE, TEXT, VIDEO (with headline/description variations), and another brand's domain. The `brand` field was added by the prototype; the normaliser maps by `startUrl` domain instead. |
| `ai.json` | `hyperbach~ai-search-answers` | `actors/ai-answers.ts` | One answer per engine (ChatGPT, Perplexity, Gemini). This export is proper JSON; flattened exports turn list fields into Python-repr strings, which the normaliser also accepts (tested). |
| `tagged.json` | `apify~instagram-tagged-scraper` | `actors/ig-tagged.ts` | Includes a paid partnership, a post with hidden likes, a carousel and a feed image. |
| `creators.json` | `apify~instagram-profile-scraper` (creator usernames) | `actors/creators.ts` | Verified with category, no category, business account. |
| `serp.json` | `apify~google-search-scraper` | `actors/google-search.ts` | Captured 22 Dec 2026. Two keywords ("protein bar", "high protein peanut butter": the one with related searches), page one, Google India; descriptions cut to 160 chars, AI Overview to 400, PAA to 3, related searches to 3 (URLs cut before `&sca_esv`); plus one `#error` item. |
| `trends.json` | `apify~google-trends-scraper` | `actors/google-trends.ts` | Captured 22 Dec 2026, geo IN, past 12 months. "protein bar" and the 5-brand comparison (`averages` [29,21,70,2,10]); last 12 weekly points (the last is partial), 4 states with data + 1 without, 2 city rows (all zeros, as Google returned), top 4 and rising 2 Breakout + 2 `+N%`. |
| `ig_hashtag.json` | `apify~instagram-hashtag-scraper` (`resultsType: "reels"`) | `actors/instagram-hashtag.ts` | Captured 22 Dec 2026. Four reels from `#fitfoodindia` / `#overnightoats`: two by the same creator (most-played becomes the surfaced post), one by a food brand, one by another creator. Comments, child posts and video URLs dropped. |
| `prospects.json` | `apify~instagram-profile-scraper` (hashtag-reel owners) | `actors/prospects.ts` | Captured 22 Dec 2026. One creator who is kept, a cafe (bio), a food brand (category) and an account under 5,000 followers (all excluded). `latestPosts` cut to 4, captions to 200. |
| `inputs.json` | all | `buildInput` in each actor module | The inputs the prototype used (lists shortened). |

The website snapshot (`actors/website.ts`) is a direct fetch, not an actor; its
tests use synthetic HTML.
