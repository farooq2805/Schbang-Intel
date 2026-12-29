@AGENTS.md

# Handoff: where the project stands (29 Dec 2026)

Read this first in a new chat. AGENTS.md (imported above) has the architecture, commands and the golden rule.

## What this is
Schbang Intel: a competitive-intelligence app Schbang (Indian creative, media and tech agency) shares with a client brand's CMO. Demo client: **Yoga Bar** vs The Whole Truth, MuscleBlaze, RiteBite Max Protein, True Elements. Business aim: show what's working / not working and upsell Schbang services.

- Repo: https://github.com/farooq2805/Schbang-Intel (main)
- Live demo (GitHub Pages, static export): https://farooq2805.github.io/Schbang-Intel/c/yogabar/?s=overview
- Previous live version = commit `bff5287` "Audit-style rebuild" (still the React screens): every screen reads What we audited → verdict → ≤3 numbers → findings (Strength / Gap / Risk, with the actual ad/post/listing) → outliers (≥3× the brand's usual AND top quarter of all brands, brands with ≥5 items) → recommendations → full data. 525 tests pass.
- Data: served demo `data/demo/yogabar/dataset.json` = Apify capture of 28 Dec 2026; frozen fixture = 21 Dec 2026 (never edit it or golden.json).

## The redesign task (done 29 Dec 2026, see "The live design")
The user wants a **very premium UI/UX redesign** of the whole app, aimed at any user seeing instantly **what's working and what's not working** for them, with premium buttons, states and interactions.

1. **Research visually** (needs the user's computer): the user has Pinterest and X/Twitter open in the **Dia browser** (Schbang tab). With computer use, skim/deep-dive there for premium dashboard and competitive-intelligence designs, and look up competitor products (Similarweb, Semrush, Pathmatics, Crayon, Klue, Brandwatch, Talkwalker, Meltwater, Sprout Social, Rival IQ, Profound, Peec AI, Pacvue, Profitero, DataWeave; Indian: Unbox Social, Konnect Insights, Locobuzz, Simplify360).
2. **Show before building**: present the proposed design (screenshots / mockups on real data) and get the user's go-ahead. They want to give suggestions first.
3. Then rebuild all 9 screens to the approved design, test, deploy.

### Design work done so far
- `docs/redesign/daily-app-brief.md`: research brief (Slack, MoEngage, WebEngage, CleverTap, Linear patterns).
- `docs/redesign/daily-app-verdict.md`: scores. **Concept C "Today" won 42/50** (A Slack-style channels 36, B MoEngage console 35).
- `docs/redesign/concepts/`: `C-home.png`, `C-ads.png` (winner), `A-home.png`, `B-home.png`, `wireframe-home.png` (simple 5-part layout the user saw).
- Concept C: Today home with a one-sentence verdict, 4 journey tiles (Discover / Search / Consider / Buy) each with a plain sentence + You-vs-rival bars, "This month's 3 actions" with owner / due / status, a decision queue **Fix now / Copy from rivals / Double down** with real thumbnails, a right-side detail panel, Slack-like sidebar with counts.
- Fixes required in C before building: it wrongly says "first audit, nothing to compare" (we DO have the 21 Dec capture: show "since last capture" changes), and remove its "Ask Schbang" box.
- Real 21 Dec → 28 Dec changes usable for "since last capture": loudest rival Whole Truth 44% → MuscleBlaze 53% (Yoga Bar 8% → 10%); AI answers naming Yoga Bar 15 → 13 of 24; Google top-3 rankings 1 → 2 of 16; Yoga Bar engagement vs last week +33%; active Meta ads 103 → 132 (MuscleBlaze 627 → 861); creator plays 35K → 46K.
- Design skills in `.claude/skills/` (impeccable, ui-ux-pro-max, hallmark, frontend-design, web-design-guidelines): use them.

## The user's preferences
- Visual over text; prescriptive actions; comparison-first; consultant / boardroom lens; "more logical"; premium, uncluttered; anyone must understand it (plain words, e.g. "share of ads & posts" not "share of voice"; green = good for you).
- Show the design and get feedback **before** building. Then work agentically with few feedback rounds.
- Live links, screenshots; times in **IST with minutes**.

## Hard rules
- Never invent numbers. Label estimates, samples, collabs, allegations and "not measured". Reddit = "Public opinion, not verified"; never show Reddit usernames.
- No rupee revenue outcomes: no crore, lakh or revenue. No "Growth plan". No "Brief Schbang" / "Ask Schbang" CTAs.
- Apify costs money: spend only with the user's approval and a hard cap per run. Never ask the user to paste API keys in chat.
- Keyword Planner work must never create, edit or launch campaigns, budgets or billing.
- Commit to main and deploy to GitHub Pages are approved. Open a PR only if asked. No model names in commits or code.
- Don't put the user's personal emails in any external request.

## The live design (29 Dec 2026)
- The user approved the thirteenth design round and asked to deploy it. It lives in `public/dash/yogabar/`: plain HTML, CSS and JS with nine tabs (`app.js` views, `data.js` computed data, `images.js` picture list, `india.js` map).
- In demo mode `/c/yogabar` redirects there. With Supabase configured, clients still get the older React screens in `components/dashboard`, because files in `public/` skip the share-token check.
- `data.js` is a snapshot of `buildDashboard` for the 28 Dec capture, and some sentences in `app.js` are written for Yoga Bar. A new capture or another client does not update it on its own.

## Deploying to GitHub Pages
Run `scripts/deploy-pages.sh "Deploy: what changed"`. It publishes `public/dash/yogabar` to the `gh-pages` branch at `/c/yogabar/`. Old `?s=<screen>` links still open the right tab. Check the Pages deployment status on GitHub afterwards.

## Other open items
- Keyword Planner CSVs (from the user's Google Ads account via the Claude Chrome extension) can be imported with `npx tsx scripts/import-keyword-planner.ts <files> [--tier]`.
- Engagement weeks bucket by UTC dates, not IST (touches golden logic; left as is, user informed).
