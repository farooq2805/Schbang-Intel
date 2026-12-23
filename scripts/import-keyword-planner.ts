/**
 * Imports Google Keyword Planner exports into a demo dataset's keywordVolumes.
 * Offline: reads the files you downloaded, never calls Google.
 *
 *   npx tsx scripts/import-keyword-planner.ts <export.csv> [more.csv ...] [--tier <tier>]
 *       [--slug yogabar] [--country IN] [--captured 2026-12-22] [--dry-run]
 *
 * Tiers (docs/keyword-planner/EXTENSION_PROMPT.md runs one round per tier):
 *   round-1-*.csv = brand, round-2-* = generic, round-3-* = product,
 *   round-4-* = competitor, round-5-* = shelf-rival. The round number in the
 *   file name sets the tier of every keyword in that file; --tier (brand,
 *   generic, product, competitor, shelf-rival, or 1-5) sets it for files whose
 *   name has no round number. A keyword that already has a tier (from the
 *   tiered seed list or an earlier round) keeps it. Without either, the tier is
 *   left empty and lib/insights/keywordTiers.ts derives it from the dataset.
 *
 * How to get the export (see docs/keyword-planner/README.md):
 *   Keyword Planner > Get search volume and forecasts > upload
 *   docs/keyword-planner/keywords.csv > Historical metrics > Download keyword ideas (.csv).
 *
 * Keyword Planner's CSV is UTF-16LE, tab-separated, with two title lines; the
 * parser (lib/ingest/keywordPlanner.ts) handles that and plain UTF-8 CSV.
 * Rows with the same keyword are replaced (keeping their seed/brand/trend
 * list and tier; a "not measured yet" seed row becomes measured); new
 * keywords are appended. Nothing is estimated: ranges ("1K – 10K", shown when
 * the account has no ad spend) leave volume empty, and non-USD bids are not
 * converted. The export files are untrusted data: parsed, never executed.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset, KeywordTier } from "@/lib/model/rows";
import { decodePlannerBuffer, mergeKeywordRows, parseKeywordPlanner, parseTier, tierFromFileName } from "@/lib/ingest/keywordPlanner";
import { spliceKey } from "./dataset-file";

const FLAGS_WITH_VALUE = new Set(["--slug", "--country", "--captured", "--tier"]);

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? null) : null;
}

/** Positional arguments: every argument that is not a flag or a flag's value. */
function files(): string[] {
  const out: string[] = [];
  const a = process.argv.slice(2);
  for (let i = 0; i < a.length; i++) {
    if (FLAGS_WITH_VALUE.has(a[i])) i++;
    else if (!a[i].startsWith("--")) out.push(a[i]);
  }
  return out;
}

function main(): void {
  const inputs = files();
  if (!inputs.length) {
    console.error(
      "Usage: npx tsx scripts/import-keyword-planner.ts <export.csv> [more.csv ...] [--tier brand|generic|product|competitor|shelf-rival] [--slug yogabar] [--country IN] [--captured YYYY-MM-DD] [--dry-run]",
    );
    process.exit(1);
  }
  const tierFlag = arg("tier");
  const forced: KeywordTier | null = tierFlag ? parseTier(tierFlag) : null;
  if (tierFlag && !forced) {
    console.error(`Unknown --tier "${tierFlag}": use brand, generic, product, competitor, shelf-rival or 1-5.`);
    process.exit(1);
  }
  const slug = arg("slug") ?? "yogabar";
  const dsPath = path.join(process.cwd(), "data/demo", slug, "dataset.json");
  const raw = readFileSync(dsPath, "utf8");
  const ds = JSON.parse(raw) as Dataset;
  const captured = arg("captured") ?? ds.asOf;
  const capturedAt = /T/.test(captured) ? captured : `${captured}T00:00:00.000Z`;
  const country = (arg("country") ?? ds.client.country ?? "IN").toUpperCase();

  let current = ds.keywordVolumes ?? [];
  let total = 0;
  for (const file of inputs) {
    const tier = tierFromFileName(file) ?? forced;
    const text = decodePlannerBuffer(readFileSync(file));
    const { rows, warnings, dateRange } = parseKeywordPlanner(text, {
      clientId: ds.client.id,
      country,
      capturedAt,
      seeds: ds.client.seo_keywords ?? [],
      brands: ds.brands,
      tier,
    });
    const sourceLabel = `Google Keyword Planner export${dateRange ? ` (${dateRange})` : ""}, imported ${captured.slice(0, 10)}`;
    for (const r of rows) r.source = sourceLabel;
    for (const w of warnings) console.warn(`warning (${path.basename(file)}): ${w}`);
    const merged = mergeKeywordRows(current, rows);
    current = merged.rows;
    total += rows.length;
    const withVolume = rows.filter((r) => r.volume !== null).length;
    console.log(
      `${path.basename(file)}: tier ${tier ?? "not set (derived in insights)"}; ${rows.length} keywords parsed (${withVolume} with a volume, ${rows.length - withVolume} without); ${merged.replaced} replaced, ${merged.added} added.`,
    );
  }
  if (!total) {
    console.error("No keyword rows found; dataset not changed.");
    process.exit(1);
  }
  const left = current.filter((r) => r.not_measured).length;
  console.log(`${left} planned keyword${left === 1 ? "" : "s"} still not measured.`);
  if (process.argv.includes("--dry-run")) {
    console.log("Dry run: dataset not written.");
    return;
  }
  writeFileSync(dsPath, spliceKey(raw, "keywordVolumes", current));
  console.log(`Wrote ${path.relative(process.cwd(), dsPath)}. Restart the dev server to drop the cached dataset.`);
}

main();
