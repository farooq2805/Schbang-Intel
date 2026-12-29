/**
 * Ad intelligence per brand, for Meta (metaAds, the brand's own page only) and
 * Google (googleAdCreatives): format mix, how many ads are new, how long the
 * oldest has run, the hooks in the copy (transparent keyword rules), where the
 * click lands and the CTA mix. Pure: ages use dataset.asOf, never Date.now().
 * No brand names in code: every name comes from BrandRow.
 */
import type { BrandRow, Dataset, GoogleAdCreativeRow, MetaAdRow } from "@/lib/model/rows";
import type { BrandSeries, CreativeGroupView, Exemplar } from "@/lib/model/dashboard";
import type { AdIntelBrand, AdIntelChannel, AdIntelView, IntelAd, IntelHook, IntelShare } from "@/lib/model/social-intel";
import { ownAds } from "./ads";
import { buildCreativeGroups } from "./creativeGroups";
import { dayMonYear, daysBetween, median } from "./format";
import { brandColorMap } from "./palette";

/** Below this many ads a brand's numbers are flagged "small sample". */
export const SMALL_SAMPLE = 5;
const TOP_N = 3;

// ---------------------------------------------------------------- hook rules

/** Keyword rules run on lower-cased ad copy. `rule` is what the screen shows. */
export const HOOK_RULES: { k: string; label: string; rule: string; re: RegExp }[] = [
  {
    k: "protein",
    label: "Protein grams or %",
    rule: "a number with g or % within 20 characters of “protein”",
    re: /\d+(?:\.\d+)?\s?(?:g|gm|grams?|%)(?![a-z])[^.!?\n]{0,20}protein|protein[^.!?\n]{0,20}?\d+(?:\.\d+)?\s?(?:g|gm|grams?|%)(?![a-z])/,
  },
  { k: "sugar", label: "No added sugar", rule: "“no added sugar”, “zero sugar”, “sugar-free”, “no sugar”", re: /no added sugar|zero (?:added )?sugar|sugar[- ]free|no sugar/ },
  {
    k: "clean",
    label: "Clean label",
    rule: "“no junk”, “clean”, “no preservatives”, “no artificial”, “natural”, “real ingredients”",
    re: /no junk|(?<![a-z])clean(?![a-z])|no preservative|no artificial|(?<![a-z])natural(?![a-z])|real (?:food|ingredients)/,
  },
  { k: "price", label: "Price in the ad", rule: "₹ or Rs followed by a number, or a number followed by /-", re: /₹\s?\d|(?<![a-z])rs\.?\s?\d|\d+\s?\/-/ },
  {
    k: "offer",
    label: "Discount, code or sale",
    rule: "“% off”, “flat … off”, “discount”, “sale”, “code”, “coupon”, “deal”, “offer”",
    re: /\d+\s?%\s?off|flat .{0,10}off|discount|(?<![a-z])sale(?![a-z])|(?<![a-z])code(?![a-z])|coupon|(?<![a-z])deals?(?![a-z])|(?<![a-z])offers?(?![a-z])/,
  },
  {
    k: "delivery",
    label: "Fast delivery or COD",
    rule: "“10 mins” style times, “in minutes”, “delivery”, “delivered”, “COD”, “cash on delivery”",
    re: /\d+\s?(?:mins?|minutes)(?![a-z])|(?<![a-z])in minutes|(?<![a-z])deliver(?:y|ed)(?![a-z])|(?<![a-z])cod(?![a-z])|cash on delivery/,
  },
  { k: "taste", label: "Taste and flavour", rule: "“delicious”, “tasty”, “taste”, “yum”, “flavour”, “chocolate”", re: /delicious|tasty|(?<![a-z])tastes?(?![a-z])|(?<![a-z])yum|flavou?r|chocolat/ },
  { k: "gut", label: "Gut and digestion", rule: "“gut”, “probiotic”, “bloat”, “digest…”", re: /(?<![a-z])gut(?![a-z])|probiotic|bloat|digest/ },
  { k: "fitness", label: "Gym and recovery", rule: "“gym”, “workout”, “recovery”, “muscle”, “fitness”, “athlete”, “gains”", re: /(?<![a-z])gym|workout|recovery|muscle|fitness|athlete|(?<![a-z])gains?(?![a-z])/ },
  { k: "launch", label: "New or limited edition", rule: "“new”, “introducing”, “launch”, “limited edition”", re: /(?<![a-z])new(?![a-z])|introducing|launch|limited edition/ },
];

/** Catalogue templates ("{{product.brand}}") and empty copy cannot be read for hooks. */
export function isReadable(text: string): boolean {
  return text.trim().length >= 8 && !/\{\{[^}]+\}\}/.test(text);
}

export function hooksIn(text: string): string[] {
  const t = text.toLowerCase();
  return HOOK_RULES.filter((h) => h.re.test(t)).map((h) => h.k);
}

/** Characters that mark badly captured copy (OCR from image ads, cut headlines). */
function junkScore(t: string): number {
  return (t.match(/[=|_~¢\[\]]|\.\.\.|…/g) ?? []).length;
}

/** The sentence around the first match, for a quoted example; falls back to a window round the match. */
function exampleLine(text: string, re: RegExp): string {
  const parts = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  let hit = parts.find((s) => re.test(s.toLowerCase()));
  if (!hit) {
    const m = re.exec(text.toLowerCase());
    if (m) {
      let a = Math.max(0, m.index - 30);
      let z = Math.min(text.length, m.index + m[0].length + 40);
      while (a > 0 && /\S/.test(text[a - 1])) a--;
      while (z < text.length && /\S/.test(text[z])) z++;
      hit = `${a > 0 ? "…" : ""}${text.slice(a, z).replace(/\s+/g, " ").trim()}${z < text.length ? "…" : ""}`;
    } else hit = parts[0] ?? "";
  }
  const cps = [...hit];
  return cps.length > 90 ? `${cps.slice(0, 88).join("").trim()}…` : hit;
}

// ---------------------------------------------------------------- destinations

const QUICK = ["blinkit", "zepto", "instamart", "swiggy", "bigbasket"];
const MARKET = ["amazon", "flipkart", "nykaa", "myntra"];

export const DEST_LABELS: Record<string, string> = {
  qc: "Quick commerce",
  market: "Marketplace",
  app: "App or deep link",
  ig: "Instagram profile",
  home: "Own site: home page",
  category: "Own site: category",
  product: "Own site: product page",
  other: "Own site: other page",
  none: "No link",
};

function parseUrl(raw: string): URL | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
}

export function destinationOf(raw: string | null): string {
  const s = (raw ?? "").toLowerCase();
  if (!s.trim()) return "none";
  if (QUICK.some((k) => s.includes(k))) return "qc";
  if (MARKET.some((k) => s.includes(k))) return "market";
  if (/app\.link|play\.google|apps\.apple|onelink|\.page\.link/.test(s)) return "app";
  if (s.includes("instagram.com")) return "ig";
  const u = parseUrl(s);
  if (!u) return "other";
  const path = u.pathname.replace(/\/+$/, "");
  if (!path) return "home";
  if (/\/(collections?|categor(y|ies)|shop|c)\b/.test(path)) return "category";
  if (/\/(products?|p|item)\//.test(`${path}/`)) return "product";
  return "other";
}

export function hostOf(raw: string | null): string {
  const u = parseUrl(raw ?? "");
  if (!u) return "";
  return u.hostname.replace(/^(www|link|m)\./, "");
}

// ---------------------------------------------------------------- helpers

function shares(keys: string[], labels: Record<string, string>, order?: string[]): IntelShare[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  const n = keys.length;
  const ks = [...m.keys()].sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : 0) || m.get(b)! - m.get(a)!);
  return ks.map((k) => ({ k, label: labels[k] ?? k, n: m.get(k)!, pct: n ? Math.round((m.get(k)! / n) * 100) : 0 }));
}

function hookStats(texts: string[]): { readable: number; hooks: IntelHook[] } {
  const readable = texts.filter(isReadable);
  const hooks: IntelHook[] = [];
  for (const h of HOOK_RULES) {
    const hits = readable.filter((t) => h.re.test(t.toLowerCase()));
    if (!hits.length) continue;
    const ex = hits.map((t) => exampleLine(t, h.re)).sort((a, b) => junkScore(a) - junkScore(b))[0];
    hooks.push({ k: h.k, label: h.label, n: hits.length, pct: Math.round((hits.length / readable.length) * 100), t: ex });
  }
  hooks.sort((a, b) => b.n - a.n || HOOK_RULES.findIndex((h) => h.k === a.k) - HOOK_RULES.findIndex((h) => h.k === b.k));
  return { readable: readable.length, hooks };
}

function topHosts(urls: (string | null)[]): { t: string; n: number }[] {
  const m = new Map<string, number>();
  for (const u of urls) {
    const h = hostOf(u);
    if (h) m.set(h, (m.get(h) ?? 0) + 1);
  }
  return [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([t, n]) => ({ t, n }));
}

function ctaKey(c: string | null): string {
  const s = (c ?? "").trim();
  if (!s) return "None shown";
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function brandsInOrder(ds: Dataset): BrandRow[] {
  return [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
}

function seriesOf(ds: Dataset): (BrandSeries & { row: BrandRow })[] {
  const order = brandsInOrder(ds);
  const col = brandColorMap(ds, order);
  return order.map((b) => ({ row: b, brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color: col.get(b.id) ?? "#9AA5B1" }));
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One line that tells the CMO what a brand's ad pattern means. */
export function soWhatFor(b: Omit<AdIntelBrand, "soWhat">, channel: "meta" | "google"): string {
  if (!b.n) return channel === "meta" ? "No ads from its own page in the sample." : "No ads found for its main domain.";
  const lines: string[] = [];
  const templ = b.n - b.readable;
  const qc = b.dests.find((d) => d.k === "qc");
  const home = b.dests.find((d) => d.k === "home");
  if (channel === "meta" && templ / b.n >= 0.5) lines.push(`${templ} of ${b.n} ads are catalogue templates, so the product feed does the selling and there is little message to copy`);
  if (qc && qc.pct >= 50) lines.push(`${qc.n} of ${b.n} ads send the click to quick commerce: built for the impulse buy, and the shopper data stays with the app`);
  else if (home && home.pct >= 50) lines.push(`${home.n} of ${b.n} ads land on the home page, not a product, so each click has one more step before the cart`);
  if (b.new30Pct >= 50) lines.push(`${b.new30} of ${b.n} ads started in the last 30 days: a fresh push or heavy testing`);
  else if (b.longestDays !== null && b.longestDays >= 180) lines.push(`one ad has run ${b.longestDays} days, a proven creative worth studying`);
  const h = b.hooks[0];
  if (h && b.readable >= 3 && lines.length < 2) lines.push(`leans on ${h.label.toLowerCase()} (${h.n} of ${b.readable} readable ads)`);
  if (!lines.length) lines.push(`${plural(b.n, "ad")} read, no single pattern stands out`);
  const s = lines.slice(0, 2).join("; ");
  return `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
}

/** A creative group as the item behind a claim. */
export function groupExemplar(g: CreativeGroupView): Exemplar {
  return {
    kind: g.src === "google" ? "google-ad" : g.src === "ig" ? "ig-post" : "meta-ad",
    id: g.ids[0],
    brand: g.brand,
    me: g.me,
    img: g.img,
    hash: g.hash,
    title: g.t,
    num: g.catalogue ? `${g.ads} ${g.ads === 1 ? "ad" : "ads"}` : g.days != null ? `${g.days} days` : "",
    date: g.start ? `since ${dayMonYear(g.start)}` : "",
    link: g.link,
    ...(g.ads > 1 ? { variants: g.ads } : {}),
    format: g.format,
  };
}

function crossInsights(brands: AdIntelBrand[], channel: "meta" | "google", groups: CreativeGroupView[]): { h: string; p: string; exemplars?: Exemplar[] }[] {
  const out: { h: string; p: string; exemplars?: Exemplar[] }[] = [];
  const me = brands.find((b) => b.me);
  const rivals = brands.filter((b) => !b.me && b.n >= SMALL_SAMPLE);
  if (!me) return out;
  // hook gap: a hook most measured rivals use that the client barely uses
  let gap: { label: string; users: string[]; mine: number; mineOf: number } | null = null;
  for (const r of HOOK_RULES) {
    const users = rivals.filter((b) => (b.hooks.find((h) => h.k === r.k)?.pct ?? 0) >= 25);
    const mine = me.hooks.find((h) => h.k === r.k);
    if (users.length >= 2 && (mine?.pct ?? 0) < 10 && (!gap || users.length > gap.users.length)) gap = { label: r.label, users: users.map((b) => b.short), mine: mine?.n ?? 0, mineOf: me.readable };
  }
  if (gap) {
    out.push({
      h: `Rivals sell on “${gap.label.toLowerCase()}”, ${me.short} barely does`,
      p: `${gap.users.join(" and ")} use it in a quarter or more of their readable ads; ${me.short} uses it in ${gap.mine} of ${gap.mineOf}. Worth a test variant.`,
    });
  }
  // freshness
  const fresh = [...brands].filter((b) => b.n >= SMALL_SAMPLE).sort((a, b) => b.new30Pct - a.new30Pct)[0];
  if (fresh && fresh.new30Pct >= 30) {
    out.push({
      h: fresh.me ? `${me.short} is launching the most new ads` : `${fresh.short} is in a launch phase`,
      p: `${fresh.new30} of its ${fresh.n} ads started in the last 30 days (${fresh.new7} in the last 7). ${fresh.me ? "Keep the winners running: rivals’ oldest ads are what they trust most." : "Expect its message to shift; watch which of these new ads survive past 30 days."}`,
    });
  }
  // longevity: the longest-running real creatives (product-feed tiles stay live because the feed does), shown
  const real = groups.filter((g) => g.src === channel && !g.catalogue && g.active && g.days != null);
  const maxDays = real.length ? Math.max(...real.map((g) => g.days!)) : 0;
  const lead = real.filter((g) => g.days === maxDays).sort((a, b) => b.ads - a.ads || (a.key < b.key ? -1 : 1));
  const oldBrand = lead[0] ? brands.find((b) => b.brand === lead[0].brandId || b.short === lead[0].brand) : undefined;
  const longest = lead.filter((g) => g.brandId === lead[0]?.brandId);
  if (oldBrand && maxDays >= 60) {
    const since = longest.map((g) => g.start).filter((x): x is string => !!x).sort()[0];
    const n = longest.length;
    out.push({
      h: `${oldBrand.short} has kept ${n === 1 ? "1 creative" : `${n} creatives`} ${channel === "meta" ? "live" : "served"} for ${maxDays} days${since ? `, since ${dayMonYear(since)}` : ""}`,
      exemplars: longest.slice(0, 4).map(groupExemplar),
      p:
        channel === "meta"
          ? "Meta shows no spend or results, but brands rarely pay to keep a losing ad live for months. Its oldest ads are the best public clue to what converts."
          : "Google keeps serving what the advertiser keeps funding. Its longest-served creatives are the clearest sign of what works on Search and YouTube.",
    });
  }
  return out.slice(0, 3);
}

// ---------------------------------------------------------------- Meta

const META_FMT: Record<string, string> = { DPA: "Catalogue", DCO: "Dynamic", VIDEO: "Video", IMAGE: "Image", CAROUSEL: "Carousel" };
const META_FMT_ORDER = ["VIDEO", "IMAGE", "CAROUSEL", "DPA", "DCO"];

function metaDays(a: MetaAdRow, asOf: string): number | null {
  return a.start_date ? daysBetween(a.start_date.slice(0, 10), asOf) : null;
}

function metaText(a: MetaAdRow): string {
  return [a.title, a.body].filter(Boolean).join("\n");
}

function buildMeta(ds: Dataset, groups: CreativeGroupView[]): AdIntelChannel {
  const brands: AdIntelBrand[] = seriesOf(ds).map(({ row, ...s }) => {
    const xs = ownAds(ds, row).filter((a) => a.is_active);
    const ages = xs.map((a) => metaDays(a, ds.asOf)).filter((d): d is number => d !== null);
    const new7 = ages.filter((d) => d <= 7).length;
    const new30 = ages.filter((d) => d <= 30).length;
    const { readable, hooks } = hookStats(xs.map(metaText));
    // Top ads: distinct creatives (no two tiles share an image or copy), own page, product-feed tiles left out.
    const top: IntelAd[] = groups
      .filter((g) => g.src === "meta" && g.brandId === row.id && !g.catalogue && g.active)
      .sort((p, q) => (q.days ?? -1) - (p.days ?? -1) || (p.key < q.key ? -1 : 1))
      .slice(0, TOP_N)
      .map((g) => ({
        id: g.ids[0],
        days: Math.max(g.days ?? 0, 0),
        img: g.img && g.img.startsWith("/demo/") ? g.img : null,
        link: g.link ?? "",
        format: g.format,
        t: g.t,
      }));
    const base = {
      ...s,
      n: xs.length,
      small: xs.length > 0 && xs.length < SMALL_SAMPLE,
      formats: shares(xs.map((a) => a.display_format), META_FMT, META_FMT_ORDER),
      new7,
      new30,
      new7Pct: xs.length ? Math.round((new7 / xs.length) * 100) : 0,
      new30Pct: xs.length ? Math.round((new30 / xs.length) * 100) : 0,
      longestDays: ages.length ? Math.max(...ages) : null,
      medianDays: ages.length ? Math.round(median(ages)) : null,
      readable,
      hooks,
      dests: shares(xs.map((a) => destinationOf(a.link_url)), DEST_LABELS),
      hosts: topHosts(xs.map((a) => a.link_url)),
      ctas: shares(xs.map((a) => ctaKey(a.cta_text)), {}),
      surfaces: [],
      top,
    };
    return { ...base, soWhat: soWhatFor(base, "meta") };
  });
  return {
    key: "meta",
    label: "Meta ads",
    empty: brands.every((b) => b.n === 0),
    source: "Meta Ad Library, India, active ads from each brand’s own page",
    pickRule:
      "Top ads = the brand’s longest-running distinct creatives from its own page; product-feed tiles are left out. Meta shows no spend, reach or results, so how long a brand keeps paying for an ad is the best public signal that it works. Proven = live 90 days or more.",
    formatKeys: META_FMT_ORDER.map((k) => ({ k, label: META_FMT[k] })),
    hookRules: HOOK_RULES.map(({ k, label, rule }) => ({ k, label, rule })),
    brands,
    insights: crossInsights(brands, "meta", groups),
    notes: [
      "Sample: the active ads the Ad Library returned for each brand’s own page; retailer ads that name a brand are left out.",
      "Hooks are counted only on ads whose copy we could read. Catalogue templates fill their text from the product feed at serve time.",
      "Ad age = days from the ad’s start date to the capture date.",
    ],
  };
}

// ---------------------------------------------------------------- Google

const G_FMT: Record<string, string> = { TEXT: "Text (Search)", IMAGE: "Image", VIDEO: "Video" };
const G_FMT_ORDER = ["TEXT", "IMAGE", "VIDEO"];
const G_SURF: Record<string, string> = { SEARCH: "Search", YOUTUBE: "YouTube", SHOPPING: "Shopping" };

function gText(r: GoogleAdCreativeRow): string {
  return [...r.headlines, ...r.descriptions].join("\n");
}

/** Google pick rule: most days served, then widest surface coverage, then most variations. */
export function googleTopOrder(a: GoogleAdCreativeRow, b: GoogleAdCreativeRow): number {
  const shown = (r: GoogleAdCreativeRow) => Number(Boolean(r.image_path || r.headline || r.description));
  return shown(b) - shown(a) || b.served_days - a.served_days || b.platforms.length - a.platforms.length || b.variations - a.variations || a.creative_id.localeCompare(b.creative_id);
}

function buildGoogle(ds: Dataset, groups: CreativeGroupView[]): AdIntelChannel {
  const all = ds.googleAdCreatives ?? [];
  const brands: AdIntelBrand[] = seriesOf(ds).map(({ row, ...s }) => {
    const xs = all.filter((r) => r.brand_id === row.id);
    const starts = xs.map((r) => daysBetween(r.first_shown.slice(0, 10), ds.asOf));
    const new7 = starts.filter((d) => d <= 7).length;
    const new30 = starts.filter((d) => d <= 30).length;
    const days = xs.map((r) => r.served_days);
    const { readable, hooks } = hookStats(xs.map(gText));
    const surf = xs.flatMap((r) => r.platforms);
    // One tile per creative: copies of one image or one headline + description are folded first.
    const firsts = new Set(groups.filter((g) => g.src === "google" && g.brandId === row.id).map((g) => g.ids[0]));
    const top: IntelAd[] = [...xs]
      .filter((r) => firsts.has(r.creative_id))
      .sort(googleTopOrder)
      .slice(0, TOP_N)
      .map((r) => ({
        id: r.creative_id,
        days: r.served_days,
        img: r.image_path && r.image_path.startsWith("/demo/") ? r.image_path : null,
        link: r.library_url,
        format: G_FMT[r.format] ?? r.format,
        t: r.headline || r.description || r.headlines[0] || "",
      }));
    const base = {
      ...s,
      n: xs.length,
      small: xs.length > 0 && xs.length < SMALL_SAMPLE,
      formats: shares(xs.map((r) => r.format), G_FMT, G_FMT_ORDER),
      new7,
      new30,
      new7Pct: xs.length ? Math.round((new7 / xs.length) * 100) : 0,
      new30Pct: xs.length ? Math.round((new30 / xs.length) * 100) : 0,
      longestDays: days.length ? Math.max(...days) : null,
      medianDays: days.length ? Math.round(median(days)) : null,
      readable,
      hooks,
      dests: shares(xs.map((r) => destinationOf(r.click_url)), DEST_LABELS),
      hosts: topHosts(xs.map((r) => r.click_url)),
      ctas: shares(xs.map((r) => ctaKey(r.cta)), {}),
      surfaces: (["SEARCH", "YOUTUBE", "SHOPPING"] as const).map((k) => {
        const n = surf.filter((p) => p === k).length;
        return { k, label: G_SURF[k], n, pct: xs.length ? Math.round((n / xs.length) * 100) : 0 };
      }),
      top,
    };
    return { ...base, soWhat: soWhatFor(base, "google") };
  });
  return {
    key: "google",
    label: "Google ads",
    empty: brands.every((b) => b.n === 0),
    source: "Google Ads Transparency Center, India, latest creatives per brand domain (up to 30 per surface)",
    pickRule:
      "Top ads = most days served first, then the widest reach across Search, YouTube and Shopping, then the most copy variations; creatives with no preview or copy captured go last. Google publishes no impressions or spend, so days served and surface coverage are the closest public stand-ins for “most seen”.",
    formatKeys: G_FMT_ORDER.map((k) => ({ k, label: G_FMT[k] })),
    hookRules: HOOK_RULES.map(({ k, label, rule }) => ({ k, label, rule })),
    brands,
    insights: crossInsights(brands, "google", groups),
    notes: [
      "Counts are a sample (Google returns up to 30 creatives per brand per surface), not totals.",
      "New = first shown in the last 7 or 30 days before the capture date. Ad life = Google’s own days-served count.",
      "Hooks are read from every headline and description variation of each creative.",
    ],
  };
}

export function buildAdIntel(ds: Dataset): AdIntelView {
  const groups = buildCreativeGroups(ds);
  const meta = buildMeta(ds, groups);
  const google = buildGoogle(ds, groups);
  return { empty: meta.empty && google.empty, meta, google };
}
