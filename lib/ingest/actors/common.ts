import type { BrandRow } from "@/lib/model/rows";
import { normHandle, str } from "../util";

/** Brands with an Instagram handle, keyed by lower-case handle. */
export function brandsByHandle(brands: BrandRow[]): Map<string, BrandRow> {
  const m = new Map<string, BrandRow>();
  for (const b of brands) if (b.ig_handle) m.set(normHandle(b.ig_handle), b);
  return m;
}

/** Brand whose profile URL an item was scraped from (`inputUrl`, e.g. https://www.instagram.com/<handle>/). */
export function brandFromInputUrl(byHandle: Map<string, BrandRow>, inputUrl: unknown): BrandRow | undefined {
  const s = str(inputUrl);
  if (!/instagram\.com\//i.test(s)) return undefined;
  const h = normHandle(s);
  return h && !["p", "reel", "tv"].includes(h) ? byHandle.get(h) : undefined;
}

/** Instagram post type -> IgPostRow.type. */
export function postType(v: unknown): "Video" | "Sidecar" | "Image" {
  const s = str(v).toLowerCase();
  if (s.includes("video") || s === "clips" || s === "reel") return "Video";
  if (s.includes("sidecar") || s.includes("carousel")) return "Sidecar";
  return "Image";
}
