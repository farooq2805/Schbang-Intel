# Schbang Intel v3: the audit, made premium

One build spec. It answers the CMO's feedback on the last release, and adds the two things the CMO asked for: (1) the product reads as **an audit Schbang performs on the client and its rivals, followed by what we recommend**, and (2) **outliers** are found and shown on every channel.

Status of other docs: `docs/redesign/system-spec.md` stays in force for the journey model (section 1.3 issue tree, section 2 system and stages, the stage of each screen, the growth-plan removal in section 5). Where the two disagree, this file wins: the screen template (system-spec section 3), Overview (section 4), the visual system (section 6), the view-model shapes (section 7.2 to 7.4) and the copy limits (section 6.7 and 9).

Demo numbers in this file come from the served demo, `data/demo/yogabar/dataset.json` (asOf 28 Dec 2026). They are there so you can check your build. **Never type a number, brand, handle or date into `lib/insights`**: everything comes from the dataset. Where a number below was computed for this spec rather than read from today's build, it is marked *(spec calc)*, and a test must reproduce it from the data.

Hard rules (unchanged):
- No invented numbers.
- Keep the honesty labels: estimate, sample, not measured, public opinion not verified, and capture dates.
- No revenue, crore or lakh.
- No "Brief Schbang" or "Ask Schbang" CTAs.
- No Growth plan.
- No Reddit usernames.
- No hard-coded brand names, handles, counts or dates in `lib/insights`.
- No model names in code.
- No commits.
- The frozen fixture (`data/demo/yogabar/fixture-2026-12-21/dataset.json`) and `golden.json` are never edited. `buildDashboard(fixture)` must still match `golden.json` for every key in `GOLDEN_KEYS`.

---

## 0. What the CMO said, and what this spec does

| CMO said | Root cause we found | Fix | Section |
|---|---|---|---|
| "Top performer ads are the same?" | The Meta grid lists every row of `ds.metaAds`. Catalogue (product-feed) ads share one image, so one creative fills up to 7 tiles. Retailer ads (Flipkart Minutes, Bigbasket, Instamart, HyugaLife) sit under the client's logo, including mosquito cream and pasta sauce. "Top performer" means "live 90+ days", and product-feed tiles stay live because the feed is live. | Group creatives by image hash or copy, show only the brand's own page, and fold product-feed tiles into one card. "Top performer" is replaced by "Proven": a real creative from the brand's own page, live 90+ days. Galleries hold at most 4 tiles. | 5 |
| "Are you reviewing it? I want one agent to review logically as a CMO" | Nothing checked that a claim, its picture and its action agree. | A CMO reviewer pass is part of acceptance: a cold reviewer passes the 60-second test. Automated checks cover claim → item, headline → action and contradictions. | 10 |
| "It says one of the longest ad is 600+ days, which ad is that, need to be shown" | `adintel.ts` (about line 239) builds a text-only insight. `EvidenceView` has no field for the item behind a claim. | Evidence rule: any claim that names an item carries that item (`exemplars`), and the UI shows it inline. The 685-day claim shows MuscleBlaze's 2 creatives (both started 11 Feb 2025). | 4.3, 5 |
| "Not understanding the output … the information is over and right direction is unable to understand" | Each screen has 3 ideas spread over 650–1,305 words and 106–175 numbers. Each number repeats down a 5-step chain: headline → KPI → action proof box → action finding → evidence title. The Overview headline names problems that none of its 3 actions fix. | The audit pyramid: one verdict, 3 findings, 3 recommendations. Say each number once or twice. The Overview headline is built from the same 3 findings its 3 recommendations fix. | 1, 3, 6 |
| "It doesn't look good, the layout … this can't be premium, currently it's very clutter" | Card soup (11–24 framed boxes per screen), 9–68 chips, 7+ font sizes, 57% of words set at 12 px, colour with no single meaning. | "The Boardroom Brief" visual system: paper and ink, one accent, 6 type sizes, 3 radii, ≤10 surfaces, ≤6 chips, hero numbers. | 8 |
| "I want it as a setup where we do their audit and we suggest what to be done" | Screens read like a dashboard, not like Schbang's work. | Every screen is an audit section: What we audited → What we found (Strength / Gap / Risk) → What we recommend. Overview is the audit summary. | 1, 3, 4 |
| "We need to find out the outlier also" | Only `week.ts` has an outlier rule, for Instagram this week. | A new tested module `lib/insights/outliers.ts` with one stated rule, applied per brand on every channel that has items. Each outlier is shown as the item, says "N× usual", and says what to learn from it. Overview shows the top 3. | 2, 7 |

---

## 1. The governing message (pyramid)

### 1.1 The problem statement

> Where is the client losing shoppers to its rivals, from first seeing a brand to buying it; which items break the pattern (for them or for us); and which 3 things should we do this month?

The decision-maker is the client CMO, with Schbang. The scope is public data only. The test of success: in 60 seconds on Overview, the CMO can say where they lose, to whom, which outlier matters, and the 3 things to do this month.

### 1.2 The audit pyramid (one shape for every screen and for Overview)

```
           VERDICT  (governing thought: one sentence, ≤ 20 words, ≤ 2 numbers)
          /            |              \
   FINDING 1       FINDING 2       FINDING 3      ← interpretations, each with a verdict chip
   Strength|Gap|Risk                               (Strength / Gap / Risk) and its proof item
          \            |              /
   RECOMMENDATION 1, 2, 3                          ← each fixes or exploits one finding (1:1)
          |
   EVIDENCE on demand (Full data, How we know)     ← data, never at the top
```

Rules (each one is tested, see section 10):
- **Answer first.** The verdict is the first sentence on the screen. A screen never opens with a method, a scope paragraph or a chart.
- **The verdict summarises the findings.** Every problem the verdict names is a finding on the same screen. On Overview, every problem the verdict names has one of the top 3 recommendations. This fixes the CMO's complaint that "the headline's two problems get no action".
- **Findings are interpretations, not raw numbers.** Write "MuscleBlaze keeps 19 proven creatives running; you keep 1", not "Active Meta ads: 132".
- **One recommendation per finding, at most 3.** A finding without a recommendation is allowed only for a Strength ("keep doing it"). A recommendation must point at its finding (`findingId`).
- **The findings are MECE, by the verdict rule below.** No two findings on a screen may use the same KPI.

### 1.3 The verdict chips (MECE): Strength / Gap / Risk

A finding gets exactly one chip. Apply the tests in this order; the first that is true wins:

| Chip | Inclusion rule | Fix type it implies | Demo example |
|---|---|---|---|
| **Risk** | Something in the client's own system is losing shoppers now or breaks on its own, whatever rivals do: stock-outs at ranked slots, proven ads switched off, a page element blocking the first screen, a public complaint theme with net sentiment ≤ −50. | Repair. Fast and owned by the client. | 6 ranked listings out of stock; 10 Google ads that ran 90+ days stopped, the last on 2 Dec |
| **Gap** | A tracked rival beats the client on the measure (state `behind` or `close`), and it is not a Risk. | Build or copy. Takes weeks. | Share of voice 10% vs MuscleBlaze 53% |
| **Strength** | The client leads or is level on the measure, and nothing in its own system blocks it. | Defend or double down. | AI answers naming you 13 of 24, the most |

The test that the rules are exclusive: "out of stock at rank 1" is Risk (own system), even though rivals have 0. "Behind on schema" is Gap. "Lead on shelf, but 6 out of stock" gives two findings: a Strength (share of shelf) and a Risk (stock), never one mixed chip. No "Mixed", "Close", "Watch" or "Ahead, but blocked" chip exists any more.

A KPI's state is plain text with an arrow: "Ahead ↑", "Behind ↓", "Level", "Rivals not tracked". It is not a chip. The only chips in the product are Strength, Gap and Risk.

### 1.4 What we audited (scope line)

Every screen and Overview opens (above the verdict, 13 px grey, one line) with what Schbang audited. It is generated from the dataset:

`What we audited: <sources> · <brands> brands · <n items with unit> · captured <date or date range>`

- Ads (demo): "What we audited: Meta Ad Library and Google Ads Transparency · 5 brands · 351 Meta ads, 145 Google ads · captured 28 Dec 2026"
- Shelf (demo): "What we audited: 6 shopping apps, 3 searches, from HSR Layout, Bengaluru · 270 listings · captured 22 Dec 2026". The shelf was captured on 22 Dec, not 28 Dec, and the line must say so.
- Overview (demo): "Audit of Yoga Bar and 4 rivals across Instagram, Meta and Google ads, creators, Google search, AI answers, websites, 6 shopping apps and Reddit · captured 21–28 Dec 2026"

The date comes from that screen's own rows (`captured_at` / `fetched_at`), as a min to max range. The top-bar "Data as of" pill goes; the scope line replaces it.

---

## 2. The system behind the confusion (systems-thinking-leverage)

The CMO's "information is over" is a structural problem, not a styling one. Each insight builder returns strings; the screen builder copies each string into a headline, a KPI, an action proof box, the action's finding and an evidence title. So every new insight adds 5 blocks: a reinforcing loop of repetition. Cutting card padding is a parameter change (leverage level 12) and will not fix it. The fixes, ranked by leverage:

| Rank | Intervention | Meadows level | What it changes |
|---|---|---|---|
| 1 | Change the product's goal from "show what we measured" to "deliver an audit with a verdict and 3 recommendations" (section 1) | 3, goal | Every screen leads with the answer, and data becomes evidence on demand. |
| 2 | **Say-it-once rule:** a number may appear at most twice per screen, in the verdict and its proof. The view model returns findings that reference KPIs by id, not copied strings. | 5, rule | Removes the 5-step repetition chain at the source. |
| 3 | **Show-the-item rule:** a claim that names an item must carry the item (`exemplars`), enforced by a test | 5, rule | Ends "claims that point at a thing without showing it" (CMO P2 and P7). |
| 4 | **Outliers computed in `lib/insights`, never hand-picked** (section 7) | 6, information flow | Puts the pattern-breakers where the CMO sees them first. |
| 5 | **Creative hygiene at ingest:** image hash, own page only, catalogue folded (section 5) | 10, structure | Fixes the duplicate and foreign "top performers" in every gallery at once. |
| 6 | Visual system tokens (section 8) | 12, parameters | Premium feel. Necessary, but useless without ranks 1 to 5. |

Second-order effects to watch:
- Deduping lowers the visible creative counts. The scope line must reconcile them: "132 active (Ad Library) · 70 of your own ads sampled · 50 distinct creatives".
- Fewer words must not drop the honesty labels: they move next to the number they qualify (R11 in section 8).

---

## 3. The screen template v3: an audit section

Fixed order. Nothing else at the top level of a screen.

```
┌──────────────────────────────────────────────────────────────────────────┐
│ 1 META     Ads: Meta & Google · Discover                                 │
│            What we audited: Meta Ad Library and Google Ads Transparency  │
│            · 5 brands · 351 Meta ads, 145 Google ads · captured 28 Dec   │
│ 2 VERDICT  MuscleBlaze keeps 19 proven creatives running; you keep 1,    │
│            and 10 of your proven Google ads are off.          (30/38)    │
│ 3 SCORE    1 vs 19            │ 4 vs 36            │ 132 vs 861          │
│            Proven Meta        │ Google ads live,   │ Active Meta ads     │
│            creatives  Behind ↓│ last 7 days Behind↓│ counts, not spend   │
├──────────────────────────────────────────────────────────────────────────┤
│ 4 WHAT WE FOUND                                                          │
│   [Gap]  MuscleBlaze has kept 2 creatives live 685 days …   [thumb][thumb]│
│   [Risk] 10 Google ads that ran 90+ days stopped; last on 2 Dec  [thumb×4]│
│   [Gap]  …                                                               │
├──────────────────────────────────────────────────────────────────────────┤
│ 5 OUTLIERS  "Outlier = at least 3× the brand's usual (median), brands    │
│             with 5+ items."                                              │
│   [creative] Yours · 332 days · 28× usual · Double down                  │
│   [creative] MuscleBlaze · 685 days · 4.9× usual · Copy                  │
│   [creative] RiteBite · 98 days · 3.9× usual · Copy                      │
├──────────────────────────────────────────────────────────────────────────┤
│ 6 WHAT WE RECOMMEND                                                      │
│   1 Restart the 10 stopped Google ads this week                          │
│     Because they ran 90+ days, the best public sign they work.           │
│     Measure: Google ads live, 4 today · High impact · Low effort · Days  │
│   2 …   3 …                                                              │
├──────────────────────────────────────────────────────────────────────────┤
│ 7 PROOF    (one visual, only when the outliers do not already prove the  │
│            verdict)                                                      │
├──────────────────────────────────────────────────────────────────────────┤
│ 8 ▸ Full data (6 tables)    ▸ How we know                                │
└──────────────────────────────────────────────────────────────────────────┘
```

### 3.1 The parts

1. **Meta** (13 px grey):
   - Line 1: screen title · stage word. No glyph.
   - Line 2: the scope line (section 1.4).
2. **Verdict**:
   - One sentence, ≤ 20 words, ≤ 2 numbers, no parentheses, at most one semicolon.
   - 30/38 type, weight 600.
   - Built in `screens.ts`.
3. **Scoreline**: ≤ 3 measures in a ruled strip with hairline dividers, not cards.
   - Each measure shows the hero number pair "you vs them" at 48 px, a label of ≤ 5 words, the state word with an arrow, and at most one honesty note at 13 px grey ("counts, not spend").
   - `kpis[0]` is the stage KPI.
   - A KPI whose value contradicts a finding on the same screen is deleted (example: "Always-on Google ads 10" next to "10 proven ads are off").
4. **What we found**: ≤ 3 findings. Each is one row:
   - The verdict chip.
   - One sentence of ≤ 25 words.
   - Up to 4 exemplar thumbnails (56 px tall), each with a one-line caption: brand · the number from the sentence · date.
   - Clicking a thumbnail opens `DetailModal` with the item and its source link.
   - A finding that names a specific item without its thumbnail fails the evidence test (section 4.3).
5. **Outliers**: one strip, ≤ 3 items (section 7). This is a first-class part, present on every screen whose channel has items.
   - On Website (one site per brand) it is replaced by nothing, not by an empty state.
   - On Proof & reputation the Reddit strip is "Most-discussed thread", not "Outlier" (section 6.8).
6. **What we recommend**: ≤ 3 recommendations, each ≤ 35 visible words:
   - **Title:** a verb plus a target, ≤ 8 words ("Restart the 10 stopped Google ads").
   - **Because:** one line with the single number, from the finding it answers.
   - **Meta line, plain text:** "Measure: <metric>, <today's value> today · <Impact> impact · <Effort> effort · <time to impact>".
   - **Brief** drawer (closed): How (`Move.do`), Where (channel), Why (mechanism). Only the Brief may hold boilerplate.
   - Each recommendation links "See the finding ↑" to its finding. No proof box, no card in a card.
7. **Proof**: one visual (a chart, a side-by-side or a gallery of ≤ 4), titled with the sentence it proves.
   - Leave it out when the outlier strip already proves the verdict (Ads, Social content).
8. **Full data** and **How we know**: two closed disclosures on one row.
   - **Full data** lists by name what it holds ("6 tables: …"), opens in place, and has its own table of contents.
   - **How we know** holds the screen's sources, the rules (outlier rule, "proven" rule, how a measure is made), the honesty notes, and once: "Impact and effort are Schbang's judgement."

Footer: none. "How we know" replaces both the screen source line and the global footer line.

### 3.2 Budgets per screen (default view, Full data and How we know closed)

| Element | Budget |
|---|---|
| Verdict | 1 sentence, ≤ 20 words, ≤ 2 numbers |
| Scoreline | ≤ 3 measures |
| Findings | ≤ 3 |
| Outliers | ≤ 3 items |
| Recommendations | ≤ 3, ≤ 35 visible words each |
| Proof visuals | ≤ 1 |
| Words, from meta line to the Full data row | ≤ 320 (today 650–1,305) |
| Numerals in that span | ≤ 30 (today 106–175) |
| Repeats of one number | ≤ 2 (verdict + its proof) |
| Framed surfaces (bordered boxes) | ≤ 10 (today 11–24) |
| Chips | ≤ 6: Strength/Gap/Risk only (today 9–68) |
| Badges per tile or card | ≤ 1 |
| Height at 1440 | ≤ 2,000 px (today about 3,240) |
| Height at 390 | ≤ 4,000 px (today about 6,370) |
| First creative or proof item at 390 | ≤ 1,700 px from the top |
| At 1440 × 900 without scrolling | meta, verdict, scoreline and the first finding |

---

## 4. Overview: the audit summary (60-second read)

### 4.1 Layout and height budget: ≤ 1,600 px at 1440, ≤ 3,400 px at 390

```
a. META      Overview · Audit summary
             Audit of Yoga Bar and 4 rivals across Instagram, Meta and Google ads, creators,
             Google search, AI answers, websites, 6 shopping apps and Reddit · captured 21–28 Dec 2026
b. VERDICT   You win shoppers who are already looking for you, and lose them earlier
             to louder, better-proved rivals and to empty shelf slots.                     ~150 px
c. JOURNEY   ┌ Discover ─────┬ Search ───────┬ Consider ─────┬ Buy ──────────┐
   STRIP     │ [Gap]         │ [Gap]         │ [Gap]         │ [Risk]        │
             │ 10% vs 53%    │ 34% vs 49%    │ 6% vs 45%     │ 22%, #1 of 5  │
             │ share of voice│ share of      │ ads with a    │ share of shelf│
             │ MuscleBlaze   │ search        │ proof line    │ 6 ranked      │
             │               │ MuscleBlaze   │ Whole Truth   │ listings out  │
             └───────────────┴───────────────┴───────────────┴───────────────┘     ~220 px
             (one row, hairline dividers, one rival per stage; the client accent marks "you")
d. OUTLIERS  Top 3 outliers this audit            [img] [img] [img]                  ~300 px
             each: brand · channel · "N× usual" · one line of what to learn · Copy / Double down / Fix
e. WHAT WE   1 Restock the 6 out-of-stock ranked listings, starting with #1 on Amazon   → Shelf
   RECOMMEND 2 Prove the protein claim on pack, product pages and ads                 → Proof
   THIS MONTH 3 Restart the 10 stopped Google ads; make variants of your proven ad    → Ads
             (one line each: title, because-line, "Open <screen>"; no metric box)          ~330 px
f. ▸ Rival scorecard (who beats you where)   ▸ How we know                             ~60 px
```

The heights plus gaps (5 × 64) come to about 1,500 px.

### 4.2 Rules

- **Verdict (pyramid top) is built from the stage verdicts:**
  - Template: `<Strength stages, in shopper words> ; <the problems that the top 3 recommendations fix, in shopper words>`.
  - Stage phrases come from a table in `screens.ts` keyed by `StageKey` and verdict. Discover/Gap = "lose them before they search", Consider/Gap = "to better-proved rivals", Buy/Risk = "to empty shelf slots", Search/Strength = "win shoppers who are already looking".
  - No rival names, no parentheses, ≤ 20 words, ≤ 2 numbers (0 in the demo; the strip carries the numbers).
  - Test: every stage named as a problem in `system.answer` has a recommendation in `system.top`, and each recommendation's stage is named in it.
- **Journey strip:**
  - One cell per stage, in journey order.
  - Each cell shows: the stage word, the chip, the stage KPI as "you vs them", the KPI label, and the single strongest rival at that stage (the leader on the stage KPI). Only "Rivals not tracked" is allowed when there is no rival value.
  - Stage chip: Risk if the stage has a blocker (`StageView.blocker`); otherwise Gap if the stage KPI is `behind` or `close`; otherwise Strength.
  - A stage where the client leads one screen and trails another uses the stage KPI's verdict, plus the line "Ahead on AI answers".
  - Each cell links to its screens.
  - At 390 the cells become a 4-row ruled list, about 280 px.
- **Top 3 outliers:**
  - The 3 highest `multiple` outliers across all channels (section 7.5), at most 1 per channel.
  - At least one rival ("Copy") and at least one client item ("Double down" or "Fix") when both exist.
  - Items flagged `unusual` (likes far above comments) are never on Overview.
  - Expected demo result *(spec calc)*:
    - RiteBite's top creator-tagged reel, 71.9K plays, 102× RiteBite's usual: Copy.
    - Yoga Bar's collab reel this week, 222.7K plays and 9,761 likes + comments, 64× your own posts' usual: Double down.
    - Yoga Bar's 332-day static Meta ad ("Pure 25g Protein. No Junk. No Bloat."), 28× your usual days live: Double down.
- **What we recommend this month:**
  - Pick one recommendation per stage, from the stages with the worst chips: Risk first, then Gap ordered by the ratio of you to leader on the stage KPI (lower first). Stop at 3.
  - Within a stage, take that stage's screen recommendation #1 (board order). Demo: Buy (Risk), Discover (Gap, 10% / 53% = 0.19), Consider (Gap, 6% / 45% = 0.13). Order by severity: Buy, Consider, Discover. Search (34 / 49 = 0.69) drops out, which matches the CMO's wish list.
  - **Do not duplicate the screen cards.** Overview shows a one-line form (title, because-line, "Open <screen>"). The screen holds the full recommendation and its Brief. The title words stay identical so the CMO sees one idea.
- **Behind clicks:**
  - Rival scorecard: today's "Different rivals beat you on different measures" table, plus the channel scoreboard and the rival profiles from Competitors.
  - How we know.
- **Deleted from Overview:**
  - The "Biggest leak" sentence: the strip shows it.
  - The 4 stage cards with question, summary line and sub-screen lines: replaced by the strip.
  - The 3 tall action cards: replaced by one-line recommendations.
  - The 5 repeats of 53% vs 10%: it now appears once, in the Discover cell.

### 4.3 The evidence rule (applies everywhere, Overview included)

**Any claim (verdict, finding, outlier, insight, evidence title) that names or implies a specific item shows that item inline.** That includes superlatives and ordinals ("longest", "top", "#1", "best", "most", "highest", "strongest", "only", "winning", "outlier") and named lists ("10 ads", "6 listings", "5 questions").

The item is shown as a thumbnail, with brand, the claim's number on it, dates (start and last seen, or captured) and a source link (Ad Library, Ads Transparency, Instagram post, AI answer, listing, SERP).

- A count claim shows up to 4 items, plus "See all N" (opens Full data filtered to them).
- Item kinds: `meta-ad`, `google-ad`, `ig-post`, `tagged-post`, `creator`, `ai-answer`, `serp-result`, `listing`, `reddit-thread`, `site-shot`.
- Test (`lib/insights/exemplars.test.ts`): for both the fixture and the served demo, every `FindingView.text`, `OutlierView` and `EvidenceView.claim` matching `/\b(longest|top|#1|best|most|highest|strongest|only|winning|outlier)\b|\b\d+ (ads|listings|questions|creators|posts|searches)\b/i` has `exemplars.length ≥ 1`. The first exemplar's number (days, plays, rank) appears in the text.
- Demo, 685-day claim: the finding reads "MuscleBlaze has kept 2 creatives live for 685 days, since 11 Feb 2025." It shows both creatives:
  - `1889890055163725` ("Helps In Optimal Functioning Of …", runs as 2 ads, `/demo/yogabar/meta/1889890055163725.jpg`).
  - `1302729857652675` ("Get It For Power-Packed Performance", runs as 3 ads).
  - The old text "has the longest-running ad: 685 days" is wrong (there are 2 creatives, 5 ads) and is replaced.

---

## 5. Creatives: dedupe, own page, honest "Proven"

### 5.1 Data (ingest, not the fixture)

- Add `image_hash?: string | null` to `MetaAdRow`, `GoogleAdCreativeRow`, `IgPostRow` and `IgWeekPostRow` in `lib/model/rows.ts`. It is the SHA-1 of the stored image bytes, in hex.
  - Compute it in `lib/ingest/media.ts` when an image is stored, and write it with the row.
  - Add a nullable column in a new `supabase/migrations/*` file.
  - Backfill the served demo in `scripts/build-demo-refresh.ts` by hashing the file under `public/`.
  - The fixture has no hashes; insights fall back to copy (5.2), so nothing golden moves.
- `lib/data/demo-live-dataset.test.ts`: every served `metaAds` / `googleAdCreatives` row with `image_path` has an `image_hash`.
- `lib/insights` stays pure (no file reads); it only reads `image_hash`.

### 5.2 Grouping rule (`lib/insights/creativeGroups.ts`, new, tested)

- **Same creative** = same `image_hash`, OR the same normalised title + body (lower case, whitespace collapsed, emoji kept), when the body is not empty. Groups are connected components (union-find), so A~B by image and B~C by copy gives one group.
- **Own page only:**
  - Meta uses `ownAds()` from `ads.ts` (`page_name === meta_page_name`).
  - Google uses the advertiser the brand row resolves to.
  - Retailer ads that mention a brand (Flipkart Minutes, Bigbasket, Swiggy Instamart, HyugaLife pages in the demo; read from `page_name`, never hard-coded) never appear under the brand's logo. They are counted in How we know: "20 more ads from retailers mention you; not counted as yours" *(spec calc: 3 + 8 + 2 + 7)*.
- **Product-feed (catalogue) ads** (`display_format === "DPA"`) fold into one card per brand: "Product-feed ads · 25 ads · N products". They never take part in "Proven", run-length outliers or "longest running". `DCO` (dynamic creative) counts as a real creative and is labelled "Auto-mixed".
- **Group fields:** `key`, `brandId`, `src`, `img` (the newest ad's image), `t` (caption = title, else the first line of body, ≤ 70 characters; never the page name; unreadable → "Product-feed ad"), `ads` (count: "runs as N ads"), `ids`, `days` (max days live), `start` (earliest `start_date`), `lastSeen`, `format` (plain word), `catalogue: boolean`, `link` (Ad Library URL of the longest-running ad in the group).
- **Proven creative** = own page, not product-feed, active, live ≥ 90 days, counted per group. This replaces "Top performer" everywhere. The gallery header says the rule once: "Proven = your own ad, not a product-feed tile, live 90+ days."
  - Demo *(spec calc)*: Yoga Bar 1 (the 332-day static); Whole Truth 7; MuscleBlaze 19; RiteBite 1; True Elements 0.
  - Distinct creatives: Yoga Bar's 70 own-page ads are 50 distinct creatives; MuscleBlaze's 30 are 23; RiteBite's 117 are 17.

### 5.3 Where it applies

- **New view:** `Dashboard.creativeGroups: CreativeGroupView[]` (not a golden key). Every client-facing gallery reads it: the Ads Meta and Google grids, the Ads "Top ads" strips (`AdIntel.tsx`), Social content's post grid (Instagram groups by `image_hash`, else shortcode, which are distinct already), the Competitors/Proof "rival's best creatives" and the `DetailModal` "Compare with competitors".
- **`items` is a golden key: `buildItems()` in `creatives.ts` is not changed.** `d.items` stays in the view model for the golden test and for `DetailModal` lookups by id. No gallery renders `d.items` directly any more.
- **`adintel.ts`:**
  - `buildMeta` / `buildGoogle` top-N (about line 269) pick from groups (own page, not catalogue, sorted by days) so no two tiles share a group.
  - The longevity insight (about line 239) returns `exemplars` (the groups at `longestDays`) and the text "<brand> has kept <n> creative(s) live for <days> days, since <date>".
  - `adIntel` is not golden; check with `npm test`.
- **Gallery caps:**
  - Default 4 tiles: one row at 1440, 2×2 at 390.
  - "See all N distinct creatives (M ads)" opens the full grid in Full data, default sort "Proven first, then days live", with a filter chip row for brand only.
- **One badge per tile:** days live ("332 days"). The format and "runs as N ads" go in the caption line under the image, never as pills over it. No "Top performer" pill anywhere.
- **Images:**
  - Fixed aspect-ratio boxes (4:5 for Meta and Instagram, 16:9 for Google) with the paper colour and a 1 px hairline while loading; never an empty grey tile.
  - `loading="lazy"` and `decoding="async"`, with `width` and `height` set.
  - Optional P3: `scripts/build-thumbs.ts` writes 480 px WebP derivatives next to the originals, used when present.

### 5.4 Count reconciliation (CMO P1)

The Ads scope line or the scoreline note reconciles the three counts once: "132 active in the Ad Library · we sampled 70 of your own ads · 50 distinct creatives". The words "70 ads sampled" and "90 ads shown" are removed from the surface; they live in How we know.

---

## 6. Per screen: governing message, findings, outliers, recommendations, budget, moved or deleted

Format for each screen:
- **V:** the verdict (demo).
- **K:** the scoreline (≤ 3).
- **F:** the findings, with chip and exemplars.
- **O:** what the outlier strip shows (demo, *spec calc*).
- **R:** the recommendations.
- **P:** the proof visual.
- **Move / Delete:** what leaves the default view.

Word budget is 320 per screen unless stated.

### 6.1 Social content (`content`, Discover)

- **V:** "Whole Truth took 49% of this week's engagement; your best post was a collab reel at 64× your usual."
- **K:**
  - Share of engagement, own posts: 3% vs Whole Truth 49%.
  - Own posts this week: 3 vs 5.
  - Stories live at capture: 1 vs 15, with the note "captured 22 Dec" in IST. The UTC timestamp goes.
- **F:**
  - [Gap] Whole Truth's week rests on one reel: 227K plays, 6,247 likes + comments. Exemplar: the reel.
  - [Strength] Your collab reel drew 222.7K plays, 64× your own posts' usual. Exemplar: the reel, labelled "collab".
  - [Gap] Stories 1 vs 15 at capture.
- **O:**
  - Yours: the collab reel, 64×, Double down.
  - Whole Truth's reel, 9.5×, Copy.
  - RiteBite's reel, 339×, appears with the flag "likes far above comments: reach may be paid; public data can't show why". It is shown on this screen but never on Overview.
- **R:**
  1. Make 2 more collab reels with the same format this month.
  2. Reply to Whole Truth's winning reel with your own take.
  3. Run a daily story sequence.
- **Delete:** the "Post 2 carousels a week" recommendation. It rests on a 2-post sample, and the rule in section 9 bans recommendations on samples under 3.
- **P:** none (the outlier strip proves the verdict).
- **Move to Full data:** format medians, post-by-post grid (deduped), comment pulse, day-of-week chart, "Your top posts vs your median".
- **Delete:** the KPI "Engagement vs last week, Not measured, +33%" (it read as fake), and the "Image not captured" placeholders. A post without an image is listed by caption in Full data only.

### 6.2 Ads: Meta & Google (`ads`, Discover)

- **V:** "MuscleBlaze keeps 19 proven creatives running; you keep 1, and 10 of your proven Google ads are off."
- **K:**
  - Proven Meta creatives: 1 vs 19.
  - Google ads live, last 7 days: 4 vs 36.
  - Active Meta ads: 132 vs 861, note "Ad Library count; counts, not spend".
- **F:**
  - [Gap] MuscleBlaze has kept 2 creatives live for 685 days, since 11 Feb 2025. Exemplars: both, with copy and landing page.
  - [Risk] 10 of your Google ads that ran 90+ days stopped; the last on 2 Dec 2026. Exemplars: 4 of the 10, with headline, days served and last shown, plus "See all 10".
  - [Gap] 25 of your 70 own Meta ads are product-feed tiles; your one proven real creative is the 332-day static.
- **O:**
  - Yours: 332 days, 28× your usual 12 days, Double down. Learn: "static image, a number-led hook (25g protein), a 'no junk' claim".
  - MuscleBlaze: 685 days, 4.9× its usual 140, Copy. Learn: "health-benefit checklist hook, auto-mixed format".
  - RiteBite: 98 days, 3.9×, Copy. Learn: "carousel, flavour-led".
  - Whole Truth: none. Say so in one line: "Whole Truth has no outlier: its ads run about 73 days as a rule". Its consistency is the pattern.
- **R:**
  1. Restart the 10 stopped Google ads this week.
  2. Make 3 variants of your 332-day static ad.
  3. Judge new Meta ads by days live, not launches. Because: RiteBite launched most of its ads in 30 days; MuscleBlaze keeps 19 for 90+.
- **P:** none (outliers plus findings prove it).
- **Move to Full data:** the hook heatmap, the format and destination table, the 5 brand profile cards, the voice-vs-search chart (it goes to SEO), the full deduped Meta and Google grids, offers and hooks in Google copy, Google by platform and age.
- **Delete:**
  - The "Always-on Google ads" KPI: it contradicted "off".
  - The "Match MuscleBlaze's creative volume" recommendation: it is a parameter at 861 ads.
  - "Add Clean label to your Google copy": the proof recommendation lives on Proof & reputation only, and the second "Clean label" figure (Meta 6% vs 32%) moves to Full data with its own label.
  - The "One of MuscleBlaze's ads" caption beside the bar chart.

### 6.3 Influencers (`infl`, Discover)

- **V:** "RiteBite's lead in creator plays is one reel: 72K of its 85K plays. True Elements spreads wider."
- **K:**
  - Plays on creator-tagged posts: 46K vs RiteBite 85K.
  - Tagged posts disclosed as paid: 0 vs 2.
  - Good-fit creators not yet posting for you: 19.
- **F:**
  - [Gap] RiteBite's 85K plays: 84% from one creator reel (exemplar: the reel, creator, followers).
  - [Gap] You have no disclosed paid posts; True Elements has 2.
  - [Strength] 19 good-fit creators already post in your category. Exemplars: the top 3 by fit score, each with avatar, followers and best reel.
- **O:**
  - RiteBite's reel, 102×, Copy. Learn: creator, format and topic read from the caption and hashtags.
  - MuscleBlaze, 18×, Copy.
  - Yours, the top one by multiple, if ≥ 3×.
- **R:**
  1. Sign the top 3 good-fit creators this month (named, with fit score out of 100).
  2. Brief one label-read reel with a creator.
  3. Start a small disclosed creator programme.
- **Logic rule (tested):** a recommendation of the form "do what <rival> does" on measure M is suppressed when the client already matches or leads the rival on M. That kills "Brief fitness & gym creators the way RiteBite does" (you 15 of 21 vs RiteBite 12 of 21).
- **P:** the 3 creator cards (in finding 3; no separate visual).
- **Move to Full data:** every creator with filters, brand creator numbers, creators shared with a rival, the niche cards (each creator appears in one niche only, the best-scoring), "how niches are scored".
- **Delete:**
  - The off-topic second sentence "MuscleBlaze leads Discover overall".
  - The triple "Tap first" tags, the green "untapped" pills, and the "You" pills on rows (the client accent marks the row).
  - "fit 87" becomes "fit score 87 of 100".

### 6.4 SEO & search (`seo`, Search)

- **V:** "MuscleBlaze owns 49% of brand searches to your 34%; your brand search is growing fastest, up 238% in a year."
- **K:**
  - Share of search, 12-month average: 34% vs 49%.
  - Searches with no brand in Google's top 3: 5, 155K a month.
  - "whey protein" (450K a month): not on page 1.
  - Pick one definition of share of search (12-month average) and use it in the verdict, the KPI, the chart key and every sentence. The monthly line in the chart is labelled "by month".
- **F:**
  - [Gap] Share of search 34% vs 49%.
  - [Strength] Brand search up 238% a year, the fastest of the 5.
  - [Gap] 5 open searches, 155K a month; "rolled oats" alone 90.5K. Exemplar: the top 3 results for "rolled oats" (domain, title).
- **O (rule for search, section 7.3):** keywords at ≥ 3× the median monthly volume of measured keywords (median 8,100, so ≥ 24,300) where no tracked brand is in the top 3 ("Fix", open) or a rival holds #1 ("Copy"). Up to 3, by volume.
- **R:**
  1. Build a "rolled oats" page that answers the top questions.
  2. Build a "whey protein" page.
  3. The next open search by volume.
- **Delete:** "Close the branded-search gap": it is an outcome, not an action.
- **P:** one 12-month share-of-search line chart, you vs the leader, with the legend showing the same 12-month averages as the KPI.
- **Move to Full data:** the 5-tier keyword breakdown, who ranks and why, sites that hold page one, breakout searches, regions, content ideas, the voice-vs-search chart (from Ads).
- **Delete:**
  - The Keyword Planner import instructions: they move to the admin README.
  - "Les Binet …", "Voice minus search".
  - "Category searches reached 0.4%" from the scoreline: it moves to Full data with "Estimate".
- **Keyword counts:** one figure only, "96 of 154 keywords measured", in How we know.

### 6.5 AI visibility (`ai`, Search)

- **V:** "AI names you in more answers than any rival, 13 of 24, but ChatGPT names you in only 3 of 8."
- **K:**
  - Answers naming you: 13 of 24 vs Whole Truth 10.
  - ChatGPT answers naming you: 3 of 8 vs Whole Truth 4.
  - Questions every engine answers without you: 3.
- **F:**
  - [Strength] 13 of 24.
  - [Gap] ChatGPT 3 of 8. ChatGPT has the largest share of AI chatbot referrals in India (StatCounter); the number comes from `aiPlatformShare`, latest full month.
  - [Gap] 3 questions every engine answers without you. Exemplar: the actual answer excerpt for "Healthy snack brands in India with no preservatives", with the rivals it names highlighted and the engine shown.
- **O (rule, section 7.3):**
  - Questions where all engines leave you out ("Fix").
  - A rival named by every engine on a question you miss ("Copy").
  - Each shows the answer excerpt.
- **R:**
  1. Win "Healthy snack brands in India with no preservatives".
  2. Win "Best plant protein powder brands in India".
  3. Get onto the 2 sites ChatGPT cites most (from `cited_domains`).
  - The "Why" boilerplate ("Answer engines name the brands on the pages they cite") appears once, in the Brief of recommendation 1.
- **P:** the ChatGPT answer that leaves you out (in finding 3).
- **Move to Full data:** question by question, the per-engine scorecards, the source list, brands AI recommends that you don't track, the chatbot share table.
- **Delete:** "MuscleBlaze leads Search overall on share of search". No 8 or 9 px text.

### 6.6 Website (`web`, Consider)

- **V:** "Your site hides the product: a pop-up covers the first screen and listings show no products above the fold."
- **K:**
  - Products in the first screen of listings: Fails (2 of 4 rivals pass).
  - Product details Google can read (was "schema score"): 58 vs 92.
  - Mobile speed, home page: 80 vs 86.
  - Use one speed figure only. The verdict and findings never quote the "all tests averaged 72 vs 74" figure, which moves to Full data with its label.
- **F:**
  - [Risk] A notification prompt covers the first screen on mobile. Exemplar: the site shot.
  - [Gap] Listings show no products in the first screen; 2 of 4 rivals pass. Exemplar: your shot next to the best rival's.
  - [Gap] Product details Google can read: 58 vs 92.
- **O:** none (one site per brand); the strip is omitted.
- **R:**
  1. Move the pop-up off the first screen.
  2. Put products in the first screen of listings.
  3. Add ratings, FAQs and breadcrumbs to page code.
- **P:** side-by-side mobile first screen, yours vs the best rival (from `siteShots`).
- **Move to Full data:**
  - "For your web team: 18 more fixes" as a table with a "Copy as list" button. LCP, INP, CLS, fetchpriority and JSON-LD live there only.
  - The schema dot matrix, the four-part SEO audit, Core Web Vitals, catalogue, tools detected.
- **Delete:** "fronts", "Fronts behind rivals 5 of 6", "Technical SEO front", "like for like" in labels (the rule goes to How we know).
- **Word budget:** 280.

### 6.7 Proof & reputation (`comp`, Consider; renamed from "Competitors")

- **Name:** `SCREEN_TITLES.comp` becomes "Proof & reputation". The key `comp` stays, so deep links and the golden `comp` key are untouched. The rival profiles, head-to-head and side-by-side move to Overview's "Rival scorecard" drawer, which makes the screen name match what it contains.
- **V:** "Shoppers doubt your protein claim; Whole Truth proves its claims in 45% of its Google ads, you in 6%."
- **K:**
  - Google ads with a proof line: 6% vs 45%.
  - Reddit, protein and label claims: "mostly negative, net −80 of 100", with the note "public opinion, not verified".
  - Reddit, freshness and expiry: its net figure, with the same note.
- **Proof-line rule fix:** "patented" is a brand's own claim, not proof. Split the `proof` theme in `gads.ts` (about line 136) into "Tested / certified" (`tested|certified|trustified|lab|third-party`) and "Own claim" (`patented|trusted by`). `gads` is not golden. If any golden key moves, keep the old regex for that key and add the new theme for display. The 6% figure will change; the verdict reads it from data.
- **F:**
  - [Gap] Proof lines 6% vs 45%. Exemplars: one Whole Truth proof ad with its full copy (the full headline and description, never truncated), and your best proof-line ad.
  - [Risk] The most-upvoted thread about you doubts the protein claim. Exemplar: a quote of ≤ 25 words, community, upvotes and date, linked to the thread. No username.
  - [Risk] Freshness complaints (themes from `reddit.ts`).
- **O:** Reddit is not a statistical channel here (7 threads). Show "Most-discussed thread", labelled as such, not "Outlier".
- **R:**
  1. Publish batch lab reports on pack, product pages and ads.
  2. Guarantee shelf life on shake deliveries.
  3. Answer threads from a named brand account.
  - The "Threads are what shoppers read" boilerplate goes once, into a Brief.
- **P:** the thread quote next to the Whole Truth proof ad (in findings 1 and 2).
- **Move to Full data:** every Reddit thread, the theme table, rival profiles (to Overview), the rival's best creatives.
- **Theme shares:** show "threads mentioning" as counts ("Taste: 3 of 7 threads"), not overlapping percentages that sum past 100.

### 6.8 E-com & quick commerce (`shelf`, Buy)

- **V:** "You lead the protein-bar shelf, but 6 ranked listings are out of stock, including your #1 on Amazon."
- **K:**
  - Share of shelf: 22%, #1 of 5 tracked.
  - Ranked listings out of stock: 6 vs best rival 0.
  - Top-3 slots for muesli: 1 of 18 vs Kellogg's 17. Kellogg's carries the note "not tracked".
  - **Honesty:** wherever "#1 of 5 tracked" appears, add "untracked brands hold <x> of top-3 slots" in How we know and in the KPI note.
- **F:**
  - [Risk] 6 ranked listings could not be bought, including #1 for "protein bar" on Amazon. Exemplars: the listing thumbnails (today's block, kept as the model for every screen).
  - [Strength] You hold 39% of the protein-bar shelf.
  - [Gap] Muesli 1 of 18, peanut butter 0 of 18.
- **O (rule, section 7.3):**
  - Ranked top-3 listings out of stock ("Fix").
  - Listings at ≥ 3× or ≤ ⅓ of their search's median price per 100 g ("Copy" or "Fix").
  - Listings with ≥ 3× their search's median rating count.
  - Demo: the out-of-stock top-3 listings only; rating counts have no outlier.
- **R:** as today: restock the #1 protein bar listing on Amazon; win a top-3 muesli slot; test a top-3 push for peanut butter.
- **P:** the out-of-stock thumbnails (in finding 1).
- **Move to Full data:** price per 100 g table (with its scope in the title: "protein bar searches, median listing"), ratings table, platform split, quick vs e-commerce, untracked shelf rivals.
- **Delete:** 8 and 9 px text. The "a" glyph for Amazon becomes the platform logo from `platform-icons.ts`.

---

## 7. Outliers: `lib/insights/outliers.ts` (new, generic, tested)

### 7.1 The rule (one line on screen)

> **Outlier = at least 3× the brand's usual (median) result and in the top quarter of all brands' items, among brands with 5 or more items.**

- **Floor** = the 75th percentile (`OUTLIER_FLOOR_Q`) of the metric over every brand's items in that channel, pooled. A brand with a tiny usual (60 plays) cannot turn a result that is ordinary across brands (1,093 plays) into an "18× usual" outlier. Shelf ratings are grouped by search, not brand, and keep their own rule without the floor.

- **Usual** = the median of the metric over that brand's items in that channel's sample (`median` from `format.ts`).
- **Eligible brand:** n ≥ 5 items and median > 0. Brands below show nothing, and How we know says "MuscleBlaze: 1 post this week, too few to call".
- **Strength:** `strong = true` when the robust z-score on log values is also ≥ 3: z = (ln(1+v) − median(ln(1+x))) / (1.4826 · MAD). This is shown only in How we know ("strong outlier"). It sorts ties and never filters.
- **Per brand,** keep outliers ordered by `multiple`. A screen shows at most 3: the client's top one (if any), then rivals' top ones by multiple, 1 per brand.
- **Kind:**
  - `copy`: a rival, the metric is good.
  - `double-down`: the client, good.
  - `fix`: the client, a bad pattern-break, from the channel rules (out-of-stock at a top-3 rank, a question every engine misses).
- **Flags** (shown as 13 px text, not chips):
  - `collab`: an Instagram collab, compared with the brand's own posts' median.
  - `unusual`: from `week.ts` `isUnusual()`, imported, not copied. Text: "likes far above comments: reach may be paid; public data can't show why". Never on Overview.
  - `small-sample`: 5 ≤ n < 8.
- **Do not change `week.ts`.** Its outlier list feeds `Dashboard.week` and the golden keys rely on its rule. The new module imports `isUnusual` and `median` and adds its views alongside.

### 7.2 API

```ts
// lib/insights/outliers.ts
export const OUTLIER_MULTIPLE = 3;
export const OUTLIER_MIN_N = 5;
export const OUTLIER_FLOOR_Q = 0.75;
export const OUTLIER_RULE = "Outlier = at least 3× the brand's usual (median) result and in the top quarter of all brands' items, among brands with 5 or more items.";

export interface OutlierHit<T> { item: T; brandId: string; value: number; usual: number; multiple: number; n: number; z: number; strong: boolean }

/** Generic: per-group outliers by the 3× median rule. Pure, no brand names. */
export function findOutliers<T>(items: T[], opts: {
  groupOf: (t: T) => string | null;        // brand id; null = skip
  valueOf: (t: T) => number | null;        // null / negative = skip
  baseOf?: (t: T) => boolean;              // items that form the median (default all); collabs are not in the base
  minN?: number; multiple?: number;
}): OutlierHit<T>[];

/** Channel adapters → OutlierView[]. Each is a pure function of Dataset (+ creativeGroups). */
export function buildOutliers(ds: Dataset, groups: CreativeGroupView[]): OutliersView;
```

### 7.3 Channel adapters (metric, base and "item")

| Channel | Item | Metric | Base for "usual" | Screen |
|---|---|---|---|---|
| Instagram posts this week | `igWeekPosts` | likes + comments (hidden likes = 0) | the brand's own non-collab posts this week | content |
| Reels | `igWeekPosts` with format reel | plays | the brand's own reels | content (merged with posts: the same item appears once, under its higher multiple) |
| Meta ads | creative group (section 5), own page, not product-feed, active | days live | the brand's groups | ads |
| Google ads | creative group from `googleAdCreatives` | `served_days` | the brand's groups | ads |
| Creator-tagged posts | `taggedPosts` with plays > 0 | plays | the brand's tagged videos | infl |
| AI answers | question | rule: all engines omit the client while the client is named in ≥ 50% of answers overall → `fix`; a rival named by every engine on that question → `copy`. `multiple` = engines naming the rival / engines naming the client (∞ shown as "every engine, you in none") | the client's overall mention rate | ai |
| Search rankings | keyword with volume | monthly volume ≥ 3× the median of measured keywords, AND (no tracked brand in the top 3 → `fix`, or a rival at #1 → `copy`) | all measured keywords (a category base, not per brand: say so in the rule line) | seo |
| Shelf listings | `shelf` row | (a) top-3 rank and not available → `fix`; (b) price per 100 g ≥ 3× or ≤ ⅓ of that search's median; (c) `rating_count` ≥ 3× that search's median | per search (query), all brands | shelf |

Non-brand bases (AI, search, shelf) state their own rule line, from a `RULE_BY_CHANNEL` table. Example: "Outlier = a search at least 3× the typical keyword's volume that no brand owns".

### 7.4 "What to learn" line (why it likely worked)

Built from attributes present on the item, never guessed:
- format (reel, carousel, static, auto-mixed);
- hook (`hookStats` / the Google theme regexes from `adintel.ts` and `gads.ts`: price, protein number, taste, gut, proof);
- an offer (₹ or % in the copy);
- the creator (handle and followers, from `creators` / `prospects`);
- music (original audio or not);
- collab partner;
- topic (top hashtag, or the Reddit theme).

Template: `Likely why: <lead>; <trait 2>; <trait 3>.` followed by the fixed honesty note in How we know: "Public data shows what ran and how long, not why; these are the traits it has." The lead is format plus who (creator handle, size band, followers and plays ÷ followers when 2× or more; collab partner; paid flag; "run as N ads"). Then, most specific first: the caption's opening words quoted (`opens “Count your reps.”`; first sentence up to 8 words, else 6 words and "…"; nothing that names a tracked brand), offer or price words as written (`code MAX20`, `“20% off”`, `the price ₹199`), and topic words the hook rules find (`topic words: 31g protein, gym, #NationalMathematicsDay`). With nothing past the lead: `Likely why: <lead>; no other clear trait in public data.` No two outliers share a line (`distinctLearn`: a repeat takes its next trait, else names its own number). Implemented in `whyTraits` / `whyLine` in `lib/insights/outliers.ts`.

### 7.5 View-model types (add to `lib/model/dashboard.ts`; none are golden)

```ts
export type Verdict = "strength" | "gap" | "risk";
export type ExemplarKind = "meta-ad" | "google-ad" | "ig-post" | "tagged-post" | "creator" | "ai-answer" | "serp-result" | "listing" | "reddit-thread" | "site-shot";

/** The item behind a claim. Scraped copy sits under `title` / `t` (free-text keys for the genericity test). */
export interface Exemplar {
  kind: ExemplarKind;
  id: string;                 // ad_archive_id, creative_id, shortcode, listing url, …
  brand: string;              // BrandRow.short, or the platform brand for untracked shelf rows
  img: string | null;         // local path only; never a CDN URL
  title: string;              // caption: ad headline / first line / question / listing name
  num: string;                // the claim's number on the item: "685 days", "71.9K plays", "#1, out of stock"
  date: string;               // "since 11 Feb 2025" / "posted 22 Dec" / "captured 22 Dec"
  link: string | null;        // Ad Library / Transparency / post / answer / listing / thread
  variants?: number;          // "runs as N ads"
}

export interface FindingView {
  id: string;                 // "ads.proven"
  verdict: Verdict;
  text: string;               // ≤ 25 words, one idea
  kpiId?: string;             // the KPI it rests on (say-it-once: the UI never repeats the KPI value)
  exemplars: Exemplar[];      // ≤ 4 shown; `more` = total when a count claim
  more?: number;
  note?: string;              // honesty label in plain words
}

export interface OutlierView {
  id: string;
  channel: "posts" | "reels" | "meta" | "google" | "tagged" | "ai" | "search" | "shelf";
  kind: "copy" | "double-down" | "fix";
  isClient: boolean;
  item: Exemplar;
  metric: string;             // "days live", "plays", "likes + comments"
  value: string; usual: string; multiple: number; multipleLabel: string; // "28× usual"
  n: number; strong: boolean;
  flags: ("collab" | "unusual" | "small-sample")[];
  learn: string;              // "Likely why: static image, number-led hook, 'no junk' claim."
}

export interface OutliersView { rule: string; byScreen: Partial<Record<ScreenId, OutlierView[]>>; top: OutlierView[]; tooFew: string[] }

export interface CreativeGroupView { key: string; brandId: string; brand: string; src: "meta" | "google" | "ig"; img: string | null; t: string; ads: number; ids: string[]; days: number | null; start: string | null; lastSeen: string | null; format: string; catalogue: boolean; proven: boolean; link: string | null }
```

Extend the existing types (all optional, so old tests compile):
- `EvidenceView`: `exemplars?: Exemplar[]`.
- `ScreenView`: `audit: { scope: string; dates: string }`, `verdict: string` (alias of `answer`; keep `answer` for existing tests), `findings: FindingView[]`, `outliers: OutlierView[]`, `outlierRule: string | null`, `howWeKnow: string[]`.
- `ActionView`: `findingId?: string`, `because: string`.
- `SystemView`: `audit`, `outliers: OutlierView[]`, and `stages[].verdict: Verdict`.
- `Dashboard`: `creativeGroups`, `outliers`.

### 7.6 Tests (`lib/insights/outliers.test.ts`, `creativeGroups.test.ts`)

- `findOutliers` on synthetic data:
  - n < 5 gives none;
  - median 0 gives none;
  - exactly 3× is included;
  - collab items are excluded from the base but can be hits;
  - the result is deterministic and sorted by multiple, then by id.
- Genericity: rename the client and a rival in a cloned fixture. Outputs keep the same shape and no old name survives outside free-text keys (reuse the helper in `golden.test.ts`).
- On the fixture: every `OutlierView.multiple ≥ 3`; each screen has ≤ 3; `top.length ≤ 3`; no `unusual` in `top`; every outlier `item.img` exists under `public/` or is null for AI and search.
- On the served demo (shape-only checks, per AGENTS.md): no gallery group shares an `image_hash` or a normalised title + body with another group of the same brand; no client group's `page_name` differs from `meta_page_name`; no catalogue group is `proven`.
- `week.test.ts` and `golden.test.ts` unchanged and passing.

---

## 8. Visual system: "The Boardroom Brief"

One calm, editorial page per screen: paper, ink, generous space, big honest numbers, one accent, and real creatives as the proof. It replaces system-spec section 6.

### R1 Element budget
See section 3.2 (screens) and 4.1 (Overview).

### R2 Type (Sora; Montserrat for the wordmark only; weights 400 and 600 only; `font-variant-numeric: tabular-nums` on every number)

| Token | Desktop | ≤ 600 px | Use |
|---|---|---|---|
| `--fs-hero` / `--lh-hero` | 48 / 52 | 36 / 40 | scoreline numbers, the journey strip number |
| `--fs-verdict` | 30 / 38 | 24 / 30 | the verdict |
| `--fs-section` | 20 / 28 | 18 / 26 | part titles ("What we found"), proof titles |
| `--fs-body` | 16 / 26 | 16 / 24 | findings, recommendation titles and because-lines, tables |
| `--fs-label` | 13 / 18 | 13 / 18 | meta line, scope line, KPI labels, captions, honesty notes |
| `--fs-foot` | 12 / 16 | 12 / 16 | axis ticks and How we know only; ≤ 15% of words (today 57%) |

- No 8, 9, 10, 11, 14 or 18 px anywhere in screens.
- 6 sizes in total; ≤ 5 on any one screen.
- Prose measure ≤ 68ch.
- Sentence case; no all-caps eyebrows.

### R3 Colour

- **Base:** paper `#F6F5F2` (page), surface `#FFFFFF` (cards), ink `#0B0A0B`, secondary text `#5E5E5E` (one grey only), hairline `#E6E4DF`.
- **Client accent** (`--client`, from `brand_colors`): marks "you" only, as a bar fill, a 3 px underline under the "you" number, or a dot before the brand name. Never text, never a background behind text.
- **Rivals:** one slate `#3E4A56` for every rival series, told apart by logo and direct label, not hue. The 6-hue brand palette and the 4 extra Meta format colours are retired. Heatmaps (in Full data only) use one hue.
- **Verdict chips** (the only filled colour on a screen):
  - Strength: text `#0B5A23` on `#E8F4EC`.
  - Gap: text `#7A4B00` on `#FBF0D9`.
  - Risk: text `#B42318` on `#FBEAEA`.
  - Each chip has a 12 px glyph (↑, ↔, !) and its word.
- **State words:** "Ahead ↑" and "Behind ↓" use the same three text colours, no fill.
- **Schbang orange `#FF6428`:** the wordmark and the focus ring only. Not data, not chips, no CTA buttons.
- **Contrast:** body text ≥ 4.5:1 on paper and surface (`#5E5E5E` on `#F6F5F2` passes).

### R4 Spacing (8-pt; tokens only, no inline gap or radius values in new or touched components)

- Scale: `--sp-1` 4, `--sp-2` 8, `--sp-3` 16, `--sp-4` 24, `--sp-5` 40, `--sp-6` 64, `--sp-7` 96. This replaces the old 4-pt scale names. Map old uses in `globals.css` once.
- Between template parts: 64 desktop, 40 mobile.
- Inside cards: 24 desktop, 16 mobile.
- Max content width 1,080 px, left-aligned single column.
- The 12-column grid is used only for the 3-up recommendations, the outlier strip and galleries.

### R5 Surfaces

- **One card:** white, 1 px hairline, radius 12, padding 24, no shadow.
- **Cards are used only for** outlier items, recommendations and gallery tiles.
- **On the paper, separated by a hairline and a title:** the scoreline, findings, proof, the journey strip and Full data.
- **Never a card inside a card.** The proof box inside the action card is deleted.
- **Radii:** 12 (cards), 8 (images), 999 (chips and the segmented toggle). These 3 replace 14.
- **Removed:** dark panels in content, coloured side bars, gradients, glass.

### R6 Recommendations
Section 3.1 item 6. On mobile each recommendation is ≤ 220 px tall (today about 500).

### R7 Tables and charts

- **Table:** used when comparing ≥ 3 brands on ≥ 3 measures, in Full data only.
- **Horizontal bars:** one measure across brands, ≤ 5 rows, sorted, values right-aligned, "you" in the accent.
- **Rows:** default ≤ 7, then "Show all N".
- **Cells:** no chips inside table cells.
- **Titles:** every chart is titled with the sentence it proves.

### R8 Galleries
Section 5.3: ≤ 4 tiles, 1 badge, the caption is the copy, deduped, own page.

### R9 Evidence
Section 4.3.

### R10 Outliers
Section 7. The strip is a 3-up row of cards. Each card holds:
- the image (4:5);
- one badge, the multiple ("28× usual");
- the caption line "<brand> · <metric value> · <date>";
- the learn line;
- the kind as a 13 px word ("Copy", "Double down", "Fix");
- for the client's own items, a 3 px accent rule on top.

### R11 Honesty labels

- "Estimate", "Sample of 30", "Public opinion, not verified", "counts, not spend" and "not tracked" are 13 px grey text next to the number they qualify, never pills.
- The capture date appears once per screen, in the scope line.
- Sources live in How we know.
- "Not measured" as a chip label is retired. When the client has a value but rivals do not, the state word is "Rivals not tracked". When nothing is measured, the measure is not shown on the surface.

### R12 Mobile (390)

- The verdict is ≤ 4 lines.
- The scoreline becomes a 3-row ruled list (about 180 px).
- The journey strip becomes a 4-row ruled list.
- Outliers sit in a horizontally scrolling row of 1.2 cards, with a visible edge, inside the block. The page itself never scrolls sideways.
- Galleries are 2 columns, max 4 tiles.
- No horizontal page overflow (`scrollWidth === 390`).

### R13 Remove from the client view

- "Not connected yet: Sentiment & CSAT" in the sidebar.
- The 4-dash stage glyph.
- The duplicate "Data as of" pill.
- The hidden ", Discover stage" suffix in sidebar link text: use `aria-describedby` with the stage, or nothing.
- The global footer source line.
- Inline 11,000 px "More detail" expansions: Full data opens with its own table of contents, and each table inside is closed by default.

### Kit changes (`components/dashboard/kit/`)

| Component | Change |
|---|---|
| `ScreenFrame` → `AuditFrame` | Meta line, scope line, verdict; no Live pill, no footer |
| `KpiRow` → `Scoreline` | Ruled strip, ≤ 3, hero numbers, state words |
| new `FindingList` | Chip, text, exemplar thumbs (opens `DetailModal`) |
| new `OutlierStrip` | R10, rule line, empty → omitted |
| `ActionCard` → `Recommendation` | Title, because, meta line, Brief drawer; Overview variant is one line |
| `JourneyMap` → `JourneyStrip` | One row, 4 cells, one rival per stage |
| `Evidence` | Holds the one proof visual; renders `exemplars` |
| `MoreDetail` → `FullData` + new `HowWeKnow` | Closed; list contents by name |
| `StageChip`, `StateChip` | `StageChip` becomes a word in the meta line; `StateChip` becomes `VerdictChip` (Strength / Gap / Risk) plus a `StateWord` text helper |

---

## 9. Copy rules (copywriting, copy-editing)

- **Consultant voice:**
  - "We audited …", "We found …", "We recommend …" (the "we" is Schbang).
  - No sales CTAs, no "Brief Schbang" or "Ask Schbang", no mailto links on screens.
- **Plain English, one idea per sentence, ≤ 20 words a sentence:**
  - The verdict has no parentheses and at most one semicolon.
  - Findings are 1 sentence.
- **Numbers always carry units:** "days", "a month", "of 24 answers", "plays", "% of its Google ads". A ratio says what it compares: "28× your usual days live", not "28×".
- **Banned on the surface** (allowed in How we know only where noted):
  - "share of voice = …" formulas;
  - "Les Binet";
  - "schema score" → "product details Google can read";
  - "fronts";
  - "Technical SEO front";
  - "Catalogue" / "Dynamic" → "product-feed ad" / "auto-mixed ad";
  - "net −80" alone → "mostly negative (net −80 of 100)";
  - "fit 87" → "fit score 87 of 100";
  - "Not measured" with a value;
  - "Top performer";
  - "like for like" (How we know only);
  - "Keyword Planner" instructions (admin only);
  - "LCP", "INP", "CLS", "fetchpriority", "JSON-LD", "H1" (Full data web-team table only).
- **A term is glossed the first time it is used on a screen:** "share of voice (your ads and posts as a share of all five brands')". The gloss text comes from `KpiView.gloss`.
- **Recommendations:**
  - A verb, a target and a timeline: "Restart the 10 stopped Google ads · days".
  - The timeline comes from `TIME_BY_FAMILY`.
  - No calendar deadline is invented.
  - No recommendation rests on fewer than 3 items (`smallSample` suppresses it).
- **Off-topic sentences are banned:** a screen's text never states another screen's leader.
- **Every number on a screen appears at most twice;** the recommendation's because-line may cite the finding's number.
- **Dates:** "22 Dec 2026", never UTC timestamps.
- **No Reddit usernames,** no u/ mentions.

---

## 10. Acceptance checks (measurable)

Run with `npm run build && npx next start -p <port>` (no dev badge in screenshots), Playwright Chromium, at 1440×900 and 390×844, every Full data / How we know / Brief closed unless stated. Script: `tests/e2e/v3-acceptance.mjs` (new; outside `npm test`). Stop the server by its pid.

| # | Check | Pass |
|---|---|---|
| A1 | Overview height | ≤ 1,600 px at 1440; ≤ 3,400 px at 390 |
| A2 | Screen height, each of 8 | ≤ 2,000 px at 1440; ≤ 4,000 px at 390 |
| A3 | Words from meta line to Full data row | Overview ≤ 220; screens ≤ 320 (Website ≤ 280) |
| A4 | Numerals in the same span | Overview ≤ 20; screens ≤ 30 |
| A5 | Same number repeated | ≤ 2 occurrences of any figure token with a unit or % (excluding dates) |
| A6 | Framed surfaces (border + radius ≥ 8) | ≤ 10 per screen; Overview ≤ 8 |
| A7 | Chips | ≤ 6 per screen; text ∈ {Strength, Gap, Risk} only |
| A8 | Badges per tile or card | ≤ 1 |
| A9 | Font sizes in use | ≤ 5 per screen, each ∈ {48, 36, 30, 24, 20, 18 (mobile section only), 16, 13, 12}; none < 12; 12 px ≤ 15% of words |
| A10 | Font weights | {400, 600} only (wordmark excepted) |
| A11 | Above the fold at 1440×900 | meta, verdict, full scoreline and finding 1 visible |
| A12 | First creative or proof item at 390 | top ≤ 1,700 px |
| A13 | Duplicate images, every gallery, outlier strip and finding, with Full data open | 0. Every `img[data-hash]` is unique within its gallery; no two tiles share normalised caption + brand |
| A14 | Foreign ads under the client's logo | 0. Every client-branded tile has `data-page` equal to the client's `meta_page_name`; the strings "Barilla", "Hellmann", "Odomos" and "Keya" (demo smoke) do not appear in any client gallery |
| A15 | "Top performer" anywhere | 0 |
| A16 | Every named item visible | Every element with `data-claim-item` (findings, outliers, evidence matching the 4.3 regex) contains ≥ 1 `img` or answer excerpt with `data-exemplar-id`, and its `num` text appears in the claim. The 685-day claim shows ads `1889890055163725` and `1302729857652675` |
| A17 | Outliers present | content, ads, infl, seo, ai and shelf each render an outlier strip with the rule line, or the "too few to call" line; web has none; Overview shows exactly 3 (demo), with ≥ 1 Copy and ≥ 1 Double down or Fix, none flagged unusual |
| A18 | Headline → action | Every stage named as a problem in the Overview verdict has a top-3 recommendation, and vice versa (unit test plus a DOM check of `data-stage` attributes) |
| A19 | No contradictions | No screen shows the same KPI label twice with different values; share of search has one value across Overview, SEO verdict, KPI and chart legend; one speed figure per screen; no "Always-on" KPI beside an "are off" finding |
| A20 | Logic: copy-a-rival suppression | No recommendation "the way <rival> does" when the client matches or leads on that measure (unit test) |
| A21 | Banned strings in client HTML | 0 of: "Brief Schbang", "Ask Schbang", "Growth plan", "crore", "lakh", "revenue", "Les Binet", "Not connected yet", "Top performer", "fronts", "u/", "UTC" |
| A22 | Mobile overflow | `scrollWidth === 390` on every screen |
| A23 | Honesty labels kept | "counts, not spend", "estimate", "public opinion, not verified", "not tracked" and a capture date in each scope line are present where their data appears |
| A24 | Tests and build | `npm test` (golden, week, genericity and the new outliers, creativeGroups and exemplars tests), `npx tsc --noEmit`, `npm run lint` and `npm run build` all pass; the fixture and `golden.json` are byte-identical to before (`git diff --stat` or `cmp`) |
| A25 | **60-second CMO test** | A fresh reviewer agent, instructed as a CMO and given only `overview-1440.png` and 60 seconds of reading (≤ 220 words), answers 4 questions in writing: (1) where do we lose shoppers, (2) to whom, (3) the 3 things to do this month, (4) the outlier that matters most and what to learn from it. Pass: (1) and (2) match `system.stages` chips and leaders; (3) matches `system.top` titles; (4) names an item in `system.outliers` and its learn line; and the reviewer reports no question it could not answer. Then the same reviewer reads the Ads screen and must name the 685-day ads and say which of your ads is "proven" |
| A26 | CMO logic review | A second reviewer agent reads every screen's text cold and lists contradictions, claims without items, and recommendations that don't follow from a finding. Pass: an empty list, or only items the builder answered in writing |

---

## 11. Build order and file map

1. **Data hygiene (P0; fixes the CMO's first two complaints):**
   - `rows.ts` `image_hash`; `lib/ingest/media.ts`; migration; `scripts/build-demo-refresh.ts` backfill; `demo-live-dataset.test.ts`.
   - `lib/insights/creativeGroups.ts` and tests.
   - `adintel.ts` top-N from groups and the longevity exemplars.
   - `Ads.tsx` (`metaAdList` about line 110, `metaStats`), `ads/AdIntel.tsx` (Top ads strip about line 177), `Competitors.tsx` (`competitorCreatives`), `Content.tsx` (`contentList`), `DetailModal.tsx`: read `creativeGroups`.
   - `buildItems` is untouched.
2. **Outliers (P0):**
   - `lib/insights/outliers.ts` and tests; wire into `index.ts` as `Dashboard.outliers`.
   - Imports `isUnusual` and `median`; `week.ts` is unchanged.
3. **View model (P1):**
   - Types in section 7.5.
   - `screens.ts`:
     - `audit.scope` from row dates and counts;
     - `findings` with the verdict rule (1.3) and `exemplars`;
     - `outliers` per screen;
     - KPIs cut to ≤ 3 (contradicting KPIs dropped);
     - recommendations with `findingId` and `because`, plus the copy-a-rival suppression and small-sample suppression;
     - the Overview verdict template, stage verdicts and severity-ordered top 3;
     - `howWeKnow`;
     - `SCREEN_TITLES.comp` = "Proof & reputation";
     - the `gads.ts` proof theme split.
   - Update `screens.test.ts` and `consistency.test.ts` for the new limits (≤ 3 KPIs, ≤ 3 findings, ≤ 3 outliers, ≤ 20-word verdict, headline → action).
4. **Kit and tokens (P1):** the `globals.css` tokens (R2 to R5) and the kit table in section 8; Overview rebuilt (section 4).
5. **Screens (P2):** apply section 6 screen by screen. Everything moved goes into `FullData` with its named list. Delete the items listed under "Delete".
6. **Polish and acceptance (P3):** optional thumbnails, the sidebar clean-up (R13), then section 10 A1 to A26, with a CMO reviewer pass at the end.

**Golden safety:**
- Nothing in this spec changes the computation behind a `GOLDEN_KEYS` key (`items`, `metaRows`, `adsIns`, `legF`, `legD`, `comp`, `gIns`, `ghead`, `gmix`, `gstat`, …).
- Deduping, own-page filtering, outliers, findings and layout are new, display-only views.
- If a change to a shared helper would move a golden key, keep the old function for that key and add a new one for display.
- `golden.test.ts` must pass unchanged.
