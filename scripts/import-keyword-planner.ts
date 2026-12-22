/**
 * Imports a Google Keyword Planner export into a demo dataset's keywordVolumes.
 * Offline: reads the file you downloaded, never calls Google.
 *
 *   npx tsx scripts/import-keyword-planner.ts <export.csv> [--slug yogabar] [--country IN]
 *       [--captured 2026-12-22] [--dry-run]
 *
 * How to get the export (see docs/keyword-planner/README.md):
 *   Keyword Planner > Get search volume and forecasts > upload
 *   docs/keyword-planner/keywords.csv > Historical metrics > Download keyword ideas (.csv).
 *
 * Keyword Planner's CSV is UTF-16LE, tab-separated, with two title lines; the
 * parser (lib/ingest/keywordPlanner.ts) handles that and plain UTF-8 CSV.
 * Rows with the same keyword are replaced (keeping their seed/brand/trend
 * list); new keywords are appended. Nothing is estimated: ranges ("1K – 10K",
 * shown when the account has no ad spend) leave volume empty, and non-USD bids
 * are not converted. The export file is untrusted data: parsed, never executed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { decodePlannerBuffer, mergeKeywordRows, parseKeywordPlanner } from "@/lib/ingest/keywordPlanner";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? null) : null;
}

/**
 * Rewrites one top-level key of the dataset file in place (1-space indent, as
 * the file is written), leaving every other byte as it is so the diff shows
 * only the keyword rows.
 */
function spliceKey(raw: string, key: string, value: unknown): string {
  const start = raw.indexOf(`\n "${key}": `);
  if (start < 0) throw new Error(`Top-level key ${key} not found in dataset.json`);
  const afterStart = start + `\n "${key}": `.length;
  const next = raw.slice(afterStart).search(/\n "[^"]+": /);
  const body = JSON.stringify(value, null, 1).replace(/\n/g, "\n ");
  if (next < 0) {
    const end = raw.lastIndexOf("\n}");
    return `${raw.slice(0, afterStart)}${body}${raw.slice(end)}`;
  }
  return `${raw.slice(0, afterStart)}${body},${raw.slice(afterStart + next)}`;
}

function main(): void {
  const file = process.argv[2];
  if (!file || file.startsWith("--")) {
    console.error("Usage: npx tsx scripts/import-keyword-planner.ts <export.csv> [--slug yogabar] [--country IN] [--captured YYYY-MM-DD] [--dry-run]");
    process.exit(1);
  }
  const slug = arg("slug") ?? "yogabar";
  const dsPath = path.join(process.cwd(), "data/demo", slug, "dataset.json");
  const raw = readFileSync(dsPath, "utf8");
  const ds = JSON.parse(raw) as Dataset;
  const captured = arg("captured") ?? ds.asOf;
  const capturedAt = /T/.test(captured) ? captured : `${captured}T00:00:00.000Z`;
  const country = (arg("country") ?? ds.client.country ?? "IN").toUpperCase();

  const text = decodePlannerBuffer(readFileSync(file));
  const { rows, warnings, dateRange } = parseKeywordPlanner(text, {
    clientId: ds.client.id,
    country,
    capturedAt,
    seeds: ds.client.seo_keywords ?? [],
    brands: ds.brands,
  });
  const sourceLabel = `Google Keyword Planner export${dateRange ? ` (${dateRange})` : ""}, imported ${captured.slice(0, 10)}`;
  for (const r of rows) r.source = sourceLabel;
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (!rows.length) {
    console.error("No keyword rows found; dataset not changed.");
    process.exit(1);
  }
  const merged = mergeKeywordRows(ds.keywordVolumes ?? [], rows);
  const withVolume = rows.filter((r) => r.volume !== null).length;
  console.log(`${rows.length} keywords parsed (${withVolume} with a volume, ${rows.length - withVolume} without); ${merged.replaced} replaced, ${merged.added} added.`);
  if (process.argv.includes("--dry-run")) {
    console.log("Dry run: dataset not written.");
    return;
  }
  writeFileSync(dsPath, spliceKey(raw, "keywordVolumes", merged.rows));
  console.log(`Wrote ${path.relative(process.cwd(), dsPath)}. Restart the dev server to drop the cached dataset.`);
}

main();
