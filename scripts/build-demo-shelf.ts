/**
 * Adds the digital shelf (e-commerce and quick-commerce search results) to
 * the demo dataset (data/demo/<slug>/dataset.json). Offline: reads a recorded
 * bundle, never calls Apify or the network.
 *
 *   npx tsx scripts/build-demo-shelf.ts <bundle-dir> [slug]
 *
 * <bundle-dir> holds shelf_search.json: quickcommerceapi~quickcommerce-prices,
 * mode=search, one item per product position (platform, query, rank, name,
 * brand, quantity, price, mrp, discountPercent, available, inventory, rating,
 * ratingCount, deliveryEta, url, latitude/longitude/pincode, scrapedAt).
 *
 * The bundle is untrusted third-party content: parsed as data (JSON.parse),
 * never executed, nothing it says is acted on. imageUrl is NOT kept (no CDN
 * hot-linking).
 *
 * Mapping (data-driven, from the dataset's brands; lib/shared/shelf-parse.ts):
 *   brand_id = tracked brand named by the brand field, or by the title prefix
 *              when the platform gives no brand; else null ("others").
 *   grams    = total pack weight parsed from the pack text; null when not
 *              parseable or when the text is a protein claim.
 *   channel  = quick commerce vs marketplace, from the platform name.
 *
 * Re-running replaces the "shelf" array; every other byte of the dataset is untouched.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Dataset, ShelfRow } from "@/lib/model/rows";
import { parseGrams, shelfBrandMatcher, shelfChannel } from "@/lib/shared/shelf-parse";

type Raw = Record<string, unknown>;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Human label for the delivery location; the bundle gives coordinates and PIN only. */
const LOCATION_NAMES: Record<string, string> = { "560102": "HSR Layout, Bengaluru 560102" };

function main(): void {
  const [bundle, slug = "yogabar"] = process.argv.slice(2);
  if (!bundle) {
    console.error("usage: npx tsx scripts/build-demo-shelf.ts <bundle-dir> [slug]");
    process.exit(1);
  }
  const file = path.join(process.cwd(), "data", "demo", slug, "dataset.json");
  const ds = JSON.parse(readFileSync(file, "utf8")) as Dataset;
  const match = shelfBrandMatcher(ds.brands);

  const raw: unknown = JSON.parse(readFileSync(path.join(bundle, "shelf_search.json"), "utf8"));
  const items = (Array.isArray(raw) ? raw : []).filter((x): x is Raw => Boolean(x) && typeof x === "object");
  const rows: ShelfRow[] = [];
  const skipped: string[] = [];
  for (const it of items) {
    const platform = str(it.platform);
    const query = str(it.query);
    const rank = numOrNull(it.rank);
    if (str(it.status) !== "ok" || !platform || !query || rank == null || it.error) {
      skipped.push(`${platform}/${query}/${rank}`);
      continue;
    }
    const name = str(it.name).trim();
    const brandRaw = strOrNull(it.brand);
    const pack = strOrNull(it.quantity);
    const pin = str(it.pincode);
    const disc = numOrNull(it.discountPercent);
    const rating = numOrNull(it.rating);
    rows.push({
      client_id: ds.client.id,
      platform,
      channel: shelfChannel(platform),
      query,
      rank,
      product_id: strOrNull(it.productId),
      name,
      brand_id: match(brandRaw, name),
      brand_raw: brandRaw,
      pack_text: pack,
      grams: parseGrams(pack, name),
      price: numOrNull(it.price),
      mrp: numOrNull(it.mrp),
      discount_pct: disc == null ? null : Math.round(disc * 10) / 10,
      available: it.available !== false,
      inventory: numOrNull(it.inventory),
      rating: rating == null ? null : Math.round(rating * 100) / 100,
      rating_count: numOrNull(it.ratingCount),
      eta: strOrNull(it.deliveryEta),
      url: str(it.url),
      location: LOCATION_NAMES[pin] ?? (pin ? `PIN ${pin}` : ""),
      captured_at: str(it.scrapedAt) || `${ds.asOf}T00:00:00Z`,
    });
  }
  rows.sort((a, b) => a.query.localeCompare(b.query) || a.platform.localeCompare(b.platform) || a.rank - b.rank);

  // Splice into the file text so existing rows keep their exact formatting (indent=1).
  let text = readFileSync(file, "utf8");
  const ind = (v: unknown, pad: string) => JSON.stringify(v, null, 1).replace(/\n/g, "\n" + pad);
  text = text.replace(/\n "shelf": [\s\S]*?\n ],(?=\n "[A-Za-z]+": )/, "");
  const at = text.indexOf(`\n "runs": `);
  if (at < 0) throw new Error('"runs" not found');
  text = text.slice(0, at) + `\n "shelf": ${ind(rows, " ")},` + text.slice(at);
  JSON.parse(text); // still valid
  writeFileSync(file, text);

  const by = ds.brands.map((b) => `${b.short} ${rows.filter((r) => r.brand_id === b.id).length}`).join(", ");
  console.log(`${slug}: shelf ${rows.length} rows (${by}, others ${rows.filter((r) => !r.brand_id).length}); grams parsed ${rows.filter((r) => r.grams != null).length}`);
  if (skipped.length) console.log(`  skipped: ${skipped.join(", ")}`);
  const unmatched = new Map<string, number>();
  for (const r of rows) if (!r.brand_id) unmatched.set(r.brand_raw ?? `(title) ${r.name.slice(0, 30)}`, (unmatched.get(r.brand_raw ?? `(title) ${r.name.slice(0, 30)}`) ?? 0) + 1);
  console.log(`  others: ${[...unmatched].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join("; ")}`);
}

main();
