/**
 * Competitors: the brand list, the side-by-side comparison table (`comp`) and
 * the head-to-head bars (`h2h`). Port of gen/app.py ("competitors") and
 * gen/enrich.py ("competitor deep profiles", "head-to-head bars").
 *
 * Also exports small per-brand stats (Meta active ads, Google ads, AI
 * mentions) that overview.ts reuses, so every screen shows the same numbers.
 */
import type { BrandRow, Dataset } from "@/lib/model/rows";
import type { BrandRef, Comp, H2HRow } from "@/lib/model/dashboard";
import { kfmt, median } from "./format";

/** The Google Ads Transparency scraper stops around 60 creatives per advertiser: at 55+ show "n+". */
const GOOGLE_CAP = 55;
/** Per-platform-filter cap of the by-platform pull behind googleAdCreatives (gads.ts GAD_CAP). */
const GOOGLE_PLATFORM_CAP = 30;

const GOOD = "#006C10";
const BAD = "#DC3C3D";
const MUTED = "#5E5E5E";

export function clientBrand(ds: Dataset): BrandRow {
  const c = ds.brands.find((b) => b.is_client);
  if (!c) throw new Error(`dataset ${ds.client.slug}: no brand with is_client = true`);
  return c;
}

/** All brands in display order (client first by `sort`). */
export function sortedBrands(ds: Dataset): BrandRow[] {
  return [...ds.brands].sort((a, b) => a.sort - b.sort);
}

export function competitorBrands(ds: Dataset): BrandRow[] {
  return sortedBrands(ds).filter((b) => !b.is_client);
}

/**
 * Python f"{v:.{dp}f}": rounds the exact binary value, half to even only on
 * exact ties. (format.ts `pyFixed` rounds the decimal value instead, so it
 * gives 0.16 for 0.155 where Python gives 0.15.)
 */
export function pyFmt(v: number, dp: number): string {
  if (!Number.isFinite(v)) return String(v);
  const a = Math.abs(v);
  const s = a.toFixed(Math.min(100, dp + 60));
  const dot = s.indexOf(".");
  const tail = s.slice(dot + 1 + dp);
  if (/^50*$/.test(tail)) {
    const kept = dp ? s.slice(0, dot + 1 + dp) : s.slice(0, dot);
    const last = +kept[kept.length - 1];
    if (last % 2 === 0) return (v < 0 && +kept !== 0 ? "-" : "") + kept;
  }
  return v.toFixed(dp);
}

function hex(c: string): [number, number, number] {
  const h = c.replace("#", "");
  const f = h.length === 3 ? h.split("").map((x) => x + x).join("") : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) as [number, number, number];
}
function toHex(rgb: number[]): string {
  return "#" + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase()).join("");
}

/** The client's highlight shades: card background/border and the light table-row tint. */
export function clientShades(ds: Dataset): { primary: string; border: string; tint: string } {
  const { primary, border, tint } = ds.client.brand_colors;
  return {
    primary,
    border: border ?? toHex(hex(primary).map((v) => v * 0.923)),
    tint: tint ?? toHex(hex(primary).map((v) => 255 - (255 - v) * 0.16)),
  };
}

/** Python str(float): 3.7 -> "3.7", 4.0 -> "4.0". */
function pyFloatStr(v: number): string {
  return Number.isInteger(v) ? v.toFixed(1) : String(v);
}

export interface MetaActive {
  n: number | null; // active ads on the brand's own page
  capped: boolean; // only a keyword-search lower bound was available
  label: string; // "627" | "754*" | "–"
}

/**
 * Active Meta ads for a brand: the page's exact `total` when any ad came from a
 * page-id lookup, otherwise the keyword-search total marked with "*".
 */
export function metaActive(ds: Dataset, b: BrandRow): MetaActive {
  const xs = ds.metaAds.filter(
    (m) => m.brand_id === b.id && (!b.meta_page_name || m.page_name === b.meta_page_name) && m.page_total_active != null,
  );
  const exact = xs.filter((m) => !m.page_total_capped).map((m) => m.page_total_active as number);
  if (exact.length) {
    const n = Math.max(...exact);
    return { n, capped: false, label: String(n) };
  }
  if (xs.length) {
    const n = Math.max(...xs.map((m) => m.page_total_active as number));
    return { n, capped: true, label: `${n}*` };
  }
  return { n: null, capped: false, label: "–" };
}

export interface GoogleStat {
  n: number;
  label: string; // "29" | "57+" | "0 found"
  daysN: number | null; // median days served
  days: string; // "46 days" | "–"
}

/**
 * True when the brand's googleAds rows are a floor: GOOGLE_CAP or more of them, or, when they come
 * from the same capture day as googleAdCreatives (built from the same by-platform pulls), when any
 * platform filter hit its cap there.
 */
export function googleAdsCapped(ds: Dataset, brandId: string): boolean {
  const xs = ds.googleAds.filter((g) => g.brand_id === brandId);
  if (xs.length >= GOOGLE_CAP) return true;
  const days = new Set(xs.map((g) => g.captured_at.slice(0, 10)));
  const cr = (ds.googleAdCreatives ?? []).filter((r) => r.brand_id === brandId && days.has(r.captured_at.slice(0, 10)));
  return (["SEARCH", "YOUTUBE", "SHOPPING"] as const).some((p) => cr.filter((r) => r.platforms.includes(p)).length >= GOOGLE_PLATFORM_CAP);
}

export function googleStat(ds: Dataset, b: BrandRow): GoogleStat {
  const xs = ds.googleAds.filter((g) => g.brand_id === b.id);
  if (!xs.length) return { n: 0, label: "0 found", daysN: null, days: "–" };
  const d = median(xs.map((g) => g.served_days || 0));
  return { n: xs.length, label: `${xs.length}${googleAdsCapped(ds, b.id) ? "+" : ""}`, daysN: d, days: `${pyFmt(d, 0)} days` };
}

/** AI answers that name the brand (the client also counts answers flagged client_mentioned). */
export function aiMentions(ds: Dataset, b: BrandRow): number {
  return ds.aiAnswers.filter((r) => (b.is_client && r.client_mentioned) || r.brands_named.includes(b.name)).length;
}

function profile(ds: Dataset, b: BrandRow) {
  return ds.igProfiles.find((p) => p.brand_id === b.id);
}

export function buildBrands(ds: Dataset): BrandRef[] {
  return sortedBrands(ds).map((b) => ({ b: b.name, short: b.short, logo: b.logo_path ?? "" }));
}

export function buildComp(ds: Dataset): Comp[] {
  const shades = clientShades(ds);
  const aiN = ds.aiAnswers.length;
  const notes = ds.notes;
  return sortedBrands(ds).map((b) => {
    const s = profile(ds, b);
    const g = googleStat(ds, b);
    const row: Comp = {
      brand: b.name,
      short: b.short,
      logo: b.logo_path ?? "",
      handle: b.ig_handle ? `@${b.ig_handle}` : "",
      pos: notes.positioning?.[b.name] ?? "",
      followers: s ? kfmt(s.followers) : "–",
      er: s ? `${pyFmt(s.er, 2)}%` : "–",
      ppw: s ? pyFloatStr(s.posts_per_week) : "–",
      reels: s ? `${s.video_share}%` : "–",
      meta: metaActive(ds, b).label,
      google: g.label,
      gdays: g.days,
      ai: `${aiMentions(ds, b)}/${aiN}`,
      me: b.is_client,
      card: b.is_client ? `background: ${shades.primary}; border: 1px solid ${shades.border}` : "background: #FFFFFF; border: 1px solid #ECECEC",
      row: b.is_client ? `background: ${shades.tint}; font-weight: 600` : "",
    };
    if (b.is_client) return row;
    const prof = notes.profiles?.[b.name];
    if (prof) Object.assign(row, { better: prof.better, borrow: prof.borrow, weak: prof.weak, watch: prof.watch });
    const posts = ds.igPosts.filter((p) => p.brand_id === b.id);
    const plays = posts.map((p) => p.plays || 0).filter((v) => v > 0);
    if (plays.length) {
      row.topPlays = kfmt(Math.max(...plays));
      row.topLabel = "best reel plays";
    } else if (posts.length) {
      row.topPlays = Math.max(...posts.map((p) => p.likes + p.comments)).toLocaleString("en-US");
      row.topLabel = "best post interactions";
    }
    return row;
  });
}

export function buildH2H(ds: Dataset): Record<string, H2HRow[]> {
  const client = clientBrand(ds);
  const aiN = ds.aiAnswers.length;
  const metrics: [string, (b: BrandRow) => number, (v: number) => string][] = [
    ["Followers", (b) => profile(ds, b)?.followers ?? 0, kfmt],
    ["Engagement rate", (b) => profile(ds, b)?.er ?? 0, (v) => `${pyFmt(v, 2)}%`],
    ["Posts per week", (b) => profile(ds, b)?.posts_per_week ?? 0, pyFloatStr],
    ["AI answers", (b) => aiMentions(ds, b), (v) => `${v}/${aiN}`],
    ["Google ads", (b) => googleStat(ds, b).n, (v) => String(v)],
  ];
  const out: Record<string, H2HRow[]> = {};
  for (const b of competitorBrands(ds)) {
    out[b.name] = metrics.map(([l, f, fm]) => {
      const a = f(client);
      const c = f(b);
      const m = Math.max(a, c) || 1;
      return {
        l,
        yv: fm(a),
        cv: fm(c),
        yw: `${pyFmt((a / m) * 100, 0)}%`,
        cw: `${pyFmt((c / m) * 100, 0)}%`,
        lead: a > c ? `${client.short} leads` : a === c ? "Tied" : `${b.short} leads`,
        ls: a > c ? `color: ${GOOD}` : a === c ? `color: ${MUTED}` : `color: ${BAD}`,
      };
    });
  }
  return out;
}

/** Dashboard keys owned by this module. */
export function buildCompetitors(ds: Dataset): { comp: Comp[]; h2h: Record<string, H2HRow[]>; brands: BrandRef[] } {
  return { comp: buildComp(ds), h2h: buildH2H(ds), brands: buildBrands(ds) };
}
