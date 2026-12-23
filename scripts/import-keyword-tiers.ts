/**
 * Puts the tiered seed list on a demo dataset's keywordVolumes. Offline.
 *
 *   npx tsx scripts/import-keyword-tiers.ts [docs/keyword-planner/keywords-tiered.csv] [--slug yogabar] [--dry-run]
 *
 * The list (tier,line,keyword) names every keyword of the five SEO tiers:
 * brand, generic, product, competitor, shelf-rival. A keyword that already
 * has a row gets the list's tier and keeps every measured value. A keyword
 * with no row gets one with volume null and not_measured: true ("not
 * measured yet"): nothing is estimated. Fill those with the Keyword Planner
 * rounds (docs/keyword-planner/EXTENSION_PROMPT.md) and
 * scripts/import-keyword-planner.ts, which turns them into measured rows.
 * Re-running is safe: rows already tagged are re-tagged, none is added twice.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset } from "@/lib/model/rows";
import { applySeedTiers, parseTieredSeeds } from "@/lib/ingest/keywordPlanner";
import { brandTermMatcher } from "@/lib/shared/brand-terms";
import { spliceKey } from "./dataset-file";

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? null) : null;
}

function main(): void {
  const first = process.argv[2];
  const file = first && !first.startsWith("--") ? first : path.join("docs", "keyword-planner", "keywords-tiered.csv");
  const slug = arg("slug") ?? "yogabar";
  const dsPath = path.join(process.cwd(), "data/demo", slug, "dataset.json");
  const raw = readFileSync(dsPath, "utf8");
  const ds = JSON.parse(raw) as Dataset;
  const { seeds, warnings } = parseTieredSeeds(readFileSync(file, "utf8"));
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (!seeds.length) {
    console.error("No seeds found; dataset not changed.");
    process.exit(1);
  }
  const { rows, tagged, added } = applySeedTiers(ds.keywordVolumes ?? [], seeds, {
    clientId: ds.client.id,
    country: ds.client.country ?? "IN",
    addedAt: `${ds.asOf.slice(0, 10)}T00:00:00.000Z`,
    brandOf: brandTermMatcher(ds.brands),
    sourceLabel: `Tiered seed list (${path.basename(file)}); not measured yet`,
  });
  const measured = rows.filter((r) => r.tier && r.volume !== null).length;
  console.log(`${seeds.length} seeds: ${tagged} matched existing rows (${measured} with a volume), ${added} added as not measured yet.`);
  if (process.argv.includes("--dry-run")) {
    console.log("Dry run: dataset not written.");
    return;
  }
  writeFileSync(dsPath, spliceKey(raw, "keywordVolumes", rows));
  console.log(`Wrote ${path.relative(process.cwd(), dsPath)}. Restart the dev server to drop the cached dataset.`);
}

main();
