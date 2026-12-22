/**
 * Brand series colours shared by the cross-brand charts (Share of attention,
 * Google Ads), so one rival keeps one colour on every screen. The client
 * always uses its own `brand_colors.primary`; rivals take these in display
 * order. Amber is left out: it reads too close to a yellow or orange client.
 */
import type { Dataset } from "@/lib/model/rows";

export const RIVAL_SERIES = ["#2F4B7C", "#4C9A8F", "#8C6BB1", "#C76B4E", "#9AA5B1"] as const;

/** brand id -> series colour, for brands in the order given (client first is fine). */
export function brandColorMap(ds: Dataset, ordered: { id: string; is_client: boolean }[]): Map<string, string> {
  const out = new Map<string, string>();
  let i = 0;
  for (const b of ordered) out.set(b.id, b.is_client ? ds.client.brand_colors.primary : RIVAL_SERIES[Math.min(i++, RIVAL_SERIES.length - 1)]);
  return out;
}
