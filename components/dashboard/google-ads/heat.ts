/** Heat-cell colours for the Google Ads matrices (one hue, opacity by value). */
export const HEAT = "62, 74, 86"; // SERIES[0] as rgb (slate: no brand hue)

/** Background and text colour for a 0..1 intensity. */
export function heat(t: number): { background: string; color: string } {
  const a = t <= 0 ? 0 : 0.12 + Math.min(1, t) * 0.78;
  return { background: a ? `rgba(${HEAT}, ${a.toFixed(2)})` : "#F6F5F2", color: a > 0.62 ? "#FFFFFF" : "#0B0A0B" };
}


export const FORMAT_COLORS: Record<string, string> = { TEXT: "#3E4A56", IMAGE: "#D4A64A", VIDEO: "#A6876F" };
