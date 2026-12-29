/**
 * Google Ads by platform (Ads screen, Google section) from
 * `ds.googleAdCreatives`: platform x brand matrix (Search / YouTube /
 * Shopping filters), format mix, served-days longevity, launch timeline,
 * creative gallery, offer / hook themes in the copy, insights and
 * prescriptive actions.
 *
 * Honesty: the Transparency Center pull is capped at 30 creatives per
 * platform filter per brand, so a platform count of 30 reads "30+". It has
 * no spend, impressions or campaign type (Performance Max / Demand Gen are
 * not labelled), and Display / Play / Maps are not split out. A creative can
 * appear under several platform filters.
 *
 * Pure: no I/O, no clock (ages use `ds.asOf`). No brand names are written
 * here: every name comes from `ds.brands`. Scraped copy only goes under
 * `title` / `text` / `t`.
 */
import type {
  Action,
  BrandSeries,
  GadBrandTotals,
  GadCount,
  GadCreativeView,
  GadFormatKey,
  GadLongevity,
  GadPlatformKey,
  GadTheme,
  GadTimeline,
  GoogleAdsView,
  Insight,
  StatTile,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, GoogleAdCreativeRow } from "@/lib/model/rows";
import { clientBrand, sortedBrands } from "./competitors";
import { dayMonYear, daysBetween, median } from "./format";
import { brandColorMap } from "./palette";

// ---------------------------------------------------------------- constants

/** Results the scraper returns per platform filter per brand: a count at this level is a floor. */
export const GAD_CAP = 30;
/** Served at least this many days = always-on. */
export const ALWAYS_ON_DAYS = 90;
/** Served at most this many days = burst. */
export const BURST_DAYS = 14;
/** Last shown within this many days of the pull (or of asOf, when that is earlier) = live. */
export const LIVE_DAYS = 7;
/** Months shown in the launch timeline (ending at the asOf month), plus one "earlier" column. */
const TIMELINE_MONTHS = 12;

export const PLATFORMS: { k: GadPlatformKey; label: string }[] = [
  { k: "SEARCH", label: "Search" },
  { k: "YOUTUBE", label: "YouTube" },
  { k: "SHOPPING", label: "Shopping" },
];
export const FORMATS: { k: GadFormatKey; label: string }[] = [
  { k: "TEXT", label: "Text" },
  { k: "IMAGE", label: "Image" },
  { k: "VIDEO", label: "Video" },
];

const GOOD = "#0B5A23";
const BAD = "#B42318";
const WATCH = "#FF6428";
const NOTE = "#8A8A8A";

const LONGEVITY_BUCKETS: GadLongevity["buckets"] = [
  { k: "burst", label: `1-${BURST_DAYS}d`, min: 1, max: BURST_DAYS },
  { k: "short", label: `${BURST_DAYS + 1}-30d`, min: BURST_DAYS + 1, max: 30 },
  { k: "mid", label: `31-${ALWAYS_ON_DAYS - 1}d`, min: 31, max: ALWAYS_ON_DAYS - 1 },
  { k: "long", label: `${ALWAYS_ON_DAYS}-365d`, min: ALWAYS_ON_DAYS, max: 365 },
  { k: "year", label: "1y+", min: 366, max: null },
];
const LONGEVITY_COLORS = ["#F2B8B5", "#F5D9A8", "#C9D7E8", "#6E8FB8", "#2F4B7C"];

/** Offer / hook themes matched in ad copy (headlines + descriptions, every variation). */
interface ThemeDef {
  k: string;
  label: string;
  re: RegExp;
  /** The concrete step for a client that does not use it yet. */
  do: string;
  outcome: string;
}
export const THEME_DEFS: ThemeDef[] = [
  {
    k: "discount",
    label: "% off / sale",
    re: /\d+\s?%\s?off|upto\s+\d+\s?%|up to\s+\d+\s?%|\bdiscounts?\b|\bsale\b|clearance|save big|mega deals?|\boffers?\b/i,
    do: "Test a price-led headline variant (% off or sale) in Search and Shopping",
    outcome: "Higher click-through from deal-seekers comparing brands on the results page",
  },
  {
    k: "coupon",
    label: "Coupon code",
    re: /\bcode\s+[A-Z0-9]{4,}\b|\bcoupons?\b|promo codes?/i,
    do: "Put a trackable coupon code in one Search headline",
    outcome: "Measurable code redemptions that show which ads drive sales",
  },
  {
    k: "cod",
    label: "Cash on delivery",
    re: /\bCOD\b|[Cc]ash [Oo]n [Dd]elivery/,
    do: "Keep COD in every Search headline set and add it to Shopping titles",
    outcome: "Fewer drop-offs from first-time buyers who will not prepay",
  },
  {
    k: "protein_grams",
    label: "Protein grams",
    re: /\d+\s?g(?:\s?-\s?\d+\s?g)?\s+(?:of\s+)?(?:high[\s-])?protein|protein per (?:scoop|bar)|\d+g protein/i,
    do: "Lead headlines with the protein grams per serving",
    outcome: "Clearer value at a glance against rivals that quote grams",
  },
  {
    k: "price",
    label: "Price shown",
    re: /[₹¥]\s?\d|\brs\.?\s?\d|@ low prices?|starts @/i,
    do: "Show the pack price in the headline or description",
    outcome: "Pre-qualified clicks: shoppers who click already accept the price",
  },
  {
    k: "clean",
    label: "Clean label",
    re: /no (?:refined |added )?sugar|no artificial|no junk|no nasties|no preservatives|no fillers|no thickeners|no hidden|no fake|no shady|clean (?:protein|ingredients|whey)|cleanest|100% (?:natural|clean)|all natural|real ingredients/i,
    do: "Add a clean-label line (no refined sugar, no preservatives) to descriptions",
    outcome: "Holds ground with ingredient-conscious searchers",
  },
  {
    k: "gut",
    label: "Gut-friendly",
    re: /\bgut\b|gut-friendly|digest|bloat|probiotic/i,
    do: "Call out easy digestion in YouTube and Search copy",
    outcome: "Wins searchers worried about bloating from whey",
  },
  {
    k: "proof",
    label: "Tested / certified",
    // Third-party proof only: "patented" or "trusted by" is the brand's own claim (the "own_claim" theme below).
    re: /\btested\b|certified|trustified|\blab\b|third[- ]party/i,
    do: "Add third-party proof (lab-tested, certified) to one headline per ad group",
    outcome: "More trust on a results page full of rival claims",
  },
  {
    k: "own_claim",
    label: "Own claim (patented, trusted by)",
    re: /patented|trusted by/i,
    do: "Back an own claim (patented, trusted by) with a test or certificate a shopper can check",
    outcome: "An own claim reads as proof only when a third party stands behind it",
  },
  {
    k: "rank",
    label: "#1 / best claim",
    re: /#1\b|\bno\.?\s?1\b|india'?s (?:leading|favou?rite|best)|\bbest (?:whey|protein|pre)/i,
    do: "Back a leadership claim with a fact (rating, rank, award) in headlines",
    outcome: "Stands out against rivals that already claim #1",
  },
  {
    k: "free_gift",
    label: "Free gift / shipping",
    re: /free (?:gift|shipping|delivery|sample|shaker)|freebie/i,
    do: "Test a free gift or free shipping threshold in Shopping and Search",
    outcome: "A hook nobody in the set uses yet: more clicks at the same bid",
  },
  {
    k: "kids",
    label: "Kids & family",
    re: /\bkids\b|yr olds|year olds|pre-teens|\bparents\b/i,
    do: "Consider a family / kids angle for breakfast products",
    outcome: "Reaches parents searching for clean kids' nutrition",
  },
];

// ---------------------------------------------------------------- helpers

const iso = (s: string) => s.slice(0, 10);

function pctInt(a: number, b: number): number {
  return b ? Math.round((a / b) * 100) : 0;
}

function copyOf(r: GoogleAdCreativeRow): string {
  return [r.headline, r.description, ...r.headlines, ...r.descriptions].filter(Boolean).join(" \n ");
}

export function hasCopy(r: GoogleAdCreativeRow): boolean {
  return Boolean(r.headline || r.description || r.headlines.length || r.descriptions.length);
}

/** Theme keys matched in a creative's copy. */
export function themesIn(r: GoogleAdCreativeRow): string[] {
  const text = copyOf(r);
  if (!text) return [];
  return THEME_DEFS.filter((t) => t.re.test(text)).map((t) => t.k);
}

/** "www.yogabars.in/collections/x/" -> "yogabars.in/collections/x". */
function destOf(url: string | null): string | null {
  if (!url) return null;
  const s = url
    .trim()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  return s || null;
}

/** Light clean-up of captured copy: collapse whitespace, drop leading punctuation. */
function tidy(s: string): string {
  return s.replace(/\s+/g, " ").replace(/^[\s\-–—=|.,:;*]+/, "").trim();
}

/** The part of `s` around the first match of `re`, cut at word boundaries (about 70 chars). */
export function snippet(s: string, re: RegExp, max = 70): string {
  const m = s ? re.exec(s) : null;
  if (!m) return "";
  if (s.length <= max) return s;
  const pad = Math.max(0, Math.floor((max - m[0].length) / 2));
  let a = Math.max(0, m.index - pad);
  let b = Math.min(s.length, m.index + m[0].length + pad);
  if (a > 0) a = s.indexOf(" ", a) + 1 || a;
  if (b < s.length) b = Math.max(m.index + m[0].length, s.lastIndexOf(" ", b));
  return `${a > 0 ? "…" : ""}${s.slice(a, b).trim()}${b < s.length ? "…" : ""}`;
}

function monthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function monthLabel(k: string): string {
  return `${MON[+k.slice(5, 7) - 1]} ${k.slice(2, 4)}`;
}

function monthsEnding(asOf: string, n: number): string[] {
  let y = +asOf.slice(0, 4);
  let m = +asOf.slice(5, 7);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${String(m).padStart(2, "0")}`);
    m -= 1;
    if (m === 0) {
      m = 12;
      y -= 1;
    }
  }
  return out;
}

function series(b: BrandRow, color: string): BrandSeries {
  return { brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color };
}

/** "A", "A and B", "A, B and C". */
function andList(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

// ---------------------------------------------------------------- builder

interface BrandCalc {
  b: BrandRow;
  s: BrandSeries;
  rows: GoogleAdCreativeRow[];
  totals: GadBrandTotals;
}

function emptyView(): GoogleAdsView {
  return {
    empty: true,
    headline: { title: "", body: "" },
    stats: [],
    brands: [],
    platforms: [],
    formats: [],
    longevity: { buckets: [], rows: [], note: "" },
    timeline: { months: [], rows: [], max: 0, note: "" },
    gallery: [],
    themes: [],
    insights: [],
    actions: [],
    notes: [],
    method: { alwaysOn: "", burst: "", themes: "" },
    source: "",
  };
}

export function buildGoogleAds(ds: Dataset): GoogleAdsView {
  const all = ds.googleAdCreatives ?? [];
  if (!all.length) return emptyView();
  const asOf = ds.asOf;
  const capturedAt = all.map((r) => iso(r.captured_at)).sort().at(-1) ?? asOf;
  // "Live" is read from the pull: an ad last shown the week before the capture was live then, even
  // when the dataset's other tables are newer. A pull dated after asOf is read at asOf.
  const liveAt = capturedAt < asOf ? capturedAt : asOf;
  const client = clientBrand(ds);
  const brands = sortedBrands(ds);
  const accent = ds.client.brand_colors.accent;
  const colors = brandColorMap(ds, brands);
  const calcs: BrandCalc[] = brands.map((b) => {
    const s = series(b, colors.get(b.id)!);
    const rows = all.filter((r) => r.brand_id === b.id);
    return { b, s, rows, totals: brandTotals(s, rows, liveAt) };
  });
  const me = calcs.find((c) => c.b.id === client.id)!;
  const comps = calcs.filter((c) => c !== me);
  const active = comps.filter((c) => c.rows.length > 0);
  const absent = comps.filter((c) => c.rows.length === 0);

  const platforms = PLATFORMS.map((p) => ({ ...p, n: all.filter((r) => r.platforms.includes(p.k)).length }));
  const formats = FORMATS.map((f) => ({ ...f, n: all.filter((r) => r.format === f.k).length }));

  const longevity = buildLongevity(calcs);
  const timeline = buildTimeline(calcs, asOf);
  const gallery = buildGallery(calcs, liveAt);
  const themes = buildThemes(calcs);

  // Copy an earlier capture read for a creative still running is labelled with its own date.
  const oldCopy = all.filter((r) => r.copy_captured_at && r.copy_captured_at.slice(0, 10) < r.captured_at.slice(0, 10));
  const copyAt = oldCopy.map((r) => r.copy_captured_at!).sort()[0];
  const copyNote = copyAt ? `; copy of ${oldCopy.length} ads still running was read ${dayMonYear(copyAt)}` : "";
  const source = `Google Ads Transparency Center, India, pulled ${dayMonYear(capturedAt)}; latest up to ${GAD_CAP} per platform per brand${copyNote}`;

  const byLive = [...active].sort((a, b) => b.totals.live - a.totals.live);
  const liveLeader = byLive[0];
  const sampleLeader = [...active].sort((a, b) => b.totals.n - a.totals.n)[0];

  const stats = buildStats(me, active, liveLeader, sampleLeader);
  const { insights, actions } = buildInsightsActions(me, active, absent, themes, accent, liveAt);

  const t = me.totals;
  const headline = liveLeader
    ? {
        title:
          t.live < liveLeader.totals.live
            ? `${me.b.short} has ${plural(t.live, "Google ad")} live. ${liveLeader.b.short} has ${liveLeader.totals.live}.`
            : `${me.b.short} leads live Google ads: ${t.live} vs ${liveLeader.totals.live} for ${liveLeader.b.short}.`,
        body: `Search, YouTube and Shopping creatives from the Transparency Center, latest up to ${GAD_CAP} per platform per brand. Live = shown in the last ${LIVE_DAYS} days${liveAt < asOf ? ` before the ${dayMonYear(liveAt)} pull` : ""}.`,
      }
    : { title: `${me.b.short} is the only brand in the set running Google ads.`, body: source };

  const notes: string[] = [
    `Counts are capped samples: latest up to ${GAD_CAP} creatives per platform filter per brand, so "30+" means at least 30.`,
    "The Transparency Center shows no spend, impressions or campaign type: Performance Max and Demand Gen are not labelled, and Display, Play and Maps are not split out.",
    "A creative can appear under several platform filters (text ads also show under YouTube and Shopping), so read platform counts as \"appeared under the filter\", not \"ran only on\".",
    "Ad copy is as Google's preview shows it; some lines carry stray characters from the capture or are cut off by Google.",
  ];
  const old = all.filter((r) => daysBetween(iso(r.last_shown), asOf) > 90).length;
  if (old) notes.push(`${plural(old, "creative")} in the sample last ran more than 90 days before ${dayMonYear(asOf)}; they count in history charts, not in "live".`);
  if (absent.length) notes.push(`${andList(absent.map((c) => c.b.short))}: no ads found on ${absent.length === 1 ? "its domains" : "their domains"} in the Transparency Center.`);

  return {
    empty: false,
    headline,
    stats,
    brands: calcs.map((c) => c.totals),
    platforms,
    formats,
    longevity,
    timeline,
    gallery,
    themes,
    insights,
    actions,
    notes,
    method: {
      alwaysOn: `Always-on = served ${ALWAYS_ON_DAYS}+ days (Google's served-days count).`,
      burst: `Burst = served ${BURST_DAYS} days or fewer.`,
      themes: "Themes are matched by keyword in every headline and description variation; % = share of a brand's creatives that have copy.",
    },
    source,
  };
}

function count(k: string, label: string, n: number, of: number, capped = false): GadCount {
  const pct = pctInt(n, of);
  return { k, label, n, pct, w: `${pct}%`, capped: capped || undefined, display: capped ? `${n}+` : String(n) };
}

function brandTotals(s: BrandSeries, rows: GoogleAdCreativeRow[], liveAt: string): GadBrandTotals {
  const n = rows.length;
  const byPlatform = PLATFORMS.map((p) => {
    const k = rows.filter((r) => r.platforms.includes(p.k)).length;
    return count(p.k, p.label, k, n, k >= GAD_CAP);
  });
  const capped = byPlatform.some((p) => p.capped);
  const byFormat = FORMATS.map((f) => count(f.k, f.label, rows.filter((r) => r.format === f.k).length, n));
  const days = rows.map((r) => r.served_days);
  const newest = rows.map((r) => iso(r.first_shown)).sort().at(-1);
  return {
    ...s,
    n,
    display: capped ? `${n}+` : String(n),
    capped,
    byPlatform,
    byFormat,
    medDays: n ? Math.round(median(days)) : null,
    maxDays: n ? Math.max(...days) : 0,
    alwaysOn: rows.filter((r) => r.served_days >= ALWAYS_ON_DAYS).length,
    burst: rows.filter((r) => r.served_days <= BURST_DAYS).length,
    live: rows.filter((r) => isLive(r, liveAt)).length,
    newestLabel: newest ? dayMonYear(newest) : "",
    empty: n === 0,
    ...(n === 0 ? { emptyReason: "No ads found on its domains in the Transparency Center" } : {}),
  };
}

function isLive(r: GoogleAdCreativeRow, liveAt: string): boolean {
  return daysBetween(iso(r.last_shown), liveAt) <= LIVE_DAYS;
}

function buildLongevity(calcs: BrandCalc[]): GadLongevity {
  return {
    buckets: LONGEVITY_BUCKETS,
    rows: calcs.map((c) => {
      const n = c.rows.length;
      const counts = LONGEVITY_BUCKETS.map((bk) => c.rows.filter((r) => r.served_days >= bk.min && (bk.max === null || r.served_days <= bk.max)).length);
      return {
        ...c.s,
        counts,
        segs: counts.map((v, i) => ({
          k: LONGEVITY_BUCKETS[i].label,
          p: String(v),
          w: n ? `${(v / n) * 100}%` : "0%",
          c: `background: ${LONGEVITY_COLORS[i]}`,
          n: v,
        })),
        alwaysOnPct: n ? `${pctInt(c.totals.alwaysOn, n)}%` : "–",
        burstPct: n ? `${pctInt(c.totals.burst, n)}%` : "–",
      };
    }),
    note: `Days served as Google reports them; burst = ${BURST_DAYS} days or fewer, always-on = ${ALWAYS_ON_DAYS}+ days.`,
  };
}

function buildTimeline(calcs: BrandCalc[], asOf: string): GadTimeline {
  const ms = monthsEnding(asOf, TIMELINE_MONTHS);
  const first = ms[0];
  const months = [{ k: "earlier", label: "Earlier" }, ...ms.map((k) => ({ k, label: monthLabel(k) }))];
  const rows = calcs.map((c) => {
    const counts = months.map((m) =>
      m.k === "earlier"
        ? c.rows.filter((r) => monthKey(iso(r.first_shown)) < first).length
        : c.rows.filter((r) => monthKey(iso(r.first_shown)) === m.k).length,
    );
    return { ...c.s, counts };
  });
  const max = Math.max(0, ...rows.flatMap((r) => r.counts));
  return { months, rows, max, note: "Creatives in the sample by the month Google first showed them." };
}

function buildGallery(calcs: BrandCalc[], liveAt: string): GadCreativeView[] {
  const out: GadCreativeView[] = [];
  for (const c of [...calcs].sort((a, b) => Number(b.b.is_client) - Number(a.b.is_client) || a.b.sort - b.b.sort)) {
    const rows = [...c.rows].sort((a, b) => b.served_days - a.served_days || a.creative_id.localeCompare(b.creative_id));
    for (const r of rows) {
      const plats = PLATFORMS.filter((p) => r.platforms.includes(p.k));
      out.push({
        id: r.creative_id,
        brand: c.b.name,
        short: c.b.short,
        logo: c.b.logo_path ?? "",
        me: c.b.is_client,
        format: r.format,
        formatLabel: FORMATS.find((f) => f.k === r.format)?.label ?? r.format,
        platforms: plats.map((p) => p.k),
        platformLabels: plats.map((p) => p.label),
        image: r.image_path && r.image_path.startsWith("/demo/") ? r.image_path : null,
        title: tidy(r.headline || r.headlines[0] || ""),
        text: tidy(r.description || r.descriptions[0] || ""),
        cta: r.cta,
        dest: destOf(r.click_url),
        days: r.served_days,
        daysLabel: plural(r.served_days, "day"),
        firstLabel: dayMonYear(iso(r.first_shown)),
        lastLabel: dayMonYear(iso(r.last_shown)),
        live: isLive(r, liveAt),
        link: r.library_url,
        video: r.video_url && /^https:\/\/(www\.)?(youtube\.com\/watch\?v=|youtu\.be\/)/.test(r.video_url) ? r.video_url : null,
        variations: r.variations,
        themes: themesIn(r),
      });
    }
  }
  return out;
}

function buildThemes(calcs: BrandCalc[]): GadTheme[] {
  const withCopy = calcs.map((c) => ({ c, rows: c.rows.filter(hasCopy) }));
  const themes = THEME_DEFS.map((def) => {
    const byBrand = withCopy.map(({ c, rows }) => {
      const n = rows.filter((r) => def.re.test(copyOf(r))).length;
      const pct = pctInt(n, rows.length);
      return { ...c.s, n, pct, label: rows.length ? `${pct}%` : "no ads", w: `${pct}%` };
    });
    const total = byBrand.reduce((a, x) => a + x.n, 0);
    const lead = [...byBrand].sort((a, b) => b.pct - a.pct || b.n - a.n)[0];
    const examples: { short: string; t: string }[] = [];
    const seen = new Set<string>();
    // one quote per brand first, client first, then fill up to 3
    for (const pass of [0, 1]) {
      for (const { c, rows } of withCopy) {
        if (pass === 0 && seen.has(c.b.id)) continue;
        for (const r of rows) {
          if (examples.length >= 3) break;
          const line = [r.headline, ...r.headlines, r.description, ...r.descriptions]
            .map((h) => snippet(tidy(h), def.re))
            .find(Boolean);
          if (!line || examples.some((e) => e.t === line)) continue;
          examples.push({ short: c.b.short, t: line });
          seen.add(c.b.id);
          if (pass === 0) break;
        }
      }
    }
    return {
      k: def.k,
      label: def.label,
      total,
      byBrand,
      clientN: byBrand.find((x) => x.me)?.n ?? 0,
      leader: total ? lead.short : "",
      examples,
    };
  });
  // most used first; ties keep definition order (stable sort)
  return themes.sort((a, b) => b.total - a.total);
}

function buildStats(me: BrandCalc, active: BrandCalc[], liveLeader: BrandCalc | undefined, sampleLeader: BrandCalc | undefined): StatTile[] {
  const t = me.totals;
  const best = (f: (x: GadBrandTotals) => number) => [...active].sort((a, b) => f(b.totals) - f(a.totals))[0];
  const ao = best((x) => x.alwaysOn);
  const vid = best((x) => x.byFormat[2].n);
  const vs = (c: BrandCalc | undefined, v: string) => (c ? `${c.b.short}: ${v}` : "No competitor ads");
  const tone = (mine: number, theirs: number | undefined): StatTile["tone"] =>
    theirs === undefined ? "neutral" : mine >= theirs ? "good" : "bad";
  return [
    { l: "Live now (last 7 days)", v: String(t.live), s: vs(liveLeader, String(liveLeader?.totals.live)), tone: tone(t.live, liveLeader?.totals.live) },
    { l: "Creatives in sample", v: t.display, s: vs(sampleLeader, sampleLeader?.totals.display ?? ""), tone: tone(t.n, sampleLeader?.totals.n) },
    { l: `Always-on (${ALWAYS_ON_DAYS}+ days)`, v: String(t.alwaysOn), s: vs(ao, String(ao?.totals.alwaysOn)), tone: tone(t.alwaysOn, ao?.totals.alwaysOn) },
    { l: "Video creatives", v: String(t.byFormat[2].n), s: vs(vid, String(vid?.totals.byFormat[2].n)), tone: tone(t.byFormat[2].n, vid?.totals.byFormat[2].n) },
  ];
}

function buildInsightsActions(
  me: BrandCalc,
  active: BrandCalc[],
  absent: BrandCalc[],
  themes: GadTheme[],
  accent: string,
  liveAt: string,
): { insights: Insight[]; actions: Action[] } {
  const insights: Insight[] = [];
  const actions: Action[] = [];
  const t = me.totals;
  const short = me.b.short;
  const top = (f: (x: GadBrandTotals) => number) => [...active].sort((a, b) => f(b.totals) - f(a.totals))[0];

  // 1. Live presence and stopped long-runners
  const liveLead = top((x) => x.live);
  const stopped = me.rows.filter((r) => r.served_days >= ALWAYS_ON_DAYS && !isLive(r, liveAt));
  if (liveLead && t.live < liveLead.totals.live) {
    insights.push({
      h: `${liveLead.b.short} is live with ${liveLead.totals.live} ads, ${short} with ${t.live}`,
      p: `${liveLead.totals.alwaysOn} of ${liveLead.b.short}'s sampled ads have run ${ALWAYS_ON_DAYS}+ days. ${short}'s ${plural(t.live, "live ad")} ${t.live === 1 ? "is" : "are"} all newer${stopped.length ? `, and ${plural(stopped.length, "long-running ad")} stopped` : ""}.`,
      c: BAD,
    });
    const lastStop = stopped.map((r) => iso(r.last_shown)).sort().at(-1);
    actions.push({
      title: stopped.length ? `Turn your ${plural(stopped.length, "long-running Google ad")} back on` : "Run an always-on Search campaign",
      why: stopped.length
        ? `${plural(stopped.length, "ad")} that ran ${ALWAYS_ON_DAYS}+ days stopped${lastStop ? ` (last on ${dayMonYear(lastStop)})` : ""}; ${liveLead.b.short} keeps ${liveLead.totals.live} live.`
        : `${short} has ${t.live} live vs ${liveLead.totals.live} for ${liveLead.b.short}.`,
      do: "Re-enable the longest-served creatives on brand and category keywords with a steady daily budget.",
      outcome: `Your ads show again on brand and category searches. Live ads re-counted in the Transparency Center next week (you ${t.live} today).`,
      effort: "low",
      impact: "high",
      proof: { label: "Google ads live in the last 7 days", them: String(liveLead.totals.live), us: String(t.live), leader: liveLead.b.short },
      topic: stopped.length ? "gads:reenable" : "gads:always-on",
    });
  }

  // 2. Video gap (YouTube)
  const vidLead = top((x) => x.byFormat[2].n);
  if (vidLead && t.byFormat[2].n < vidLead.totals.byFormat[2].n) {
    insights.push({
      h: `${vidLead.b.short} runs ${vidLead.totals.byFormat[2].n} video ads, ${short} ${t.byFormat[2].n}`,
      p: `Video is ${vidLead.totals.byFormat[2].pct}% of ${vidLead.b.short}'s sampled Google ads and ${t.byFormat[2].pct}% of ${short}'s.`,
      c: WATCH,
    });
    actions.push({
      title: "Cut 3 short YouTube edits from existing reels",
      why: `${vidLead.b.short} has ${vidLead.totals.byFormat[2].n} video creatives; ${short} has ${t.byFormat[2].n}.`,
      do: "Re-use top Instagram reels as 6-15 s YouTube and Shorts ads with a product end card.",
      outcome: "Video creatives in the Transparency Center sample, re-counted next week; fresh assets for Performance Max-style campaigns.",
      effort: "medium",
      impact: "medium",
      proof: { label: "Video creatives in the Google sample", them: String(vidLead.totals.byFormat[2].n), us: String(t.byFormat[2].n), leader: vidLead.b.short },
      topic: "gads:video",
    });
  }

  // 3. Shopping filter gap
  const shopLead = top((x) => x.byPlatform[2].n);
  if (shopLead && t.byPlatform[2].n < shopLead.totals.byPlatform[2].n) {
    insights.push({
      h: `Under Shopping: ${shopLead.b.short} ${shopLead.totals.byPlatform[2].display}, ${short} ${t.byPlatform[2].display}`,
      p: `Shopping listings put price and pack shots on the results page; ${short} appeared under the Shopping filter ${t.byPlatform[2].n} times in the sample.`,
      c: WATCH,
    });
  }

  // 4. Themes: where the client is behind, and what it owns
  const meTheme = (th: GadTheme) => th.byBrand.find((x) => x.me)!;
  const rivalsOf = (th: GadTheme) => th.byBrand.filter((x) => !x.me && x.n > 0);
  const gaps = themes
    .filter((th) => th.total > 0 && rivalsOf(th).length > 0)
    .map((th) => {
      const best = [...rivalsOf(th)].sort((a, b) => b.pct - a.pct)[0];
      return { th, best, gap: best.pct - meTheme(th).pct };
    })
    .filter((g) => g.gap >= 20)
    .sort((a, b) => b.gap - a.gap);
  const owned = themes.filter((th) => meTheme(th).n > 0 && rivalsOf(th).length === 0);
  const unused = themes.filter((th) => th.total === 0);

  for (const g of gaps.slice(0, 2)) {
    const def = THEME_DEFS.find((d) => d.k === g.th.k)!;
    insights.push({
      h: `"${g.th.label}" in ${g.best.pct}% of ${g.best.short}'s ads, ${meTheme(g.th).pct}% of ${short}'s`,
      p: `${rivalsOf(g.th).length} of ${active.length} rivals use this hook in their Google copy.`,
      c: BAD,
    });
    actions.push({
      title: `Add "${g.th.label}" to your Google copy`,
      why: `${g.best.short} uses "${g.th.label}" in ${g.best.pct}% of its ads; ${short} in ${meTheme(g.th).pct}%.`,
      do: def.do,
      outcome: def.outcome,
      effort: "low",
      impact: "medium",
      proof: { label: `Google ads using "${g.th.label}"`, them: `${g.best.pct}%`, us: `${meTheme(g.th).pct}%`, leader: g.best.short },
      topic: g.th.k === "proof" || /test|certif/i.test(g.th.label) ? "proof:lab-tests" : `gads:hook:${g.th.k}`,
    });
  }
  if (owned.length) {
    const th = owned[0];
    const def = THEME_DEFS.find((d) => d.k === th.k)!;
    insights.push({
      h: `Only ${short} says "${owned.map((o) => o.label).join('", "')}"`,
      p: `${plural(meTheme(th).n, "ad")} use it; no rival in the sample does. Keep it: it is a differentiator on the results page.`,
      c: GOOD,
    });
    actions.push({
      title: `Make "${th.label}" your signature hook`,
      why: `${plural(meTheme(th).n, `${short} ad`)} use it; 0 rival ads in the sample do.`,
      do: def.do,
      outcome: def.outcome,
      effort: "low",
      impact: "medium",
      proof: { label: `Google ads using "${th.label}"`, them: "0", us: String(meTheme(th).n), leader: "" },
      topic: `gads:hook:${th.k}`,
    });
  }
  if (unused.length) {
    insights.push({
      h: `Unused by everyone: ${unused.map((u) => u.label).join(", ")}`,
      p: "No brand in the sample uses this hook in Google copy: first to test it gets the contrast.",
      c: accent,
    });
  }

  // 5. Absent competitors = opportunity
  for (const a of absent) {
    insights.push({
      h: `${a.b.short}: 0 Google ads found`,
      p: `No ads seen under Search, YouTube or Shopping in the Transparency Center sample, ${dayMonYear(liveAt)}.`,
      c: accent,
    });
  }
  if (absent.length) {
    actions.push({
      title: `Bid on ${andList(absent.map((a) => a.b.short))} category searches`,
      why: `No Google ads from ${andList(absent.map((a) => a.b.short))} seen in the Transparency Center sample.`,
      do: "Add a conquest ad group on their product and category terms (within trademark policy) with your price and COD.",
      outcome: "Your ads on searches where no ad from them was seen; impression share checked in Google Ads after two weeks.",
      effort: "low",
      impact: "medium",
      proof: { label: "Google ads in sample", them: "0", us: String(t.n), leader: absent[0].b.short },
      topic: "gads:conquest",
    });
  }

  if (!insights.length) {
    insights.push({ h: `${short} keeps pace on Google`, p: "No clear gap against rivals in this sample.", c: NOTE });
  }
  return { insights, actions: actions.slice(0, 5) };
}

/**
 * A brand's Google creatives that ran ALWAYS_ON_DAYS+ days and are no longer live at the pull (the
 * "stopped long-runners" the reenable action counts), longest-served first. Same rule as buildGoogleAds.
 */
export function stoppedLongRunners(ds: Dataset, brandId: string): GoogleAdCreativeRow[] {
  const all = ds.googleAdCreatives ?? [];
  const capturedAt = all.map((r) => iso(r.captured_at)).sort().at(-1) ?? ds.asOf;
  const liveAt = capturedAt < ds.asOf ? capturedAt : ds.asOf;
  return all
    .filter((r) => r.brand_id === brandId && r.served_days >= ALWAYS_ON_DAYS && !isLive(r, liveAt))
    .sort((a, b) => b.served_days - a.served_days || (a.creative_id < b.creative_id ? -1 : 1));
}
