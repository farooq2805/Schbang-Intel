/**
 * Digital-shelf parsing helpers shared by the demo builder and ingestion:
 * which tracked brand a marketplace listing belongs to, the total pack
 * weight in grams, and the platform family. Pure; no brand names hard-coded
 * (terms come from BrandRow fields via lib/shared/brand-terms.ts).
 */
import type { ShelfChannel } from "@/lib/model/rows";
import { brandTermMatcher, brandTerms, normTerm, type BrandTermSource } from "./brand-terms";

/**
 * Returns (brand_raw, name) -> brand id | null.
 * - When the platform gives a brand field, only that field decides (a title can
 *   name another brand: "...compare with X").
 * - Without one (Amazon often), the title must START with a brand term, since
 *   marketplace titles lead with the brand.
 */
export function shelfBrandMatcher(brands: BrandTermSource[]): (brandRaw: string | null, name: string) => string | null {
  const byField = brandTermMatcher(brands);
  const terms = brands
    .flatMap((b) => brandTerms(b).map((t) => ({ id: b.id, t, c: t.replace(/ /g, "") })))
    .sort((x, y) => y.c.length - x.c.length);
  return (brandRaw, name) => {
    if (brandRaw && brandRaw.trim()) return byField(brandRaw);
    const n = normTerm(name);
    const nc = n.replace(/ /g, "");
    for (const { id, t, c } of terms) {
      if (n === t || n.startsWith(`${t} `)) return id;
      if (c.length >= 6 && nc.startsWith(c)) {
        // compact prefix must end on a word boundary of the original words
        const words = n.split(" ");
        let acc = "";
        for (const w of words) {
          acc += w;
          if (acc === c) return id;
          if (acc.length >= c.length) break;
        }
      }
    }
    return null;
  };
}

/** Packs lighter than this are treated as a misread (e.g. a "10g protein" claim captured as the size). */
const MIN_PACK_G = 20;

/**
 * Total pack weight in grams from a pack-size text: "350 g", "1.2kg",
 * "6 x 52g", "50 g x 3", "2x350 g", "900 g, Assorted". Null for counts
 * ("6 No"), combos, empty text, or a size that matches a protein claim in
 * the title ("... 20g Protein ..." with pack text "20g").
 */
export function parseGrams(packText: string | null, name = ""): number | null {
  if (!packText) return null;
  const s = packText.toLowerCase().split(",")[0].trim();
  const unit = "(\\d+(?:\\.\\d+)?)\\s*(kg|gm|gms|grams|g)\\b";
  const toG = (v: string, u: string) => (u === "kg" ? +v * 1000 : +v);
  let g: number | null = null;
  let single: number | null = null;
  let m = s.match(new RegExp(`^(\\d+)\\s*x\\s*${unit}$`));
  if (m) g = +m[1] * toG(m[2], m[3]);
  if (g == null && (m = s.match(new RegExp(`^${unit}\\s*x\\s*(\\d+)$`)))) g = toG(m[1], m[2]) * +m[3];
  if (g == null && (m = s.match(new RegExp(`^${unit}$`)))) g = single = toG(m[1], m[2]);
  if (g == null || !Number.isFinite(g) || g <= 0) return null;
  if (single != null) {
    const claim = new RegExp(`\\b${String(single).replace(".", "\\.")}\\s*(g|gm|grams)\\s+(high\\s+)?protein\\b`, "i");
    if (claim.test(name)) return null;
  }
  if (g < MIN_PACK_G) return null;
  return Math.round(g * 10) / 10;
}

/**
 * Platform family. Quick commerce = 10-30 minute grocery apps; everything
 * else is treated as a marketplace (next-day e-commerce). Matched on the
 * platform name as captured, case-insensitive.
 */
const QUICK = ["blinkit", "zepto", "swiggy", "instamart", "bigbasket", "bb now", "flipkart minutes", "dunzo", "jiomart express"];
export function shelfChannel(platform: string): ShelfChannel {
  const p = platform.toLowerCase();
  return QUICK.some((q) => p === q || p.startsWith(q)) ? "quick" : "ecom";
}
