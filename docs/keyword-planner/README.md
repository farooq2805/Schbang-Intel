# Keyword Planner hand-off

`keywords.csv` lists the 72 keywords the demo client tracks today, one per line:
the client's SEO seed keywords first, then the category and brand keywords
already in `keywordVolumes` (Google Trends related queries are left out). It
has no header row, so Keyword Planner can take it as an upload.

## Getting the numbers

1. In Google Ads, open **Tools > Keyword Planner > Get search volume and forecasts**.
2. Upload `keywords.csv` (or paste the list). Set the location (India for the demo) and language (English).
3. Open **Historical metrics** and pick the last 12 months.
4. Click **Download keyword ideas** and choose **.csv**. Google writes a UTF-16, tab-separated file named like `Keyword Stats 2026-12-22 at 10_00_00.csv`.
5. Import it:

```bash
npx tsx scripts/import-keyword-planner.ts "Keyword Stats ….csv" --dry-run   # check what would change
npx tsx scripts/import-keyword-planner.ts "Keyword Stats ….csv" --captured 2026-12-22
```

Restart the dev server afterwards: the demo store caches the dataset.

## What the importer does and does not do

- Reads `Keyword`, `Currency`, `Avg. monthly searches`, `Three month change`, `YoY change`, `Competition`, `Competition (indexed value)`, `Top of page bid (low range)`, `Top of page bid (high range)` and every `Searches: Mon YYYY` column.
- Replaces rows with the same keyword (keeping whether the keyword was a seed, brand or Trends term) and appends new keywords. Only the `keywordVolumes` part of `dataset.json` is rewritten.
- Never estimates. An account without active ad spend shows ranges such as `1K – 10K`: `volume` is left empty and the range is kept in `volume_range`. Empty or `--` cells stay empty.
- Bids are stored only when the export is in USD (the fields are `*_usd`). Bids in other currencies are reported as a warning and left empty, never converted.
- Does not set difficulty, intent or CPC: Keyword Planner does not report them.

The parser lives in `lib/ingest/keywordPlanner.ts`; its test uses a small synthetic export in `data/samples/keyword-planner/tiny-export.csv`.
