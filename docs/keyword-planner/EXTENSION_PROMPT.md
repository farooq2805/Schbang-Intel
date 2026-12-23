# Keyword research with the Claude extension in Chrome

Paste the prompt below into the Claude side panel while Google Ads is open on the
account you want to use. It runs Keyword Planner in five tiers (brand, generic,
product, competitors, shelf rivals), keeps only genuine, relevant keywords and downloads one CSV
per tier. Upload the CSVs back to the Claude Code session; it imports them
with `scripts/import-keyword-planner.ts` and builds the tiered SEO view.

Seed lists: `upload-1-brand.txt`, `upload-2-generic.txt`, `upload-3-product.txt`,
`upload-4-competitor.txt`, `upload-5-shelf-rival.txt` (all five are also in `keywords-tiered.csv` with their tier
and product line).

---

```
You are doing keyword research in Google Ads Keyword Planner for Yoga Bar (Indian
healthy food brand: protein bars, muesli, oats, peanut butter, granola, protein
powder). Competitors: The Whole Truth, MuscleBlaze, RiteBite Max Protein, True Elements.

Rules:
- Do not create, edit, pause or launch any campaign, ad, budget or billing setting.
  Only use Tools > Keyword Planner and download results.
- Location: India. Language: English. Search network: Google. Date range: last 12 months.
- If a page asks for payment, a new campaign, or anything outside Keyword Planner, stop and tell me.

Do these five rounds, in order. For each round:
1. Open Keyword Planner > "Discover new keywords" > "Start with keywords".
2. Enter the seeds for that round (Keyword Planner takes 10 at a time; run more
   requests if needed).
3. In the results, keep only keywords that are genuine for this round:
   - relevant to the round's definition below,
   - Avg. monthly searches of 100 or more,
   - not about a different product (e.g. "yoga mat", "yoga classes", "yoga poses",
     bodybuilding steroids, jobs, recipes for unrelated dishes) and not another
     brand unless the round is 4 or 5.
   Use the filter "Keyword text" with "does not contain" for yoga mat, yoga class,
   yoga pose, yoga for, job, career to remove noise quickly.
4. Download keyword ideas as CSV ("Download keyword ideas" > .csv, historical metrics).
   Name the file round-<number>-<name>.csv if the browser lets you rename.
5. Tell me how many keywords you kept and the top 10 by volume.

Round 1, brand: searches for Yoga Bar itself and its products.
Seeds: yoga bar, yogabar, yoga bars, yoga bar protein bar, yoga bar muesli,
yoga bar oats, yoga bar peanut butter, yoga bar granola, yoga bar protein powder, yoga bar review

Round 2, generic: category needs with no brand and no single product
("healthy snacks", "high protein breakfast").
Seeds: healthy snacks, healthy breakfast, high protein snacks, high protein breakfast,
protein rich food, diet snacks, low calorie snacks, sugar free snacks, healthy snacks for kids, snacks for gym

Round 3, product-specific: one product type, with or without modifiers
("best", "price", "for weight loss", "for kids", flavours).
Seeds (run as separate requests by product):
- protein bar, best protein bar in india, protein bar for weight loss, energy bar, granola bar
- muesli, best muesli in india, high protein muesli, muesli for weight loss
- oats, rolled oats, protein oats, oats for weight loss, overnight oats
- peanut butter, high protein peanut butter, best peanut butter in india, chocolate peanut butter
- granola, protein powder, plant protein powder, vegan protein powder, whey protein

Round 4, competitors (their own brand and product searches, not comparisons with Yoga Bar).
Keep every keyword that names the competitor or its products. Run one request per brand:
- The Whole Truth: the whole truth, the whole truth foods, whole truth protein bar,
  whole truth peanut butter, whole truth muesli, whole truth protein powder, whole truth energy bar
- MuscleBlaze: muscleblaze, muscleblaze whey protein, muscleblaze peanut butter,
  muscleblaze protein bar, muscleblaze oats, muscleblaze biozyme, muscleblaze raw whey
- RiteBite Max Protein: ritebite max protein, max protein bar, ritebite protein bar,
  max protein chips, max protein cookies, ritebite max protein daily
- True Elements: true elements, true elements oats, true elements muesli,
  true elements granola, true elements rolled oats, true elements seeds
Also use "Start with a website" once per competitor site (thewholetruthfoods.com,
muscleblaze.com, maxprotein.in, true-elements.com) with "Use only this page" off, and
keep the relevant food and nutrition keywords it suggests. Download one CSV per brand
(round-4-<brand>.csv).

Round 5, shelf rivals (brands that take top slots on Blinkit, Zepto, Instamart,
BigBasket, Amazon and Flipkart for Yoga Bar's products). Same rules as round 4.
Seeds: kelloggs muesli, kelloggs oats, pintola peanut butter, pintola high protein peanut butter,
myfitness peanut butter, sundrop peanut butter, disano peanut butter, superyou protein wafer,
saffola oats, saffola masala oats, bagrrys muesli, alpino peanut butter

At the end, give me a table: round, keywords kept, total monthly searches, top keyword.
```
