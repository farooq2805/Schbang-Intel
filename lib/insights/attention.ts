import type { Action, AttentionChannel, AttentionChannelKey, AttentionView, BrandSeries, Insight, Level, ShareCell } from "@/lib/model/dashboard";
import type { BrandRow, Dataset, GadPlatform } from "@/lib/model/rows";
import { clientBrand, metaActive, sortedBrands } from "./competitors";
import { commas, dayMonYear, kfmt, pyFixed } from "./format";
import { domainClassifier } from "./seo";
import { brandColorMap } from "./palette";

/**
 * Share of attention by channel (Overview screen) from rows the dataset
 * already holds: googleAdCreatives, metaAds, serpResults, igProfiles,
 * aiAnswers. Each channel is one brand-vs-brand share (sums to 100); the
 * blended index is the equal-weight average of the non-empty channels.
 * Pure: no I/O, no clock. Brand names come from the dataset only.
 */

const GOOD = "#0B5A23";
const BAD = "#B42318";
const WATCH = "#E0A43A";
const NOTE = "#8A8A8A";
/** Transparency Center sample cap per platform filter per brand. */
export const GAD_CAP = 30;

type Counts = Map<string, number>; // brand_id -> raw value

interface ChannelSpec {
  k: AttentionChannelKey;
  label: string;
  basis: string;
  source: AttentionChannel["source"];
  unit: (n: number) => string; // raw value display
  counts: Counts;
  note?: string;
}

function series(ds: Dataset): (BrandSeries & { id: string; sort: number })[] {
  const brands = sortedBrands(ds);
  const colors = brandColorMap(ds, brands);
  return brands.map((b) => ({
    id: b.id,
    sort: b.sort,
    brand: b.name,
    short: b.short,
    logo: b.logo_path ?? "",
    me: b.is_client,
    color: colors.get(b.id)!,
  }));
}

/**
 * Largest-remainder rounding of exact shares to integers summing to 100.
 * Equal values always get equal percentages: a group of tied values that does
 * not fit in the remaining units gets none (sum is then 99, never a client-first
 * tie-break, e.g. [1, 1, 1] -> [33, 33, 33]). All 0 when total is 0.
 */
export function largestRemainder(values: number[]): number[] {
  const total = values.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const floor = exact.map((x) => Math.floor(x + 1e-9));
  let left = 100 - floor.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => ({ i, r: x - floor[i] })).sort((a, b) => b.r - a.r || a.i - b.i);
  for (let k = 0; k < order.length && left > 0; ) {
    let j = k;
    while (j < order.length && Math.abs(order[j].r - order[k].r) < 1e-9) j++;
    if (j - k > left) break;
    for (let m = k; m < j; m++) floor[order[m].i]++;
    left -= j - k;
    k = j;
  }
  return floor;
}

function shareCells(ds: Dataset, counts: Counts, unit: (n: number) => string): ShareCell[] {
  const ser = series(ds);
  const ns = ser.map((s) => counts.get(s.id) ?? 0);
  const pcts = largestRemainder(ns);
  return ser.map(({ id: _id, sort: _sort, ...s }, i) => {
    void _id;
    void _sort;
    return { ...s, n: ns[i], v: unit(ns[i]), pct: pcts[i], label: `${pcts[i]}%`, w: `${pcts[i]}%` };
  });
}

/** 1 = biggest raw value; ties share the better rank. null when the channel is empty. */
function rankOf(cells: ShareCell[], me: ShareCell | undefined): number | null {
  if (!me || !cells.some((c) => c.n > 0)) return null;
  return 1 + cells.filter((c) => c.n > me.n).length;
}

function leaderOf<T extends { n: number; short: string }>(cells: T[]): T | null {
  return cells.reduce<T | null>((best, c) => (c.n > (best?.n ?? 0) ? c : best), null);
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${commas(n)} ${n === 1 ? one : many}`;
}

function listShort(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

// ---------------------------------------------------------------------------
// channel inputs
// ---------------------------------------------------------------------------

const GAD_CHANNELS: { k: AttentionChannelKey; p: GadPlatform; label: string; filter: string }[] = [
  { k: "gsearch", p: "SEARCH", label: "Google Search ads", filter: "Search" },
  { k: "youtube", p: "YOUTUBE", label: "YouTube ads", filter: "YouTube" },
  { k: "shopping", p: "SHOPPING", label: "Shopping ads", filter: "Shopping" },
];

function gadSpecs(ds: Dataset, brands: BrandRow[]): ChannelSpec[] {
  const rows = ds.googleAdCreatives ?? [];
  return GAD_CHANNELS.map(({ k, p, label, filter }) => {
    const counts: Counts = new Map();
    for (const r of rows) if (r.platforms.includes(p)) counts.set(r.brand_id, (counts.get(r.brand_id) ?? 0) + 1);
    const capped = brands.filter((b) => (counts.get(b.id) ?? 0) >= GAD_CAP).map((b) => b.short);
    const zero = rows.length ? brands.filter((b) => !(counts.get(b.id) ?? 0)).map((b) => b.short) : [];
    const parts = [`Sample: latest up to ${GAD_CAP} per brand, not totals`];
    if (capped.length) parts.push(`${listShort(capped)} hit the cap, so their share is a floor`);
    if (zero.length) parts.push(`0 found for ${listShort(zero)}`);
    return {
      k,
      label,
      basis: `Ads that appeared under the ${filter} filter in the Google Ads Transparency Center`,
      source: "measured" as const,
      unit: (n: number) => plural(n, "ad"),
      counts,
      note: `${parts.join(". ")}.`,
    };
  });
}

function metaSpec(ds: Dataset, brands: BrandRow[]): ChannelSpec {
  const counts: Counts = new Map();
  const lower: string[] = [];
  const none: string[] = [];
  for (const b of brands) {
    const m = metaActive(ds, b);
    if (m.n == null) none.push(b.short);
    else counts.set(b.id, m.n);
    if (m.capped) lower.push(b.short);
  }
  const parts: string[] = [];
  if (lower.length) parts.push(`${listShort(lower)}: keyword-search count (lower bound)`);
  if (none.length && none.length < brands.length) parts.push(`no count for ${listShort(none)}`);
  return {
    k: "meta",
    label: "Meta ads",
    basis: "Active ads in the Meta Ad Library (Facebook + Instagram)",
    source: "measured",
    unit: (n) => plural(n, "active ad"),
    counts,
    note: parts.length ? `${parts.join("; ")}.` : undefined,
  };
}

interface OrganicStats {
  keywords: number;
  slots: number; // top-3 slots seen
  tracked: number; // slots held by tracked brands
  marketplace: number;
}

function organicSpec(ds: Dataset, brands: BrandRow[]): { spec: ChannelSpec; stats: OrganicStats } {
  const rows = ds.serpResults ?? [];
  // latest capture per keyword
  const latest = new Map<string, string>();
  for (const r of rows) if ((latest.get(r.keyword) ?? "") < r.fetched_at) latest.set(r.keyword, r.fetched_at);
  const top = rows.filter((r) => r.position <= 3 && latest.get(r.keyword) === r.fetched_at);
  const classify = domainClassifier(brands);
  const counts: Counts = new Map();
  let marketplace = 0;
  for (const r of top) {
    const c = classify(r.domain, r.title);
    if (c.brand) counts.set(c.brand.id, (counts.get(c.brand.id) ?? 0) + 1);
    else if (c.kind === "marketplace") marketplace++;
  }
  const tracked = [...counts.values()].reduce((a, b) => a + b, 0);
  const stats = { keywords: latest.size, slots: top.length, tracked, marketplace };
  return {
    stats,
    spec: {
      k: "organic",
      label: "Organic search, top 3",
      basis: `Top-3 organic Google results held, across ${plural(latest.size, "tracked keyword")}`,
      source: "measured",
      unit: (n) => plural(n, "top-3 spot"),
      counts,
      note: top.length
        ? `Tracked brands hold ${tracked} of ${top.length} top-3 spots; marketplaces hold ${marketplace}. Small base: one spot moves the share a lot.`
        : undefined,
    },
  };
}

function instagramSpec(ds: Dataset): ChannelSpec {
  const counts: Counts = new Map();
  const n: number[] = [];
  for (const p of ds.igProfiles ?? []) {
    if (!(p.median_eng > 0) || !(p.posts_per_week > 0)) continue;
    counts.set(p.brand_id, Math.round(p.median_eng * p.posts_per_week));
    n.push(p.sample_n);
  }
  const sample = n.length ? Math.max(...n) : 0;
  return {
    k: "instagram",
    label: "Instagram engagement",
    basis: "Estimated weekly likes + comments: median per post x posts per week",
    source: "estimate",
    unit: (v) => `~${kfmt(v)} / week`,
    counts,
    note: sample ? `Estimate from the last ${sample} posts per brand; reach and saves are not public.` : undefined,
  };
}

function aiSpec(ds: Dataset, brands: BrandRow[]): ChannelSpec {
  const rows = ds.aiAnswers ?? [];
  const counts: Counts = new Map();
  for (const b of brands) {
    const n = rows.filter((r) => (b.is_client && r.client_mentioned) || r.brands_named.includes(b.name)).length;
    if (n) counts.set(b.id, n);
  }
  const engines = [...new Map(rows.map((r) => [r.engine, r.engine_label])).values()];
  return {
    k: "ai",
    label: "AI answer mentions",
    basis: `Answers that name the brand, of ${plural(rows.length, "answer")}${engines.length ? ` (${listShort(engines)})` : ""}`,
    source: "measured",
    unit: (n) => plural(n, "answer"),
    counts,
    note: rows.length ? "One answer can name several brands, so a brand's share is of all mentions." : undefined,
  };
}

// ---------------------------------------------------------------------------
// actions
// ---------------------------------------------------------------------------

interface Gap {
  k: AttentionChannelKey;
  label: string;
  clientPct: number;
  leader: string;
  leaderPct: number;
}

const EFFORT_IMPACT: Record<AttentionChannelKey, [Level, Level]> = {
  gsearch: ["low", "high"],
  youtube: ["medium", "medium"],
  shopping: ["low", "high"],
  meta: ["medium", "high"],
  organic: ["high", "high"],
  instagram: ["medium", "medium"],
  ai: ["medium", "medium"],
};

/** " (a, b, c)": the first three tracked SEO keywords, or "" when none. */
function kw(ds: Dataset): string {
  const ks = [...new Set((ds.serpQueries ?? []).map((q) => q.keyword))].slice(0, 3);
  return ks.length ? ` (${ks.join(", ")})` : "";
}

function actionFor(g: Gap, ch: AttentionChannel, ds: Dataset, me: BrandRow): Action {
  const cl = ch.shares.find((s) => s.me);
  const ld = ch.shares.find((s) => s.short === g.leader);
  const why = `${ch.label}: you ${cl?.label ?? "0%"} (${cl?.v ?? "0"}) vs ${g.leader} ${g.leaderPct}% (${ld?.v ?? ""}).`;
  const [effort, impact] = EFFORT_IMPACT[g.k];
  const base = { why, effort, impact };
  switch (g.k) {
    case "gsearch":
      return {
        ...base,
        title: "Run always-on Search ads on category keywords",
        do: `Bid on generic category terms${kw(ds)}, not just your brand name. Lift headline angles from the Google ads tab.`,
        outcome: `You show up on the searches where ${g.leader} is paying to be seen today.`,
      };
    case "youtube":
      return {
        ...base,
        title: "Put a steady YouTube video line live",
        do: "Cut 3-4 short videos from your best Reels and run them as YouTube Shorts and in-stream ads, refreshed monthly.",
        outcome: `A share of YouTube ad breaks that ${g.leader} has mostly to itself now.`,
      };
    case "shopping":
      return {
        ...base,
        title: "Push hero SKUs into Shopping ads",
        do: "Feed your top sellers with price, offer and review stars into a Shopping / Performance Max campaign.",
        outcome: `Your products sit next to ${g.leader}'s on product searches, closer to purchase.`,
      };
    case "meta": {
      const lead = ld?.n ?? 0;
      const mine = cl?.n ?? 0;
      return {
        ...base,
        title: "Ship more Meta ad variations every week",
        do: `Add 3-5 new creatives a week per always-on ad set (you run ${commas(mine)} active ads, ${g.leader} ${commas(lead)}).`,
        outcome: "More fresh ads in feed and less creative fatigue, at the same budget.",
      };
    }
    case "organic":
      return {
        ...base,
        title: "Build pages that can rank top 3",
        do: "Make one category page or buying guide per keyword where marketplaces own the top 3 (see the SEO screen).",
        outcome: "Clicks to your own site without paying for them.",
      };
    case "instagram": {
      const mine = (ds.igProfiles ?? []).find((p) => p.brand_id === me.id);
      const lead = (ds.igProfiles ?? []).find((p) => p.brand_id === ds.brands.find((b) => b.short === g.leader)?.id);
      const ppw = mine ? pyFixed(mine.posts_per_week, 1) : "?";
      return {
        ...base,
        title: "Post more often in your best-performing format",
        do: `Go from ${ppw} posts a week toward ${lead ? pyFixed(lead.posts_per_week, 1) : "the leader's"} and boost the top 2 posts each week.`,
        outcome: mine
          ? `Each extra post adds about ${kfmt(Math.round(mine.median_eng))} likes + comments at your current median (estimate).`
          : "More weekly engagement (estimate).",
      };
    }
    case "ai":
      return {
        ...base,
        title: "Get named in more AI answers",
        do: "Publish comparison and best-of pages, and get listed on the sites the AI engines cite (see the AI screen).",
        outcome: `Named on questions where ${g.leader} is named and you are not.`,
      };
  }
}

// ---------------------------------------------------------------------------
// builder
// ---------------------------------------------------------------------------

export function buildAttention(ds: Dataset): AttentionView {
  const brands = sortedBrands(ds);
  const me = clientBrand(ds);
  const organic = organicSpec(ds, brands);
  const specs: ChannelSpec[] = [
    ...gadSpecs(ds, brands),
    metaSpec(ds, brands),
    organic.spec,
    instagramSpec(ds),
    aiSpec(ds, brands),
  ];

  const channels: AttentionChannel[] = specs.map((s) => {
    const shares = shareCells(ds, s.counts, s.unit);
    const total = shares.reduce((a, c) => a + c.n, 0);
    const mine = shares.find((c) => c.me);
    const lead = leaderOf(shares);
    const ch: AttentionChannel = {
      k: s.k,
      label: s.label,
      basis: s.basis,
      source: s.source,
      total,
      shares,
      leader: lead?.short ?? "",
      clientPct: mine?.pct ?? 0,
      clientRank: rankOf(shares, mine),
      empty: total === 0,
    };
    if (s.note && total > 0) ch.note = s.note;
    return ch;
  });

  const live = channels.filter((c) => !c.empty);
  const skipped = channels.filter((c) => c.empty);
  const notes: string[] = [];
  if (skipped.length) notes.push(`No data yet for ${listShort(skipped.map((c) => c.label))}, so ${skipped.length === 1 ? "it is" : "they are"} left out of the blend.`);
  if (live.some((c) => c.k === "gsearch" || c.k === "youtube" || c.k === "shopping")) {
    notes.push(
      "Google ad shares count ads seen in the Transparency Center (capped samples). It shows no spend, impressions or Performance Max labels, so these are not reach.",
    );
    notes.push("Platform filters overlap: one ad can appear under Search, YouTube and Shopping.");
  }

  if (!live.length) {
    return {
      empty: true,
      headline: { title: "", body: "" },
      channels,
      blended: [],
      blendedNote: "",
      gaps: [],
      insights: [],
      actions: [],
      notes,
      source: "",
    };
  }

  // ---- blended equal-weight index ----
  const ser = series(ds);
  const exactMean = ser.map((_, i) => {
    const xs = live.map((c) => {
      const total = c.total;
      return total ? (c.shares[i].n / total) * 100 : 0;
    });
    return xs.reduce((a, b) => a + b, 0) / live.length;
  });
  const bp = largestRemainder(exactMean);
  const blended = ser.map(({ id: _id, sort: _sort, ...s }, i) => {
    void _id;
    void _sort;
    const rank = 1 + exactMean.filter((x) => x > exactMean[i] + 1e-9).length;
    return {
      ...s,
      n: Math.round(exactMean[i] * 10) / 10,
      v: `avg of ${live.length} channels`,
      pct: bp[i],
      label: `${bp[i]}%`,
      w: `${bp[i]}%`,
      rank,
    };
  });
  const meB = blended.find((b) => b.me)!;
  const blendedNote = `Equal-weight average of ${plural(live.length, "channel share")}. An index of visibility, not an audience number.`;

  // ---- gaps (client behind the leader) ----
  const gaps: Gap[] = live
    .map((c) => {
      const lead = leaderOf(c.shares)!;
      return { k: c.k, label: c.label, clientPct: c.clientPct, leader: lead.short, leaderPct: lead.pct, me: lead.me };
    })
    .filter((g) => !g.me && g.leaderPct > g.clientPct)
    .sort((a, b) => b.leaderPct - b.clientPct - (a.leaderPct - a.clientPct) || a.clientPct - b.clientPct)
    .map(({ me: _m, ...g }) => {
      void _m;
      return g;
    });

  const best = [...live].sort((a, b) => b.clientPct - a.clientPct || (a.clientRank ?? 9) - (b.clientRank ?? 9))[0];
  const g0 = gaps[0];

  const headline = {
    title: `${me.short} holds ${meB.label} of attention, #${meB.rank} of ${blended.length}`,
    body: g0
      ? `Strongest in ${best.label} (${best.clientPct}%). Biggest gap: ${g0.label}, where ${g0.leader} takes ${g0.leaderPct}% to your ${g0.clientPct}%.`
      : `You lead or tie every channel tracked. Strongest in ${best.label} (${best.clientPct}%).`,
  };

  // ---- insights ----
  const insights: Insight[] = [];
  if (best.clientRank === 1) {
    insights.push({ h: `#1 in ${best.label}`, p: `${best.clientPct}% share (${best.shares.find((s) => s.me)?.v}). Defend it.`, c: GOOD });
  } else {
    insights.push({ h: `Best channel: ${best.label}`, p: `${best.clientPct}% share, #${best.clientRank} of ${blended.length}.`, c: GOOD });
  }
  if (g0) {
    insights.push({
      h: `Biggest gap: ${g0.label}`,
      p: `${g0.leader} ${g0.leaderPct}% vs you ${g0.clientPct}%: a ${g0.leaderPct - g0.clientPct}-point gap.`,
      c: BAD,
    });
  }
  const zeroCh = live.filter((c) => c.clientPct === 0);
  if (zeroCh.length) {
    insights.push({ h: `Absent from ${plural(zeroCh.length, "channel")}`, p: `0% in ${listShort(zeroCh.map((c) => c.label))}.`, c: BAD });
  } else if (organic.stats.slots && organic.stats.marketplace > organic.stats.tracked) {
    insights.push({
      h: "Marketplaces own organic top 3",
      p: `${organic.stats.marketplace} of ${organic.stats.slots} top-3 spots go to marketplaces; tracked brands hold ${organic.stats.tracked}.`,
      c: WATCH,
    });
  } else {
    insights.push({ h: "Blend is an index", p: blendedNote, c: NOTE });
  }

  // ---- actions: the top 3 gaps, do -> outcome ----
  const byK = new Map(live.map((c) => [c.k, c]));
  const actions = gaps.slice(0, 3).map((g) => actionFor(g, byK.get(g.k)!, ds, me));

  const captured = [
    ...(ds.googleAdCreatives ?? []).map((r) => r.captured_at),
    ...(ds.metaAds ?? []).map((r) => r.captured_at),
    ...(ds.serpResults ?? []).map((r) => r.fetched_at),
    ...(ds.igProfiles ?? []).map((r) => r.captured_at),
    ...(ds.aiAnswers ?? []).map((r) => r.captured_at),
  ]
    .map((s) => s.slice(0, 10))
    .sort();
  const last = captured[captured.length - 1] ?? ds.asOf;
  const source = `Google Ads Transparency Center, Meta Ad Library, Google search (India), Instagram, AI answers. Captured up to ${dayMonYear(last)}.`;

  return { empty: false, headline, channels, blended, blendedNote, gaps, insights, actions, notes, source };
}
