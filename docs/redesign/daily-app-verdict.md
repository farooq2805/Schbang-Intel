# Schbang Intel: verdict on design concepts A, B and C

I judged all 11 renders, cropped into readable chunks in /tmp/claude-0/s/958940456073/scratchpad/wf16/judge/, from three points of view:
- the Yoga Bar CMO who opens this every morning;
- a first-time junior marketer who has to understand it;
- a senior product designer.

I spot-checked numbers against the wf14 after/*.txt files: 84% of RiteBite's creator plays, 270 listings, Whole Truth 49% engagement, 58 vs 92, 46K. They match. B's "about 6.5 ads for each of yours" is the concept's own arithmetic (861 / 132) and is not marked as derived.

## Scores (1-10; for build effort, higher means easier on the current Next.js codebase)

| Criterion | A "Channels" (Slack) | B "Console" (MoEngage) | C "Today" (inbox + panel) |
|---|---|---|---|
| Daily usefulness | 8 | 7 | **9** |
| Understandable by anyone | 7 | 6 | **9** |
| Premium look | 7 | 7 | **9** |
| Evidence / actions clarity | **9** | 8 | 8 |
| Build effort (higher = easier) | 5 | **7** | **7** |
| **Total / 50** | 36 | 35 | **42** |

## Winner: C, "Today"

**What the CMO gets:** one calm page that reads top to bottom:
1. a brief;
2. an honest "since last audit" note;
3. 4 stage tiles, each headed by a plain sentence ("MuscleBlaze puts out about 5 times as many ads and posts as you.");
4. 3 actions with Owner, Due and Status;
5. a decision queue sorted by verb: **Fix now 5 / Copy from rivals 7 / Double down 4**.

That queue is the best answer to "something I use daily". It is a to-do inbox, not a report.

**What the junior gets:** C reads best for someone new.
- Every tile states its conclusion in a sentence before showing any number.
- Every "vs" names both brands.
- The queue labels tell you what to do.
- It has the least jargon of the three.

**What the designer sees:** C has the most restraint.
- Warm grey canvas, white cards, Sora only for the headline.
- Colour is kept for status.
- The Ads split view and right panel are the cleanest drill-down: both MuscleBlaze creatives, then "The numbers 685 vs 332", "Likely why", the linked recommendation, and Get the brief / Snooze / Done.

It still looks like Slack, Linear and MoEngage without copying any of them: a sidebar with unread counts, a scope bar, per-item threads.

**Build:** C maps almost one-to-one onto components/dashboard/kit:
- KpiRow becomes the tiles;
- FindingList / Evidence becomes the queue;
- OutlierStrip becomes the table;
- Recommendation becomes the task rows;
- DetailModal becomes the panel.

Shell.tsx keeps a light sidebar. C needs no new mental model like A's "everything is a chat message".

### Why not A or B
- **A, Channels**
  - It is the most literal answer to "like Slack" and has the richest evidence on Home: big outlier creatives, out-of-stock listing rows, a verbatim Reddit quote.
  - But the "Schbang Intel APP" bot header on every message adds noise. The 3-column layout squeezes the content to about 715px, and the page is long (3,092px).
  - Rebuilding every screen as a message feed is the biggest code change.
  - Its ×2 stack shows one image. B and C show both MuscleBlaze creatives, which actually answers "are these the same ad?".
- **B, Console**
  - It is the most complete. The Scoreboard (8 rows, you vs best rival), the share-of-search card, the outlier table with "Not ranked" and the needs-attention feed are all on Home.
  - But it is the densest, table-heavy for a junior, and Home has no single "start here".
  - The selected row and outlier highlight use a salmon tint that reads as Risk, which breaks its own colour rule.

## Grafts onto C

### From A (Slack)
1. **Evidence inside the Fix-now queue.** Show A's out-of-stock listing rows with thumbnails and "Out of stock" in red, and the verbatim Reddit quote card ("Yogabar's shady 20g protein bar…", r/Fitness_India, 183 upvotes, public opinion, not verified). C currently shows a generic "Reddit" icon.
2. **Big creatives for the top outliers on Home.** Use A's 3-card row (RiteBite 102×, your collab 83×, your Meta ad 28×) with the "Why these 3" note. C's 64px thumbnails undersell the proof.
3. **A labelled "What this means:" line** on every finding and in the panel, in A's grey callout style.
4. **Thread mechanics:**
   - the owner picker with "Me / invite a colleague / Your Schbang team";
   - "Owners get the task and this thread by email";
   - the "Also send to #channel" checkbox;
   - an honest empty "No replies yet" state.
5. **The "4.9× usual" tooltip** ("4.9 times as long as MuscleBlaze's typical ad stays live (its median). Outlier = at least 3× usual.") and the plain outlier definition box on the channel page.
6. **The "Get this every Monday → Set up digest" bar** at the end of Today. Optionally name sidebar channels with "#" for Slack familiarity; C already does this for Social.

### From B (MoEngage/WebEngage)
1. **The Scoreboard table:** 8 rows, a you-vs-best-rival dot range, and a Gap column. Make it a "Scoreboard" tab on Today. C only links to it from the sidebar.
2. **The action table's "Measure today" column,** the All / Mine / Unassigned filter and the "3 to do · 0 in progress · 0 done" summary.
3. **The count line under the brief:** "5 risks · 14 gaps · 5 strengths, across 8 channels".
4. **"Big searches you are missing"** (whey protein 450K/mo, and so on) inside the share-of-search card.
5. **Saved views** (Ads only, Rivals' wins) in the sidebar, and the footer links "How we know / Glossary / Keyboard shortcuts".
6. **The "How we rank" footnote,** with the greyed "Not ranked" RiteBite 577× row kept inside the outlier table, not as a separate note.

### Fixes to C itself
- **Drop the orange "new" dot on every queue item.** On a first audit everything is new, so the dots mean nothing. Show them only once a second capture exists.
- **Replace the salmon selected-row tint** in the outlier table (B has the same problem) with a neutral fill plus an orange left edge. Pink reads as Risk.
- **Lengthen the You/rival bars in the stage tiles.** At about 90px wide, 10% vs 53% doesn't land at a glance.
- **Give the queue's Reddit item a real artefact** (graft A1) instead of an icon placeholder.
- **Label derived figures** (5×, 8×, 6.5×) as "about" or with a hover note that shows the two source numbers.

## PNGs that best show each concept's home
- A: /tmp/claude-0/s/958940456073/scratchpad/wf16/concept-A/home-1440.png
- B: /tmp/claude-0/s/958940456073/scratchpad/wf16/concept-B/home-1440.png
- C: /tmp/claude-0/s/958940456073/scratchpad/wf16/concept-C/home-1440.png

The best drill-down render is /tmp/claude-0/s/958940456073/scratchpad/wf16/concept-C/ads-1440.png.
