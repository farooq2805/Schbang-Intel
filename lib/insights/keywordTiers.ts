import type { KeywordTierBrand, KeywordTierKey, KeywordTierMiss, KeywordTierRow, KeywordTiersView } from "@/lib/model/dashboard";
import type { BrandRow, Dataset, KeywordTier, KeywordVolumeRow, SerpResultRow } from "@/lib/model/rows";
import { brandTermMatcher, normTerm } from "@/lib/shared/brand-terms";
import { dayMonYear } from "./format";
import { clusterHeads, mergeVariants, vfmt } from "./keywords";
import { domainClassifier } from "./seo";

/**
 * The SEO keyword universe in five tiers (SEO screen): the client's brand,
 * generic category needs, product searches, the tracked competitors' own
 * brand and product searches, and shelf rivals (untracked brands that take top
 * shelf slots). Built from keywordVolumes, serpResults and the shelf capture.
 * Pure: no I/O, no clock, no brand names in code.
 *
 * Rules:
 *  - Every keyword row counts, measured or not. A row with no volume
 *    (planned and not looked up yet, or no Google data) is counted as "not
 *    measured yet" and never given a number.
 *  - A row's tier is the one the tiered seed list or the Keyword Planner
 *    round gave it (`tier`). Without one it is derived: a tracked brand's name
 *    (BrandRow fields, lib/shared/brand-terms) -> brand for the client,
 *    competitor for a rival; an untracked brand captured on the shelf
 *    (`brand_raw` with no brand_id) -> shelf rival; a product line (shelf
 *    searches, the client's category, head terms of the product tier) ->
 *    product; anything else -> generic.
 *  - Close variants Google reports as one search ("x bar" / "xbar") are summed
 *    once (keywords.ts mergeVariants), so tier totals match branded demand.
 *  - "Not on page one" uses serpResults only: keywords searched on Google
 *    page one where no result belongs to the client.
 */

export const TIER_ORDER: readonly KeywordTierKey[] = ["brand", "generic", "product", "competitor", "shelf-rival"];

const TIER_TEXT: Record<KeywordTierKey, { label: string; definition: string }> = {
  brand: { label: "Your brand", definition: "Searches for your name and your products" },
  generic: { label: "Category needs", definition: "No brand and none of your product lines named" },
  product: { label: "Product searches", definition: "One of your product lines, with or without modifiers" },
  competitor: { label: "Rivals' brands", definition: "The tracked rivals' own name and product searches" },
  "shelf-rival": { label: "Shelf rivals", definition: "Untracked brands that take top shelf slots" },
};

const NOT_MEASURED = "Not measured yet";
const MAX_LIST = 3;

const stem = (w: string): string => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
const wordsOf = (s: string): string[] => normTerm(s).split(" ").filter(Boolean).map(stem);
const bareHost = (d: string): string => d.toLowerCase().replace(/^(www\d?|m)\./, "");
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

export interface TierOf {
  tier: KeywordTier;
  /** The tracked brand the keyword names (brand and competitor tiers). */
  brandId: string | null;
  /** The untracked shelf brand the keyword names (shelf-rival tier), as the shelf spells it most often. */
  shelfBrand: string | null;
}

/**
 * Returns keyword row -> tier, built from the dataset only: tracked brands from
 * `brands`, shelf rivals from the shelf capture's untracked `brand_raw`, product
 * lines from the shelf searches, the client's category and the product tier.
 */
export function keywordTierClassifier(ds: Pick<Dataset, "brands" | "shelf" | "client" | "keywordVolumes">): (row: Pick<KeywordVolumeRow, "keyword" | "brand_id" | "tier">) => TierOf {
  const brands = ds.brands ?? [];
  const clientId = brands.find((b) => b.is_client)?.id ?? null;
  const tracked = brandTermMatcher(brands);
  const queries = new Set((ds.shelf ?? []).map((r) => normTerm(r.query)).filter(Boolean));

  // Untracked shelf brands, by normalised name; display the spelling seen most often.
  const spell = new Map<string, Map<string, number>>();
  for (const r of ds.shelf ?? []) {
    if (r.brand_id || !r.brand_raw) continue;
    const raw = r.brand_raw.trim();
    const key = normTerm(raw);
    if (!key || queries.has(key) || tracked(raw)) continue;
    const m = spell.get(key) ?? new Map<string, number>();
    m.set(raw, (m.get(raw) ?? 0) + 1);
    spell.set(key, m);
  }
  const shelfNames = new Map([...spell.entries()].map(([k, m]) => [k, [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]]));
  const shelf = brandTermMatcher([...shelfNames.keys()].map((k) => ({ id: k, name: k, short: k, aliases: [], ig_handle: null, domain: null })));

  const productKw = (ds.keywordVolumes ?? []).filter((r) => r.tier === "product").map((r) => r.keyword.toLowerCase());
  const lines = [...new Set([...queries, normTerm(ds.client?.category ?? ""), ...clusterHeads(productKw).map(normTerm)].filter(Boolean))].map(wordsOf);
  const isProduct = (kw: string) => {
    const w = new Set(wordsOf(kw));
    return lines.some((l) => l.length > 0 && l.every((x) => w.has(x)));
  };

  return (row) => {
    const id = row.brand_id ?? tracked(row.keyword);
    const shelfKey = shelf(row.keyword);
    const shelfBrand = shelfKey ? (shelfNames.get(shelfKey) ?? null) : null;
    const tier: KeywordTier = row.tier ?? (id ? (id === clientId ? "brand" : "competitor") : shelfKey ? "shelf-rival" : isProduct(row.keyword) ? "product" : "generic");
    return {
      tier,
      brandId: tier === "brand" ? (clientId ?? id) : tier === "competitor" ? id : null,
      shelfBrand: tier === "shelf-rival" ? shelfBrand : null,
    };
  };
}

function emptyView(): KeywordTiersView {
  return {
    empty: true,
    tiers: [],
    measured: 0,
    total: 0,
    notMeasured: 0,
    client: { volume: 0, volumeLabel: NOT_MEASURED, measured: 0, total: 0 },
    rivals: { volume: 0, volumeLabel: NOT_MEASURED, n: 0, measured: 0, total: 0 },
    gapNote: "",
    method: "",
    source: "",
  };
}

function countryName(code: string): string {
  const c = (code || "").toUpperCase();
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c;
  } catch {
    return c;
  }
}

export function buildKeywordTiers(ds: Dataset): KeywordTiersView {
  const all = ds.keywordVolumes ?? [];
  if (!all.length) return emptyView();
  const brands: BrandRow[] = [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  const classify = keywordTierClassifier(ds);
  const owner = domainClassifier(brands);

  // One row per keyword (case-insensitive, first wins); variants Google merges are summed once.
  const seen = new Set<string>();
  const rows = all.filter((r) => {
    const k = r.keyword.toLowerCase().trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const measuredRows = rows.filter((r) => r.volume !== null && !r.not_measured);
  const { kept, merged } = mergeVariants(measuredRows);
  const counted = new Set(kept.map((r) => r.keyword.toLowerCase().trim()));
  const isMeasured = (r: KeywordVolumeRow) => r.volume !== null && !r.not_measured;
  const volOf = (xs: KeywordVolumeRow[]) => xs.filter((r) => isMeasured(r) && counted.has(r.keyword.toLowerCase().trim())).reduce((a, r) => a + (r.volume ?? 0), 0);

  // Page one per keyword: is the client on it, and who holds #1.
  const serp = new Map<string, SerpResultRow[]>();
  for (const r of ds.serpResults ?? []) serp.set(r.keyword.toLowerCase(), [...(serp.get(r.keyword.toLowerCase()) ?? []), r]);
  for (const rs of serp.values()) rs.sort((a, b) => a.position - b.position);

  const placed = rows.map((r) => ({ r, t: classify(r) }));
  const brandEntry = (name: string, short: string, logo: string, me: boolean, isTracked: boolean, xs: KeywordVolumeRow[]): Omit<KeywordTierBrand, "w"> => {
    const measured = xs.filter(isMeasured).length;
    const volume = volOf(xs);
    return { brand: name, short, logo, me, tracked: isTracked, volume, volumeLabel: measured ? vfmt(volume) : NOT_MEASURED, measured, total: xs.length };
  };

  const tiers: (Omit<KeywordTierRow, "brands"> & { brands: Omit<KeywordTierBrand, "w">[] })[] = TIER_ORDER.map((k, i) => {
    const xs = placed.filter((p) => p.t.tier === k);
    const rs = xs.map((p) => p.r);
    const measured = rs.filter(isMeasured).length;
    const volume = volOf(rs);
    let tierBrands: Omit<KeywordTierBrand, "w">[] = [];
    if (k === "brand" || k === "competitor") {
      const want = brands.filter((b) => (k === "brand" ? b.is_client : !b.is_client));
      tierBrands = want.map((b) =>
        brandEntry(
          b.name,
          b.short,
          b.logo_path ?? "",
          b.is_client,
          true,
          xs.filter((p) => p.t.brandId === b.id).map((p) => p.r),
        ),
      );
      // Tier keywords that name no tracked brand (an analyst's call in the seed list) still count in the tier total.
    } else if (k === "shelf-rival") {
      const names = [...new Set(xs.map((p) => p.t.shelfBrand ?? ""))].filter(Boolean);
      tierBrands = names.map((n) =>
        brandEntry(
          n,
          n,
          "",
          false,
          false,
          xs.filter((p) => p.t.shelfBrand === n).map((p) => p.r),
        ),
      );
    }
    tierBrands.sort((a, b) => b.volume - a.volume || b.measured - a.measured || a.short.localeCompare(b.short));
    const top = rs
      .filter((r) => isMeasured(r) && counted.has(r.keyword.toLowerCase().trim()))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0) || a.keyword.localeCompare(b.keyword))
      .slice(0, MAX_LIST)
      .map((r) => ({ keyword: r.keyword, volume: r.volume ?? 0, volumeLabel: vfmt(r.volume ?? 0) }));
    const checkedRows = rs.filter((r) => (serp.get(r.keyword.toLowerCase()) ?? []).length > 0);
    const offPageOne: KeywordTierMiss[] = checkedRows
      .filter((r) => isMeasured(r) && !(serp.get(r.keyword.toLowerCase()) ?? []).some((x) => owner(x.domain, x.title).brand?.is_client))
      .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0) || a.keyword.localeCompare(b.keyword))
      .slice(0, MAX_LIST)
      .map((r) => {
        const first = (serp.get(r.keyword.toLowerCase()) ?? [])[0];
        const b = first ? owner(first.domain, first.title).brand : null;
        return { keyword: r.keyword, volume: r.volume ?? 0, volumeLabel: vfmt(r.volume ?? 0), holder: first ? (b?.short ?? bareHost(first.domain)) : null };
      });
    return {
      k,
      n: i + 1,
      ...TIER_TEXT[k],
      volume,
      volumeLabel: measured ? vfmt(volume) : NOT_MEASURED,
      measured,
      total: rs.length,
      notMeasured: rs.length - measured,
      brands: tierBrands,
      top,
      offPageOne,
      checked: checkedRows.length,
    };
  });

  // Bars compare brands across the brand, competitor and shelf tiers on one scale.
  const max = Math.max(0, ...tiers.flatMap((t) => t.brands.map((b) => b.volume)));
  const out: KeywordTierRow[] = tiers.map((t) => ({
    ...t,
    brands: t.brands.map((b) => ({ ...b, w: `${max > 0 ? Math.round((b.volume / max) * 100) : 0}%` })),
  }));

  const total = rows.length;
  const measured = rows.filter(isMeasured).length;
  const notMeasured = total - measured;
  const bt = out.find((t) => t.k === "brand")!;
  const ct = out.find((t) => t.k === "competitor")!;
  const listed = rows.filter((r) => r.tier).length;
  const country = countryName(all[0].country || ds.client.country);
  const capturedIso = measuredRows.map((r) => r.captured_at.slice(0, 10)).sort().pop() ?? ds.asOf;
  const gapNote = notMeasured
    ? `A keyword with no measured volume shows as a count, never a number. Export ${notMeasured === 1 ? "it" : "them"} from Google Keyword Planner (Historical metrics, last 12 months, ${country}), one file per tier, and import the files; each tier's total updates on import.`
    : "";
  const variants = merged.length ? ` Close variants Google reports as one search are counted once (${merged.map((m) => `“${m.keyword}” = “${m.into}”`).join(", ")}).` : "";
  const method =
    `${plural(total, "keyword")}: ${listed ? `${listed} from the tiered keyword list${total > listed ? ` and ${total - listed} related searches already measured, placed by rule` : ""}` : "each placed by rule"}. ` +
    "The rule: a tracked brand's name goes to your brand or rivals' brands; an untracked brand on the shelf to shelf rivals; a product line to product searches; anything else to category needs." +
    variants +
    " Not on page one: keywords searched on Google page one where no result is yours.";
  return {
    empty: false,
    tiers: out,
    measured,
    total,
    notMeasured,
    client: { volume: bt.volume, volumeLabel: bt.volumeLabel, measured: bt.measured, total: bt.total },
    rivals: { volume: ct.volume, volumeLabel: ct.volumeLabel, n: brands.filter((b) => !b.is_client).length, measured: ct.measured, total: ct.total },
    gapNote,
    method,
    source: `Google Keyword Planner, ${country}, avg monthly searches, captured ${dayMonYear(capturedIso)}; ${measured} of ${total} keywords measured`,
  };
}
