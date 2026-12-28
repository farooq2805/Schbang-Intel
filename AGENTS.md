# AGENTS.md

**Schbang Intel** is Schbang's client intelligence dashboard. For each client brand it compares the brand with four competitors on public data: Instagram content, Meta and Google ads, AI-answer visibility (ChatGPT, Perplexity, Gemini), competitors, influencers who tag each brand, website and business signals, and the actions to take, stage by stage. Each client gets one private link (`/c/<slug>?t=<token>`); Schbang staff manage clients and data refreshes at `/admin`.

Built on Next.js 16 (App Router) + React 19 + TypeScript, Supabase (Postgres + Storage) and Apify for scraping. It started from the MIT-licensed [geo-aeo-tracker](https://github.com/danishashko/geo-aeo-tracker) by Daniel Shashko (see `LICENSE` and `NOTICE.md`); its scoring, SSRF and page-audit helpers are kept in `lib/scoring.ts` and `lib/server/`.

## Commands

```bash
npm install
npm run dev          # http://localhost:3000 -> demo client /c/yogabar (no keys needed)
npm test             # node:test via tsx, offline
npx tsc --noEmit     # type check
npm run lint
npm run build
```

Tests live next to the code as `lib/**/*.test.ts` (and `tests/**/*.test.mjs`) and use `node:test` + `node:assert/strict`.

## Data flow

```
Apify actors ──► lib/ingest (normalise, store images) ──► Supabase tables (lib/model/rows.ts)
                                                              │
data/demo/<slug>/dataset.json (demo, no keys) ────────────────┤
                                                              ▼
                                        lib/data/store.ts  getDataset(slug) -> Dataset
                                                              ▼
                                        lib/insights  buildDashboard(dataset) -> Dashboard (lib/model/dashboard.ts)
                                                              ▼
                                        app/c/[slug]/page.tsx -> components/dashboard (client UI)
```

- `lib/model/rows.ts`: one interface per table, plus `Dataset` (everything for one client). **The contract between ingestion and insights.**
- `lib/model/notes.ts`: `ClientNotes`, the analyst-written parts (headline, positioning, competitor profiles, website cards, plan; no company financials). Edited in admin.
- `lib/model/dashboard.ts`: `Dashboard`, the view model. **The contract between insights and UI.**
- `lib/insights/`: pure functions, no I/O, no `Date.now()` (use `dataset.asOf`). One module per area: `creatives.ts`, `social.ts`, `ads.ts`, `ai.ts`, `competitors.ts`, `influencers.ts`, `web.ts`, `overview.ts`, `plan.ts`, assembled by `index.ts` (`buildDashboard`). Shared formatting in `format.ts`.
- `lib/ingest/`: Apify client and one normaliser per actor (`actors/*.ts`), image storage, the refresh orchestrator.
- `lib/data/`: `store.ts` interface with a demo implementation (reads `data/demo`) and a Supabase implementation.
- `components/dashboard/`: the client UI. `Shell.tsx` (sidebar + topbar + screen switch), `screens/*.tsx` (one per sidebar item), `CreativeCard.tsx`, `DetailModal.tsx`, `ui.tsx` (Card, H2, StatTile, Chips, InsightGrid, StackBar, Legend).
- `app/admin/`: staff area (password login, clients, notes editor, refresh button, run log).
- `app/api/cron/refresh/route.ts`: weekly refresh (Vercel Cron, `CRON_SECRET`).
- `supabase/migrations/`: schema.

## The golden rule for insights

The golden fixture (`data/demo/yogabar/fixture-2026-12-21/dataset.json`) is real Yoga Bar data from 21 Dec 2026. `buildDashboard(fixture)` must reproduce `data/demo/yogabar/golden.json` (the approved prototype's numbers) for every key in `GOLDEN_KEYS`. `lib/insights/golden.test.ts` enforces it. The reference implementation is the Python prototype in the scratchpad: `gen/app.py`, `gen/enrich.py`, `gen/infl.py`. Port its logic faithfully, but **never hard-code a brand name, handle, count or date**: read the client and competitors from the dataset so the same code works for any client.

The fixture is frozen: never edit it or `golden.json` to make a test pass. The served demo (`data/demo/yogabar/dataset.json`) is refreshed from new captures by `scripts/build-demo-refresh.ts` and its numbers change with each one, so tests that check numbers read the fixture; `lib/data/demo-live-dataset.test.ts` checks only what must hold for any capture (loads, dates not after `asOf`, every image path exists, no CDN URLs).

## Conventions

- Server-only code (secrets, Supabase service role, Apify token) stays in `lib/server/`, `lib/ingest/`, `lib/data/` or route handlers. Client components start with `"use client"`.
- Every outbound call has a deadline: `fetchWithTimeout` from `lib/server/http.ts`. User-supplied URLs fetched server-side pass `assertPublicHttpUrl` (`lib/server/ssrf.ts`).
- Request bodies are validated with zod at the top of each route.
- Next 16 uses `proxy.ts` (not `middleware.ts`) for rate limiting and admin gating.
- Path alias `@/` = repo root.
- Never store Instagram/Facebook CDN URLs as image sources: they expire. Download to Supabase Storage (`media` bucket) at ingest time.
- Styling follows the prototype: Sora (Montserrat for the wordmark), ink `#0B0A0B`, background `#F6F5F2`, Schbang orange `#FF6428`, client colours from `client.brand_colors`. Inline style objects are fine; keep the prototype's sizes, radii and spacing.

## Environment variables

All optional: with none set the app serves the demo client.

| Variable | Used by | Without it |
|---|---|---|
| `SUPABASE_URL` | `lib/server/supabase.ts` | Demo store only |
| `SUPABASE_SERVICE_ROLE_KEY` | same, server only | Demo store only |
| `APIFY_TOKEN` | `lib/ingest/apify.ts` | Refresh disabled. **Bills Apify** |
| `ADMIN_PASSWORD` | `/admin` login | Admin disabled (503) |
| `SESSION_SECRET` | signs the admin cookie | Admin disabled |
| `CRON_SECRET` | `app/api/cron/refresh` | Cron route answers 503 |

Never commit `.env`. Never run paid Apify calls in tests: use the recorded samples in `data/samples/`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
