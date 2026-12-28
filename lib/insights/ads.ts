/**
 * Ads insights: Meta Ad Library (format mix, destinations, ad ages) and
 * Google Ads Transparency (counts, format mix, ad life, headlines).
 * Port of gen/app.py ("Google ads stats") and gen/enrich.py ("Meta ads deep
 * data", "Google format mix"). Pure: no I/O, no Date.now() (ages use asOf).
 */
import type { BrandRow, Dataset, GoogleAdRow, MetaAdRow } from "@/lib/model/rows";
import type { Dashboard, Gmix, Gstat, Insight, Leg, MetaRow, Seg } from "@/lib/model/dashboard";
import { googleAdsCapped } from "./competitors";
import { daysBetween, mean, median, pct, pyFixed } from "./format";

// ---------------------------------------------------------------- palettes (prototype colours)
const FMT: Record<string, string> = { DPA: "Catalogue", DCO: "Dynamic", VIDEO: "Video", IMAGE: "Image", CAROUSEL: "Carousel" };
const FC: Record<string, string> = { Catalogue: "#F8E800", Dynamic: "#FF6428", Video: "#F80060", Image: "#257DE0", Carousel: "#00B894" };
const DC: Record<string, string> = { "Quick commerce": "#F80060", "Own site / app": "#0B0A0B", Marketplace: "#FF6428", "No link": "#BDBDBD" };
const GC: Record<string, string> = { Text: "#0B0A0B", Image: "#F8E800", Video: "#F80060" };
const OTHER = "#BDBDBD";

const QUICK_COMMERCE = ["blinkit", "zepto", "instamart", "swiggy", "bigbasket"];
const MARKETPLACES = ["amazon", "flipkart"];

/** Ads running at least this many days are "proven"; at most FRESH_DAYS are "fresh". */
const OLD_DAYS = 90;
const FRESH_DAYS = 30;
/** The Google pull stops near 60 creatives: a brand with >= 55 is shown as "55+". */
const GOOGLE_CAP_AT = 55;
const GOOGLE_BAR_MAX = 60;
/** Client video share below this reads as "almost no video". */
const LOW_VIDEO_SHARE = 0.25;
/** Longest ad title shown in copy is cut at a sentence end within this many characters. */
const TITLE_MAX = 30;

const RED = "#DC3C3D";
const GREEN = "#006C10";
const ORANGE = "#FF6428";
const BLUE = "#257DE0";

// ---------------------------------------------------------------- helpers

/** Python collections.Counter + most_common(): count desc, ties in first-seen order. */
function mostCommon(keys: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]); // Array.prototype.sort is stable
}

/** Python str.title(). */
function pyTitle(s: string): string {
  return s.toLowerCase().replace(/(^|[^a-z])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

function seg(counts: [string, number][], colors: Record<string, string>, n: number): Seg[] {
  return counts.map(([k, v]) => ({ k, p: pct(v, n), w: pct(v, n), c: `background: ${colors[k] ?? OTHER}` }));
}

function legend(colors: Record<string, string>, skip: string[] = []): Leg[] {
  return Object.entries(colors)
    .filter(([k]) => !skip.includes(k))
    .map(([k, v]) => ({ k, c: `background: ${v}` }));
}

const NUM_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
function numWord(n: number): string {
  return NUM_WORDS[n] ?? String(n);
}

/** "A", "A and B", "A, B and C". */
function andList(xs: string[]): string {
  return xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Python len(): code points, not UTF-16 units. */
function pyLen(s: string): number {
  return [...s].length;
}

/** Cut a long ad title at the last sentence end within TITLE_MAX ("Pure 25g Protein. No Junk."). */
function shortTitle(t: string): string {
  const s = t.trim();
  if (pyLen(s) <= TITLE_MAX) return s;
  let cut = -1;
  for (let i = 0; i < s.length && i < TITLE_MAX; i++) if (/[.!?]/.test(s[i]) && (i + 1 === s.length || s[i + 1] === " ")) cut = i;
  if (cut > 0) return s.slice(0, cut + 1);
  const words = s.slice(0, TITLE_MAX).split(" ");
  return `${(words.length > 1 ? words.slice(0, -1) : words).join(" ")}…`;
}

function clientAndCompetitors(ds: Dataset): { client: BrandRow; brands: BrandRow[] } {
  const brands = [...ds.brands].sort((a, b) => a.sort - b.sort);
  const client = brands.find((b) => b.is_client);
  if (!client) throw new Error("dataset has no client brand");
  return { client, brands: [client, ...brands.filter((b) => b !== client)] };
}

// ---------------------------------------------------------------- Meta

/** Where a Meta ad's click goes, from its link. */
export function metaDestination(a: Pick<MetaAdRow, "link_url">): string {
  const u = (a.link_url ?? "").toLowerCase();
  if (!u.trim()) return "No link";
  if (QUICK_COMMERCE.some((k) => u.includes(k))) return "Quick commerce";
  if (MARKETPLACES.some((k) => u.includes(k))) return "Marketplace";
  return "Own site / app";
}

function metaFormat(a: MetaAdRow): string {
  return FMT[a.display_format] ?? pyTitle(a.display_format);
}

function adAge(a: MetaAdRow, asOf: string): number | null {
  return a.start_date ? daysBetween(a.start_date.slice(0, 10), asOf) : null;
}

/** A brand's own-page ads (the rows also hold retailer ads found by keyword search). */
export function ownAds(ds: Dataset, b: BrandRow): MetaAdRow[] {
  return ds.metaAds.filter((a) => a.brand_id === b.id && b.meta_page_name != null && a.page_name === b.meta_page_name);
}

export function buildMetaAds(ds: Dataset): Pick<Dashboard, "metaRows" | "legF" | "legD" | "adsIns"> {
  const { client, brands } = clientAndCompetitors(ds);
  const byBrand = new Map(brands.map((b) => [b.id, ownAds(ds, b)]));

  const metaRows: MetaRow[] = [];
  for (const b of brands) {
    const xs = byBrand.get(b.id)!;
    if (!xs.length) continue;
    const n = xs.length;
    const ages = xs.map((a) => adAge(a, ds.asOf)).filter((x): x is number => x != null);
    metaRows.push({
      short: b.short,
      logo: b.logo_path ?? "",
      n: `${n} ads sampled`,
      fmt: seg(mostCommon(xs.map(metaFormat)), FC, n),
      dest: seg(mostCommon(xs.map(metaDestination)), DC, n),
      cta: mostCommon(xs.map((a) => a.cta_text || "None"))[0][0],
      plat: pyFixed(mean(xs.map((a) => a.platforms.length)), 1),
      age: ages.length ? `${pyFixed(median(ages), 0)} days` : "–",
      fresh: String(ages.filter((a) => a <= FRESH_DAYS).length),
      old: String(ages.filter((a) => a >= OLD_DAYS).length),
      me: b.is_client,
      row: b.is_client ? `background: ${ds.client.brand_colors.tint ?? "#FFFBD6"}` : "background: #FFFFFF",
    });
  }

  const legF = legend(FC, ["Carousel"]);
  const legD = legend(DC);

  // ---- insights
  const adsIns: Insight[] = [];
  const mine = byBrand.get(client.id)!;
  const n = mine.length;
  const name = client.name;
  if (n) {
    // 1. destinations
    const dests = mine.map(metaDestination);
    const qc = dests.filter((d) => d === "Quick commerce").length;
    const own = dests.filter((d) => d === "Own site / app").length;
    if (qc) {
      const apps = mostCommon(
        mine.flatMap((a) => {
          const u = (a.link_url ?? "").toLowerCase();
          return metaDestination(a) === "Quick commerce" ? QUICK_COMMERCE.filter((k) => u.includes(k)).slice(0, 1) : [];
        }),
      ).map(([k]) => cap(k));
      const site = client.domain ?? "its own site";
      const lead =
        qc > own
          ? `More ${name} ads point to ${andList(apps)} than to ${site} (${own} of ${n}).`
          : `${own} of ${n} ${name} ads point to ${site}; ${andList(apps)} get ${qc}.`;
      adsIns.push({
        h: `${qc} of ${n} ads send people to quick commerce`,
        p: `${lead} Good for sales, but the customer data stays with the retailer.`,
        c: ORANGE,
      });
    }

    // 2. video
    const isVideo = (a: MetaAdRow) => a.display_format === "VIDEO";
    const vids = mine.filter(isVideo).length;
    const clientShare = vids / n;
    const rivals = brands
      .filter((b) => !b.is_client)
      .map((b) => {
        const xs = byBrand.get(b.id)!;
        const v = xs.filter(isVideo).length;
        return { b, v, n: xs.length, share: xs.length ? v / xs.length : 0 };
      })
      .filter((r) => r.n && r.share > clientShare);
    const top = [...rivals]
      .sort((a, b) => b.share - a.share)
      .slice(0, 2)
      .sort((a, b) => a.b.sort - b.b.sort);
    if (top.length || clientShare < LOW_VIDEO_SHARE) {
      const comps = top.map((r, i) => (i === 0 ? `${r.b.short} runs ${r.v} of ${r.n} as video` : `${r.b.short} ${r.v} of ${r.n}`));
      adsIns.push({
        h: clientShare < LOW_VIDEO_SHARE ? "Almost no brand video in ads" : "Competitors lean harder on video",
        p:
          `${vids} of ${n} ${name} ads are video.` +
          (comps.length ? ` ${cap(comps.join(", "))}.` : "") +
          " The recipe and creator reels that win organically aren’t being used as ads.",
        c: RED,
      });
    }

    // 3. long-running ads
    const aged = mine
      .map((a) => ({ a, d: adAge(a, ds.asOf) }))
      .filter((x): x is { a: MetaAdRow; d: number } => x.d != null);
    const old = aged.filter((x) => x.d >= OLD_DAYS).length;
    if (old) {
      let best = aged[0];
      for (const x of aged) if (x.d > best.d) best = x;
      const title = shortTitle(best.a.title || best.a.body.split("\n")[0]);
      adsIns.push({
        h: "Your oldest ads are your proof",
        p:
          `Ads still running after ${OLD_DAYS}+ days are the ones Meta keeps spending on, so they are winners. ` +
          `${old} of ${n} sampled ${name} ads are past ${OLD_DAYS} days` +
          (title ? `; “${title}” has run ${best.d}.` : `; the longest has run ${best.d}.`),
        c: GREEN,
      });
    }
  }

  // 4. other advertisers found by the brand searches
  const pages = new Set(ds.brands.map((b) => b.meta_page_name).filter((p): p is string => !!p));
  const others = mostCommon(ds.metaAds.filter((a) => !pages.has(a.page_name)).map((a) => a.page_name)).slice(0, 4);
  if (others.length) {
    adsIns.push({
      h: "Retailers are bidding in your category",
      p: `${others.map(([k, v]) => `${k} (${v})`).join(", ")} also showed up in searches for these brands: watch the cost of your branded keywords.`,
      c: BLUE,
    });
  }

  return { metaRows, legF, legD, adsIns };
}

// ---------------------------------------------------------------- Google

function googleFormat(g: GoogleAdRow): string {
  return pyTitle(g.format || "Other");
}

export function buildGoogleAds(ds: Dataset): Pick<Dashboard, "gstat" | "ghead" | "gmix" | "legG" | "gIns"> {
  const { client, brands } = clientAndCompetitors(ds);
  const byBrand = new Map(brands.map((b) => [b.id, ds.googleAds.filter((g) => g.brand_id === b.id)]));

  const gstat: Gstat[] = [];
  const medDays = new Map<string, number>();
  for (const b of brands) {
    const xs = byBrand.get(b.id)!;
    const base = { brand: b.name, short: b.short, logo: b.logo_path ?? "" };
    if (!xs.length) {
      gstat.push({ ...base, n: "0 found", mix: "No ads on its main domain", days: "–", since: "–", w: "0%" });
      continue;
    }
    const md = median(xs.map((x) => x.served_days || 0));
    medDays.set(b.id, md);
    gstat.push({
      ...base,
      n: `${xs.length}${xs.length >= GOOGLE_CAP_AT || googleAdsCapped(ds, b.id) ? "+" : ""}`,
      mix: mostCommon(xs.map((x) => x.format))
        .map(([k, v]) => `${v} ${k.toLowerCase()}`)
        .join(" · "),
      days: `${pyFixed(md, 0)} days`,
      since: xs.map((x) => x.first_shown.slice(0, 7)).reduce((a, c) => (c < a ? c : a)),
      w: `${pyFixed(Math.min(100, (xs.length / GOOGLE_BAR_MAX) * 100), 0)}%`,
    });
  }

  const ghead: string[] = [];
  for (const g of byBrand.get(client.id)!)
    for (const h of g.headlines) if (h && pyLen(h) <= 60 && !ghead.includes(h)) ghead.push(h);
  ghead.splice(6);

  const gmix: Gmix[] = [];
  for (const b of brands) {
    const xs = byBrand.get(b.id)!;
    if (!xs.length) continue;
    gmix.push({ short: b.short, logo: b.logo_path ?? "", seg: seg(mostCommon(xs.map(googleFormat)), GC, xs.length), n: String(xs.length) });
  }

  const legG = legend(GC);

  // ---- insights
  const gIns: Insight[] = [];
  const name = client.name;
  const competitors = brands.filter((b) => !b.is_client);
  const mine = medDays.get(client.id);
  const live = competitors.filter((b) => medDays.has(b.id));
  if (mine != null) {
    const longer = live.filter((b) => medDays.get(b.id)! > mine);
    if (longer.length && mine > 0) {
      const parts = longer.map((b, i) => {
        const x = Math.floor(medDays.get(b.id)! / mine);
        return i === 0 ? `${b.name} keeps ads live ${x}× longer` : `${b.name} ${x}× longer`;
      });
      gIns.push({
        h: "Bursts, not always-on",
        p:
          `Half of ${name}’s Google ads are switched off within ${pyFixed(mine, 0)} days. ${andList(parts)}, ` +
          `so ${longer.length > 1 ? "they compound" : "it compounds"} learning and Quality Score.`,
        c: RED,
      });
    } else if (live.length) {
      gIns.push({
        h: "Your Google ads stay live longest",
        p: `Half of ${name}’s Google ads run for ${pyFixed(mine, 0)} days or more, longer than any competitor: keep compounding learning and Quality Score.`,
        c: GREEN,
      });
    }
  } else if (live.length) {
    gIns.push({
      h: `No Google ads found for ${name}`,
      p: `${andList(live.map((b) => b.name))} ${live.length > 1 ? "run" : "runs"} ads on Google while ${name} is absent from search ads on its main domain.`,
      c: RED,
    });
  }

  const absent = competitors.filter((b) => !medDays.has(b.id));
  if (absent.length && mine != null) {
    const players = brands.length - absent.length;
    const category = ds.client.category ? `${ds.client.category.trim().replace(/\s+/g, "-")} ` : "";
    gIns.push({
      h: `${andList(absent.map((b) => b.short))} ${absent.length > 1 ? "are" : "is"} absent`,
      p:
        `${absent.length === 1 ? "It doesn’t run" : absent.length === 2 ? "Neither runs" : "None of them runs"} Google ads on its main domain, ` +
        `so ${category}search is a ${numWord(players)}-brand fight ${name} can win on spend efficiency.`,
      c: GREEN,
    });
  }

  return { gstat, ghead, gmix, legG, gIns };
}

export function buildAds(ds: Dataset): Pick<Dashboard, "metaRows" | "legF" | "legD" | "adsIns" | "gstat" | "ghead" | "gmix" | "legG" | "gIns"> {
  return { ...buildMetaAds(ds), ...buildGoogleAds(ds) };
}
