/** Heat-cell colours for the Google Ads matrices (one hue, opacity by value). */
export const HEAT = "47, 75, 124"; // SERIES[0] as rgb

/** Background and text colour for a 0..1 intensity. */
export function heat(t: number): { background: string; color: string } {
  const a = t <= 0 ? 0 : 0.12 + Math.min(1, t) * 0.78;
  return { background: a ? `rgba(${HEAT}, ${a.toFixed(2)})` : "#F6F5F2", color: a > 0.62 ? "#FFFFFF" : "#0B0A0B" };
}


export const FORMAT_COLORS: Record<string, string> = { TEXT: "#2F4B7C", IMAGE: "#E0A43A", VIDEO: "#C76B4E" };
