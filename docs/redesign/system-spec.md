# Schbang Intel: system spec for the redesign

Every builder follows this file. It says what the product answers, how the screens fit one model of how a shopper buys, the one template every screen uses, and exactly what is kept, collapsed, moved or deleted.

Demo numbers below come from `buildDashboard(data/demo/yogabar/dataset.json)` as it runs today (captured 21-22 Dec 2026). They are there so you can check your build. Never type a number into code: every figure comes from the dataset through `lib/insights`.

---

## 0. The feedback this answers

| CMO said | What this spec does | Section |
|---|---|---|
| "Remove growth plan, that is not removed" | The Plan screen file, its route and type are deleted. Its content still on Overview ("The moves", 8 move cards, "Show moves 4 to 8", impact × effort matrix, "What we'll track weekly" with proposed targets) is deleted. | 4, 5 |
| "Recreate it on system thinking and logical thinking" | One governing question, one MECE model of the purchase journey (4 stages), every screen sits in exactly one stage, actions ranked by leverage. | 1, 2 |
| "More data, but the action point is not mentioned" | Every screen opens with its answer, then at most 3 actions next to the evidence that proves them. No action list at the bottom of any screen. | 3 |
| "It is very cluttered" | Overview goes from 25 sections and 8.7 screen-heights to 4 blocks and about 3. Every screen shows at most 4 evidence blocks; the rest sits closed in "More detail". | 3, 4, 6, 8 |
| "UI UX max skill" | One visual system from ui-ux-pro-max and impeccable: one spacing scale, one grid, 4 type sizes, one card, colour that means something. | 6 |
| "Not systematically aligned" | One screen template, one set of shared components, one view-model shape per screen. | 3, 7 |

What we measured before writing this (dev server, Chromium, 1440 and 390 wide):

| Screen | Page height at 1440 | Screen-heights (900 px) | Sections |
|---|---|---|---|
| Overview | 7,785 px (15,610 at 390) | 8.7 (17.3 at 390) | 25 headed blocks; moves at block 18 of 25 |
| SEO & search | 13,868 px | 15.4 | 12, "Moves" last |
| Website | 10,216 px | 11.4 | 10, "Moves" last |
| Influencers | 9,917 px | 11.0 | 7, "Moves" last |
| AI visibility | 9,497 px | 10.6 | 10, "Moves" last |
| E-com & quick commerce | 8,774 px | 9.7 | 12, "Moves" last |
| Social content | 8,305 px | 9.2 | 6, "Moves" last |
| Ads | 5,898 px (11,272 at 390) | 6.6 | 5, "Moves" last |
| Competitors | 3,066 px | 3.4 | 4, "Moves" last |

On every screen the actions are the last block, 6 to 15 screen-heights below the first number. A CMO reads data and never reaches what to do. That is the defect this spec fixes.

---

## 1. Governing question and answer (seven-step + pyramid)

### 1.1 Problem statement (seven-step, step 1)

> **Where is Yoga Bar losing the shopper to its four rivals, from first seeing a brand to buying it, and which 3 fixes should Schbang start this month?**

- Decision-maker: the client CMO, with Schbang.
- Scope: public data only (Instagram, Meta and Google ad libraries, Google search and Keyword Planner, AI answers, website audits, marketplace and quick-commerce shelf, Reddit). No sales, spend or revenue: every "share" is a public proxy and is labelled that way.
- Success: the CMO can name the leak and the first 3 actions within 60 seconds of opening Overview.
- Time: actions are sized to show movement on the next weekly refresh or within a quarter (time to impact comes from `lib/insights/moves.ts` `TIME_BY_FAMILY`).

Every screen answers the same question for its stage: *are we losing the shopper here, to whom, and what do we do?*

### 1.2 Governing answer (demo)

Pyramid top line, as Overview's header shows it (built by `lib/insights/screens.ts`, section 7.4):

> **You win shoppers who are already looking (#1 in AI answers, #1 share of shelf) but reach few who aren't: 8% of the voice vs Whole Truth's 44%.**

Three key points under it, one per action, MECE by stage:

1. **Buy:** 6 ranked listings were out of stock at capture, including #1 for "protein bar" on Amazon. Restock first: it lands in days.
2. **Discover:** 10 Google ads that ran 90+ days stopped on 2 Dec; 5 live vs MuscleBlaze's 37. Turn them back on and keep proven ads always on.
3. **Consider:** Reddit's loudest complaint is the protein claim (net −80); Whole Truth puts "tested / certified" in 45% of its Google ads, you in 5%. Prove the claim on pack, in ads and in threads.

### 1.3 Issue tree (design-issue-tree, driver type)

The root is the number every brand wants and nobody outside sees (purchases). It splits by the shopper's state, which gives one splitting logic per level:

```
Purchases of Yoga Bar (not measured; public proxies only)
├── 1 DISCOVER  Shoppers reached before they search     proxy: share of voice (ads + posts counted)
│   ├── Organic social reach ............ Social content  (Instagram likes + comments, formats, stories)
│   ├── Paid reach ...................... Ads             (Meta active ads, Google ads live, always-on)
│   └── Borrowed reach .................. Influencers     (plays on creator-tagged posts)
├── 2 SEARCH    Shoppers who look for the category or brand find you    proxy: share of search
│   ├── Google search ................... SEO & search    (brand searches, page-one ranks, open searches)
│   └── AI answers ...................... AI visibility   (answers that name you, by engine and question)
├── 3 CONSIDER  Shoppers who compare options choose you   proxy: proof and opinion vs rivals
│   ├── Your own storefront ............. Website         (first screen, schema, speed)
│   └── Claims, rivals and opinion ...... Competitors     (proof lines rivals use, Reddit opinion, rival profiles)
└── 4 BUY       Shoppers at the listing can buy you        proxy: share of shelf
    └── The shelf ....................... E-com & quick commerce (rank, stock, price per 100 g, ratings)
```

Pruned on purpose (state it in the UI as "not measured", never guess): repeat purchase and loyalty, offline retail, sales and spend.

---

## 2. The system (systems-thinking-leverage)

### 2.1 Boundary, stocks and flows

- **Inside:** what a shopper can see of the 5 tracked brands in public: posts, ads, creator tags, search results, AI answers, websites, marketplace listings, Reddit threads.
- **Outside (named, not modelled):** price changes by the platforms, untracked brands on the shelf (Kellogg's, Pintola, MYFITNESS show up there; label them "not tracked"), sales, spend.
- **Stocks** (accumulate, change slowly): brand search demand; shelf ratings count (299K for Yoga Bar, the most of any tracked brand); top-3 shelf slots held (10 of 54); always-on ads; trust in the protein claim.
- **Flows** (change per week): ads and posts published; listings in or out of stock; answers that name you; Reddit posts and comments.
- **Time horizon:** weekly refresh for flows; a quarter for stocks.

### 2.2 The four stages: MECE test, written out

Stage keys used in code: `discover | search | consider | buy`. Chip labels: **Discover, Search, Consider, Buy**.

| Stage | Inclusion rule (what decides it) | Screen(s), exactly one stage each | The shopper's question |
|---|---|---|---|
| Discover | Presence the brand **creates or pays for** to reach people who are not looking yet (posts, ads, creator tags) | `content`, `ads`, `infl` | "Have I seen this brand?" |
| Search | Demand the **shopper creates** by asking (Google searches, questions to AI) and whether the brand is the answer | `seo`, `ai` | "When I look, is it there?" |
| Consider | What the shopper **checks while choosing** between named brands (your site, proof of claims, what others say, the rival next to you) | `web`, `comp` | "Why this one over that one?" |
| Buy | The **listing** the shopper can pay for (rank on the app, in stock, price per 100 g, ratings) | `shelf` | "Can I buy it here, now?" |

**Mutually exclusive.** Each pair was tested with a real item:
- A Google Search ad: the brand pays to be present, so **Discover** (Ads screen), even though it shows on a search. Organic rank for the same keyword is **Search**. One item, one rule: who creates the presence.
- An AI answer that names Yoga Bar: the shopper asked, so **Search**. The pages AI cites are a Search lever, not Consider.
- A Reddit thread doubting the protein claim: the shopper reads it while weighing brands, so **Consider**. It moves from Social content to Competitors (section 8).
- Star ratings next to a listing: they sit on the listing where the shopper pays, so **Buy**, not Consider.
- "Tested / certified" lines in Google ad copy: as a *count of ads* it is Discover; as *the claim a rival proves and you don't* it is Consider. The Ads screen keeps ad counts; the Competitors screen shows the claim comparison. The action "Prove the protein claim" lives on Competitors only.

**Collectively exhaustive.** Every section on every screen today was assigned (section 8 lists them). Nothing needed an "other" stage. The only section with no stage is the cross-channel channel scoreboard and "share of attention" blend: they summarise all stages, so they live on Overview only.

**One judgement call, stated plainly.** Competitors today is a by-rival cut of every channel, which is a different splitting logic from the journey. To keep one logic per level, the Competitors screen is re-scoped to Consider: the comparison a shopper makes (claims a rival proves, public opinion about you, the rival profile). Its cross-channel table is deleted because Overview's scoreboard already carries it. If the client wants a by-rival view back later, it belongs on Overview as a filter, not as a stage screen.

**So-what test.** Each stage implies a different kind of fix: Discover = more reach (frequency, formats, creators); Search = be the answer (pages, engines, keywords); Consider = remove a reason to pick a rival (proof, site friction); Buy = remove a reason the order fails (stock, rank, price). No two stages share a fix type, so none merge.

### 2.3 Feedback loops the data shows

Only loops with data on both ends are listed. What is inference is marked.

**R1. Shelf flywheel (Buy), reinforcing.**
`top-3 rank → seen first → orders (not measured, inference) → more ratings → top-3 rank`
- Data: "Where you are out-ranked, the #1 listing has more ratings" (`shelf.insights`); Yoga Bar holds the most ratings (299K) and the most shelf (22%, #1 of 5 tracked) and 9 of 18 top-3 slots for "protein bar".
- Leak in the loop: 6 ranked listings out of stock at capture, including #1 for "protein bar" on Amazon. A ranked listing nobody can buy sends the order to the next slot (existing copy in Shelf.tsx), so the loop feeds a rival. That marketplaces demote out-of-stock listings over time is inference.
- Leverage point: **information flow (#6)**, a daily stock alert on ranked SKUs, plus a reorder **buffer (#11)** on the top 10 listings. This is board move `shelf-stock`.

**R2. Voice and demand (Discover to Search), reinforcing with a limit (archetype: limits to growth).**
`voice (ads + posts) → brand searches → share of search → room to grow`
- Data: share of voice 8% vs share of search 34% for Yoga Bar ("growing on less voice", −26 pts); Whole Truth 44% voice on 10% search. Brand search grew +238% in a year and share of search is up 7 pts, but monthly share slipped from 40% (Sep 2026) to 35% (Nov 2026). Google: 10 ads that ran 90+ days stopped (last on 2 Dec 2026); 5 live vs 37 for MuscleBlaze.
- What the data does not show: the slip started before the ads stopped, so do not claim the stop caused it. The link from voice to search share is the Binet & Field benchmark (external, label it "benchmark, not measured here").
- Leverage point: a **rule (#5)**, "proven ads stay always on", which is what board move `gads-reenable` restores. Adding Meta ad volume (`meta-volume`) is a **parameter (#12)**: useful, lower leverage, never ranked above the rule.

**R3. Proof and trust (Consider, feeding Search), reinforcing in the wrong direction.**
`unproven claim → doubt in threads → shoppers and answer engines repeat the doubt (inference) → more doubt`
- Data: Reddit net sentiment −19 across 7 threads and 1,631 upvotes; the loudest complaint is protein & label claims (21% of upvotes, net −80), labelled "Public opinion, not verified". Whole Truth uses "tested / certified" in 45% of its Google ads, Yoga Bar in 5%. AI answers to "Healthy snack brands in India with no preservatives" name Whole Truth and not Yoga Bar (`d.lost`).
- Leverage point: **information flow (#6)**, batch lab reports on pack, product pages and in ad copy. One asset reaches three places (pack, Google ads, threads). Board move `proof-protein-claim`.

### 2.4 Interventions ranked by Meadows' hierarchy

Put a `LEVERAGE_BY_FAMILY` table in `lib/insights/screens.ts` keyed by move topic, like `LEVEL_BY_FAMILY` in `moves.ts`. Default is 12.

| Level | Meaning in this product | Topic families (and demo examples) |
|---|---|---|
| 5 Rules | Changes a standing rule of how the brand operates | `gads:reenable`, `gads:always-on` (proven ads stay on); `infl:shared` (ambassador terms); `infl-paid-programme` id (a standing disclosed programme); `reddit:freshness` (a shelf-life guarantee) |
| 6 Information flows | Puts a missing fact where shoppers, engines or the team see it | `stock` (stock alerts); `proof:*` (lab reports); `reddit:response`, `reddit:listing-accuracy`; `ai:*`; `kw:*`, `serp:*` (pages that answer searches); website fixes with `area: "schema"` |
| 7 Reinforcing loops | Strengthens a loop already running | `shelf:ratings` |
| 10 Structure | Changes the page or listing itself | website fixes with `area` `ux`, `onpage`, `tech`, `speed`; topic `speed` |
| 11 Buffers | Stock relative to flow | (part of `stock`; not a separate action) |
| 12 Parameters | More or less of the same thing | `meta:*`, `gads:coverage`, `gads:video`, `gads:hook:*`, `gads:conquest`, `ig:*`, `stories:*`, `shelf:top3:*`, `shelf:first:*`, `branded`, `attention`, creator briefs without a topic |

How the ranking is used:
- Within a screen, actions sort by `byPriority` (impact high first, then effort low first), then by leverage (lower number first).
- Show the level on the card as a plain word only ("Rule", "Information", "Structure", "More of the same"), in the chip row. Never show "Meadows" or a number.
- The dashboard itself is a level-6 intervention: it makes rivals' moves visible to the person who can act. That is why the answer and the action must sit at the top of each screen.

---

## 3. The screen template (every non-Overview screen)

Fixed order. Nothing else at the top level of a screen.

```
┌──────────────────────────────────────────────────────────────┐
│ a. HEADER   [Discover]  Ads: Meta & Google                   │
│             Whole Truth's name is on 7.3× your active Meta   │
│             ads (754 vs 103), and 10 proven Google ads are   │
│             off: 5 live vs MuscleBlaze's 37.                 │
├──────────────────────────────────────────────────────────────┤
│ b. SCORECARD  [KPI] [KPI] [KPI] [KPI]   you vs leader, state │
├──────────────────────────────────────────────────────────────┤
│ c. WHAT TO DO   (max 3 action cards, side by side ≥1100 px)  │
│   Finding → Why → Action → Measure   impact / effort chips   │
├──────────────────────────────────────────────────────────────┤
│ d. EVIDENCE   (max 4 blocks, each titled as the claim)       │
│   [claim title]                         [source line]        │
│   chart / table / pictures                                   │
│   ...                                                        │
│   ▸ More detail: 6 more charts (closed)                      │
├──────────────────────────────────────────────────────────────┤
│ e. FOOTER   Source: ..., captured 22 Dec 2026                │
└──────────────────────────────────────────────────────────────┘
```

### a. Header (`ScreenFrame`)
- Stage chip (Discover / Search / Consider / Buy), the screen title (same words as the sidebar label), and **one answer line**.
- The answer is a verdict with the key number vs the leader. Pattern: `<who leads> <metric>: <their number> vs your <number>` + at most one clause of consequence. At most 30 words, at most 2 lines at 1440. Built in `screens.ts`, not in the component.
- No dark panel. The current dark `TabVerdict` / `VerdictPanel` / `AnswerHero` are replaced. The answer sits on the page background in display size.
- The "Data as of" pill stays in the top bar where Shell already renders it.

### b. Scorecard row (`KpiRow` of `KpiTile`)
- 3 or 4 tiles. Each: label (at most 5 words), your value, the benchmark value with its name and label ("Leader", "Next best" when you lead, "Level with" when tied, "Best rival" for lower-is-better), and a state chip.
- Same component on every screen and in Overview's journey map. A tile with no rival data shows "Rivals not measured" instead of a benchmark and a grey state (for example Reddit sentiment).
- Estimates and samples keep their label on the tile (`note`): "counts, not spend", "estimate", "sample capped at 30 per platform", "public opinion, not verified".
- No sparklines, no progress rings, no proposed targets.

### c. What to do (`ActionCard` x up to 3)
Each card, top to bottom:
1. **Finding** (one sentence, with the number from data; from `Move.gap`, first sentence) and a proof pair: your value vs the rival's, with the rival's name.
2. **Why** (one line, the mechanism linking the finding to the outcome; no new numbers; from the `WHY_BY_FAMILY` table in section 7.4).
3. **Action** (verb first, at most 10 words; `Move.title`) and **where** it happens (channel label, section 7.4). The step-by-step `Move.do` sits behind a "How" disclosure on the card.
4. **Measure** (the metric on this screen that should move, and today's value: "Ranked listings out of stock: 6 today. Re-checked on the next shelf capture.").
5. Chips: "Impact: high", "Effort: low", "Shows in: a few days", and the leverage word ("Rule", "Information", "Structure", "More of the same").
6. On the screen: a link "See the evidence" that scrolls to the evidence block it rests on. On Overview: a link "Open <screen>" that navigates there and scrolls to the same block.

The section head says once: "Impact and effort are Schbang's judgement." No "Brief Schbang", "Ask Schbang" or mailto CTAs on cards.

Actions live next to their evidence: the "What to do" row sits directly above the evidence blocks, and each card names and links its evidence block. This replaces every "Moves", "N moves for this tab", "Moves for next week", "Moves from this tab" list and every in-component `ActionCard` list (section 8 lists the files).

### d. Evidence (`Evidence` blocks, then one `MoreDetail`)
- At most 4 blocks visible. Each block's title is the **claim it proves**, written as a sentence with its number ("6 ranked listings could not be bought, including #1 for protein bar on Amazon"), never a topic ("Out of stock").
- Each block carries a one-line source in meta size ("Shelf capture, HSR Layout, Bengaluru, 22 Dec").
- Order: the evidence for action 1 first, then action 2, then action 3, then one "what you defend" block if the screen has a client strength.
- Everything else goes into one closed `MoreDetail` at the end of the evidence, or is deleted. `MoreDetail` lists by name what it contains, so nothing feels hidden.

### e. Footer
One source line for the screen (from the view's `source`), meta size, muted.

### Density limits per screen
- 1 header, 1 scorecard row (at most 4 tiles), 1 action row (at most 3 cards), at most 4 evidence blocks, 1 `MoreDetail`.
- With `MoreDetail` closed: at most 3,600 px tall at 1440 wide (4 screen-heights) and 8,000 px at 390.
- At 1440 × 900, the header, the full scorecard row and the head of "What to do" are visible without scrolling.

---

## 4. Overview spec

### 4.1 Layout (target about 3 screen-heights at 1440: 2,800 px max)

```
a. HEADER     [All stages]  Overview
              You win shoppers who are already looking (#1 in AI answers,
              #1 share of shelf) but reach few who aren't: 8% of the voice
              vs Whole Truth's 44%.

b. JOURNEY MAP (system map, horizontal flow ≥1100 px, vertical list <600 px)
   ┌ DISCOVER ──────┐ → ┌ SEARCH ────────┐ → ┌ CONSIDER ──────┐ → ┌ BUY ───────────┐
   │Have I seen it? │   │When I look, is │   │Why this one?   │   │Can I buy it    │
   │Share of voice  │   │it there?       │   │Proof in ads    │   │now?            │
   │8% vs 44% WT    │   │Share of search │   │5% vs 45% WT    │   │Share of shelf  │
   │● Behind        │   │34% vs 49% MB   │   │● Behind        │   │22% vs 9% RB    │
   │BIGGEST LEAK    │   │● Close         │   │                │   │● Ahead, 6 out  │
   │Social Ads Infl │   │SEO  AI         │   │Website Compet. │   │  of stock      │
   └────────────────┘   └────────────────┘   └────────────────┘   │Shelf           │
                                                                  └────────────────┘
   Leak line: "Biggest leak: Discover. Whole Truth has 44% of the voice to
   your 8%; you are behind on Instagram, Meta ads and creator plays."

c. WHAT TO DO FIRST  (the only cross-channel action list in the product)
   [1 Buy: Restock the #1 protein bar listing on Amazon      → E-com & quick commerce]
   [2 Discover: Turn your 10 long-running Google ads back on → Ads]
   [3 Consider: Prove the protein claim, on pack, in ads...  → Competitors]

d. CHANNEL SCOREBOARD (compact, grouped by stage)
   Stage | Channel | You | Leader | State | Open
   9 rows max, one line each

e. FOOTER source line
```

Approximate heights at 1440: header 160, journey map 300, what to do 480, scoreboard 520, gaps and footer 300 = about 1,760 px. Budget 2,800 px. At 390: at most 6,000 px (today 15,610).

### 4.2 Journey map rules (`JourneyMap`, data from `d.system.stages`)
- Four columns in journey order, joined by arrows. Each column: stage chip, the shopper's question, the stage KPI tile (you vs leader), the state chip, one line (at most 14 words), and links to the stage's screens (sidebar labels).
- **Stage KPI** = the primary KPI (first tile) of the stage's screen whose state is worst. Demo: Discover uses share of voice from Ads (8% vs Whole Truth 44%); Search uses share of search from SEO (34% vs MuscleBlaze 49%); Consider uses "Google ads with a tested / certified line" from Competitors (5% vs Whole Truth 45%); Buy uses share of shelf (22% vs RiteBite 9%).
- **Stage state** = score of the primary KPI of each screen in the stage: lead or tied = +1, close (75%+ of the leader) = 0, behind = −1, none = skip. Sum > 0 green "Ahead", 0 amber "Close", < 0 red "Behind". Demo: Discover −3 (Instagram, Meta, creator plays all behind) red; Search 0 (share of search behind, AI answers lead) amber; Consider −2 (schema score behind, proof in ads behind) red; Buy +1 green.
- **Blocker:** a stage where the shopper reaches you but cannot act cannot be green. Today the only data-backed blocker is ranked client listings out of stock (`shelf.stock` for the client > 0). Demo: Buy goes from green to amber with the line "Ahead, but 6 ranked listings out of stock".
- **Leak** = the red stage with the lowest score; ties go to the lower ratio of you to leader on the stage KPI. Demo: Discover (−3). Draw it with a 2 px red border and the text tag "Biggest leak" (colour is never the only cue).
- Clicking a column's screen link calls `go(screen)`.

### 4.3 What to do first (`d.system.top`)
- Walk `d.board.moves` in order (board.ts already ranks them), take at most one move per stage (stage of the move's home screen, section 7.4), stop at 3. If fewer than 3 stages are covered, fill from each remaining stage's first screen action.
- Demo result: `shelf-stock` (Buy), `gads-reenable` (Discover), then `meta-volume` skipped (Discover taken), `shelf-top3` skipped (Buy taken), `proof-protein-claim` (Consider).
- Each card is the same `ActionCard` as on the screens, with the stage chip and a link "Open <screen>" that goes to the screen and scrolls to the evidence block (`GoOpts.anchor`).
- The same three actions are action 1 on their home screens, word for word, so the CMO sees one idea with one wording everywhere.

### 4.4 Channel scoreboard (compact)
- Rows from `d.versus.channels` except `attention` (it is a blend of the others), plus a shelf row from `d.board.marketShare.shareOfShelf`. Grouped by stage, in journey order. Demo rows: Instagram this week, Meta ads, Google ads (Discover); Branded search, Google organic top 3, AI answers (Search); Mobile site speed (Consider); Share of shelf (Buy).
- Columns: channel, you, leader (name and value; "next best" when you lead), state chip, "Open" link. No per-rival columns (they live on the screens).
- At 390: each row becomes two lines (channel and state; you vs leader). No horizontal scroll.

### 4.5 Everything else on Overview today: moved or deleted

| Block on Overview today (component) | Goes to | Note |
|---|---|---|
| Answer hero with 4 share bars, "Where you stand / The problem / What to do first", "See the 8 moves" (`AnswerHero`) | Deleted. Replaced by header + journey map | `board.answer` stays in the view model (board tests); not rendered |
| Market share: Share of search bars + 12-month trend (`MarketShare`, `TrendLines`) | SEO screen, evidence E1 | |
| Share of voice vs share of search (`VoiceVsSearch`) | Ads screen, evidence E1 | Gloss SOV/SOS (section 9) |
| Share of AI mentions | AI screen, KPI 2 | |
| Share of shelf | Shelf screen, KPI 1 | |
| What you defend (`Strengths`, 5 fact cards) | Split: +238% brand search and #1 for "oats" to SEO E4; 299K ratings to Shelf KPI 4; protein bar shelf to Shelf E2; 15 of 24 AI answers to AI KPI 1 | |
| Demand you are and aren't catching (`DemandCapture`) | SEO screen, evidence E2 | Keep the "estimate" tag on reach |
| Open searches nobody owns (`WhiteSpace`) | SEO screen, evidence E3 | |
| Where rivals out-execute you (`OutExecutionCards`) | Deleted. Each edge is already an action's finding on its screen; the pictures move with it: Whole Truth Meta ad to Ads E3, MuscleBlaze post to Content E1 | |
| The rival to watch (`Threat`) | Competitors screen, evidence E3 | Keep the rule line |
| Channel scoreboard (`Scoreboard`, full grid with every rival) | Replaced by the compact scoreboard (4.4) | |
| If nothing changes (`Inaction`) | Deleted. Its 3 facts are the findings of the top 3 actions and SEO E1 | |
| **The moves (8 moves), impact × effort matrix, "Show moves 4 to 8", impact/effort/team plan cards (`Moves`, `Matrix`, `MoveCard`)** | **Deleted** | Growth-plan content |
| **What we'll track weekly: KPI rows with leader benchmark ticks and "proposed target" / "half the gap" (`KpiStrip`, `KpiRow` in Board.tsx)** | **Deleted** | No targets, no roadmap anywhere |
| Reputation risk (`ReputationRisk`) | Competitors screen, evidence E2 (merged with RedditPulse) | |
| Your brand: record chips, stat tiles, winning/losing lists, "See your content" | Deleted (scoreboard carries the record) | |
| Your top posts vs your median (`bestCreatives`) | Social content, More detail | Keep the exported `bestCreatives`, `clientBrand`, `fallbackStats` functions: `tests/screens-overview-content.test.mjs` imports them from `screens/Overview` |
| Fallback path when `board` is empty (`VersusHero`, `CompetitorEdges`, `OutlierStrip`, `ShareOfAttention`, `KeywordTeaser`) | Deleted. When `d.system.empty`, show one card: "Your Schbang team is capturing this client's data." | |
| Any roadmap or 90-day plan | Deleted | |

---

## 5. Growth plan removal

Do all of these; nothing in the client UI may reach the plan.

1. Delete `components/dashboard/screens/Plan.tsx`.
2. `components/dashboard/Shell.tsx`: remove `import PlanScreen`, the `plan: PlanScreen` entry in `SCREENS`, `plan: "Growth plan"` in `TITLES` (make `TITLES` plain `Object.fromEntries(NAV...)`), `plan` in `BADGE_NOUN` and in `badges()`. Update the NAV doc comment (it still talks about the growth plan).
3. `components/dashboard/types.ts`: remove `"plan"` from `ScreenKey`.
4. `lib/model/dashboard.ts`: remove `"plan"` from `DeepLink` (`TabKey` follows). `tsc` will show any remaining use; fix each by deleting it.
5. `?s=plan` falls back to Overview: `readUrl()` already does this because `NAV_KEYS` has no `plan`; add a test-free check in your Playwright pass (section 10).
6. Remove the "See the 8 moves" link and every "moves" anchor on Overview (section 4.5).
7. Keep `lib/insights/plan.ts`, `buildPlan`, `PlanView` and `Dashboard.plan`: `lib/insights/golden.test.ts` asserts `dash.plan.rows.length > 0` and `lib/insights/overview.test.ts` tests `buildPlan`. It stays in the view model, unused by the client UI.
8. Keep the admin `NotesEditor` plan field.
9. AGENTS.md: change "and a 90-day growth plan" in the product description to "and the actions to take, stage by stage" (docs only).
10. `Shell.tsx` `LOCKED[0].what` says "(Reddit for your brand is already on Social content.)": change to "on Competitors", since Reddit moves there. Its `src` line names an AI model vendor; change it to "Apify comment and review scrapers, tagged by AI" (no model names in code).

---

## 6. Visual system (ui-ux-pro-max + impeccable)

Mode: **Operate** (impeccable). The CMO completes a task (find the leak, pick the action), so scanability and consistency lead. The brand is pinned (AGENTS.md): Sora, ink `#0B0A0B`, background `#F6F5F2`, Schbang orange `#FF6428`, client colours from `client.brand_colors`. ui-ux-pro-max's generic palette and fonts for "analytics dashboard" are not used; its rules on spacing, density, charts and accessibility are.

### 6.1 Tokens to add to `app/globals.css` (`:root`)

```css
:root {
  /* spacing, 4-pt scale (same steps as SP in ui.tsx) */
  --sp-1: 4px;  --sp-2: 8px;  --sp-3: 12px; --sp-4: 16px;
  --sp-5: 24px; --sp-6: 32px; --sp-7: 48px; --sp-8: 64px;
  /* rhythm roles */
  --gap-inside: var(--sp-3);    /* between lines inside a card */
  --gap-cards: var(--sp-4);     /* between cards in a row */
  --gap-blocks: var(--sp-6);    /* between evidence blocks */
  --gap-sections: var(--sp-7);  /* between header, scorecard, what to do, evidence */
  --pad-card: var(--sp-5);

  /* grid */
  --grid-cols: 12;
  --grid-gap: var(--sp-5);
  --content-max: 1200px;

  /* type: 4 sizes, no more on one screen */
  --fs-display: 28px; --lh-display: 36px;  /* answer line, KPI values */
  --fs-title: 18px;   --lh-title: 24px;    /* screen title, claim titles, action titles */
  --fs-body: 14px;    --lh-body: 20px;     /* body, table cells */
  --fs-meta: 12px;    --lh-meta: 16px;     /* labels, chips, sources */

  /* radius */
  --radius-card: 16px; --radius-inner: 8px; --radius-chip: 999px;

  /* state colour: what the colour means, always with a text label */
  --state-lead: #0b5a23;   --state-lead-bg: #e8f7ee;    /* you lead */
  --state-close: #7a4b00;  --state-close-bg: #fff3d6;   /* within 75% of the leader, or ahead with a blocker */
  --state-behind: #b42318; --state-behind-bg: #fdecec;  /* you trail */
  --state-none: #5e5e5e;   --state-none-bg: #f2f2f2;    /* not measured */

  /* data colour */
  --rival: #3e4a56;        /* rival series (SERIES[0]); other rivals use the SERIES greys */
  --rival-track: #f2f2f2;
  --client: #f8e800;       /* overwritten at runtime by Shell from theme.primary */
}
@media (max-width: 600px) {
  :root {
    --fs-display: 22px; --lh-display: 28px;
    --gap-sections: var(--sp-6); --gap-blocks: var(--sp-5);
    --pad-card: var(--sp-4); --grid-gap: var(--sp-4);
  }
}
```

Shell sets `style={{ "--client": theme.primary }}` on its root so components read `var(--client)`.

### 6.2 Grid
- ≥ 1100 px: 12 columns, `--grid-gap`. Header and evidence titles span 12; KPI tiles span 3 each (4 tiles) or 4 each (3 tiles); action cards span 4 each; evidence charts span 12 (or 6 + 6 for a chart and its table).
- 600 to 1099 px: 6 columns. KPI tiles span 3 (2 per row); action cards span 6 (stacked).
- < 600 px: 1 column. Everything stacks in DOM order. No horizontal scroll on the page; a wide table scrolls inside its own block with a visible edge fade.
- Breakpoints are the ones globals.css already uses (600, 820, 1100). Add classes `.si-g12` (grid container) and `.si-span-3/4/6/12`; do not add new breakpoints.

### 6.3 One card, one accent rule
- One card: white surface, 1 px `--border` (#ececec), `--radius-card`, `--pad-card`, no shadow. Used for KPI tiles, action cards, evidence blocks.
- State is shown by **one** thing: the state chip (tinted background, text, and a 12 px up/down/dash glyph). A KPI tile or stage column whose state is "behind" may also use a full 1 px border in `--state-behind`. Never a coloured bar down one side (impeccable ban), never a gradient, never a dark card for state.
- No card inside a card. Evidence blocks are cards; the chart inside is not another card.
- The sidebar stays dark (it is the shell). No other dark panels in screen content.

### 6.4 Type
- Sora only (Montserrat stays for the wordmark).
- At most 4 sizes on any screen: display 28, title 18, body 14, meta 12 (phone: display 22). Weights: 600 for display and title, 400 body, 500/600 meta labels. KPI values use display size, tabular figures.
- Sentence case everywhere; no all-caps labels, no letter-spaced eyebrows. The stage chip is the only label above a title.
- Body measure at most 70 characters.

### 6.5 Colour meaning
- Green = you lead. Red = you trail. Amber = close, or ahead with a blocker. Grey = not measured.
- In charts: the client series is the client colour (`--client`) with a "You" tag; rivals are greys from `SERIES`. A chart never uses red or green for a brand. Leader is shown by position (sorted bars) and a direct label, not by colour.
- The client colour is for fills and marks only; never text (Yoga Bar yellow fails contrast as text).
- Schbang orange is for the "Talk to your Schbang team" button and the focus ring only. Never data, never a chip.
- Every colour cue has a text cue next to it ("Behind", "You", "Biggest leak").

### 6.6 Icons
- One `IconTile` (28 px) per section head: "What to do" (`move`) and each evidence block (pick the icon that names the evidence kind: `chart`, `search`, `shelf`, `ai`, `ads`, `content`, `web`, `rating`, `alert`, `creators`, `chat`).
- Allowed elsewhere because they identify data: `PlatformLogo` (apps, AI engines, Instagram), `BrandMark` / brand logos, the 12 px state glyph.
- Not allowed: icons in KPI tiles, icons in action card bodies, decorative icons in titles or chips, emoji, unicode arrows as icons (the current "▲ / ▼" chips are deleted with the "Your brand" block).

### 6.7 Words and density
| Element | Limit |
|---|---|
| Answer line | 30 words, 2 lines at 1440 |
| KPI label | 5 words |
| Action title | 10 words, verb first |
| Finding | 1 sentence, 25 words |
| Why | 1 line, 16 words |
| Measure | 1 line, 18 words |
| Evidence claim title | 16 words, a full sentence with the number |
| Any card body | 2 lines |
| Section subtitle | Only where it glosses a term or states a sampling caveat; 1 line |

### 6.8 Motion and states
- 150 to 250 ms on disclosure open/close and hover; nothing animates on load. Respect `prefers-reduced-motion` (globals.css already has the block).
- `MoreDetail` and the "How" disclosure on action cards use `<details>`/`<summary>` (keyboard and screen reader for free) and render their children only when open.
- Every interactive element has a visible focus ring (existing orange ring), a 44 px hit area, and a hover state.
- Empty states: a KPI with no data shows "Not measured yet" in grey; a screen whose view is empty shows one card "Your Schbang team is capturing this data" and nothing else.

---

## 7. Shared components and the view model

### 7.1 Where components live

New folder `components/dashboard/kit/`, one component per file, imported by explicit path (`../kit/ActionCard`). Note: `components/dashboard/kit.tsx` exists today and `import "../kit"` resolves to that file, not to the folder. In the cleanup phase move its survivors (`YouTag`, `LevelDots`, `readableOn`) to `components/dashboard/kit/basics.tsx`, delete `kit.tsx`, and update the imports. Delete the old `MoveCard`, the old `ActionCard`, `askHref` and `AskLink` when nothing uses them.

```
components/dashboard/kit/
  ScreenFrame.tsx   header (stage chip, title, answer) + children + footer source
  StageChip.tsx     Discover / Search / Consider / Buy / All stages
  StateChip.tsx     Ahead / Close / Behind / Not measured
  KpiRow.tsx        KpiRow + KpiTile
  ActionCard.tsx    ActionCard + WhatToDo (the section with up to 3 cards)
  Evidence.tsx      a titled evidence block
  MoreDetail.tsx    the closed disclosure
  JourneyMap.tsx    Overview system map
  basics.tsx        YouTag, LevelDots, readableOn (moved from kit.tsx)
components/dashboard/overview/
  Scoreboard.tsx    the compact scoreboard (Overview only)
```

### 7.2 Types to add to `lib/model/dashboard.ts`

```ts
/** The 8 stage screens (DeepLink without "plan" after section 5). */
export type ScreenId = "content" | "ads" | "shelf" | "ai" | "seo" | "comp" | "infl" | "web";

/** Shopper journey stage; one per screen (docs/redesign/system-spec.md, section 2.2). */
export type StageKey = "discover" | "search" | "consider" | "buy";

/** Where the client stands on a measure. */
export type StandState = "lead" | "close" | "behind" | "none";

/** Meadows leverage level used to rank actions (12 weakest). */
export type LeverageLevel = 5 | 6 | 7 | 10 | 11 | 12;

export interface KpiView {
  id: string;                    // stable: "ads.meta", "shelf.share"
  label: string;                 // at most 5 words: "Active Meta ads"
  gloss?: string;                // plain meaning of a term: "Your share of the ads and posts counted, not spend"
  you: string;                   // display value: "103"
  them: string | null;           // benchmark display value; null = rivals not measured
  themName: string | null;       // short name of the benchmark brand
  themLabel: "Leader" | "Next best" | "Level with" | "Best rival" | null;
  state: StandState;
  higherIsBetter: boolean;
  source: SourceTag;             // "measured" | "estimate"
  note?: string;                 // sampling caveat shown on the tile: "counts, not spend"
  youN?: number | null;          // raw values, for bars
  themN?: number | null;
}

export interface ActionView {
  id: string;                    // Move.id
  topic?: string;                // Move.topic
  stage: StageKey;
  screen: ScreenId;              // its one home screen
  title: string;                 // verb first (Move.title)
  finding: string;               // first sentence of Move.gap
  proof: { label: string; you: string; them: string; themName: string; youLabel?: string }; // from Move.proof
  why: string;                   // mechanism, from WHY_BY_FAMILY; no numbers
  how: string;                   // Move.do
  channel: string;               // where it happens, from CHANNEL_BY_TEAM
  measure: string;               // "<Move.proof.label>: <you> today. Re-checked <cadence>."
  effort: Level;
  impact: Level;
  timeToImpact: string;          // timeForTopic
  leverage: LeverageLevel;
  leverageLabel: "Rule" | "Information" | "Loop" | "Structure" | "Buffer" | "More of the same";
  evidenceId?: string;           // EvidenceView.id it rests on
  overviewRank?: 1 | 2 | 3;      // set when it is one of the Overview top 3
}

export interface EvidenceView {
  id: string;                    // stable: "shelf.stock"; also the DOM id for scrolling
  claim: string;                 // the claim title, a sentence with its number
  source: string;                // one line
}

export interface ScreenView {
  key: ScreenId;
  stage: StageKey;
  title: string;                 // sidebar label
  answer: string;                // the verdict line
  tone: "good" | "warn" | "bad" | "neutral";
  kpis: KpiView[];               // 3-4; kpis[0] is the screen's primary KPI
  actions: ActionView[];         // 0-3, sorted
  evidence: EvidenceView[];      // 0-4, in display order
  more: string[];                // names of what sits in More detail
  source: string;
  empty: boolean;
}

export interface StageView {
  key: StageKey;
  label: string;                 // "Discover"
  question: string;              // "Have I seen this brand?"
  screens: ScreenId[];
  kpi: KpiView;                  // the stage KPI (section 4.2)
  score: number;
  state: StandState;
  blocker: string | null;        // "6 ranked listings out of stock"
  leak: boolean;
  line: string;                  // at most 14 words
}

export interface SystemView {
  empty: boolean;
  answer: string;
  stages: StageView[];           // journey order
  leak: StageKey | null;
  leakLine: string;
  top: ActionView[];             // at most 3, one per stage
  scoreboard: { k: string; label: string; stage: StageKey; screen: ScreenId; you: string; them: string; themName: string; themLabel: KpiView["themLabel"]; state: StandState; source: SourceTag }[];
  source: string;
}
```

Add to `Dashboard` (not in `GOLDEN_KEYS`):

```ts
screens: Partial<Record<ScreenId, ScreenView>>; // stage screens (lib/insights/screens.ts)
system: SystemView;                              // Overview journey map and top 3 (lib/insights/screens.ts)
```

Add `anchor?: string` to `GoOpts` in `components/dashboard/types.ts`. Shell, after the screen mounts, scrolls `document.getElementById(anchor)` into view and moves focus to it (`tabIndex={-1}` on the evidence block).

### 7.3 Component props (exact)

```tsx
// kit/StageChip.tsx
export function StageChip(props: { stage: StageKey | "all" }): JSX.Element;

// kit/StateChip.tsx
export function StateChip(props: { state: StandState; label?: string /* override, e.g. "Ahead, 6 out of stock" */ }): JSX.Element;

// kit/ScreenFrame.tsx
export interface ScreenFrameProps {
  stage: StageKey | "all";
  title: string;
  answer: string;
  source: string;        // footer line
  children: ReactNode;   // scorecard, what to do, evidence, more detail
}
export function ScreenFrame(props: ScreenFrameProps): JSX.Element;
// Renders <header> with the chip, <h1>{title}</h1> at title size and <p> answer at display size,
// then children with --gap-sections between them, then <footer> source.

// kit/KpiRow.tsx
export interface KpiTileProps { kpi: KpiView; clientShort: string }
export function KpiTile(props: KpiTileProps): JSX.Element;
export function KpiRow(props: { kpis: KpiView[]; clientShort: string }): JSX.Element; // 3-4 tiles; extra tiles are dropped

// kit/ActionCard.tsx
export interface ActionCardProps {
  action: ActionView;
  n?: number;                                   // 1-3, shown as the card number (it is a priority order)
  showStage?: boolean;                          // true on Overview
  link?: { label: string; onClick: () => void }; // "See the evidence" on a screen, "Open Ads" on Overview
}
export function ActionCard(props: ActionCardProps): JSX.Element;
export function WhatToDo(props: {
  actions: ActionView[];                         // renders at most 3
  title?: string;                                // default "What to do"
  onEvidence?: (evidenceId: string) => void;     // screens: scroll to the block
  onOpen?: (a: ActionView) => void;              // Overview: go(a.screen, { anchor: a.evidenceId })
  showStage?: boolean;
}): JSX.Element; // null when actions is empty

// kit/Evidence.tsx
export interface EvidenceProps {
  ev: EvidenceView;                // id, claim, source
  icon: SectionIconName;           // one IconTile in the head
  children: ReactNode;             // the chart / table / pictures
  label?: string;                  // a single sampling caveat chip: "Estimate", "Public opinion, not verified"
}
export function Evidence(props: EvidenceProps): JSX.Element; // <section id={ev.id} tabIndex={-1} aria-labelledby=...>

// kit/MoreDetail.tsx
export interface MoreDetailProps {
  items: string[];                 // names of what is inside, shown in the summary
  children: ReactNode;             // rendered only when open
  id?: string;
}
export function MoreDetail(props: MoreDetailProps): JSX.Element | null; // null when items is empty
// Summary text: "More detail: <n> more" + the item names joined with commas, at meta size.

// kit/JourneyMap.tsx
export interface JourneyMapProps {
  stages: StageView[];
  leakLine: string;
  clientShort: string;
  go: (k: ScreenId) => void;
  titles: Record<ScreenId, string>;  // sidebar labels from Shell TITLES
}
export function JourneyMap(props: JourneyMapProps): JSX.Element;

// overview/Scoreboard.tsx
export function CompactScoreboard(props: { rows: SystemView["scoreboard"]; go: (k: ScreenId) => void; titles: Record<ScreenId, string> }): JSX.Element;
```

A screen then reads, in this shape (Ads as the example):

```tsx
export default function AdsScreen({ d, open, go }: ScreenProps) {
  const v = d.screens.ads;
  if (!v || v.empty) return <EmptyScreen />;
  const ev = (id: string) => v.evidence.find((e) => e.id === id);
  return (
    <ScreenFrame stage={v.stage} title={v.title} answer={v.answer} source={v.source}>
      <KpiRow kpis={v.kpis} clientShort={d.client.short} />
      <WhatToDo actions={v.actions} onEvidence={scrollTo} />
      {ev("ads.sov") && <Evidence ev={ev("ads.sov")!} icon="chart"><VoiceVsSearch rows={d.board.marketShare.sovVsSos} /></Evidence>}
      {/* ...E2-E4 */}
      <MoreDetail items={v.more}>{/* the collapsed sections */}</MoreDetail>
    </ScreenFrame>
  );
}
```

The screen file decides which component renders each evidence id; `screens.ts` decides the claim text, the order and whether a block shows at all (no data, no block).

### 7.4 `lib/insights/screens.ts`

```ts
export type ScreensInputs = Pick<Dashboard,
  "board" | "versus" | "tabs" | "shelf" | "week" | "gads" | "kw" | "seo" | "site" | "eng" | "lost" | "aiN" |
  "aiDeep" | "inflRows" | "inflStats" | "goodFit" | "shared" | "reddit" | "niches" | "client">;

export function buildScreens(ds: Dataset, parts: ScreensInputs): { screens: Dashboard["screens"]; system: SystemView };
```

Call it in `lib/insights/index.ts` after `buildTabs`: `const { screens, system } = buildScreens(ds, { ...base, versus, board, tabs });` and return them on the dashboard. Pure, no clock, no I/O, no brand names, no new numbers: every value is read from the views listed above. Do not delete or change `buildBoard`, `buildTabs`, `buildVersus` or any function golden uses; `screens.ts` only reads their output.

Tables it owns (generic, keyed by topic family or team, never by brand):

```ts
export const STAGE_OF: Record<ScreenId, StageKey> = {
  content: "discover", ads: "discover", infl: "discover",
  seo: "search", ai: "search",
  web: "consider", comp: "consider",
  shelf: "buy",
};

/** One action, one home. First match wins: exact id, then the longest topic prefix, then Move.screen. */
export const HOME_BY_TOPIC: [prefix: string, screen: ScreenId][] = [
  ["proof:", "comp"], ["reddit:", "comp"],
  ["stock", "shelf"], ["shelf:", "shelf"],
  ["gads:", "ads"], ["meta:", "ads"],
  ["ig:", "content"], ["stories:", "content"],
  ["infl:", "infl"],
  ["kw:", "seo"], ["branded", "seo"], ["serp:", "seo"],
  ["ai:", "ai"],
  ["speed", "web"], ["web:", "web"],
];
// Moves whose Move.screen is "content" and whose topic starts with "proof:" or "reddit:" therefore move to Competitors.
// Moves with topic "attention" are dropped (the blend has no screen).

export const WHY_BY_FAMILY: Record<string, string> = {
  stock: "A ranked listing nobody can buy sends the order to the next slot.",
  "gads:reenable": "Ads that ran 90+ days are your proven ones; while they are off, rivals' ads fill those searches.",
  "gads:always-on": "Ads that keep running keep the brand in front of searchers between bursts.",
  meta: "Live ad variants are the voice we can count; fewer variants means fewer places you are seen.",
  gads: "Searches where rivals' ads show and yours don't go to them by default.",
  ig: "Formats that earn the most per post this week are the cheapest reach to copy.",
  stories: "Daily stories keep you in followers' first row between posts.",
  infl: "Plays follow the creator's audience; the category of creator decides who sees you.",
  kw: "A search with no brand page in the top 3 goes to retailers and publishers.",
  branded: "Searches for your name are the demand your other channels build.",
  ai: "Answer engines name the brands on the pages they cite.",
  proof: "A claim shoppers doubt and a rival proves pushes the choice to the rival.",
  reddit: "Threads are what shoppers read when they check a brand before buying.",
  shelf: "Shoppers buy from the first slots; a lower slot is seen by fewer of them.",
  speed: "A slow first screen loses shoppers before the product shows.",
  web: "Whatever blocks the first screen stands between the shopper and the product.",
};
// Website fixes (Fix) map by area: schema -> "Ratings, prices and FAQs in page code are what Google and AI read first.",
// ux/onpage -> WHY_BY_FAMILY.web, speed -> WHY_BY_FAMILY.speed, tech -> "Clean titles and headings tell Google what a page sells."
// Lookup: two-part family ("gads:reenable") first, then the first part ("gads"). Fallback: "" and the card hides the Why line.

export const CHANNEL_BY_TEAM: Record<SchbangTeam, string> = {
  "Quick-commerce/Marketplace": "Marketplace and quick-commerce listings",
  "Performance marketing": "Google and Meta ads",
  SEO: "Google search pages",
  Social: "Instagram",
  "Tech/Web": "Your website",
  Influencer: "Creators",
  "AI search/GEO": "Pages AI assistants cite",
  Community: "Pack, product pages and Reddit",
};
```

Rules inside `buildScreens`:
- **Actions per screen.** Candidates: `tabs[screen].moves` for content, ads, ai, seo, comp, infl, web; `shelf.moves` for shelf; `reddit.moves` and the board's `proof-protein-claim` for comp (after re-homing); website `site.fixes` converted with the same shape `tabs.ts` `fromFix` uses. Re-home every candidate with `HOME_BY_TOPIC`, dedupe with `dedupeMoves`, replace any candidate whose topic matches a board move with the board move (one idea, one wording, as `pickMoves` does). Sort: Overview top-3 action for this stage first, then `byPriority`, then leverage. Keep 3. For AI, build the lost-question moves from `lost` sorted by answers missed (`n`) descending, so "Best plant protein powder brands in India" (3 of 3 engines) comes before single-engine misses; export the move builder from `tabs.ts` rather than copy it.
- **Measure.** `"<proof.label>: <proof.usLabel ?? "you"> <proof.us> today."` plus the re-check cadence by family: shelf/stock "Re-checked on the next shelf capture."; gads/meta "Re-counted on next week's refresh."; ig/stories "Compared on next week's refresh."; kw/branded/serp "Re-checked on the next page-one capture."; ai "Re-asked on the same questions next refresh."; proof/reddit "Re-read monthly."; web/speed "Re-audited on the next site capture."; infl "Re-counted monthly.".
- **KPIs.** Built from existing view values only (section 8 names the source of each). State: higher-is-better ratio you/benchmark ≥ 1 and #1 → lead (tied #1 → "Level with", state close); ≥ 0.75 → close; else behind. Reuse `VersusChannel.clientStatus` where the KPI is a versus channel.
- **Answers.** Per-screen wording rules in section 8. Use `tabs[screen].headline` where it already matches the rule; otherwise compose from the same view numbers.
- **Evidence.** Claim text from the view numbers named in section 8; drop a block whose data is empty.
- **System.** Stage KPIs, states, blocker, leak and top 3 per sections 4.2 and 4.3. Overview answer template: `"You win shoppers who are already looking (<lead facts>) but <leak stage verb phrase>: <leak KPI you> vs <leader>'s <leak KPI them>."` with one verb phrase per stage: discover "reach few who aren't", search "lose them when they search", consider "lose them when they compare", buy "lose them at the shelf". Lead facts = up to two KPIs in lead state from Search and Buy stages ("#1 in AI answers", "#1 share of shelf"). If no stage leads, start with "You trail on <n> of 4 stages".

### 7.5 Tests to add: `lib/insights/screens.test.ts`
- Every `ScreenId` with data has a `ScreenView` with `stage === STAGE_OF[key]`, 3-4 KPIs, at most 3 actions, at most 4 evidence blocks.
- Each action id appears on exactly one screen.
- `system.top` has at most 3 actions, one per stage, each also present (same id) as action 1 on its home screen.
- Demo: `system.leak === "discover"`, top ids are `shelf-stock`, `gads-reenable`, `proof-protein-claim`, the Buy stage has a blocker and state `close`.
- Every number in `action.finding` and `action.measure` appears in the source move (`gap`, `proof`); every KPI `you`/`them` appears in the source view.
- An empty dataset gives `system.empty === true` and no throw.
- The existing golden, genericity and no-financials tests walk the new keys automatically; keep them green. Scraped text (keywords, questions, captions) used in claims goes under `t`, `text` or `title` keys only if it can contain a brand name; claims built from our own templates are fine.

---

## 8. Per screen

Format for each: stage, answer rule (with demo), KPIs (source), the 3 actions (source), evidence kept (claim titles with demo numbers), "More detail" (collapsed), deleted.

### 8.1 Social content (`content`), Discover
- **Answer rule:** who won the week, their share of engagement and post count vs yours and your rank. Demo: "MuscleBlaze took 48% of Instagram engagement this week with 1 post; you took 9% with 3, #3 of 5." (`week.dominant`, `week.brands`, `week.headline`)
- **KPIs:** (1) Likes + comments, 16-22 Dec: 349 vs MuscleBlaze 1.9K, behind (`versus` instagram; note "unusual posts left out"). (2) Share of engagement: 9% vs MuscleBlaze 48% (`week`). (3) Carousels posted: 1 vs Whole Truth 4 (`week.actions` carousel proof). (4) Optional: engagement vs last week +16% (you only, state none).
- **Actions** (home `ig:*`, `stories:*`): "Brief a reply to MuscleBlaze's winning carousel" (low/medium, more of the same); "Post 2 carousels a week" (low/medium); "Run a daily story sequence" (low/low). "Prove the protein claim" leaves this screen for Competitors.
- **Evidence:** E1 `content.winner` "MuscleBlaze took 48% of the week's engagement with one post" (the dominant post picture + engagement share bar, from `WeeklyInstagram`); E2 `content.formats` "Carousels earned the most per post this week; you posted 1, Whole Truth 4" (format leaders); E3 `content.stories` claim from `week.stories` (stories per brand this week).
- **More detail:** every post this week, brand by brand; median reel plays by brand; what content works (themes); comment pulse; when you post; every post (the filterable grid); your top posts vs your median (from Overview).
- **Deleted:** dark verdict; "What the content data says" InsightGrid; `WeeklyInstagram` "Moves for next week" (`ActionCard` list at WeeklyInstagram.tsx ~line 692) and its own section header; `TabMoves`; Reddit block (moves to Competitors).

### 8.2 Ads: Meta & Google (`ads`), Discover
- **Answer rule:** the bigger of the two ad gaps first with both numbers, then the Google live gap. Demo: "Whole Truth's name is on 7.3× your active Meta ads (754 vs 103), and 10 proven Google ads are off: 5 live vs MuscleBlaze's 37."
- **KPIs:** (1) Share of voice (counts): 8% vs Whole Truth 44%, gloss "your share of the ads and posts counted; not spend" (`board.marketShare.sovVsSos`). (2) Active Meta ads: 103 vs Whole Truth 754, note "rivals counted by keyword search, retailer ads included" (`versus` meta, `metaFootnote`). (3) Google ads live, last 7 days: 5 vs MuscleBlaze 37 (`gads.stats[0]`). (4) Always-on Google ads (90+ days): 10 vs MuscleBlaze 35 (`gads.stats[2]`), note "sample capped at 30 per platform".
- **Actions:** "Turn your 10 long-running Google ads back on" (`gads:reenable`, low/high, Rule; Overview #2); "Match Whole Truth's creative volume on Meta" (`meta:volume`, medium/high, more of the same); third by priority from "Widen Google Search and Shopping coverage" (`gads:coverage`) and "Cut 3 short YouTube edits from existing reels" (`gads:video`).
- **Evidence:** E1 `ads.sov` "You hold 34% of brand searches on 8% of the voice; Whole Truth has 44% of the voice on 10%" (`VoiceVsSearch`, moved from Overview); E2 `ads.always-on` "10 always-on Google ads stopped on 2 Dec; MuscleBlaze keeps 37 live" (Google longevity/timeline chart from `google-ads/charts.tsx`); E3 `ads.meta-volume` "Whole Truth's name is on 7.3× your active Meta ads" (Meta brand bars, plus the Whole Truth ad picture from the old out-execution card); E4 `ads.proven` "Your oldest ads are your proof" (your 4 longest-running Meta ads as `CreativeCard`s).
- **More detail:** how each brand advertises on Meta (formats, destinations, longevity); recurring hooks brand by brand (`AdIntel`); every Meta ad with brand chips; Google ads by platform and format mix; Google creatives gallery; where Meta ads send people (moved from Website).
- **Deleted:** dark verdict; "What the ad data says" InsightGrid (its titles become E-claims or go); the top-level Meta/Google tab switch (it may stay inside More detail); the `ActionCard` list in `google-ads/charts.tsx` (~line 452); `TabMoves`. Keep the exported helpers tests import (`metaStats`, `metaAdList`, `metaFootnote`, `googleFootnote`, `joinAnd`, `aiHeadline`, `qGrid`, `toggleQ` per `tests/screens-ads-ai.test.mjs`).

### 8.3 Influencers (`infl`), Discover
- **Answer rule:** leader's plays vs yours, the multiple, and the creator category behind it. Demo: "True Elements' creator tags earn 5× your plays (175K vs 35K), mostly from food & recipe creators; yours come from fitness & gym."
- **KPIs:** (1) Plays on tagged posts: 35K vs True Elements 175K (`inflRows`). (2) Tagged posts disclosed as paid: 0 vs RiteBite 3 (`inflRows.paid`). (3) Creators who tag you and a rival: 2 (state none, "rivals not compared"; from `shared`). Do not compare creator counts per brand: the sample is the latest ~21 tagged posts per brand.
- **Actions:** "Brief food & recipe creators the way True Elements does" (medium/high); "Sign the creators who post for you and a rival" (`infl:shared`, low/medium, Rule); "Start a small disclosed creator programme" (medium/medium, Rule).
- **Evidence:** E1 `infl.categories` "True Elements' tags come from food & recipe creators (12 of 21); yours from fitness & gym (15 of 21)" (who talks about each brand); E2 `infl.goodfit` "<n> good-fit creators post in your category but not for you" (`GoodFit`, first 6 cards); E3 `infl.niches` from `niches` top niche (`CreatorNiches`).
- **More detail:** every creator (the table with filters); what the creator data says.
- **Deleted:** dark verdict and the H2 "Lots of creators tag Yoga Bar. Few of them are heard." (the answer replaces it); InsightGrid; `TabMoves`.

### 8.4 SEO & search (`seo`), Search
- **Answer rule:** share-of-search leader vs you, plus the trend. Demo: "MuscleBlaze leads share of search at 49% vs your 34%; you gained 7 pts in a year but slipped from 40% to 35% since Sep."
- **KPIs:** (1) Share of search: 34% vs MuscleBlaze 49%, gloss "your share of searches for the 5 brands' names" (`board.marketShare.shareOfSearch`). (2) Brand searches a month: 367K vs MuscleBlaze 528K (`versus` branded). (3) Category searches reached: 3.3% vs MuscleBlaze 3.3%, level, `source: "estimate"`, note "benchmark click-through" (`board.demandCapture`). (4) Main keywords in Google's top 3: 1 of 16, level with MuscleBlaze and RiteBite (`versus` organic).
- **Actions:** "Test a page for "whey protein" (450K/month)" (kw, medium/high, Information); "Rank for "healthy snacks" and 5 more open searches" (`kw:white-space`, medium/medium, Information); "Close the branded-search gap with MuscleBlaze" (`branded`, high/high, more of the same).
- **Evidence:** E1 `seo.trend` "Your share of search rose 7 pts in a year, then slipped from 40% to 35% since Sep" (share-of-search bars + 12-month trend, moved from Overview); E2 `seo.missed` "1.4M monthly searches land on page-one spots you don't hold; "whey protein" alone is 450K" (missed searches list from `DemandCapture`, top 5 with holder); E3 `seo.open` "6 searches (84K a month) have no brand in Google's top 3" (`WhiteSpace`); E4 `seo.defend` "You are #1 on Google for "oats" (368K a month) and your brand search grew +238% in a year" (two fact tiles from `board.strengths`).
- **More detail:** search demand table (`KeywordVolume` without its actions); who ranks for your category; how the tracked brands rank; sites that hold page one; where each brand shows up (keyword matrix); how to break in; breakout and rising searches; where search is hottest; brand search interest; content ideas.
- **Deleted:** dark verdict and the duplicate hero H2 ("Yoga Bar is on Google's page one for 1 of 16..."); `KeywordVolume` `ActionCard` list (~line 503); `TabMoves`. SEO is 15.4 screens today: it must come down to 4.

### 8.5 AI visibility (`ai`), Search
- **Answer rule:** your answer count vs next best, and the weak engines. Demo: "You lead AI answers, 15 of 24 vs Whole Truth's 12, but ChatGPT and Perplexity name you in only 4 of 8 each."
- **KPIs:** (1) AI answers naming you: 15 of 24 vs Whole Truth 12, Next best, lead (`versus` ai). (2) Share of AI mentions: 37% vs Whole Truth 30% (`board.marketShare.shareOfAI`). (3) ChatGPT answers naming you: 4 of 8 vs the brand ChatGPT names most (`aiDeep.engines`); use the weakest engine, by data. (4) Questions where AI names others, not you: 5 (`lost.length`, state behind when > 0, rivals not compared).
- **Actions:** "Win the answer: "Best plant protein powder brands in India"" (3 engines skip you; low/medium, Information); "Win the answer: "Healthy snack brands in India with no preservatives"" (2 engines); "Get named in more ChatGPT answers" (`ai:engine:ChatGPT`, medium/medium). Order by `byPriority` then answers missed.
- **Evidence:** E1 `ai.engines` "Gemini names you in 7 of 8 answers; ChatGPT and Perplexity in 4 of 8" (`EngineScorecard`); E2 `ai.lost` "5 questions name rivals and not you, led by plant protein on all 3 engines" (the "where AI leaves you out" table); E3 `ai.sources` "These are the sites AI cites in your category: the outreach list" (sources AI trusts, `domains`).
- **More detail:** question by question; see the answers (`AnswerTranscripts`, keep "rebuilt from captured text, not a screenshot"); answers naming each brand, of 24; brands AI recommends that you don't track; which AI chatbots send people to websites in India (`PlatformShare`, StatCounter).
- **Deleted:** dark verdict with engine chips; "What the AI data says" InsightGrid; `TabMoves`.

### 8.6 Website (`web`), Consider
- **Answer rule:** fronts behind and the one where you are level, with the speed numbers. Demo: "Your website trails rivals on 5 of 6 fronts and is level only on speed: 80 vs RiteBite's 86 on mobile."
- **KPIs:** (1) Schema score, like for like: 58 vs Whole Truth 92, gloss "code that tells Google and AI what a page sells: ratings, prices, FAQs" (from the schema fix proof). (2) Mobile speed, home: 80/100 vs RiteBite 86, close (`versus` speed). (3) Technical checks passed: 9 of 15 vs the best rival (`site` scorecards). (4) Optional: fronts behind rivals: 5 of 6 (state behind; `site.stats`).
- **Actions:** "Add ratings, breadcrumbs, lists and FAQs to your page code" (schema fix, low/high, Information; reword the title in `site.ts`, today "Add AggregateRating, BreadcrumbList, ItemList and FAQPage markup", and check `site.test.ts`); "Move the notification prompt off the first screen" (low/high, Structure); "Put products in the first screen of listings" (low/high, Structure).
- **Evidence:** E1 `web.first-screen` "A notifications prompt covers your header on every page; RiteBite and True Elements pass" (side-by-side screenshots, `ShotWall`); E2 `web.h2h` "You trail on 5 of 6 fronts and are level on speed" (head-to-head cards); E3 `web.schema` "Whole Truth scores 92 on schema like for like; you score 58" (schema matrix).
- **More detail:** the other website fixes as one compact table (title, impact, effort, area); SEO audit in four parts; more page experience fixes; loading speed; Core Web Vitals, mobile home; catalogue.
- **Deleted:** dark verdict with `SiteStats`; "What the website data says" InsightGrid; the `ActionCard` list in `SiteAudit.tsx` (~line 170); `TabMoves`. "Where Meta ads send people" moves to Ads More detail.

### 8.7 Competitors (`comp`), Consider
Re-scoped (section 2.2): how shoppers compare you with the rival next to you. Sidebar label stays "Competitors".
- **Answer rule:** the proof gap with both numbers, then what shoppers say. Demo: "Whole Truth proves its claims in 45% of its Google ads, you in 5%, and Reddit's loudest complaint about you is the protein claim (net −80)."
- **KPIs:** (1) Google ads with a "tested / certified" line: 5% vs Whole Truth 45% (`gads.themes`). (2) Reddit, protein & label claims: net −80, "Public opinion, not verified", rivals not measured (`reddit.themes`). (3) Reddit overall: net −19 across 7 threads, same labels (`reddit.netLabel`).
- **Actions:** "Prove the protein claim, on pack, in ads and in threads" (`proof:lab-tests`, high/high, Information; Overview #3); "Answer threads on r/Fitness_India and r/protein_deals with a named brand account" (`reddit:response`, medium/medium); "Guarantee shelf life on shakes deliveries" (`reddit:freshness`, medium/medium, Rule).
- **Evidence:** E1 `comp.proof` "Whole Truth leads with proof: "tested / certified" in 45% of its Google ads, "clean label" in 90%" (claim/hook comparison from `gads.themes`); E2 `comp.reddit` "Reddit doubts your protein claim: 21% of upvotes, net −80" (`RedditPulse` compact: theme bars, one quote with community and date, never a username, label "Public opinion, not verified"; merged with Overview's `ReputationRisk`); E3 `comp.threat` "Whole Truth is close behind where you lead and far ahead where you trail" (`Threat`, with its rule line, moved from Overview); E4 `comp.profile` "Pick a rival: what they do better, what to borrow, where they are weak" (the deep dive, analyst notes).
- **More detail:** the rival's best creatives; every Reddit thread.
- **Deleted:** "All 5 brands side by side" table (Overview's scoreboard carries it); dark verdict; `TabMoves`. The moves that used to sit here (Meta volume, carousel reply, Google coverage) now live only on their home screens.

### 8.8 E-com & quick commerce (`shelf`), Buy
- **Answer rule:** your share and rank, then the blocker, then the biggest missing search. Demo: "You hold 22% of the shelf, #1 of 5 tracked, but 6 ranked listings were out of stock and you are not in the top 15 for peanut butter."
- **KPIs:** (1) Share of shelf: 22% vs RiteBite 9%, Next best, lead (`shelf.tiles`, `board.marketShare.shareOfShelf`; note "top 15 results on 6 apps, Bengaluru, 22 Dec"). (2) Ranked listings out of stock: 6 vs the tracked rival with the fewest (`shelf.stock`), lower is better, behind. (3) Top-3 slots held: 10 of 54 vs the brand holding the most, tracked or not (label untracked brands "not tracked"). (4) Shopper ratings on the shelf: 299K, the most of any tracked brand, lead (`shelf.socialProof`).
- **Actions:** "Restock the #1 protein bar listing on Amazon" (`stock`, low/high, Information; Overview #1); "Win a top-3 slot for "muesli" on the apps" (`shelf:top3:muesli`, medium/high); third by priority from "Test a top-3 push for "peanut butter"" and "Win #1 for "protein bar" on Blinkit".
- **Evidence:** E1 `shelf.stock` "6 ranked listings could not be bought, including #1 for "protein bar" on Amazon" (`StockGallery`); E2 `shelf.by-search` "You own the protein bar shelf (39%) but not muesli or peanut butter" (share of shelf by search + who owns the top 3 slots); E3 `shelf.ratings` "Where you are out-ranked, the #1 listing has more ratings" (social proof chart / your listing vs the #1 listing); E4 `shelf.price` "RiteBite ranks at 1% off; you discount 29%" (`PriceDots`).
- **More detail:** what shoppers see first (per app top 3 cards); presence by platform; quick commerce vs e-commerce; the shelf rivals you don't track; your listing vs the #1 listing, every app.
- **Deleted:** dark hero with 5 tiles and "4 moves for this tab" link (`Hero`, `VerdictPanel`); "What the shelf says" InsightGrid (its titles become E-claims); the "Moves" section with `MoveCard`s.

---

## 9. Copy rules (copywriting + copy-editing)

1. **Answer first.** Every screen and Overview open with the verdict line. Never "Here is how you compare".
2. **Headings are claims.** Evidence titles are sentences with a number ("Carousels earned the most per post this week; you posted 1"). Topic titles ("Social proof", "Loading speed") are allowed only inside More detail.
3. **Actions are verb first** and specific about where: "Restock the #1 protein bar listing on Amazon", not "Improve stock availability".
4. **One idea per card**, at most 2 lines per card body. Cut "very", "really", "almost".
5. **No new claims.** Every number comes from the view model. Keep every caveat the data carries: "estimate", "sample", "counts, not spend", "collabs", "not measured", "Public opinion, not verified" (Reddit), "rebuilt from captured text, not a screenshot" (AI answers), "rivals counted by keyword search, retailer ads included". No Reddit usernames. No rupee outcomes, no crore, lakh or revenue; product prices (₹ per 100 g) are fine.
6. **Gloss jargon the first time on a screen** (tile `gloss` or evidence subtitle):
   - Share of voice (SOV): your share of the ads and posts we counted this week; counts, not spend.
   - Share of search (SOS): your share of Google searches for the 5 tracked brands' names.
   - Excess share of voice (ESOV): share of voice minus share of search; brands above zero tend to grow share (Binet & Field benchmark, not measured here).
   - Share of shelf: your share of the first 15 results on the apps we checked.
   - Top 3: the first three results, the ones a shopper sees without scrolling.
   - Schema: code on a page that tells Google and AI what it sells (ratings, prices, FAQs).
   - LCP / INP: how long the main content takes to show / how fast the page reacts to a tap.
   - Always-on ad: an ad that has run 90 days or more.
7. **No AI tells** (copywriting skill): no "It's not X, it's Y", no colon reveals ("The result? ..."), no em dashes in titles or chips, no "unlock", "seamless", "robust", no middle-dot meta strings ("A · B · C"), no "→" appended to link text, no ALL CAPS labels.
8. **Same words everywhere.** A move has one title on Overview and on its screen. Stage names are always Discover, Search, Consider, Buy. State words are always Ahead, Close, Behind, Not measured.
9. **Brand names come from data**: "you" for the client in running text, `short` names for rivals.
10. **No "Brief Schbang" or "Ask Schbang" CTAs.** The sidebar "Talk to your Schbang team" stays as is.

---

## 10. Build order and acceptance

**Phase 1 (one builder): view model.** Types in `dashboard.ts`, `lib/insights/screens.ts`, `screens.test.ts`, the `site.ts` schema-fix title reword, the exported lost-question move builder in `tabs.ts`. `npx tsc --noEmit`, `npm run lint`, `npm test` green; `data/demo/yogabar/golden.json` unchanged.

**Phase 2 (one builder): kit + tokens + Shell.** Tokens in `globals.css`, `components/dashboard/kit/*`, `GoOpts.anchor` scrolling in Shell, `--client` on the Shell root, the plan removal (section 5).

**Phase 3 (parallel, one builder per screen):** Overview, then content, ads, infl, seo, ai, web, comp, shelf, each to section 8. A builder touches only its screen file, the subcomponents it trims (remove their action lists and headers) and moves the blocks section 4.5 assigns to it.

**Phase 4 (one builder): cleanup.** Delete unused exports in `board/Board.tsx` (`Moves`, `Matrix`, `KpiStrip`, `KpiRow`, `Inaction`, `OutExecutionCards`, `AnswerHero`, `Strengths` once moved), `versus/VersusOverview.tsx` fallback parts, `verdict/TabVerdict.tsx` (`TabVerdict`, `TabMoves`, `VerdictPanel`), old `MoveCard`/`ActionCard`/`askHref`/`AskLink`; move `kit.tsx` survivors to `kit/basics.tsx`. Do not delete insight functions in `lib/insights`.

**Acceptance (Playwright on your own port, 1440 × 900 and 390 × 844):**
- Overview `scrollHeight` ≤ 2,800 px at 1440 (today 7,785) and ≤ 6,000 at 390 (today 15,610).
- Every stage screen ≤ 3,600 px at 1440 with More detail closed, ≤ 8,000 at 390. No horizontal page scroll at 390.
- At 1440 × 900 without scrolling: the answer line, the full KPI row and the "What to do" heading are visible on every screen.
- Rendered text contains none of: "Moves", "moves for this tab", "Show moves", "The moves", "Impact × effort", "What we'll track", "proposed target", "half the gap", "Growth plan", "Brief Schbang", "Ask Schbang", "90-day".
- `/c/yogabar?s=plan` renders Overview.
- Overview shows exactly 4 journey stages, exactly 3 action cards, one per stage, each linking to its screen; the same titles appear as action 1 on Shelf, Ads and Competitors.
- At most 4 font sizes in computed styles of `main` (ignore the sidebar).
- Each screen: at most 4 KPI tiles, at most 3 action cards, at most 4 evidence blocks outside `<details>`.
- `npx tsc --noEmit`, `npm run lint`, `npm test` green; `golden.json` unchanged; no images outside `/demo/`; no new network fetches.
