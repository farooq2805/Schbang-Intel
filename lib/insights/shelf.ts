import type {
  Action,
  BrandSeries,
  Insight,
  Move,
  ShelfBrandStat,
  ShelfChannelKey,
  ShelfChannelSplit,
  ShelfCoverageRow,
  ShelfFirst3Row,
  ShelfListingView,
  ShelfPriceRow,
  ShelfProductCard,
  ShelfRival,
  ShelfSeeFirst,
  ShelfShareCell,
  ShelfSlice,
  ShelfSlot,
  ShelfStockFlag,
  ShelfTile,
  ShelfVersus,
  ShelfVersusMetric,
  ShelfView,
} from "@/lib/model/dashboard";
import type { Dataset, ShelfRow } from "@/lib/model/rows";
import { sortedBrands } from "./competitors";
import { commas, dayMon, kfmt, median, pyFixed } from "./format";
import { brandColorMap } from "./palette";

/**
 * E-com & quick commerce: the digital shelf (physical availability online).
 * Share of the top-N search positions per brand per platform and per query,
 * first-3 presence, average best rank, price per 100 g, discount depth,
 * ratings and review counts, availability, platform coverage and the
 * quick-commerce vs marketplace split. Built from Dataset.shelf. Pure: no
 * I/O, no clock; brand names come from the dataset only (untracked brands
 * come from the platform's brand field or the listing title as captured).
 */

const TEAM = "Quick-commerce/Marketplace" as const;
const OTHERS_COLOR = "#C9C9C9";
const UNTRACKED_COLOR = "#9AA5B1";
const C_GOOD = "#0B5A23";
const C_BAD = "#DC3C3D";
const C_WATCH = "#FF6428";

/** Display names and order for the platforms as captured (lower-cased key). */
const PLATFORM_LABEL: Record<string, string> = {
  blinkit: "Blinkit",
  zepto: "Zepto",
  swiggy: "Instamart",
  "swiggy instamart": "Instamart",
  instamart: "Instamart",
  bigbasket: "BigBasket",
  amazon: "Amazon",
  flipkart: "Flipkart",
};
const PLATFORM_ORDER = ["blinkit", "zepto", "swiggy", "swiggy instamart", "instamart", "bigbasket", "amazon", "flipkart"];

export function platformLabel(p: string): string {
  return PLATFORM_LABEL[p.toLowerCase()] ?? p;
}

function platformRank(p: string): number {
  const i = PLATFORM_ORDER.indexOf(p.toLowerCase());
  return i < 0 ? PLATFORM_ORDER.length : i;
}

/** Largest-remainder rounding to integers summing to 100 (all zero when total is 0). */
export function lrPct(ns: number[]): number[] {
  const tot = ns.reduce((a, b) => a + b, 0);
  if (!tot) return ns.map(() => 0);
  const raw = ns.map((n) => (n / tot) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  return out;
}

const fmtW = (share: number) => `${pyFixed(share, 1)}%`;
const rupee = (v: number) => `₹${commas(v)}`;

/** Untracked brand as listed: the platform brand field, else the first word of the title. */
export function untrackedName(r: Pick<ShelfRow, "brand_raw" | "name">): string {
  const raw = (r.brand_raw ?? "").trim();
  if (raw) return raw;
  return (r.name.trim().split(/\s+/)[0] ?? "").replace(/[|,:]+$/, "") || "Other";
}

/** Grouping key for an untracked brand name ("MYFITNESS" = "MyFitness", "Kellogg’s" = "Kellogg's"). */
export function untrackedKey(name: string): string {
  return name.toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9]/g, "");
}

/** Price per 100 g for one listing, when the pack weight is known. */
function per100(r: ShelfRow): number | null {
  if (r.price == null || r.grams == null || r.grams <= 0) return null;
  return (r.price / r.grams) * 100;
}

/** Local product image only (never a platform CDN URL): /demo/... or a Storage URL saved at ingest. */
function localImage(r: ShelfRow): string {
  const p = (r.image_path ?? "").trim();
  if (!p) return "";
  if (p.startsWith("/")) return p;
  return /\/storage\/v1\/object\//.test(p) ? p : "";
}

/** "24x", "1.5x" (how many times a is b). */
function ratio(a: number, b: number): string {
  const x = a / b;
  return `${x >= 10 ? Math.round(x) : pyFixed(x, 1).replace(/\.0$/, "")}x`;
}

/** One listing per (platform, product) — a product can show for two queries. */
function dedupe(rows: ShelfRow[]): ShelfRow[] {
  const seen = new Map<string, ShelfRow>();
  for (const r of rows) {
    const k = `${r.platform}|${r.product_id ?? r.name}`;
    if (!seen.has(k)) seen.set(k, r);
  }
  return [...seen.values()];
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${commas(n)} ${n === 1 ? one : many}`;
}

/** "peanut butter" -> "Peanut butter". */
export function cap(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function listWords(xs: string[]): string {
  if (xs.length <= 2) return xs.join(" and ");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

export function emptyShelf(): ShelfView {
  return {
    empty: true,
    headline: { title: "", body: "" },
    tiles: [],
    capturedLabel: "",
    topN: 0,
    platforms: [],
    queries: [],
    brands: [],
    byPlatform: [],
    byQuery: [],
    coverage: [],
    split: [],
    priceLeaders: [],
    socialProof: [],
    reviewLeaders: [],
    first3: [],
    price: [],
    stock: [],
    rivals: [],
    seeFirst: [],
    versus: [],
    insights: [],
    moves: [],
    actions: [],
    notes: [],
    source: "",
  };
}

interface Ser extends BrandSeries {
  id: string;
}

export function buildShelf(ds: Dataset): ShelfView {
  const rows = (ds.shelf ?? []).filter((r) => r.rank > 0);
  if (!rows.length) return emptyShelf();

  const brands = sortedBrands(ds);
  const colors = brandColorMap(ds, brands);
  const ser: Ser[] = brands.map((b) => ({ id: b.id, brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color: colors.get(b.id)! }));
  const byId = new Map(ser.map((s) => [s.id, s]));
  const client = ser.find((s) => s.me) ?? ser[0];
  const tracked = (r: ShelfRow) => (r.brand_id && byId.has(r.brand_id) ? r.brand_id : null);

  // platforms and queries in display order
  const platK = [...new Set(rows.map((r) => r.platform))].sort((a, b) => platformRank(a) - platformRank(b) || a.localeCompare(b));
  const chanOf = new Map<string, ShelfChannelKey>(platK.map((p) => [p, rows.find((r) => r.platform === p)!.channel]));
  const platforms = platK.map((k) => ({ k, channel: chanOf.get(k)!, label: platformLabel(k) }));
  const qCount = new Map<string, number>();
  for (const r of rows) qCount.set(r.query, (qCount.get(r.query) ?? 0) + 1);
  const queries = [...qCount.keys()].sort((a, b) => qCount.get(b)! - qCount.get(a)! || a.localeCompare(b));
  const topN = Math.max(...rows.map((r) => r.rank));
  const sliceRows = (p: string, q: string) => rows.filter((r) => r.platform === p && r.query === q).sort((a, b) => a.rank - b.rank);
  const slicesCaptured = platK.flatMap((p) => queries.filter((q) => sliceRows(p, q).length).map((q) => ({ p, q })));

  // untracked brand display names (most common spelling per key)
  const otherSpell = new Map<string, Map<string, number>>();
  for (const r of rows) {
    if (tracked(r)) continue;
    const n = untrackedName(r);
    const k = untrackedKey(n);
    const m = otherSpell.get(k) ?? new Map<string, number>();
    m.set(n, (m.get(n) ?? 0) + 1);
    otherSpell.set(k, m);
  }
  const otherName = (r: ShelfRow) => {
    const m = otherSpell.get(untrackedKey(untrackedName(r)))!;
    return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  };

  // ---- share slices ----
  const slice = (k: string, label: string, channel: ShelfChannelKey | null, rs: ShelfRow[]): ShelfSlice => {
    const ns = ser.map((s) => rs.filter((r) => tracked(r) === s.id).length);
    const others = rs.length - ns.reduce((a, b) => a + b, 0);
    const shares = lrPct([...ns, others]);
    const cells: ShelfShareCell[] = ser.map((s, i) => ({
      key: s.brand,
      short: s.short,
      me: s.me,
      color: s.color,
      logo: s.logo,
      n: ns[i],
      share: shares[i],
      w: fmtW(rs.length ? (ns[i] / rs.length) * 100 : 0),
    }));
    cells.push({ key: "others", short: "Others", me: false, color: OTHERS_COLOR, logo: "", n: others, share: shares[ser.length], w: fmtW(rs.length ? (others / rs.length) * 100 : 0) });
    const best = cells.slice(0, ser.length).reduce<ShelfShareCell | null>((a, c) => (c.n > 0 && (!a || c.n > a.n) ? c : a), null);
    const oc = new Map<string, number>();
    for (const r of rs) if (!tracked(r)) oc.set(otherName(r), (oc.get(otherName(r)) ?? 0) + 1);
    const top = [...oc.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    return {
      k,
      label,
      channel,
      positions: rs.length,
      cells,
      leader: best?.short ?? "",
      clientShare: cells.find((c) => c.me)?.share ?? 0,
      topOther: top ? { name: top[0], n: top[1], share: Math.round((top[1] / rs.length) * 100) } : null,
    };
  };
  const byPlatform = platforms.map((p) => slice(p.k, p.label, p.channel, rows.filter((r) => r.platform === p.k)));
  const byQuery = queries.map((q) => slice(q, q, null, rows.filter((r) => r.query === q)));
  const all = slice("all", "All", null, rows);

  // ---- brand scorecard ----
  const rated = (rs: ShelfRow[]) => rs.filter((r) => r.rating != null && r.rating_count != null && r.rating_count > 0);
  const statOf = (s: Ser, i: number): ShelfBrandStat => {
    const mine = rows.filter((r) => tracked(r) === s.id);
    const uniq = dedupe(mine);
    const bests = slicesCaptured
      .map(({ p, q }) => sliceRows(p, q).filter((r) => tracked(r) === s.id).map((r) => r.rank))
      .filter((x) => x.length)
      .map((x) => Math.min(...x));
    const first3 = bests.filter((b) => b <= 3).length;
    const avgBest = bests.length ? Math.round((bests.reduce((a, b) => a + b, 0) / bests.length) * 10) / 10 : null;
    const prices = uniq.map(per100).filter((x): x is number => x != null);
    const ppg = prices.length ? Math.round(median(prices)) : null;
    const discs = uniq.map((r) => r.discount_pct).filter((x): x is number => x != null);
    const disc = discs.length ? Math.round(median(discs)) : null;
    const rr = rated(uniq);
    const reviews = rr.reduce((a, r) => a + r.rating_count!, 0);
    const rating = reviews ? Math.round((rr.reduce((a, r) => a + r.rating! * r.rating_count!, 0) / reviews) * 10) / 10 : null;
    const cell = all.cells[i];
    return {
      brand: s.brand,
      short: s.short,
      logo: s.logo,
      me: s.me,
      color: s.color,
      positions: mine.length,
      share: cell.share,
      shareLabel: `${cell.share}%`,
      first3,
      first3Of: slicesCaptured.length,
      first3Label: `${first3} of ${slicesCaptured.length}`,
      avgBestRank: avgBest,
      avgBestRankLabel: avgBest == null ? "not ranked" : `#${pyFixed(avgBest, 1)}`,
      pricePer100g: ppg,
      pricePer100gLabel: ppg == null ? "n/a" : `${rupee(ppg)}/100 g`,
      priceListings: prices.length,
      discount: disc,
      discountLabel: disc == null ? "n/a" : `${disc}% off`,
      rating,
      ratingLabel: rating == null ? "n/a" : `${pyFixed(rating, 1)}★`,
      reviews,
      reviewsLabel: reviews ? kfmt(reviews) : "0",
      outOfStock: uniq.filter((r) => !r.available).length,
      listings: uniq.length,
      platforms: new Set(mine.map((r) => r.platform)).size,
      rank: 0,
    };
  };
  const stats = ser.map(statOf);
  [...stats].sort((a, b) => b.positions - a.positions || a.brand.localeCompare(b.brand)).forEach((s, i) => (s.rank = i + 1));
  const meStat = stats.find((s) => s.me)!;
  const rivalStats = stats.filter((s) => !s.me);

  // ---- coverage ----
  const coverage: ShelfCoverageRow[] = ser.map((s) => {
    const cells = platforms.map((p) => {
      const rs = rows.filter((r) => r.platform === p.k && tracked(r) === s.id);
      const best = rs.length ? Math.min(...rs.map((r) => r.rank)) : null;
      return { platform: p.label, channel: p.channel, n: rs.length, best, label: best == null ? "–" : `#${best} · ${rs.length}` };
    });
    return { brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, cells, platforms: cells.filter((c) => c.n > 0).length };
  });

  // ---- quick vs e-com ----
  const qRows = rows.filter((r) => r.channel === "quick");
  const eRows = rows.filter((r) => r.channel === "ecom");
  const shareIn = (rs: ShelfRow[], id: string) => (rs.length ? Math.round((rs.filter((r) => tracked(r) === id).length / rs.length) * 100) : 0);
  const split: ShelfChannelSplit[] = ser.map((s) => {
    const quick = shareIn(qRows, s.id);
    const ecom = shareIn(eRows, s.id);
    return { brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, quick, ecom, quickLabel: qRows.length ? `${quick}%` : "n/a", ecomLabel: eRows.length ? `${ecom}%` : "n/a" };
  });

  // ---- listing helpers ----
  const seriesOf = (r: ShelfRow): BrandSeries & { tracked: boolean } => {
    const id = tracked(r);
    const s = id ? byId.get(id)! : null;
    return s
      ? { brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, tracked: true }
      : { brand: otherName(r), short: otherName(r), logo: "", me: false, color: UNTRACKED_COLOR, tracked: false };
  };
  const listing = (r: ShelfRow): ShelfListingView => {
    const p = per100(r);
    const { tracked: _t, ...b } = seriesOf(r);
    void _t;
    return {
      ...b,
      platform: platformLabel(r.platform),
      query: r.query,
      rank: r.rank,
      title: r.name,
      priceLabel: r.price == null ? "n/a" : rupee(r.price),
      per100gLabel: p == null ? "n/a" : `${rupee(Math.round(p))}/100 g`,
      discountLabel: r.discount_pct == null ? "n/a" : `${Math.round(r.discount_pct)}% off`,
      ratingLabel: r.rating == null ? "n/a" : `${pyFixed(r.rating, 1)}★`,
      available: r.available,
      url: r.url,
    };
  };

  const priceLeaders = slicesCaptured.map(({ p, q }) => listing(sliceRows(p, q)[0]));

  // ---- social proof ----
  const maxRev = Math.max(1, ...stats.map((s) => s.reviews));
  const socialProof = [...stats]
    .sort((a, b) => b.reviews - a.reviews || a.brand.localeCompare(b.brand))
    .map((s) => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, reviews: s.reviews, reviewsLabel: s.reviewsLabel, rating: s.rating, ratingLabel: s.ratingLabel, w: fmtW((s.reviews / maxRev) * 100) }));
  const ratedAll = rated(dedupe(rows)).sort((a, b) => b.rating_count! - a.rating_count! || a.rank - b.rank);
  const topRated = ratedAll.slice(0, 8);
  const clientTopRated = ratedAll.find((r) => tracked(r) === client.id);
  if (clientTopRated && !topRated.includes(clientTopRated)) topRated[topRated.length - 1] = clientTopRated;
  const maxListRev = Math.max(1, ...topRated.map((r) => r.rating_count!));
  const reviewLeaders = topRated.map((r) => ({
    ...listing(r),
    tracked: !!tracked(r),
    reviews: r.rating_count!,
    reviewsLabel: kfmt(r.rating_count!),
    w: fmtW((r.rating_count! / maxListRev) * 100),
  }));

  // ---- first 3 slots ----
  const slotOf = (r: ShelfRow): ShelfSlot => {
    const s = seriesOf(r);
    return { rank: r.rank, name: s.short, tracked: s.tracked, me: s.me, color: s.color, logo: s.logo, title: r.name, available: r.available };
  };
  const first3: ShelfFirst3Row[] = queries.map((q) => {
    const cells = platK
      .filter((p) => sliceRows(p, q).length)
      .map((p) => {
        const rs = sliceRows(p, q);
        const slots = rs.filter((r) => r.rank <= 3).map(slotOf);
        const mine = rs.filter((r) => tracked(r) === client.id).map((r) => r.rank);
        return { platform: platformLabel(p), query: q, slots, clientBest: mine.length ? Math.min(...mine) : null, clientSlots: slots.filter((x) => x.me).length };
      });
    const own = new Map<string, number>();
    for (const c of cells) for (const s of c.slots) own.set(s.name, (own.get(s.name) ?? 0) + 1);
    const owner = [...own.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "";
    return { query: q, cells, clientSlots: cells.reduce((a, c) => a + c.clientSlots, 0), slots: cells.reduce((a, c) => a + c.slots.length, 0), owner };
  });

  // ---- price per 100 g and discount by query ----
  const price: ShelfPriceRow[] = queries.map((q) => {
    const qr = dedupe(rows.filter((r) => r.query === q));
    const pointOf = (rs: ShelfRow[]) => {
      const ps = rs.map(per100).filter((x): x is number => x != null);
      const ds2 = rs.map((r) => r.discount_pct).filter((x): x is number => x != null);
      const per100g = ps.length ? Math.round(median(ps)) : null;
      const discount = ds2.length ? Math.round(median(ds2)) : null;
      return { per100g, per100gLabel: per100g == null ? "n/a" : rupee(per100g), discount, discountLabel: discount == null ? "n/a" : `${discount}%`, listings: rs.length };
    };
    const points = ser
      .map((s) => ({ s, rs: qr.filter((r) => tracked(r) === s.id) }))
      .filter((x) => x.rs.length)
      .map(({ s, rs }) => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, ...pointOf(rs) }));
    const others = pointOf(qr.filter((r) => !tracked(r)));
    const vals = [...points.map((p) => p.per100g), others.per100g].filter((x): x is number => x != null);
    const dvals = [...points.map((p) => p.discount), others.discount].filter((x): x is number => x != null);
    const step = (v: number, s: number) => Math.max(s, Math.ceil((v * 1.1) / s) * s);
    return { query: q, points, others, max: step(Math.max(0, ...vals), 50), maxDiscount: step(Math.max(0, ...dvals), 10) };
  });

  // ---- stock flags ----
  const stock: ShelfStockFlag[] = rows
    .filter((r) => !r.available && tracked(r))
    .sort((a, b) => a.rank - b.rank || platformRank(a.platform) - platformRank(b.platform))
    .map((r) => {
      const s = byId.get(tracked(r)!)!;
      return { brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color, platform: platformLabel(r.platform), query: r.query, rank: r.rank, title: r.name, url: r.url, image: localImage(r) };
    });

  // ---- what shoppers see first: top-3 product cards per search x platform ----
  const card = (r: ShelfRow): ShelfProductCard => {
    const p = per100(r);
    const s = seriesOf(r);
    const disc = r.discount_pct != null && r.discount_pct >= 1 ? Math.round(r.discount_pct) : null;
    return {
      ...s,
      platformKey: r.platform,
      platform: platformLabel(r.platform),
      query: r.query,
      rank: r.rank,
      title: r.name,
      image: localImage(r),
      pack: (r.pack_text ?? "").trim(),
      priceLabel: r.price == null ? "n/a" : rupee(r.price),
      mrpLabel: r.mrp != null && r.price != null && r.mrp > r.price ? rupee(r.mrp) : "",
      discountLabel: disc == null ? "" : `${disc}% off`,
      per100gLabel: p == null ? "n/a" : `${rupee(Math.round(p))}/100 g`,
      ratingLabel: r.rating == null || !r.rating_count ? "" : `${pyFixed(r.rating, 1)}★`,
      ratingCountLabel: r.rating_count ? `${kfmt(r.rating_count)} ${r.rating_count === 1 ? "rating" : "ratings"}` : "",
      available: r.available,
      eta: (r.eta ?? "").trim(),
      url: r.url,
    };
  };
  const clientBestIn = (rs: ShelfRow[]) => {
    const mine = rs.filter((r) => tracked(r) === client.id).map((r) => r.rank);
    return mine.length ? Math.min(...mine) : null;
  };
  const seeFirst: ShelfSeeFirst[] = queries.map((q) => ({
    query: q,
    cells: platforms
      .filter((p) => sliceRows(p.k, q).length)
      .map((p) => {
        const rs = sliceRows(p.k, q);
        return { k: p.k, label: p.label, channel: p.channel, cards: rs.filter((r) => r.rank <= 3).map(card), clientBest: clientBestIn(rs) };
      }),
  }));

  // ---- your best listing vs the #1 listing ----
  const versus: ShelfVersus[] = [];
  for (const q of queries) {
    for (const p of platforms) {
      const rs = sliceRows(p.k, q);
      if (!rs.length) continue;
      const usR = rs.find((r) => tracked(r) === client.id) ?? null;
      const clientIsFirst = !!usR && usR === rs[0];
      const themR = clientIsFirst ? rs.find((r) => tracked(r) !== client.id) ?? null : rs[0];
      if (!themR) continue;
      versus.push(compare(q, p, themR, usR, clientIsFirst));
    }
  }
  function compare(q: string, p: { k: string; channel: ShelfChannelKey; label: string }, themR: ShelfRow, usR: ShelfRow | null, clientIsFirst: boolean): ShelfVersus {
    const them = card(themR);
    const us = usR ? card(usR) : null;
    const tp = per100(themR);
    const up = usR ? per100(usR) : null;
    const tn = themR.rating_count ?? 0;
    const un = usR?.rating_count ?? 0;
    const lowerWins = (a: number | null, b: number | null, tol: number): ShelfVersusMetric["edge"] =>
      a == null || b == null ? "na" : Math.abs(a - b) <= tol * Math.max(a, b) ? "even" : a < b ? "them" : "us";
    const higherWins = (a: number | null, b: number | null, tol: number): ShelfVersusMetric["edge"] =>
      a == null || b == null ? "na" : Math.abs(a - b) <= tol ? "even" : a > b ? "them" : "us";
    const rated = (r: ShelfRow | null) => (r && r.rating_count ? r.rating_count : null);
    const metrics: ShelfVersusMetric[] = [
      { k: "Rank", them: `#${themR.rank}`, us: usR ? `#${usR.rank}` : `not in top ${topN}`, edge: !usR ? "them" : themR.rank < usR.rank ? "them" : "us" },
      { k: "Price", them: them.priceLabel, us: us ? us.priceLabel : "–", edge: "na" },
      { k: "Price per 100 g", them: them.per100gLabel, us: us ? us.per100gLabel : "–", edge: lowerWins(tp, up, 0.05) },
      { k: "Discount", them: them.discountLabel || "none", us: us ? us.discountLabel || "none" : "–", edge: !usR ? "na" : higherWins(themR.discount_pct ?? 0, usR.discount_pct ?? 0, 3) },
      { k: "Rating", them: them.ratingLabel || "not shown", us: us ? us.ratingLabel || "not shown" : "–", edge: higherWins(rated(themR) ? themR.rating : null, rated(usR) ? usR!.rating : null, 0.1) },
      { k: "Ratings", them: tn ? kfmt(tn) : "not shown", us: us ? (un ? kfmt(un) : "not shown") : "–", edge: !usR ? "na" : higherWins(rated(themR), rated(usR), Math.max(tn, un) * 0.1) },
      { k: "In stock", them: themR.available ? "Yes" : "No", us: usR ? (usR.available ? "Yes" : "No") : "–", edge: !usR || themR.available === usR.available ? (usR ? "even" : "na") : usR.available ? "us" : "them" },
    ];
    const tName = them.short;
    let soWhat: string;
    let tone: ShelfVersus["tone"];
    if (!usR) {
      const bits = [tn ? `${kfmt(tn)} ratings` : "", tp != null ? `${rupee(Math.round(tp))} per 100 g` : ""].filter(Boolean);
      soWhat = `Not in the top ${topN} here. ${tName} holds #1${bits.length ? ` with ${listWords(bits)}` : ""}.`;
      tone = "bad";
    } else if (clientIsFirst) {
      if (!usR.available) {
        soWhat = `You hold #1 but the listing is out of stock, so the order goes to ${tName} at #${themR.rank}.`;
        tone = "bad";
      } else {
        const threats = [
          tn > un * 1.1 && un ? `has ${ratio(tn, un)} your ratings` : "",
          tp != null && up != null && tp < up * 0.9 ? `is ${Math.round((1 - tp / up) * 100)}% cheaper per 100 g` : "",
        ].filter(Boolean);
        soWhat = threats.length
          ? `You hold #1. The next listing, ${tName} at #${themR.rank}, ${listWords(threats)}: defend the slot.`
          : `You hold #1, and the next listing (${tName}, #${themR.rank}) does not beat you on ratings or price per 100 g.`;
        tone = "good";
      }
    } else {
      const reasons = [
        !usR.available ? "your listing is out of stock" : "",
        un && tn > un * 1.2 ? `#1 has ${ratio(tn, un)} your ratings` : "",
        tp != null && up != null && up > tp * 1.1 ? `you cost ${Math.round((up / tp - 1) * 100)}% more per 100 g` : "",
        (usR.discount_pct ?? 0) + 5 < (themR.discount_pct ?? 0) ? `you discount ${Math.round(usR.discount_pct ?? 0)}% to their ${Math.round(themR.discount_pct ?? 0)}%` : "",
      ].filter(Boolean);
      soWhat = reasons.length
        ? `You sit at #${usR.rank} behind ${tName}: ${listWords(reasons)}.`
        : `You sit at #${usR.rank} behind ${tName} while matching or beating it on price per 100 g and ratings. The gap is likely paid placement or sales speed, which this capture does not show.`;
      tone = usR.rank <= 3 ? "neutral" : "bad";
    }
    return { query: q, k: p.k, label: p.label, channel: p.channel, clientIsFirst, them, us, metrics, soWhat, tone };
  }

  // ---- untracked shelf rivals ----
  const rv = new Map<string, { n: number; f3: number; q: Map<string, number> }>();
  for (const r of rows) {
    if (tracked(r)) continue;
    const n = otherName(r);
    const e = rv.get(n) ?? { n: 0, f3: 0, q: new Map() };
    e.n += 1;
    if (r.rank <= 3) e.f3 += 1;
    e.q.set(r.query, (e.q.get(r.query) ?? 0) + 1);
    rv.set(n, e);
  }
  const rivals: ShelfRival[] = [...rv.entries()]
    .sort((a, b) => b[1].n - a[1].n || b[1].f3 - a[1].f3 || a[0].localeCompare(b[0]))
    .slice(0, 5)
    .map(([name, e]) => ({
      name,
      positions: e.n,
      share: Math.round((e.n / rows.length) * 100),
      first3: e.f3,
      queries: [...e.q.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([q]) => q),
    }));

  // ---- verdict, insights, moves ----
  const topRival = [...rivalStats].sort((a, b) => b.positions - a.positions || a.brand.localeCompare(b.brand))[0];
  const totalF3 = first3.reduce((a, r) => a + r.slots, 0);
  const meF3 = first3.reduce((a, r) => a + r.clientSlots, 0);
  const qMe = byQuery.map((s) => ({ q: s.k, share: s.clientShare, s }));
  const strong = [...qMe].sort((a, b) => b.share - a.share)[0];
  const weak = [...qMe].sort((a, b) => a.share - b.share)[0];
  const weakRow = first3.find((r) => r.query === weak.q)!;
  const leadsShelf = meStat.rank === 1;
  const quickMe = split.find((s) => s.me)!;

  const headline = leadsShelf
    ? {
        title: `${client.short} owns the ${strong.q} shelf, but not the rest of the aisle`,
        body: `${meStat.shareLabel} of all ${commas(rows.length)} captured positions, more than any tracked rival. ${weak.share === 0 ? `Not in the top ${topN} for ${weak.q}; ${weakRow.owner || "untracked brands"} lead${weakRow.owner ? "s" : ""} the top 3.` : `Only ${weak.share}% of ${weak.q} results, where ${weakRow.owner || "untracked brands"} lead${weakRow.owner ? "s" : ""} the top 3.`}`,
      }
    : {
        title: `${topRival.short} out-ranks ${client.short} on the digital shelf`,
        body: `${topRival.short} holds ${topRival.shareLabel} of captured positions to your ${meStat.shareLabel}. The top 3 results are what a shopper sees first on a quick-commerce app.`,
      };

  const tiles: ShelfTile[] = [
    { label: "Share of shelf", value: meStat.shareLabel, sub: leadsShelf ? `#1 of ${ser.length} tracked` : `#${meStat.rank}; ${topRival.short} ${topRival.shareLabel}`, tone: leadsShelf ? "good" : "bad" },
    { label: "Top-3 slots held", value: `${meF3} of ${totalF3}`, sub: `${Math.round((meF3 / Math.max(1, totalF3)) * 100)}% of the slots shoppers see first`, tone: meF3 / Math.max(1, totalF3) > 1 / ser.length ? "good" : "neutral" },
    { label: `${cap(weak.q)} shelf`, value: `${weak.share}%`, sub: weakRow.owner ? `${weakRow.owner} owns the first slots` : "no tracked brand leads", tone: weak.share < 10 ? "bad" : "neutral" },
    { label: "Quick vs e-com share", value: `${quickMe.quickLabel} / ${quickMe.ecomLabel}`, sub: quickMe.quick >= quickMe.ecom ? "stronger on quick commerce" : "stronger on marketplaces", tone: "neutral" },
  ];
  const meStock = stock.filter((s) => s.me);
  if (meStock.length) tiles.push({ label: "Your listings out of stock", value: String(meStat.outOfStock), sub: `best-ranked: #${meStock[0].rank} on ${meStock[0].platform}`, tone: "bad" });

  const insights: Insight[] = [];
  const strongRow = first3.find((r) => r.query === strong.q)!;
  insights.push({
    h: `${cap(strong.q)}: you hold ${strong.share}% of the shelf`,
    p: `${strongRow.clientSlots} of ${strongRow.slots} top-3 slots across ${strongRow.cells.length} platforms. ${strong.s.cells.filter((c) => !c.me && c.key !== "others").sort((a, b) => b.n - a.n)[0]?.short ?? "Rivals"} is next at ${strong.s.cells.filter((c) => !c.me && c.key !== "others").sort((a, b) => b.n - a.n)[0]?.share ?? 0}%.`,
    c: strong.share >= 20 ? C_GOOD : C_WATCH,
  });
  const weakOther = byQuery.find((s) => s.k === weak.q)!.topOther;
  insights.push({
    h: `${cap(weak.q)}: ${weak.share === 0 ? "not in the top " + topN : `${weak.share}% of the shelf`}`,
    p: `${weakRow.clientSlots} of ${weakRow.slots} top-3 slots.${weakOther ? ` ${weakOther.name} alone holds ${weakOther.share}% of ${weak.q} results.` : ""} The top slots sit with brands not tracked here.`,
    c: C_BAD,
  });
  // present in the query but under someone else's first slots
  const fold = first3.find((r) => r.query !== weak.q && r.query !== strong.q && r.owner && r.owner !== client.short && (byQuery.find((b) => b.k === r.query)?.clientShare ?? 0) >= 10);
  if (fold) {
    const fs = byQuery.find((b) => b.k === fold.query)!;
    const ownerSlots = fold.cells.reduce((a, c) => a + c.slots.filter((x) => x.name === fold.owner).length, 0);
    insights.push({
      h: `${cap(fold.query)}: on the shelf, below the fold`,
      p: `You hold ${fs.clientShare}% of ${fold.query} results but ${fold.clientSlots} of ${fold.slots} top-3 slots. ${fold.owner} holds ${ownerSlots}.`,
      c: C_WATCH,
    });
  }
  // the client's strong query: price and discount vs the rival with most first-3 slots
  const sp = price.find((r) => r.query === strong.q);
  const meP = sp?.points.find((x) => x.me);
  const f3Rival = strongRow.cells
    .flatMap((c) => c.slots)
    .filter((x) => x.tracked && !x.me)
    .reduce((m, x) => m.set(x.name, (m.get(x.name) ?? 0) + 1), new Map<string, number>());
  const rivName = [...f3Rival.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  const rivP = sp?.points.find((x) => x.short === rivName);
  if (meP && rivP && meP.per100g != null && rivP.per100g != null && meP.discount != null && rivP.discount != null && meP.discount > rivP.discount) {
    insights.push({
      h: `${rivName} ranks at ${rivP.discountLabel} off; you discount ${meP.discountLabel}`,
      p: `${cap(strong.q)}: ${rivName} holds ${f3Rival.get(rivName!)} top-3 slots at ${rivP.per100gLabel} per 100 g. You are at ${meP.per100gLabel}. Discount depth alone does not explain the rank gap.`,
      c: C_WATCH,
    });
  }
  if (meStock.length) {
    insights.push({
      h: `${plural(meStat.outOfStock, "listing")} shown out of stock`,
      p: `Including the #${meStock[0].rank} ${meStock[0].query} result on ${meStock[0].platform}. Shoppers who reach it could not buy it at capture.`,
      c: C_BAD,
    });
  }
  const topRev = socialProof.find((s) => !s.me);
  if (topRev && reviewLeaders.length) {
    const lead = reviewLeaders[0];
    insights.push({
      h: `Most-rated listing: ${lead.short}, ${lead.reviewsLabel} ratings`,
      p: `${lead.platform}, ${lead.query}. Your most-rated listing has ${clientTopRated ? kfmt(clientTopRated.rating_count!) : "no"} ratings. Ratings count is the social proof a shopper sees beside rank.`,
      c: lead.me ? C_GOOD : C_WATCH,
    });
  }

  // what the #1 listing has that yours doesn't, where a rival out-ranks you
  const beaten = versus.filter((v) => !v.clientIsFirst && v.us);
  if (beaten.length >= 2) {
    const more = beaten.filter((v) => v.metrics.find((m) => m.k === "Ratings")?.edge === "them").length;
    const cheaper = beaten.filter((v) => v.metrics.find((m) => m.k === "Price per 100 g")?.edge === "them").length;
    const ratedN = beaten.filter((v) => v.metrics.find((m) => m.k === "Ratings")?.edge !== "na").length;
    const pricedN = beaten.filter((v) => v.metrics.find((m) => m.k === "Price per 100 g")?.edge !== "na").length;
    if (ratedN || pricedN) {
      insights.push({
        h: more >= cheaper ? "Where you are out-ranked, the #1 listing has more ratings" : "Where you are out-ranked, the #1 listing is cheaper per 100 g",
        p: `On ${beaten.length} app searches a rival listing sits above yours.${ratedN ? ` The #1 has more ratings in ${more} of ${ratedN} with ratings shown.` : ""}${pricedN ? ` It is cheaper per 100 g in ${cheaper} of ${pricedN} with a readable pack size.` : ""} Paid placement is not visible in this capture.`,
        c: C_WATCH,
      });
    }
  }

  const moves: Move[] = [];
  if (meStock.length) {
    const f = meStock[0];
    moves.push({
      id: "shelf-stock",
      title: `Restock the #${f.rank} ${f.query} listing on ${f.platform}`,
      gap: `${plural(meStat.outOfStock, "ranked listing")} of yours show unavailable at capture`,
      proof: { label: "Listings out of stock", them: String(topRival.outOfStock), us: String(meStat.outOfStock), leader: topRival.short },
      do: "Daily stock checks on top-ranked SKUs per platform, with auto-alerts to the account manager and a reorder buffer for the top 10 listings.",
      outcome: `Ranked listings buyable on the next shelf capture (${meStat.outOfStock} out of stock today), keeping the top-3 slots you already hold.`,
      timeToImpact: "a few days",
      effort: "low",
      impact: "high",
      team: TEAM,
      screen: "shelf",
      topic: "stock",
      impactBasis: "High: a ranked listing that cannot be bought loses the slot's sales",
    });
  }
  if (weak.share < 15) {
    const qPlat = weakRow.cells.filter((c) => c.clientBest == null || c.clientBest > 3).map((c) => c.platform);
    const notSeen = weak.share === 0;
    const loc0 = rows[0].location.replace(/\s+\d{6}$/, "");
    moves.push({
      id: "shelf-weak-query",
      title: notSeen ? `Test a top-3 push for "${weak.q}"` : `Break into the top 3 for "${weak.q}"`,
      gap: notSeen
        ? `Not in the top ${topN} for "${weak.q}" on any of ${weakRow.cells.length} apps (${loc0}, ${dayMon(rows.map((r) => r.captured_at.slice(0, 10)).sort()[0])}); ${weakRow.owner || "untracked brands"} lead${weakRow.owner ? "s" : ""} the top 3`
        : `${weakRow.owner || "Untracked brands"} lead${weakRow.owner ? "s" : ""} the top-3 slots; you hold ${weakRow.clientSlots} of ${weakRow.slots}`,
      proof: { label: `Top-3 slots, ${weak.q}`, them: String(weakRow.cells.reduce((a, c) => a + c.slots.filter((s) => s.name === weakRow.owner).length, 0)), us: String(weakRow.clientSlots), leader: weakRow.owner || "Others" },
      do: `${notSeen ? `If ${weak.q} is in your range on these apps, start with s` : "S"}ponsored-listing bids on "${weak.q}" on ${listWords(qPlat.slice(0, 3))}, plus titles that lead with the search term and a hero pack size.`,
      outcome: `A top-3 slot for "${weak.q}" on at least two apps on the next capture (today ${weakRow.clientSlots} of ${weakRow.cells.length}).`,
      timeToImpact: "4-6 weeks",
      effort: "medium",
      impact: notSeen ? "medium" : "high",
      team: TEAM,
      screen: "shelf",
      topic: `shelf:top3:${weak.q}`,
      impactBasis: notSeen ? "Medium: an option; whether you sell into this search is not in the data" : "High: a search where you are listed but rarely in the top 3",
    });
  }
  // where a tracked rival holds #1 above the client
  const lost = slicesCaptured
    .map(({ p, q }) => ({ p, q, rs: sliceRows(p, q) }))
    .filter(({ rs }) => {
      const t = tracked(rs[0]);
      return t && t !== client.id && rs.some((r) => tracked(r) === client.id);
    });
  if (lost.length) {
    const l = lost[0];
    const r1 = byId.get(tracked(l.rs[0])!)!;
    const myBest = Math.min(...l.rs.filter((r) => tracked(r) === client.id).map((r) => r.rank));
    moves.push({
      id: "shelf-take-first",
      title: `Win #1 for "${l.q}" on ${platformLabel(l.p)}`,
      gap: `${r1.short} sits at #1; your best is #${myBest}`,
      proof: { label: `Best rank, ${l.q} on ${platformLabel(l.p)}`, them: "#1", us: `#${myBest}`, leader: r1.short },
      do: `Ratings push on your top ${l.q} SKU (post-purchase nudges), sharper price per 100 g on the hero pack and a sponsored slot on the search term during peak hours.`,
      outcome: `#1 for "${l.q}" on ${platformLabel(l.p)} on the next shelf capture (#${myBest} today).`,
      timeToImpact: "4-6 weeks",
      effort: "medium",
      impact: "medium",
      team: TEAM,
      screen: "shelf",
      topic: `shelf:first:${l.q}:${l.p}`,
    });
  }
  // social proof gap on the client's strongest query
  const revRival = reviewLeaders.find((r) => r.tracked && !r.me);
  if (revRival && clientTopRated && revRival.reviews > clientTopRated.rating_count!) {
    moves.push({
      id: "shelf-ratings",
      title: "Close the ratings gap on quick commerce",
      gap: `${revRival.short}'s top listing has ${revRival.reviewsLabel} ratings on ${revRival.platform}; yours has ${kfmt(clientTopRated.rating_count!)}`,
      proof: { label: "Ratings on the most-rated listing", them: revRival.reviewsLabel, us: kfmt(clientTopRated.rating_count!), leader: revRival.short },
      do: "In-pack QR and post-delivery prompts to rate on the app the order came from; reply to low ratings on marketplaces weekly.",
      outcome: `Ratings on your most-rated listing, re-counted on the next capture (${kfmt(clientTopRated.rating_count!)} today).`,
      timeToImpact: "1 quarter",
      effort: "low",
      impact: "medium",
      team: TEAM,
      screen: "shelf",
      topic: "shelf:ratings",
    });
  }
  if (fold && moves.length < 4) {
    const ownerSlots = fold.cells.reduce((a, c) => a + c.slots.filter((x) => x.name === fold.owner).length, 0);
    const bests = fold.cells.map((c) => c.clientBest).filter((x): x is number => x != null);
    moves.push({
      id: "shelf-fold",
      title: `Win a top-3 slot for "${fold.query}" on the apps`,
      gap: `${fold.owner} holds ${ownerSlots} of ${fold.slots} top-3 slots; you are listed but lower`,
      proof: { label: `Top-3 slots, ${fold.query}`, them: String(ownerSlots), us: String(fold.clientSlots), leader: fold.owner },
      do: `Sponsored slots on "${fold.query}" on the apps where you rank lowest, titles that lead with the search term, and a ratings push on the hero pack.`,
      outcome: `Best rank on "${fold.query}" from #${bests.length ? Math.round(median(bests)) : "–"} (median) into the top 3 on two or more apps, on the next capture.`,
      timeToImpact: "4-6 weeks",
      effort: "medium",
      impact: "medium",
      team: TEAM,
      screen: "shelf",
      topic: `shelf:top3:${fold.query}`,
    });
  }
  const actions: Action[] = moves.map((m) => ({ title: m.title, why: m.gap, do: m.do, outcome: m.outcome, effort: m.effort, impact: m.impact, proof: m.proof, topic: m.topic }));

  // ---- labels ----
  const loc = rows[0].location.replace(/\s+\d{6}$/, "");
  const capDate = rows.map((r) => r.captured_at.slice(0, 10)).sort()[0];
  const capturedLabel = `${loc}, ${dayMon(capDate)}: top ${topN} results per search, captured once`;
  const noRatings = platforms.filter((p) => !rows.some((r) => r.platform === p.k && r.rating_count != null)).map((p) => p.label);
  const chanNames = (c: ShelfChannelKey) => listWords(platforms.filter((p) => p.channel === c).map((p) => p.label));
  const quickNames = chanNames("quick");
  const ecomNames = chanNames("ecom");
  const notes = [
    `One location (${loc}), one moment (${dayMon(capDate)}): quick-commerce results change by pin code and by hour.`,
    ...(quickNames && ecomNames ? [`Quick commerce = ${quickNames}; e-commerce = ${ecomNames}.`] : []),
    `Top ${topN} results per search; sponsored slots are not flagged, so paid and organic positions are counted together.`,
    "Price per 100 g is the median over listings with a readable pack size; some multipacks list a single-bar weight, so read it as a range.",
    ...(noRatings.length ? [`${listWords(noRatings)} show${noRatings.length === 1 ? "s" : ""} no ratings: social proof covers the other platforms.`] : []),
    "Untracked brands are named as the platform lists them.",
  ];

  return {
    empty: false,
    headline,
    tiles,
    capturedLabel,
    topN,
    platforms,
    queries,
    brands: stats,
    byPlatform,
    byQuery,
    coverage,
    split,
    priceLeaders,
    socialProof,
    reviewLeaders,
    first3,
    price,
    stock,
    rivals,
    seeFirst,
    versus,
    insights,
    moves,
    actions,
    notes,
    source: `${listWords(platforms.map((p) => p.label))} search results, ${dayMon(capDate)}`,
  };
}
