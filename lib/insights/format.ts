/**
 * Number and date formatting shared by every insight module. These mirror the
 * Python prototype exactly (gen/app.py), including Python's rounding: Python's
 * f"{x:.0f}" rounds half to even, so use `pyFixed` instead of toFixed when a
 * value can land on .5.
 */

/** Python-compatible fixed-point formatting (round half to even on the decimal value). */
export function pyFixed(v: number, dp: number): string {
  if (!Number.isFinite(v)) return String(v);
  const m = 10 ** dp;
  const x = v * m;
  const r = Math.round(x);
  // exact .5 ties go to even, as Python does
  const tie = Math.abs(x - Math.trunc(x)) === 0.5;
  const n = tie ? (Math.trunc(x) % 2 === 0 ? Math.trunc(x) : Math.trunc(x) + Math.sign(x)) : r;
  return (n / m).toFixed(dp);
}

/** 1234567 -> "1.2M", 33372 -> "33K", 593 -> "593". Mirrors kfmt in gen/app.py. */
export function kfmt(v: number): string {
  if (v >= 1e6) return `${pyFixed(v / 1e6, 1)}M`;
  if (v >= 1e3) return `${pyFixed(v / 1e3, 0)}K`;
  return Math.round(v).toLocaleString("en-US");
}

/** Python f"{n:,}" for integers. */
export function commas(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

/** Python f"{a / b * 100:.0f}%". */
export function pct(a: number, b: number, dp = 0): string {
  return b ? `${pyFixed((a / b) * 100, dp)}%` : "–";
}

export function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function daysBetween(fromIsoDate: string, toIsoDate: string): number {
  const a = Date.UTC(+fromIsoDate.slice(0, 4), +fromIsoDate.slice(5, 7) - 1, +fromIsoDate.slice(8, 10));
  const b = Date.UTC(+toIsoDate.slice(0, 4), +toIsoDate.slice(5, 7) - 1, +toIsoDate.slice(8, 10));
  return Math.round((b - a) / 86_400_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12-11" -> "11 Dec" (strftime '%-d %b'). */
export function dayMon(isoDate: string): string {
  return `${+isoDate.slice(8, 10)} ${MONTHS[+isoDate.slice(5, 7) - 1]}`;
}
/** "2026-12-11" -> "11 Dec 2026". */
export function dayMonYear(isoDate: string): string {
  return `${dayMon(isoDate)} ${isoDate.slice(0, 4)}`;
}
