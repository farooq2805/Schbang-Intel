# Schbang Intel: design brief for a CMO's daily tool

The CMO's ask: "go on twitter and find out the design which you feel are relevant ... an interface which cmo used daily like slack or moengage or webengage ... and also i want any person to understand better".

Research done 29 Dec 2026. This is a brief only: no code, and the repo was not touched.

---

## 0. Where we start, and one fact the design must respect

**What works today** (screenshots in `wf14/rereview/after/`): each screen already holds the right content. That is what we audited, a one-line verdict, 3 numbers against a named rival, findings tagged Strength, Gap or Risk with the real ad, post or listing, outliers, and 3 recommendations with a measure, impact, effort and timing.

**Why it still reads as a report rather than a tool:**
- **Every screen is one long scroll.** The structure is the same each time: header, verdict, numbers, findings, outliers, recommendations, full data. The evidence sits inline, so the page is long before you reach the action.
- **"10% vs 53%" does not say who is who.** The rival's name sits under the number ("Share of voice · MuscleBlaze"). The ↔ glyph for Gap means nothing to a first-time reader.
- **Evidence repeats.** On Ads, the MuscleBlaze 685-day creative shows as two identical cards ("MuscleBlaze · 685 days 4.9× usual" twice). This is the "top performer ads are the same?" complaint.
- **The outlier ranking is unexplained.** The Overview's "Top 3 outliers" leads with RiteBite's creator reel at 102× usual. Social has a RiteBite post at 577× usual, marked "reach may be paid". The home screen never says why one is ranked and the other is not.
- **Jargon is left undefined.** Examples: "Both outliers · Copy", "Brief", "Proven Meta creatives", "Own-page ads live 90+ days".
- **Nothing on screen invites a return visit.** There is no "new since you last looked", no owner or status on recommendations, and no alert.

**The fact the design must respect.** The audit is one capture, taken 22–28 Dec 2026. There is no previous period, so "vs last week" deltas and trend sparklines cannot be shown with real numbers yet. Two exceptions exist:
- SEO's 12-month average share of search
- "your brand search grew 238% a year"

The "daily" feel therefore has to come from three things, not from fake live numbers:
1. **A work queue.** Recommendations get owners and a status.
2. **Activity.** Schbang posts notes, briefs and replies.
3. **Recapture cadence.** Each new capture turns the "Since last audit" slot from an honest empty state into real deltas.

Until a second capture exists, every delta is **vs the named rival**, never vs last period.

---

## 1. References (15)

Where they came from:
- **X/Twitter itself:** x.com and twitter.com are blocked from this machine. I opened no X post and quote none.
- **WebFetch:** it could not reach moengage.com, knowledgebase.webengage.com or 925studios.co (the host is not in this session's allowed network). Facts about those come from WebSearch result summaries of the official pages.
- **Ties to X shares:**
  - Refactoring UI (#15) grew out of design tips Steve Schoger posted on Twitter. That origin is from my background knowledge; the search confirmed only the book page.
  - Linear's March 2026 "calmer interface" refresh (#9) is the kind of release designers pass around on X, but the source used is Linear's own write-up.
  - A GitHub reference file lists designers who post dashboard work on X (@uiakanksha_, @marcelkargul). I could not verify their posts, so I don't use them.
- **Everything else:** official product docs, help centres and changelogs.

| # | Reference (source type) | URL | Pattern to borrow | Why it fits a CMO's day |
|---|---|---|---|---|
| 1 | **Slack: new Activity view (2026)** (official help) | https://slack.com/help/articles/46751260742035-Introducing-the-new-Activity-view-in-Slack | One place for every notification. Filters can be saved as tabs. You choose dense or detailed layout. The unread badge counts conversations, not messages. | A CMO already starts the day in Slack. "Activity" is the habit to copy: one place that says what needs me. |
| 2 | **Slack: sidebar redesign, Home / DMs / Activity** (official help) | https://slack.com/intl/en-au/help/articles/16764236868755-An-overview-of-Slacks-new-design | A few top-level tabs, then a channel list grouped into sections. Bold text plus a count marks what is unread. | Map the journey groups (Discover, Search, Consider, Buy) to sidebar sections and the 8 screens to "channels" with unread counts. |
| 3 | **MoEngage: new navigation** (official blog and release notes; early access July 2025, default from 1 Apr 2026, Classic retired, dark mode) | https://www.moengage.com/blog/moengages-new-navigation-and-ux-improvements/ and https://moengage.com/docs/release-notes/product/2026/march-2026 | Sidebar collapses to icons. Related actions grouped in menus, e.g. hover "Dashboards" to create one. A global "Create New" button at the top of the sidebar. | Indian D2C marketing teams live in MoEngage, WebEngage and CleverTap. Matching their shell (left nav, top-right create) removes the learning curve. |
| 4 | **MoEngage: custom dashboards** (official help) | https://help.moengage.com/hc/en-us/articles/38500413961236-Custom-Dashboards | Tiles of charts and tables. Private vs workspace dashboards. You can subscribe to a dashboard and get a snapshot by email. | "Saved view" plus "email me this" is how a CMO forwards a view to a CEO or brand head. |
| 5 | **WebEngage: Engagement Overview and Dashboards** (official knowledge base) | https://knowledgebase.webengage.com/docs/analysing-engagement-overview and https://knowledgebase.webengage.com/docs/dashboards | One time-frame plus campaign-type selector scopes Channel Overview, Channel Comparison and Engagement Trends together. You pin cards to a dashboard, then rename, resize or rearrange them. | A single scope bar at the top makes every number on the page answer the same question. Ours would be capture window plus rivals. |
| 6 | **CleverTap: Boards and the default "Today" view** (official docs) | https://docs.clevertap.com/docs/boards-v2 and https://docs.clevertap.com/docs/custom-dashboards | One default board opens first. A **Viewer** role is "best for stakeholders, executives". Pinned trends and funnels. | A read-only executive role, and a home that opens straight on what matters. |
| 7 | **Linear: Inbox with a Priority tab, plus snooze** (official docs, Priority changelog Sep 2026) | https://linear.app/docs/inbox and https://linear.app/changelog/2026-09-03-priority-inbox | Notifications split into Priority vs Other. Snooze something and it returns at the chosen time. Email digests are skipped if you already read the item in-app. | A finding is a notification that wants a decision: act, snooze or done. Priority vs Other keeps Risks from drowning in Strengths. |
| 8 | **Linear: Pulse** (official docs and changelog) | https://linear.app/docs/pulse | A feed of updates with For me / Popular / Recent tabs. A personal AI summary lands in the inbox **by 7:00 AM local time**, can be played as audio, and custom feeds can be saved. | This is the "morning brief" mechanism: a short daily digest that is read, not navigated. |
| 9 | **Linear: "A calmer interface" refresh (Mar 2026)** (official design write-up) | https://linear.app/now/behind-the-latest-design-refresh | Less important navigation is dimmed so the work area stands out. Borders, not colour, show what belongs together. The write-up warns that going too warm turns muddy. | This answers "this can't be premium, it's cluttered": premium in a daily tool means quieter chrome, not more decoration. |
| 10 | **Google Analytics 4: Home and AI overviews** (official help) | https://support.google.com/analytics/answer/15598263 and https://support.google.com/analytics/answer/11197963 | A **plain-language summary of the most important changes since your last visit**. Insight cards can be dismissed (thumbs-down hides one for 30 days). "View all insights". | This is the exact "any person can understand" pattern: a sentence first, the chart second. |
| 11 | **Amplitude: Insights and Anomaly + Forecast** (official docs) | https://www.amplitude.com/docs/analytics/insights | Automatic anomaly flags (outside a 99% confidence band). A digest email of every anomaly. Leadership digest agents post a weekly summary to Slack. | This is what our "outlier" (at least 3× usual) already is. Present it as an alert, and deliver it where the CMO already reads. |
| 12 | **Mixpanel: Boards text cards** (official docs) | https://docs.mixpanel.com/docs/boards/overview | Text cards sit beside charts to explain what a metric means and why it matters. | This is our "what this means" line made into a component. |
| 13 | **HubSpot: dashboard filters** (official knowledge base) | https://knowledge.hubspot.com/dashboards/use-dashboard-filters | One dashboard-level date filter overrides report filters. An info icon shows which filters apply to the dashboard and to each report. | An "ⓘ what's in this number" affordance stops "which rivals, which dates?" questions. |
| 14 | **Semrush: Position Tracking Landscape and Share of Voice** (official knowledge base) | https://www.semrush.com/kb/549-position-tracking-overview | You and up to 20 competitors on one graph. The graph switches between Visibility %, traffic and average position. Share of voice is weighted by search volume. | This is the familiar competitor-benchmark layout. Our SEO and shelf screens are the same shape of data. |
| 15 | **Refactoring UI: "Labels are a last resort"** (book preview; Twitter-tips origin, see note above) | https://www.refactoringui.com/previews/labels-are-a-last-resort | Write "12 left in stock", not "In stock: 12". Emphasise by de-emphasising what is around it. | Applied to us: "You 10% · MuscleBlaze 53%" becomes "MuscleBlaze gets 5× your share of voice." |

Also used, not in the 15:
- **Similarweb homepage** (https://support.similarweb.com/hc/en-us/articles/21826858593565-Similarweb-Homepage): pick your site plus up to 25 competitors. "Competitor Alerts" sits top-right, weekly or monthly. A daily "Competitor News & Updates" digest.
- **Crayon** (https://www.crayon.co/blog/webpage-summaries): insights ranked by importance. A before/after diff with "what changed and why it matters".
- **Stripe Dashboard home** (https://support.stripe.com/questions/dashboard-home-page-charts-for-business-insights): a few headline numbers with a comparison period and sparklines, widgets you can add and reorder.
- **Superhuman Split Inbox and Cmd+K** (https://help.superhuman.com/hc/en-us/articles/38449611367187-Split-Inbox-Basics): no more than about 7 splits. Triage by one question: "for today, for another day, or done?"
- **Customer.io Home refresh, 8 Apr 2026** (https://docs.customer.io/release-notes/2026-04-08-ui-refresh/): the home lets you "start where you last left off" and shows "suggested action items".

---

## 2. What makes Slack, MoEngage and WebEngage feel "daily", and the Schbang Intel equivalent

| Pattern | Seen in | Schbang Intel version (real data only) |
|---|---|---|
| Persistent left nav with grouped "channels" | Slack, MoEngage, CleverTap | Workspace = brand (Yoga Bar). Sections = Discover / Search / Consider / Buy. Items = the 8 screens. Each item carries a **red count of open Risks** and a grey count of open Gaps, e.g. "E-com & quick commerce · 1 risk". |
| Home / "Today" / Activity | Slack Activity, GA4 Home, Customer.io Home, Linear Pulse | Home opens on "**3 things to act on**" (the 3 current recommendations), then "**New outliers**", then the stage scoreboard. |
| "Since your last visit" | GA4 AI overview, Linear Pulse digest | A slot that reads "First audit: changes appear after the next capture" until a second capture exists. After that it shows real deltas. Never invent a previous value. |
| Unread and alert counts | Slack, Linear Inbox | A finding is "new" until opened. Risks are always Priority, e.g. "6 ranked listings out of stock" and "Reddit protein-claim talk net −80". |
| Scope bar: date and competitors | WebEngage, HubSpot, Similarweb | Top bar: `Capture 22–28 Dec 2026 ▾`, then `Compare: MuscleBlaze · Whole Truth · RiteBite · True Elements` as toggle chips, then `ⓘ what's included`. Every number on the page obeys it. |
| KPI header with trend and delta | Stripe, MoEngage dashboards | 4 stage tiles. The delta is **vs the leading rival**, e.g. "Share of search 34%, MuscleBlaze 49%: 15 pts behind". Sparklines only where a real series exists (SEO 12-month brand-search series, if the fixture holds it); elsewhere no sparkline. |
| Sortable, filterable tables | MoEngage, Semrush, WebEngage | Outliers as one table: Brand, Channel, Item, Result, × usual, Verdict (Copy / Double down / Fix), Captured. Sort by × usual. Filter "Yours / Rivals". |
| Drill-in drawer instead of a long page | Linear, Slack threads | Clicking a finding or outlier opens a right drawer: the evidence (the actual ad, post or listing), "what this means", the linked recommendation, "Ask Schbang". The page stays short. |
| Saved views and email snapshots | MoEngage subscribe, Linear custom feeds, Slack saved tabs | Saved views such as "Ads only", "Rivals' wins" and "My tasks". "Email me this every Monday." |
| Status on recommendations | Linear issues, Customer.io action items | Each recommendation is a task: `To do / In progress / Done`, Owner (default **Unassigned**), Due (default empty), plus the measure already in the data, e.g. "Listings out of stock: you 6 today · High impact · Low effort · a few days". |
| Notifications and digest | Linear Pulse, Amplitude digest, Similarweb alerts | A Monday digest (email or Slack) with the 3 actions and any new Risks. Since the data is a weekly capture, the digest is weekly, not daily. |
| Search and command bar (Cmd+K) | Superhuman, Linear, Slack | "Search ads, creators, searches, listings…", e.g. type "685" or "whey protein" and jump to the item. |
| Empty states that teach | Linear, CleverTap empty board | "No risks here. This channel is healthy. Last checked 22 Dec 2026." |
| Onboarding tooltips | GA4 welcome tutorial | A 3-step first-run tour: "This is your scoreboard → These are this week's actions → Click any finding to see the proof." It can be dismissed and replayed from "?". |

---

## 3. "Any person can understand" patterns

1. **Sentence first, number second** (GA4 AI overviews, Refactoring UI). Each metric is written as a sentence. Example: **"MuscleBlaze keeps 19 ads running 90+ days. You keep 1."** The big "1 vs 19" sits beside it.
2. **Never "X vs Y" without names on both sides.** Write "**You 10%** · MuscleBlaze 53%", with "You" in the brand-ink colour and the rival in grey. Drop the bare "vs".
3. **One "What this means" line under each metric** (Mixpanel text cards). For share of shelf: "Of all product slots shoppers see for these 3 searches, 22% are yours."
4. **Plain words for internal jargon**, with a glossary popover on a dotted underline:
   - "Proven Meta creatives" → "Ads that ran 90+ days (the best public sign an ad works)".
   - "102× usual" → "**102 times** this brand's typical reel".
   - "Outlier" → "Unusually big hit: at least 3 times the brand's normal".
   - "Copy / Double down / Fix" stay, each with a one-line tooltip: "Copy = a rival's win worth adapting".
   - "Brief" → "Get the brief".
5. **Fixed colour meaning everywhere**, never used for decoration:
   - Red = Risk (act now)
   - Amber = Gap (behind a rival)
   - Green = Strength (ahead)
   - Grey = neutral or context

   Brand yellow (Yoga Bar's logo) must not carry meaning. The current yellow underline under the numbers competes with the status colours.
6. **Icon plus word, never a glyph alone.** Replace ↔ with a pill "▼ Gap · behind MuscleBlaze". Use "▲ Strength" and "● Risk". Colour is never the only signal (accessibility).
7. **Progressive disclosure in three layers:**
   - Layer 1 (scan): the sentence, two numbers, a status pill.
   - Layer 2 (drawer): evidence thumbnails, "likely why", the recommendation.
   - Layer 3 ("Full data" tab): tables and method.
   - "How we know" becomes an ⓘ on each number, not a section at the bottom.
8. **Show the real thing as the example.** Every claim gets a thumbnail of the actual ad, post, listing or AI answer. Quote it, e.g. ChatGPT's "buy MuscleBlaze High Protein Oats or Pintola…".
9. **One item, one card.** De-duplicate identical creatives into "2 creatives, 685 days each" with a ×2 stack badge. This fixes the "same ads" complaint.
10. **Say why something is ranked first.** For example: "Top outlier: RiteBite creator reel, 71.9K plays (102×). Not shown: a RiteBite post at 577× flagged 'reach may be paid'."
11. **Readable at a glance on a phone.** The 390px layout shows the sentence, the two numbers and the action. Tables become cards.

---

## 4. Three directions

All three use the same real numbers. These examples are taken from the page text:
- **Discover:** share of voice 10% vs MuscleBlaze 53%
- **Search:** share of search 34% vs 49%
- **Consider:** proof lines in Google ads 6% vs Whole Truth 48%
- **Buy:** share of shelf 22% vs RiteBite 9%; 6 ranked listings out of stock
- **Recommendations:** restock the #1 Amazon protein bar; prove the protein claim (Reddit net −80); turn the 10 long-running Google ads back on
- **Outliers:** RiteBite reel 71.9K plays 102×; your collab reel 9,761 likes + comments 83×; your Meta ad 332 days 28×; MuscleBlaze 2 creatives 685 days since 11 Feb 2025

### Direction A: "Channels" (Slack-style workspace)

**Mental model.** Your brand is a Slack workspace. Each part of the shopper journey is a channel. Schbang Intel and your Schbang team post findings into the channels. You reply, assign, and mark them done.

**Layout:**
```
┌ Top bar: [Yoga Bar ▾ workspace]  [⌘K Search ads, creators, searches…]   [Capture 22–28 Dec ▾] [🔔 4] [avatar] ┐
├ Left nav (dark, Slack-like) ──────┬ Main: channel feed ──────────────────────────────┬ Right: thread ─────────┤
│ Home                               │ # ads-meta-google · 3 findings · 1 risk         │ Thread: "10 of your     │
│ Activity        (4)                │ ─────────────────────────────────────────────── │ Google ads stopped"    │
│ My tasks        (3)                │ ● Risk  Schbang Intel · 28 Dec                   │ Evidence: 4 text ads,  │
│ DISCOVER                           │  10 of your Google ads that ran 90+ days         │ 336 / 328 / 327 days   │
│  # social-content                  │  stopped; the last on 2 Dec 2026.                │ Recommendation + task  │
│  # ads-meta-google      ● 1        │  [ad thumbs ×4]  [Assign] [Get brief] [Reply 2]  │ status/owner/due       │
│  # influencers                     │ ▼ Gap  MuscleBlaze has kept 2 creatives live     │ Replies from Schbang   │
│ SEARCH  # seo  # ai-visibility     │  685 days … [×2 stack thumb]                     │ strategist             │
│ CONSIDER # website # proof    ● 2  │ ▲ Strength …                                     │ [Message Schbang team] │
│ BUY     # ecom-quick-commerce ● 1  │ Pinned: scoreboard strip (1 vs 19 · 4 vs 36 …)   │                        │
└────────────────────────────────────┴─────────────────────────────────────────────────┴────────────────────────┘
```

**Home.** It reads like Slack Activity, a single feed sorted by priority:
1. Pinned at the top: "This week's 3 actions", each with a status chip.
2. Then every Risk across channels.
3. Then new outliers posted as messages ("🔺 New outlier in # influencers: RiteBite reel 71.9K plays, 102× usual").
4. A small 4-tile stage scoreboard as the "channel topic" line.

**Channel screen.**
- The header line (channel topic) holds the verdict sentence and 3 numbers.
- The feed holds findings as messages with evidence attachments, most urgent first.
- Outliers are messages with a "🔺 Outlier" tag.
- "Full data" is a channel tab, like Slack's Files and Canvas tabs.

**Recommendations, outliers and evidence:**
- Each recommendation is a pinned message that is also a task.
- Evidence opens in the thread panel.
- "Talk to your Schbang team" becomes the thread reply box, so the agency relationship lives inside the product.

**Visual style:**
- Dark aubergine-to-charcoal sidebar, white content area.
- System sans (Inter or Lato class) at 15px base.
- Medium density.
- Status colours only on pills and the left edge of a message.

**Strengths:**
- Most familiar shell possible.
- Collaboration and the agency relationship are first-class.
- Unread counts give the daily pull.

**Risks:**
- A chat metaphor can feel less authoritative for benchmark data.
- Comparisons across channels are weaker.
- It needs real human posts from Schbang to feel alive. If only the bot posts, it is an empty Slack.

### Direction B: "Console" (MoEngage / WebEngage-style analytics console)

**Mental model.** A marketing analytics product. Pick your scope at the top, read the KPI header, scan the benchmark tables and charts, and move work across an actions board.

**Layout:**
```
┌ Top bar: Schbang Intel · Yoga Bar ▾ | Capture 22–28 Dec 2026 ▾ | Compare: [MuscleBlaze✓][Whole Truth✓][RiteBite✓][True Elements✓] | ⓘ | Export | Email me this ┐
├ Left nav (icon+label, collapsible) ┬ Main ──────────────────────────────────────────────────────────────────────────────┬ Drawer (on click) ┤
│ ▣ Overview                          │ Tabs: Overview · Outliers · Actions · Full data                                    │ Evidence: actual ad  │
│ ◎ Discover ▸ Social/Ads/Influencers │ KPI header (4 tiles): label · You value · leader value · gap pill · "what it means" │ What this means      │
│ ⌕ Search ▸ SEO/AI                   │ ─────────────────────────────────────────────────────────────────────────────────  │ Linked action, status│
│ ◇ Consider ▸ Website/Proof          │ Benchmark matrix: rows = metrics, cols = You + 4 rivals; your cell outlined,        │ Ask Schbang          │
│ ▤ Buy ▸ E-com & quick commerce      │ best cell bold; cells coloured by status                                           │                      │
│ ── Saved views                      │ Chart row: share-of-search bars (49/34/10/4/3), share-of-shelf bars                │                      │
│ ── + Create view                    │ Outliers table (sortable by × usual) · Actions board (To do | In progress | Done)  │                      │
└─────────────────────────────────────┴────────────────────────────────────────────────────────────────────────────────────┴──────────────────────┘
```

**Home (Overview).**
- **KPI header.** 4 stage tiles. "Discover: You 10% · MuscleBlaze 53%, ▼ Gap" and so on, with "Buy: You 22% · RiteBite 9%, ● Risk: 6 listings out of stock".
- **Rival scorecard matrix.** The existing "Rival scorecard" promoted from a collapsed link to the main body.
- **Top outliers table.** 5 rows with a "why ranked" column.
- **Actions board.** A 3-column kanban seeded with the 3 recommendations, all "To do", owner Unassigned.

**Channel screen.** Example, Ads: Meta & Google.
- KPI header: Proven Meta creatives 1 vs 19 · Google ads live, last 7 days 4 vs 36 · Active Meta ads 132 vs 861.
- Findings as a compact list on the left (status pill, one sentence, thumb count).
- Outliers table on the right.
- "Full data" tab with the "11 tables".
- Clicking a row opens the drawer with the ad creative and "Likely why: a static image, a number-led protein hook, a clean-label claim."

**Recommendations, outliers and evidence:**
- Recommendations live on the Actions board, with impact, effort and timeline badges from the data.
- Outliers live in a sortable table.
- Evidence always opens in the drawer, never inline.

**Visual style:**
- Light, neutral grey surfaces with a white card layer.
- One accent (Schbang ink or brand) for selection only.
- Inter or IBM Plex Sans, tabular numerals, 14px base, high density.
- 8px grid, thin 1px borders, no shadows.
- An optional dark mode, as MoEngage now ships.

**Strengths:**
- Looks like the tools the client's marketing team already pays for.
- Best for comparing across rivals.
- Scales to more brands and more captures.

**Risks:**
- Easy to slide back into clutter.
- The least friendly to a non-analyst reader unless the "what this means" lines are kept.
- Without a second capture, header deltas can only be vs rival.

### Direction C: "Today" (a briefing inbox with drawers)

**Mental model.** A smart inbox (Linear Inbox, Linear Pulse, GA4's AI overview, Superhuman splits). Each morning you read a 3-line brief and clear a short queue of prioritised cards: act, assign, snooze or done. The data is there when you open a card.

**Layout:**
```
┌ Top bar: Schbang Intel · Yoga Bar ▾ | ⌘K | Capture 22–28 Dec 2026 · vs 4 rivals ⓘ | 🔔 | avatar ┐
├ Left nav (light, quiet) ┬ Main: Today ─────────────────────────────────────────────────┬ Drawer (slides over right 40%) ┤
│ Today          (6)      │ Brief (3 sentences, plain language):                          │ Card title + status pill        │
│ Fix now        (2)      │ "AI names you most, but you lose shoppers before they search, │ The evidence (real listing/ad)  │
│ Copy from rivals (3)    │  to better-proved rivals and at empty shelf slots."           │ What this means (1 line)        │
│ Double down    (3)      │ Since last audit: first audit, changes appear after next one  │ Numbers: You · leader           │
│ Done                    │ ─────────────────────────────────────────────────────────────│ Recommendation + measure        │
│ ── Journey              │ FIX NOW                                                       │ [Assign] [Get brief] [Snooze]   │
│  Discover · Search      │ ● Restock your #1 protein bar on Amazon   [thumb] [Open]      │ [Mark done] [Ask Schbang]       │
│  Consider · Buy         │ ● Reddit doubts your protein claim, net −80   [Open]          │                                 │
│ ── Scoreboard           │ COPY FROM RIVALS                                              │                                 │
│ ── Ask Schbang          │ ▼ MuscleBlaze has run 2 ads for 685 days  [×2 thumb]          │                                 │
│                         │ ▼ RiteBite creator reel: 71.9K plays, 102× usual  [thumb]     │                                 │
│                         │ DOUBLE DOWN                                                   │                                 │
│                         │ ▲ Your collab reel: 9,761 likes+comments, 83× usual           │                                 │
│                         │ ▲ Your Meta ad has run 332 days, 28× usual                    │                                 │
│                         │ Scoreboard strip (4 stages, You vs leader)                     │                                 │
└─────────────────────────┴───────────────────────────────────────────────────────────────┴─────────────────────────────────┘
```

**Home ("Today").**
1. A 3-sentence brief (the existing verdict, plus one line each for the top risk and top opportunity).
2. The "Since last audit" slot (empty state for now).
3. Cards grouped into at most 4 splits: Fix now, Copy from rivals, Double down, Done.
   - Each card: one sentence, the two numbers, one evidence thumbnail, a status chip and owner.
   - Card actions: Open, Assign, Snooze, Done (Superhuman's "today / another day / done").
4. The 4-stage scoreboard as a thin strip at the bottom, the "how are we doing overall" glance.

**Channel screen.**
- The same inbox, filtered to one channel, e.g. Buy → E-com & quick commerce.
- A slim header with the verdict and 3 numbers: Share of shelf 22% vs RiteBite 9% · Ranked listings out of stock 6 vs 0 · Top-3 slots held 10 of 54 vs Kellogg's 17.
- Then the cards, e.g. "6 listings could not be bought", "Kellogg's owns 'muesli' top 3 on 6 of 6 apps", "Your Zepto bar has 54.2K ratings, 16× usual".
- A "Full data" link at the end.

**Recommendations, outliers and evidence:**
- Recommendations are cards in "Fix now" with a status, owner and due date.
- Outliers are cards in "Copy from rivals" or "Double down", tagged "🔺 Outlier · 102× usual".
- Evidence lives only in the drawer, so the queue stays scannable.
- The weekly digest email or Slack post is the same brief plus the top 3 cards.

**Visual style:**
- Calm and premium, as in Linear's 2026 refresh: warm off-white canvas, quiet grey nav, black ink.
- Status colour used only on the card's leading dot and pill.
- One humanist sans (e.g. Inter Display or General Sans) at 16px base, with a larger 20–24px brief.
- Generous spacing, low density.
- Evidence thumbnails carry the visual interest.

**Strengths:**
- Easiest for anyone to understand.
- The strongest "come back daily" habit, through the queue and its counts.
- Turns the audit into decisions.
- The best fit for the CMO's stated pain ("not understanding", "clutter").

**Risks:**
- Hides the cross-rival benchmark one layer down.
- The analyst on the client team may want Direction B's matrix.
- The queue empties quickly with only 3 recommendations, so it needs weekly recapture to stay fresh.

### Recommendation

Make **C ("Today") the home and the default for every channel**. Borrow **B's scope bar and a "Scoreboard" tab** (benchmark matrix plus sortable outlier table) for the analyst. Take **A's thread-per-finding** as the "Ask Schbang" panel inside C's drawer.

The CMO gets a Slack-familiar left nav with counts, a MoEngage-familiar top bar, and a home that says in plain words what to do today.

Build order:
1. Left nav with counts and the scope bar.
2. Today queue and drawer.
3. Status, owner and due on recommendations.
4. Scoreboard tab.
5. Digest.
6. "Since last audit" once a second capture lands.

Guardrails for every direction:
- No invented trends or previous values.
- Every "vs" names both brands.
- One item, one card (de-duplicate evidence).
- Colour = status only.
- A "what this means" line under every number.
