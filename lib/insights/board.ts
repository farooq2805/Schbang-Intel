import type {
  BoardFact,
  BoardKpi,
  BoardThreat,
  BoardView,
  BrandSeries,
  Dashboard,
  DemandCapture,
  Move,
  OutExecution,
  ProxyCell,
  ShareProxy,
  ShareTrend,
  SourceTag,
  SovVsSos,
  WhiteSpaceKeyword,
} from "@/lib/model/dashboard";
import type { Dataset, ShelfRow } from "@/lib/model/rows";
import { sortedBrands } from "./competitors";
import { dayMon, dayMonYear, kfmt } from "./format";
import { brandColorMap } from "./palette";
import { byPriority, dedupeMoves, finish, gapImpact, seoImpact } from "./moves";
import { MARKETPLACES } from "./seo";
import { untrackedKey, untrackedName } from "./shelf";
import { compact, times } from "./versus";

/**
 * Boardroom view for the CMO: are we gaining or losing vs competitors (market
 * share proxies: Share of Search, Share of Voice vs Search, Share of AI
 * answers, Share of Shelf), where demand is going and whether the client
 * captures it, where rivals out-execute the client, and the moves Schbang
 * would make. Built from the other computed views (no recomputation of their
 * numbers). Pure: no I/O, no clock; brand names come from the dataset only;
 * never rupees.
 *
 * Frameworks, named lightly in the copy:
 * - Share of Search (Les Binet): brand-term search share as a leading
 *   indicator of market share.
 * - Excess Share of Voice (Binet & Field): SOV minus share of market (here
 *   Share of Search stands in for market share); positive ESOV tends to grow
 *   share. Our SOV is ad + post COUNTS: no spend is public.
 * - Mental vs physical availability (Byron Sharp): search share = mental,
 *   shelf share = physical availability online.
 */

/** The already-built views buildBoard reads. */
export type BoardInputs = Pick<
  Dashboard,
  "kw" | "week" | "versus" | "shelf" | "seo" | "gads" | "site" | "attention" | "sov" | "metaRows" | "brandBars" | "brands" | "eng" | "qrows"
> &
  Partial<Pick<Dashboard, "reddit">>;

type Ser = BrandSeries;

/** Benchmark organic click-through by position: an assumption, labelled in the UI. */
export const CTR_BENCHMARK: Record<number, number> = { 1: 0.28, 2: 0.15, 3: 0.1 };
const CTR_NOTE =
  "Reach is an estimate: keyword volume × a typical benchmark organic CTR by position (#1 28%, #2 15%, #3 10%), not measured for these keywords. Only keywords with page-one data count.";

/** Excess share of voice within +/- this many points reads as "in balance". */
const ESOV_BAND = 5;


/** "12 answers" vs "15 answers" -> "12 vs your 15 answers": the shared unit is said once. */
function vsYour(them: string, me: string): string {
  const a = them.match(/^(\S+)\s+(.+)$/);
  const b = me.match(/^(\S+)\s+(.+)$/);
  return a && b && a[2] === b[2] ? `${a[1]} vs your ${me}` : `${them} vs your ${me}`;
}

function emptyProxy(k: ShareProxy["k"], label: string): ShareProxy {
  return { k, label, basis: "", source: "measured", cells: [], leader: "", clientShare: 0, empty: true };
}

export function emptyBoard(): BoardView {
  return {
    empty: true,
    answer: { situation: "", complication: "", resolution: "", line: "" },
    marketShare: {
      shareOfSearch: emptyProxy("search", "Share of search"),
      sosTrend: { months: [], series: [], clientChange: null, clientChangeLabel: "n/a" },
      sovVsSos: [],
      sovBasis: "",
      shareOfAI: emptyProxy("ai", "Share of AI mentions"),
      shareOfShelf: emptyProxy("shelf", "Share of shelf"),
    },
    demandCapture: {
      empty: true,
      categorySearches: 0,
      categorySearchesLabel: "",
      clientReach: 0,
      clientReachLabel: "",
      clientReachShare: 0,
      best: null,
      ctrNote: "",
      missed: [],
    },
    outExecution: [],
    moves: [],
    kpis: [],
    notes: [],
    source: "",
  };
}

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function seriesOf(ds: Dataset): Ser[] {
  const brands = sortedBrands(ds);
  const colors = brandColorMap(ds, brands);
  return brands.map((b) => ({ brand: b.name, short: b.short, logo: b.logo_path ?? "", me: b.is_client, color: colors.get(b.id)! }));
}

const strip = (s: Ser): Ser => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color });

/** Integer shares of `vals` that sum to 100 (largest remainder). All 0 when the total is 0. */
export function largestRemainder(vals: number[]): number[] {
  const total = vals.reduce((a, b) => a + b, 0);
  if (total <= 0) return vals.map(() => 0);
  const raw = vals.map((v) => (v / total) * 100);
  const out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (const o of order) {
    if (left <= 0) break;
    out[o.i] += 1;
    left -= 1;
  }
  return out;
}

const signed = (n: number, unit = " pts") => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)}${unit}`;

/** A share proxy from integer shares per brand (series order kept, client first). */
function proxy(k: ShareProxy["k"], label: string, basis: string, source: SourceTag, ser: Ser[], shares: number[], empty: boolean): ShareProxy {
  if (empty) return { ...emptyProxy(k, label), basis };
  const max = Math.max(1, ...shares);
  const cells: ProxyCell[] = ser.map((s, i) => ({
    ...strip(s),
    share: shares[i],
    label: `${shares[i]}%`,
    rank: shares.filter((x) => x > shares[i]).length + 1,
    w: `${Math.round((shares[i] / max) * 100)}%`,
  }));
  const lead = cells.reduce((a, b) => (b.share > a.share ? b : a), cells[0]);
  return { k, label, basis, source, cells, leader: lead?.short ?? "", clientShare: cells.find((c) => c.me)?.share ?? 0, empty: false };
}


// ---------------------------------------------------------------------------
// market share proxies
// ---------------------------------------------------------------------------

function shareOfSearch(ser: Ser[], p: BoardInputs): ShareProxy {
  const bd = p.kw && !p.kw.empty ? p.kw.brandDemand : [];
  const vols = ser.map((s) => bd.find((b) => b.brand === s.brand)?.volume ?? 0);
  const total = vols.reduce((a, b) => a + b, 0);
  return proxy(
    "search",
    "Share of search",
    `Monthly Google searches for each brand's name and product terms, among the ${ser.length} tracked brands (${kfmt(total)} in all). Les Binet links share of search to future market share; it is a proxy, not market share.`,
    "measured",
    ser,
    largestRemainder(vols),
    total <= 0,
  );
}

function sosTrend(ser: Ser[], p: BoardInputs): ShareTrend {
  const rows = p.kw && !p.kw.empty ? p.kw.rows.filter((r) => r.group === "brand" && r.brand && r.spark.length) : [];
  const months = rows.reduce<string[]>((m, r) => (r.sparkMonths.length > m.length ? r.sparkMonths : m), []).slice(-12);
  if (!months.length) return { months: [], series: [], clientChange: null, clientChangeLabel: "n/a" };
  const per = ser.map((s) =>
    months.map((mo) =>
      rows
        .filter((r) => r.brand!.brand === s.brand)
        .reduce((a, r) => {
          const i = r.sparkMonths.indexOf(mo);
          return a + (i >= 0 ? r.spark[i] ?? 0 : 0);
        }, 0),
    ),
  );
  const shares = per.map(() => [] as number[]);
  months.forEach((_, mi) => {
    const col = largestRemainder(per.map((v) => v[mi]));
    col.forEach((v, bi) => shares[bi].push(v));
  });
  const series = ser.map((s, i) => ({ ...strip(s), values: shares[i] }));
  const ci = ser.findIndex((s) => s.me);
  const cv = ci >= 0 ? shares[ci] : [];
  const change = ci >= 0 ? trendChange(cv) : null;
  const peak = cv.length ? Math.max(...cv) : undefined;
  return {
    months,
    series,
    clientChange: change,
    clientChangeLabel: change == null ? "n/a" : signed(change),
    changeBasis: cv.length >= 6 ? "3-month average vs a year earlier" : "first vs last month",
    peak,
    peakMonth: peak != null ? months[cv.indexOf(peak)] : undefined,
    latest: cv.length ? cv[cv.length - 1] : undefined,
  };
}

/** Change in points: last-3-month average minus first-3-month average (endpoints under 6 months). */
export function trendChange(v: number[]): number | null {
  if (v.length < 2) return null;
  if (v.length < 6) return v[v.length - 1] - v[0];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.round(avg(v.slice(-3)) - avg(v.slice(0, 3)));
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-09" -> "Sep 2026". */
export function monthLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  return m >= 1 && m <= 12 ? `${MONTHS[m - 1]} ${y}` : ym;
}

/** Voice counts per brand: active Meta ads + Google ad creatives in sample + Instagram posts this week. */
function voiceCounts(ser: Ser[], p: BoardInputs): { counts: number[]; basis: string; parts: string[] } {
  const a = p.attention && !p.attention.empty ? p.attention.channels : [];
  const keys = ["meta", "gsearch", "youtube", "shopping"] as const;
  const used = keys.map((k) => a.find((c) => c.k === k)).filter((c): c is NonNullable<typeof c> => !!c && !c.empty);
  const wk = p.week && !p.week.empty ? p.week : null;
  const counts = ser.map((s) => {
    const ads = used.reduce((t, c) => t + (c.shares.find((x) => x.brand === s.brand)?.n ?? 0), 0);
    const posts = wk?.brands.find((b) => b.brand === s.brand)?.thisWeek.posts ?? 0;
    return ads + posts;
  });
  const parts: string[] = [];
  if (used.some((c) => c.k === "meta")) parts.push("active Meta ads");
  if (used.some((c) => c.k !== "meta")) parts.push("Google ad creatives in sample");
  if (wk) parts.push(`Instagram posts ${wk.thisWeek.label}`);
  const meta = used.find((c) => c.k === "meta");
  const total = counts.reduce((a, b) => a + b, 0);
  const metaN = meta ? meta.shares.reduce((a, x) => a + x.n, 0) : 0;
  const method = meta?.note && /keyword-search count/.test(meta.note) ? ` Meta: ${meta.note.replace(/\.$/, "")}, so retailer ads that name the brand are included.` : "";
  const weight = meta && total > 0 ? ` Meta ads are ${Math.round((metaN / total) * 100)}% of the counted voice.` : "";
  const basis = parts.length ? `Share of voice = ${parts.join(" + ")}. Counts, not spend: no ad spend is public.${method}${weight}` : "";
  return { counts, basis, parts };
}

function sovVsSos(ser: Ser[], sos: ShareProxy, voice: number[], trend: ShareTrend): SovVsSos[] {
  if (sos.empty || voice.reduce((a, b) => a + b, 0) <= 0) return [];
  const sov = largestRemainder(voice);
  const mean = 100 / Math.max(1, ser.length);
  return ser.map((s, i) => {
    const sh = sos.cells[i]?.share ?? 0;
    const excess = sov[i] - sh;
    let quadrant: SovVsSos["quadrant"];
    if (excess >= ESOV_BAND) quadrant = "investing";
    else if (excess > -ESOV_BAND) quadrant = "efficient";
    else if (sh >= mean) quadrant = "at-risk";
    else quadrant = "under-investing";
    const change = trendChange(trend.series.find((x) => x.brand === s.brand)?.values ?? []);
    const quadrantLabel =
      excess >= ESOV_BAND ? "More voice than search" : excess > -ESOV_BAND ? "In balance" : change != null && change >= 3 ? "Growing on less voice" : "Less voice than search";
    return { ...strip(s), sov: sov[i], sos: sh, excess, excessLabel: signed(excess), quadrant, quadrantLabel };
  });
}

function shareOfAI(ser: Ser[], p: BoardInputs): ShareProxy {
  const ch = p.attention && !p.attention.empty ? p.attention.channels.find((c) => c.k === "ai") : undefined;
  if (!ch || ch.empty) return emptyProxy("ai", "Share of AI mentions");
  // the attention channel's shares (largest-remainder rounded there), so both screens show one number
  const pcts = ser.map((s) => ch.shares.find((x) => x.brand === s.brand)?.pct ?? 0);
  return proxy("ai", "Share of AI mentions", `Share of brand mentions in AI answers. ${ch.basis}.`, ch.source, ser, pcts, pcts.every((x) => x === 0));
}

interface ShelfFacts {
  rows: ShelfRow[];
  topN: number;
  platforms: string[];
  queries: string[];
  idToName: Map<string, string>;
}

function shelfFacts(ds: Dataset): ShelfFacts {
  const rows = ds.shelf ?? [];
  return {
    rows,
    topN: rows.reduce((m, r) => Math.max(m, r.rank), 0),
    platforms: [...new Set(rows.map((r) => r.platform))],
    queries: [...new Set(rows.map((r) => r.query))],
    idToName: new Map(ds.brands.map((b) => [b.id, b.name])),
  };
}

function shareOfShelf(ser: Ser[], p: BoardInputs, f: ShelfFacts): ShareProxy {
  const label = "Share of shelf";
  if (!f.rows.length) return emptyProxy("shelf", label);
  const view = p.shelf && !p.shelf.empty ? p.shelf : null;
  const positions = ser.map((s) => f.rows.filter((r) => r.brand_id && f.idToName.get(r.brand_id) === s.brand).length);
  const shares = view
    ? ser.map((s) => view.brands.find((b) => b.brand === s.brand)?.share ?? 0)
    : positions.map((n) => Math.round((n / f.rows.length) * 100));
  const others = Math.max(0, 100 - shares.reduce((a, b) => a + b, 0));
  const where = f.rows[0] ? `, ${f.rows[0].location.replace(/\s+\d{6}$/, "")}, ${dayMon(f.rows.map((r) => r.captured_at.slice(0, 10)).sort()[0])}` : "";
  const basis = `Share of the top-${f.topN} search positions on ${f.platforms.length} apps × ${f.queries.length} searches (${f.rows.length} positions${where}); ${others}% sit with brands not tracked here.`;
  return proxy("shelf", label, basis, "measured", ser, shares, false);
}

// ---------------------------------------------------------------------------
// demand capture
// ---------------------------------------------------------------------------

function demandCapture(ser: Ser[], p: BoardInputs): DemandCapture {
  const kw = p.kw && !p.kw.empty ? p.kw : null;
  const empty = emptyBoard().demandCapture;
  if (!kw || kw.total.volume <= 0) return empty;
  const tracked = kw.rows.filter((r) => r.group !== "brand" && r.serpTracked && r.volume != null);
  const reach = new Map<string, number>();
  for (const r of tracked) {
    const best = new Map<string, number>();
    for (const t of r.top3) {
      if (!t.short) continue;
      const prev = best.get(t.short);
      if (prev == null || t.pos < prev) best.set(t.short, t.pos);
    }
    for (const [short, pos] of best) reach.set(short, (reach.get(short) ?? 0) + (r.volume ?? 0) * (CTR_BENCHMARK[pos] ?? 0));
  }
  const client = ser.find((s) => s.me);
  const total = kw.total.volume;
  const cr = Math.round(client ? reach.get(client.short) ?? 0 : 0);
  const share1 = (n: number) => Math.round((n / total) * 1000) / 10;
  const rivals = ser
    .filter((s) => !s.me)
    .map((s) => ({ s, n: Math.round(reach.get(s.short) ?? 0) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n);
  const top = rivals[0];
  const missed = tracked
    .filter((r) => !r.clientTop3)
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
    .slice(0, 5)
    .map((r) => ({ keyword: r.keyword, volume: r.volume ?? 0, volumeLabel: r.volumeLabel, holder: r.top3[0] ? r.top3[0].short ?? r.top3[0].domain : null }));
  return {
    empty: false,
    categorySearches: total,
    categorySearchesLabel: kfmt(total),
    clientReach: cr,
    clientReachLabel: `~${compact(cr)}`,
    clientReachShare: share1(cr),
    best: top ? { ...strip(top.s), reach: top.n, reachLabel: `~${compact(top.n)}`, share: share1(top.n) } : null,
    ctrNote: CTR_NOTE,
    missed,
  };
}

// ---------------------------------------------------------------------------
// out-execution
// ---------------------------------------------------------------------------

function outExecution(p: BoardInputs): OutExecution[] {
  const v = p.versus && !p.versus.empty ? p.versus : null;
  if (!v) return [];
  const out: OutExecution[] = [];
  for (const e of v.edges) {
    const ch = v.channels.find((c) => c.k === e.channel);
    const them = ch?.cells.find((c) => c.brand === e.brand)?.rank;
    const us = ch?.cells.find((c) => c.me)?.rank;
    if (them == null || us == null || them >= us) continue;
    out.push({ ...strip(e), gap: e.title, proof: e.proof, img: e.img, imgKind: e.imgKind, text: e.text, screen: e.screen, screenLabel: e.screenLabel });
  }
  return out;
}

// ---------------------------------------------------------------------------
// moves
// ---------------------------------------------------------------------------

interface Draft extends Move {
  tag: string; // 2-4 words for the answer line
}

function attCell(p: BoardInputs, k: string) {
  const ch = p.attention && !p.attention.empty ? p.attention.channels.find((c) => c.k === k) : undefined;
  if (!ch || ch.empty) return null;
  const me = ch.shares.find((s) => s.me);
  const lead = ch.shares.filter((s) => !s.me).sort((a, b) => b.n - a.n)[0];
  return me && lead ? { ch, me, lead } : null;
}

/** True when the Meta count for this brand is a keyword-search lower bound (retailer ads included). */
/** True when the share-of-attention Meta note says `short`'s count is a keyword-search count (retailer ads included), not a page count. */
export function metaLowerBound(note: string | undefined, short: string): boolean {
  const m = (note ?? "").match(/^(.*?): keyword-search count/);
  return !!m && m[1].split(/, | and /).includes(short);
}

function moveMeta(p: BoardInputs): Draft | null {
  const m = attCell(p, "meta");
  if (!m || m.lead.n < m.me.n * 1.5) return null;
  const x = m.lead.n / Math.max(1, m.me.n);
  const lower = metaLowerBound(m.ch.note, m.lead.short);
  const im = gapImpact(x);
  return {
    id: "meta-volume",
    topic: "meta:volume",
    tag: "Meta creative volume",
    title: `Match ${possessive(m.lead.short)} creative volume on Meta`,
    gap: lower
      ? `${possessive(m.lead.short)} name is on ${times(m.lead.n, Math.max(1, m.me.n))} your active Meta ads (keyword-search count, retailer ads included).`
      : `${m.lead.short} runs ${times(m.lead.n, Math.max(1, m.me.n))} your active Meta ads.`,
    proof: { label: lower ? "Active Meta ads (theirs by keyword search)" : "Active Meta ads", them: `${m.lead.n}`, us: `${m.me.n}`, leader: m.lead.short },
    do: "Set up a weekly creative sprint: new variants per hero product every week, sized for Reels, Stories and Feed; retire ads that stop earning clicks.",
    outcome: `Your active Meta ad count, re-counted here weekly against ${possessive(m.lead.short)} ${m.lead.n}.`,
    timeToImpact: "1-2 weeks",
    effort: "medium",
    impact: im.impact,
    impactBasis: im.basis,
    team: "Performance marketing",
    screen: "ads",
  };
}

function moveGoogle(p: BoardInputs): Draft | null {
  // Same basis as the channel scoreboard (unique creatives in the Transparency
  // Center sample). Brands at the sample cap are level with each other.
  const ch = p.versus && !p.versus.empty ? p.versus.channels.find((c) => c.k === "gads") : undefined;
  if (!ch || ch.empty) return null;
  const mine = ch.cells.find((c) => c.me);
  const top = ch.cells.filter((c) => !c.me && c.v != null).sort((a, b) => (b.v ?? 0) - (a.v ?? 0))[0];
  if (!mine || mine.v == null || !top || top.v == null) return null;
  const us = mine.v;
  const them = top.v;
  if (them < us * 1.3) return null;
  const capped = p.gads && !p.gads.empty ? p.gads.brands.filter((b) => !b.me && b.capped).map((b) => b.short) : [];
  const atCap = capped.length > 1 && capped.includes(top.short);
  const leader = atCap ? `${capped.length} rivals at the cap` : top.short;
  const im = gapImpact(them / Math.max(1, us));
  return {
    id: "google-coverage",
    topic: "gads:coverage",
    tag: "Google Search and Shopping",
    title: "Widen Google Search and Shopping coverage",
    gap: atCap
      ? `${listAnd(capped)} both hit the sample cap of 30 Google ads per platform; you show ${us}.`
      : `${top.short} shows ${times(them, Math.max(1, us))} your Google ad creatives (Search, YouTube, Shopping).`,
    proof: { label: atCap ? "Google ad creatives in sample (capped at 30 per platform)" : "Google ad creatives in sample", them: top.label, us: mine.label, leader },
    do: "Add Shopping feeds for every SKU, and Search ads on category terms where rivals' ads show and yours do not.",
    outcome: "Your Search and Shopping creatives in the Transparency Center sample, re-counted next week.",
    timeToImpact: "1-2 weeks",
    effort: "medium",
    impact: im.impact === "high" ? "medium" : im.impact,
    impactBasis: atCap ? "Medium: rivals sit at the sample cap, so the true gap is unknown" : im.basis,
    team: "Performance marketing",
    screen: "ads",
  };
}

/** Keywords where no tracked brand and no marketplace holds Google's top 3 (and the client is not top 3). */
export function whiteSpaceOf(p: BoardInputs): WhiteSpaceKeyword[] {
  const kw = p.kw && !p.kw.empty ? p.kw : null;
  if (!kw) return [];
  const isMarket = (d: string) => d.toLowerCase().split(".").some((l) => MARKETPLACES.has(l));
  return kw.rows
    .filter((r) => r.group !== "brand" && r.serpTracked && r.opportunity && r.volume != null && r.top3.length)
    .filter((r) => !r.top3.some((t) => t.short || isMarket(t.domain)))
    .sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0))
    .map((r) => ({ keyword: r.keyword, volume: r.volume ?? 0, volumeLabel: r.volumeLabel, holders: r.top3.map((t) => t.domain) }));
}

function moveSeo(ws: WhiteSpaceKeyword[]): Draft | null {
  if (!ws.length) return null;
  const vol = ws.reduce((a, w) => a + w.volume, 0);
  const top = ws[0];
  const im = seoImpact(vol);
  const more = ws.length - 1;
  return {
    id: "category-seo",
    topic: "kw:white-space",
    tag: "open category searches",
    title: more ? `Rank for "${top.keyword}" and ${more} more open searches` : `Rank for "${top.keyword}"`,
    gap: `No tracked brand and no marketplace is in Google's top 3 for ${ws.length === 1 ? `"${top.keyword}"` : `${ws.length} searches`} (${kfmt(vol)} a month); ${top.holders.slice(0, 2).join(" and ")} hold "${top.keyword}".`,
    proof: { label: "Searches a month with no brand in Google's top 3", them: kfmt(vol), us: "0 top-3 spots", leader: "Open" },
    do: `Publish one guide per search (buying guide, comparison or FAQ) with product schema, starting with "${top.keyword}"; the same pages answer the questions shoppers put to AI assistants.`,
    outcome: "Top-3 ranks on these searches on the next page-one capture (benchmark CTR, an estimate, for reach).",
    timeToImpact: "2-3 months",
    effort: "medium",
    impact: im.impact,
    impactBasis: im.basis,
    team: "SEO",
    alsoTeams: ["AI search/GEO"],
    screen: "seo",
  };
}

function moveSocial(p: BoardInputs): Draft | null {
  const wk = p.week && !p.week.empty ? p.week : null;
  const dom = wk?.dominant;
  const me = wk?.brands.find((b) => b.me);
  if (!wk || !dom || dom.me || !me) return null;
  const them = wk.brands.find((b) => b.brand === dom.brand);
  const e = (b: NonNullable<typeof me>) => b.thisWeek.engClean ?? b.thisWeek.eng;
  if (!them || e(them) <= e(me)) return null;
  const fmt = dom.post?.formatLabel.replace(/\s*\(.*\)$/, "").toLowerCase() ?? (them.bestFormat ?? "post");
  const odd = wk.brands.filter((b) => (b.thisWeek.unusual ?? 0) > 0).map((b) => b.short);
  return {
    id: "ig-outlier",
    topic: `ig:rival:${dom.short}`,
    tag: "the winning Instagram format",
    title: `Brief a reply to ${possessive(dom.short)} winning ${fmt}`,
    gap: `${dom.short} got ${times(e(them), Math.max(1, e(me)))} your Instagram likes + comments ${wk.thisWeek.label}${odd.length ? ` (one unusual ${odd[0]} post left out)` : ""}.`,
    proof: { label: `Likes + comments, ${wk.thisWeek.label}`, them: compact(e(them)), us: compact(e(me)), leader: dom.short },
    do: `Take the hook and format of their best ${fmt}, make your own version for your hero product, and test 3 cuts this week.`,
    outcome: "A test of whether their hook lifts your posts above your own median, compared here next week.",
    timeToImpact: "1-2 weeks",
    effort: "low",
    impact: "medium",
    team: "Social",
    screen: "content",
  };
}

function moveStories(p: BoardInputs): Draft | null {
  const st = p.week && !p.week.empty ? p.week.stories : null;
  if (!st || st.empty) return null;
  const me = st.brands.find((b) => b.me);
  const lead = st.brands.filter((b) => !b.me).sort((a, b) => b.n - a.n)[0];
  if (!me || !lead || lead.n < Math.max(3, me.n * 3)) return null;
  return {
    id: "stories-cadence",
    topic: "stories:cadence",
    tag: "Stories cadence",
    title: "Post Stories every day",
    gap: `${lead.short} had ${lead.n} Stories live in the last 24\u00a0h; you had ${me.n}.`,
    proof: { label: "Stories live at capture", them: `${lead.n}`, us: `${me.n}`, leader: lead.short },
    do: "Run a daily Stories plan: product, polls, reposts and a link sticker to your quick-commerce listing.",
    outcome: `Stories live, tracked here weekly: you ${me.n}, ${lead.short} ${lead.n} today.`,
    timeToImpact: "1-2 weeks",
    effort: "low",
    impact: "low",
    team: "Social",
    screen: "content",
  };
}

function moveAi(p: BoardInputs, ai: ShareProxy): Draft | null {
  const eng = (p.eng ?? []).filter((e) => e.of > 0);
  if (ai.empty || !eng.length) return null;
  const weak = [...eng].sort((a, b) => a.pct - b.pct)[0];
  const best = [...eng].sort((a, b) => b.pct - a.pct)[0];
  const me = ai.cells.find((c) => c.me);
  const leadCell = ai.cells.filter((c) => !c.me).sort((a, b) => b.share - a.share)[0];
  if (!me) return null;
  const behind = leadCell && leadCell.share > me.share;
  if (!behind && weak.pct >= 80) return null;
  return {
    id: "ai-answers",
    topic: behind ? "ai:share" : `ai:engine:${weak.name}`,
    tag: "AI answers",
    title: behind ? `Overtake ${leadCell.short} in AI answers` : `Get named in more ${weak.name} answers`,
    gap: behind
      ? `${leadCell.short} takes ${leadCell.share}% of AI-answer mentions; you take ${me.share}%.`
      : `You appear in ${weak.hits} of ${weak.of} ${weak.name} answers vs ${best.hits} of ${best.of} on ${best.name}.`,
    proof: behind
      ? { label: "Share of AI-answer mentions", them: `${leadCell.share}%`, us: `${me.share}%`, leader: leadCell.short }
      : { label: `Answers naming you: on ${best.name} vs on ${weak.name}`, them: `${best.hits}/${best.of}`, us: `${weak.hits}/${weak.of}`, leader: `On ${best.name}`, usLabel: `You on ${weak.name}` },
    do: "Publish comparison and FAQ content the assistants cite (ingredients, nutrition, price per serving), and get listed on the review sites they quote.",
    outcome: behind ? "Your share of AI-answer mentions on the same questions, re-checked weekly." : `${weak.name} answers naming you on the same questions, re-checked weekly (${weak.hits} of ${weak.of} today).`,
    timeToImpact: "4-8 weeks",
    effort: "medium",
    impact: "medium",
    team: "AI search/GEO",
    screen: "ai",
  };
}

function moveShelf(ds: Dataset, f: ShelfFacts, p: BoardInputs): Draft | null {
  if (!f.rows.length) return null;
  const client = ds.brands.find((b) => b.is_client);
  if (!client) return null;
  const slices = f.platforms.length;
  // Untracked listings are named as the Shelf screen names them (brand field, else the title's first word),
  // so a listing with no brand field still counts for its brand.
  const names = new Map<string, string>();
  const holderOf = (r: ShelfRow): string | null => {
    if (r.brand_id) return ds.brands.find((b) => b.id === r.brand_id)?.short ?? null;
    const n = untrackedName(r);
    const k = untrackedKey(n);
    if (!k || n === "Other") return null;
    if (!names.has(k)) names.set(k, n);
    return names.get(k)!;
  };
  let pick: { q: string; ours: number; holder: string; holderN: number; present: number } | null = null;
  for (const q of f.queries) {
    const rows = f.rows.filter((r) => r.query === q);
    const present = new Set(rows.filter((r) => r.brand_id === client.id).map((r) => r.platform)).size;
    if (!present) continue; // not seen in the captured results for this search: see the Shelf tab's option
    const top3 = rows.filter((r) => r.rank <= 3);
    const ours = new Set(top3.filter((r) => r.brand_id === client.id).map((r) => r.platform)).size;
    const holders = new Map<string, Set<string>>();
    for (const r of top3) {
      const h = holderOf(r);
      if (!h || r.brand_id === client.id) continue;
      if (!holders.has(h)) holders.set(h, new Set());
      holders.get(h)!.add(r.platform);
    }
    const [holder, set] = [...holders].sort((a, b) => b[1].size - a[1].size)[0] ?? ["", new Set()];
    if (!holder || set.size <= ours) continue;
    if (!pick || ours < pick.ours || (ours === pick.ours && set.size > pick.holderN)) pick = { q, ours, holder, holderN: set.size, present };
  }
  if (!pick) return null;
  // The same search on Google: when a marketplace page holds #1, the listing is also the SEO target.
  const isMarket = (d: string) => d.toLowerCase().split(".").some((l) => MARKETPLACES.has(l));
  const serp = p.kw && !p.kw.empty ? p.kw.rows.find((r) => r.keyword === pick!.q && r.serpTracked && r.top3[0] && isMarket(r.top3[0].domain)) : undefined;
  const atStake = pick.holderN - pick.ours;
  return {
    id: "shelf-top3",
    topic: `shelf:top3:${pick.q}`,
    tag: "quick-commerce top 3",
    title: `Win a top-3 slot for "${pick.q}" on the apps`,
    gap: `${pick.holder} sits in the top 3 for "${pick.q}" on ${pick.holderN} of ${slices} apps; you are top 3 on ${pick.ours}, though you are listed on ${pick.present}.`,
    proof: { label: `Apps with a top-3 slot for "${pick.q}"`, them: `${pick.holderN} of ${slices}`, us: `${pick.ours} of ${slices}`, leader: pick.holder },
    do: `Fix titles and images for the search term, buy sponsored slots on the quick-commerce apps, and push ratings on the lead SKU.${serp ? ` Do the same on ${serp.top3[0].domain}: its page holds #1 on Google for "${pick.q}" (${serp.volumeLabel} searches a month).` : ""}`,
    outcome: `Top-3 slots for "${pick.q}": ${pick.ours} of ${slices} apps today, re-checked on the next shelf capture.`,
    timeToImpact: "4-6 weeks",
    effort: "medium",
    impact: atStake >= Math.ceil(slices / 2) ? "high" : "medium",
    impactBasis: `${atStake >= Math.ceil(slices / 2) ? "High" : "Medium"}: ${atStake} of ${slices} apps where a rival holds the top 3 and you do not`,
    team: "Quick-commerce/Marketplace",
    screen: "shelf",
  };
}

function moveSpeed(p: BoardInputs): Draft | null {
  const ch = p.versus && !p.versus.empty ? p.versus.channels.find((c) => c.k === "speed") : undefined;
  if (!ch || ch.empty) return null;
  const me = ch.cells.find((c) => c.me);
  const best = ch.cells.filter((c) => !c.me && c.v != null).sort((a, b) => (b.v ?? 0) - (a.v ?? 0))[0];
  if (!me || me.v == null || !best || (best.v ?? 0) - me.v < 10) return null;
  return {
    id: "site-speed",
    topic: "speed",
    tag: "mobile site speed",
    title: "Make the mobile site fast",
    gap: `${best.short} scores ${best.label} on mobile speed; you score ${me.label}.`,
    proof: { label: "Mobile performance score", them: best.label, us: me.label, leader: best.short },
    do: "Compress hero images, defer third-party scripts and cache the product pages.",
    outcome: `A higher mobile speed score on the next lab run (${me.label} today).`,
    timeToImpact: "2-4 weeks",
    effort: "medium",
    impact: "medium",
    team: "Tech/Web",
    screen: "web",
  };
}

/** The first shelf move on a topic family, as a board draft. */
function moveStock(p: BoardInputs): Draft | null {
  const m = p.shelf && !p.shelf.empty ? p.shelf.moves.find((x) => x.topic === "stock") : undefined;
  return m ? { ...m, tag: "out-of-stock listings" } : null;
}

/** Re-enable long-running Google ads that stopped (from the Google ads view). */
function moveReenable(p: BoardInputs): Draft | null {
  const a = p.gads && !p.gads.empty ? p.gads.actions.find((x) => x.topic === "gads:reenable") : undefined;
  if (!a) return null;
  return {
    id: "gads-reenable",
    topic: "gads:reenable",
    tag: "proven Google ads",
    title: a.title,
    gap: a.why,
    proof: a.proof ?? { label: "", them: "", us: "", leader: "" },
    do: a.do,
    outcome: a.outcome,
    timeToImpact: "1-2 weeks",
    effort: a.effort,
    impact: a.impact,
    impactBasis: "High: ads that already ran 90+ days, switched off",
    team: "Performance marketing",
    screen: "ads",
  };
}

/**
 * Prove the protein claim: the Reddit lab-test move, merged with the Google
 * "Tested / certified" hook gap when both exist. Joins the board only when it
 * is high impact and the reputation risk is not low.
 */
function moveProof(p: BoardInputs): Draft | null {
  const r = p.reddit && !p.reddit.empty ? p.reddit : null;
  const hook = p.gads && !p.gads.empty ? p.gads.actions.find((x) => x.topic === "proof:lab-tests") : undefined;
  // the lab-test move when Google copy shows the same gap (two sources), else the strongest Reddit move
  const m = (hook && r?.moves.find((x) => x.topic === "proof:lab-tests" && x.impact === "high")) || r?.moves[0];
  if (!r || !m || m.impact !== "high" || r.risk.level === "low") return null;
  if (m.topic !== "proof:lab-tests" || !hook) return { ...m, tag: m.title.replace(/^(fix|set up|publish|match|guarantee|answer)\s+/i, "").toLowerCase() };
  return {
    ...m,
    id: "proof-protein-claim",
    tag: "proof of the protein claim",
    title: "Prove the protein claim, on pack, in ads and in threads",
    gap: `${m.gap.replace(/\.$/, "")}. On Google: ${hook.why}`,
    do: `${m.do} Use the same proof line in Google ad copy.`,
    outcome: `${m.outcome.replace(/\.$/, "")}; the share of your Google ads with a tested or certified line, re-counted next week.`,
    team: "Community",
    alsoTeams: ["Performance marketing", "Tech/Web"],
    impactBasis: "High: the most-upvoted complaint theme, and a hook rivals use in Google ads",
  };
}

// ---------------------------------------------------------------------------
// strengths, inaction, threat
// ---------------------------------------------------------------------------

function strengthsOf(p: BoardInputs, ai: ShareProxy): BoardFact[] {
  const out: BoardFact[] = [];
  const kw = p.kw && !p.kw.empty ? p.kw : null;
  const kwSrc = kw ? `Google Keyword Planner, captured ${kw.capturedLabel}` : "";
  if (kw) {
    const grow = kw.brandDemand.filter((b) => b.yoy != null && b.volume > 0).sort((a, b) => (b.yoy ?? 0) - (a.yoy ?? 0));
    if (grow[0]?.me && grow.length > 1) out.push({ h: `Your brand search grew ${grow[0].yoyLabel} a year, the fastest of the ${grow.length} brands`, source: kwSrc, screen: "seo", v: grow[0].yoyLabel, label: "Brand search growth, a year", t: `The fastest of the ${grow.length} tracked brands: more people look for you by name.`, icon: "search" });
    const ones = kw.rows.filter((r) => r.group !== "brand" && r.serpTracked && r.clientRank === 1).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    if (ones[0]) out.push({ h: `#1 on Google for "${ones[0].keyword}" (${ones[0].volumeLabel} searches a month)`, source: `Google page one, ${kw.capturedLabel}`, screen: "seo", v: "#1", label: "Google rank, organic", t: `For "${ones[0].keyword}", a search made ${ones[0].volumeLabel} times a month.`, icon: "rank" });
  }
  const sh = p.shelf && !p.shelf.empty ? p.shelf : null;
  if (sh) {
    const sp = sh.socialProof[0];
    if (sp?.me && sh.socialProof.length > 1) out.push({ h: `${sp.reviewsLabel} ratings on the shelf, the most of any tracked brand`, source: shelfSource(sh.capturedLabel), screen: "shelf", v: sp.reviewsLabel, label: "Shopper ratings on the shelf", t: "The most of any tracked brand across the platforms captured.", icon: "rating" });
    const best = [...sh.first3].sort((a, b) => b.clientSlots - a.clientSlots)[0];
    const q = best ? sh.byQuery.find((x) => x.k === best.query) : undefined;
    if (best && best.clientSlots > 0) out.push({ h: `"${best.query}" shelf: ${q ? `${q.clientShare}% share and ` : ""}${best.clientSlots} of ${best.slots} top-3 slots`, source: shelfSource(sh.capturedLabel), screen: "shelf", v: `${best.clientSlots} of ${best.slots}`, label: "Top-3 shelf slots", t: `Of the top-3 slots for "${best.query}" across the apps: the first products a shopper sees.${q ? ` You hold ${q.clientShare}% of all results shown for it.` : ""}`, icon: "shelf" });
  }
  const me = ai.cells.find((c) => c.me);
  if (!ai.empty && me && me.rank === 1) {
    const ch = p.attention && !p.attention.empty ? p.attention.channels.find((c) => c.k === "ai") : undefined;
    const mine = ch?.shares.find((s) => s.me);
    const of = ch?.basis.match(/of (\d+) answers/)?.[1];
    out.push({ h: `Named in ${mine ? mine.n : me.label}${of ? ` of ${of}` : ""} AI answers, more than any rival`, source: "ChatGPT, Perplexity and Gemini answers to shopper questions", screen: "ai", v: `${mine ? mine.n : me.label}${of ? ` of ${of}` : ""}`, label: "AI answers that name you", t: "More than any rival when shoppers ask AI what to buy.", icon: "ai" });
  }
  return out.slice(0, 5);
}

function inactionOf(p: BoardInputs, trend: ShareTrend): BoardFact[] {
  const out: BoardFact[] = [];
  if (trend.peak != null && trend.latest != null && trend.peakMonth && trend.peak - trend.latest >= 3) {
    out.push({ h: `Your search share slipped from ${trend.peak}% (${monthLabel(trend.peakMonth)}) to ${trend.latest}% (${monthLabel(trend.months[trend.months.length - 1])})`, source: "Google Keyword Planner, brand terms", screen: "seo", v: `${trend.latest}%`, label: `Your share of search, ${monthLabel(trend.months[trend.months.length - 1])}`, t: `Down from ${trend.peak}% in ${monthLabel(trend.peakMonth)}.`, icon: "search" });
  }
  const re = p.gads && !p.gads.empty ? p.gads.actions.find((x) => x.topic === "gads:reenable") : undefined;
  if (re?.proof) out.push({ h: `${re.proof.us} Google ads live vs ${re.proof.them} for ${re.proof.leader}; ${re.why.split(";")[0].replace(/\.$/, "")}`, source: "Google Ads Transparency Center sample", screen: "ads", v: `${re.proof.us}`, label: "Your Google ads live, last 7 days", t: `Against ${re.proof.them} for ${re.proof.leader}.`, icon: "ads" });
  const sh = p.shelf && !p.shelf.empty ? p.shelf : null;
  const mine = sh ? sh.stock.filter((s) => s.me) : [];
  if (sh && mine.length) {
    const top = [...mine].sort((a, b) => a.rank - b.rank)[0];
    out.push({ h: `${mine.length} ranked ${mine.length === 1 ? "listing" : "listings"} out of stock at capture, including #${top.rank} for "${top.query}" on ${top.platform}`, source: shelfSource(sh.capturedLabel), screen: "shelf", v: `${mine.length}`, label: `Ranked ${mine.length === 1 ? "listing" : "listings"} out of stock`, t: `Including #${top.rank} for "${top.query}" on ${top.platform}, at capture.`, icon: "stock" });
  }
  return out;
}

function threatOf(p: BoardInputs): BoardThreat | null {
  const v = p.versus && !p.versus.empty ? p.versus : null;
  if (!v) return null;
  const live = v.channels.filter((c) => !c.empty && c.k !== "attention");
  const rivals = (live[0]?.cells ?? []).filter((c) => !c.me);
  type Hit = { label: string; fact: string };
  const score = rivals.map((r) => {
    const close: Hit[] = [];
    const ahead: Hit[] = [];
    for (const c of live) {
      const me = c.cells.find((x) => x.me);
      const them = c.cells.find((x) => x.brand === r.brand);
      if (!me || !them || me.v == null || them.v == null || me.v <= 0) continue;
      if (me.rank === 1 && them.v < me.v && them.v >= me.v * 0.75) close.push({ label: c.label, fact: `${c.label}: ${vsYour(them.label, me.label)}` });
      if (them.rank != null && me.rank != null && them.rank < me.rank && them.v >= me.v * 1.5) ahead.push({ label: c.label, fact: `${c.label}: ${vsYour(them.label, me.label)}` });
    }
    return { r, close, ahead, n: close.length + ahead.length };
  });
  const pick = score.filter((x) => x.close.length && x.ahead.length).sort((a, b) => b.n - a.n)[0];
  if (!pick) return null;
  const facts = [...pick.close.slice(0, 1), ...pick.ahead.slice(0, 1)].map((h) => h.fact);
  const sh = p.shelf && !p.shelf.empty ? p.shelf : null;
  const meS = sh?.brands.find((b) => b.me);
  const themS = sh?.brands.find((b) => b.brand === pick.r.brand);
  let question = `Can you hold ${pick.close[0].label.toLowerCase()} while ${pick.r.short} widens its lead on ${pick.ahead[0].label.toLowerCase()}?`;
  if (meS && themS && meS.discount != null && themS.discount != null && meS.pricePer100g != null && themS.pricePer100g != null) {
    facts.push(`Shelf: ${themS.pricePer100gLabel}, ${themS.discountLabel} vs your ${meS.pricePer100gLabel}, ${meS.discountLabel} (median listing, all searches)`);
    if (themS.pricePer100g > meS.pricePer100g && themS.discount < meS.discount) question = `${pick.r.short} sells at a higher price with less discount. Does your rank depend on discount depth?`;
  }
  return {
    ...strip(pick.r as unknown as Ser),
    h: `${pick.r.short} is close behind where you lead and well ahead where you trail`,
    facts,
    question,
    rule: "The rival within 25% of you on a channel you lead and at 1.5× or more of you on a channel you trail.",
  };
}

/** "HSR Layout, Bengaluru · 22 Dec · top 15 …" -> "Shelf capture, HSR Layout, Bengaluru, 22 Dec". */
function shelfSource(label: string): string {
  return `Shelf capture, ${label.split(":")[0].split(" · ").slice(0, 2).join(", ")}`;
}

function listAnd(xs: string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

const possessive = (s: string) => (/s$/i.test(s) ? `${s}'` : `${s}'s`);

// ---------------------------------------------------------------------------
// builder
// ---------------------------------------------------------------------------

export function buildBoard(ds: Dataset, parts: BoardInputs): BoardView {
  const ser = seriesOf(ds);
  const client = ser.find((s) => s.me);
  if (!client) return emptyBoard();
  const f = shelfFacts(ds);

  const sos = shareOfSearch(ser, parts);
  const trend = sosTrend(ser, parts);
  const voice = voiceCounts(ser, parts);
  const svs = sovVsSos(ser, sos, voice.counts, trend);
  const ai = shareOfAI(ser, parts);
  const shelf = shareOfShelf(ser, parts, f);
  const dc = demandCapture(ser, parts);
  const oe = outExecution(parts);
  const ws = whiteSpaceOf(parts);

  const drafts = [
    moveStock(parts),
    moveReenable(parts),
    moveMeta(parts),
    moveSeo(ws),
    moveShelf(ds, f, parts),
    moveGoogle(parts),
    moveAi(parts, ai),
    moveSocial(parts),
    moveStories(parts),
    moveSpeed(parts),
  ].filter((m): m is Draft => !!m);
  // Proof of the core claim (Reddit + Google copy): joins only when the board
  // already has its own evidence. Added last so it ranks after board moves of
  // the same impact and effort.
  const rep = moveProof(parts);
  if (rep && drafts.length) drafts.push(rep);
  drafts.sort(byPriority);
  const tagOf = new Map(drafts.map((d) => [d.id, d.tag]));
  const top = dedupeMoves(drafts).slice(0, 8) as Draft[];
  const moves: Move[] = top.map(({ tag, ...m }) => {
    void tag;
    return finish(m);
  });

  if (sos.empty && ai.empty && shelf.empty && !top.some((m) => m !== rep)) return emptyBoard();

  // --- the answer (situation, complication, resolution) ---
  const me = svs.find((s) => s.me);
  const sosMe = sos.cells.find((c) => c.me);
  const n = ser.length;
  const ch = trend.clientChange;
  const span = trend.months.length >= 12 ? "a year" : `${trend.months.length} months`;
  const trendBit = ch != null && ch !== 0 ? `, ${ch > 0 ? "up" : "down"} ${Math.abs(ch)} pts (${trend.changeBasis ?? "first vs last month"})` : "";
  const situation = sosMe ? `${client.short} holds ${sosMe.share}% of brand searches, #${sosMe.rank} of ${n}${trendBit}.` : `${client.short} vs ${n - 1} competitors.`;
  const buyer = svs.filter((s) => !s.me && s.excess > 0).sort((a, b) => b.excess - a.excess)[0];
  const changeOf = (brand: string) => trendChange(trend.series.find((x) => x.brand === brand)?.values ?? []);
  const slip = trend.peak != null && trend.latest != null && trend.peakMonth && trend.peak - trend.latest >= 3;
  let complication = "";
  if (slip) complication = `Since ${monthLabel(trend.peakMonth!).split(" ")[0]} your share has slipped from ${trend.peak}% to ${trend.latest}%.`;
  if (buyer && me && me.excess < buyer.excess) {
    complication = `${complication ? `${complication} ` : ""}${buyer.short} has ${buyer.sov}% of the voice on ${buyer.sos}% of searches; you have ${me.sov}% on ${me.sos}% (counts, not spend).`;
  } else if (!complication && oe[0]) {
    complication = `${oe[0].gap}.`;
  }
  const tags = top.slice(0, 3).map((m) => tagOf.get(m.id) ?? m.tag);
  const resolution = tags.length ? `${tags.length === 1 ? "One move" : `${["", "", "Two", "Three"][tags.length]} moves`} first: ${tags.join(", ")}.` : "";
  let line: string;
  const buyerChange = buyer ? changeOf(buyer.brand) : null;
  if (buyer && me && sosMe && ch != null && ch > 0 && me.excess < 0 && buyerChange != null && Math.abs(buyerChange) <= 1) {
    line = `You gained ${ch} pts of search share in ${span} on ${me.sov}% of the voice. ${buyer.short} has ${buyer.sov}% of the voice and held at ${buyer.sos}%.`;
  } else if (buyer && me && sosMe && me.excess < 0) {
    const sovRank = 1 + svs.filter((s) => !s.me && s.sov > me.sov).length;
    const searchBit = sosMe.rank === 1 ? "You lead search" : `You are #${sosMe.rank} in search`;
    line = `${searchBit} on ${me.sov}% of the voice (#${sovRank}). ${buyer.short} has ${buyer.sov}% of the voice on ${buyer.sos}% of searches.`;
  } else if (sosMe && sosMe.rank === 1) {
    line = `You lead search with ${sosMe.share}%. The job now is to defend it where rivals out-execute you.`;
  } else if (sosMe) {
    line = `${sos.leader} leads search; you hold ${sosMe.share}%. Here is where to take share.`;
  } else line = situation;

  // --- KPIs tracked weekly ---
  const kpis: BoardKpi[] = [];
  const bench = (mine: number, lead: number, unit: string): Pick<BoardKpi, "benchmarkLabel" | "target"> => {
    if (mine > lead) return { benchmarkLabel: "Next best", target: `Hold ${fmtN(mine)}${unit} or more` };
    if (mine === lead) return { benchmarkLabel: "Level with", target: "Pull ahead" };
    return { benchmarkLabel: "Leader", target: `${fmtN(mine + (lead - mine) / 2)}${unit} (half the gap)` };
  };
  const kpiFrom = (label: string, p: ShareProxy, screen: BoardKpi["screen"]) => {
    if (p.empty) return;
    const mine = p.cells.find((c) => c.me);
    const lead = p.cells.filter((c) => !c.me).sort((a, b) => b.share - a.share)[0];
    if (mine && lead) kpis.push({ label, current: mine.label, leader: `${lead.label} (${lead.short})`, direction: "up", screen, ...bench(mine.share, lead.share, "%") });
  };
  kpiFrom("Share of search", sos, "seo");
  if (me) {
    const lead = svs.filter((s) => !s.me).sort((a, b) => b.sov - a.sov)[0];
    if (lead) kpis.push({ label: "Share of voice (counts)", current: `${me.sov}%`, leader: `${lead.sov}% (${lead.short})`, direction: "up", screen: "ads", ...bench(me.sov, lead.sov, "%") });
  }
  kpiFrom("Share of AI mentions", ai, "ai");
  kpiFrom("Share of shelf", shelf, "shelf");
  if (!dc.empty) {
    kpis.push({
      label: "Category searches reached (est.)",
      current: `${dc.clientReachShare}%`,
      leader: dc.best ? `${dc.best.share}% (${dc.best.short})` : "n/a",
      direction: "up",
      screen: "seo",
      ...(dc.best ? bench(dc.clientReachShare, dc.best.share, "%") : {}),
    });
  }
  const wk = parts.week && !parts.week.empty ? parts.week : null;
  if (wk) {
    const e = (b: (typeof wk.brands)[number]) => b.thisWeek.engClean ?? b.thisWeek.eng;
    const mine = wk.brands.find((b) => b.me);
    const lead = wk.brands.filter((b) => !b.me).sort((a, b) => e(b) - e(a))[0];
    const odd = wk.brands.some((b) => (b.thisWeek.unusual ?? 0) > 0);
    if (mine && lead)
      kpis.push({
        label: `Instagram likes + comments, ${wk.thisWeek.label}${odd ? " (unusual posts left out)" : ""}`,
        current: compact(e(mine)),
        leader: `${compact(e(lead))} (${lead.short})`,
        direction: "up",
        screen: "content",
        ...(e(mine) > e(lead) ? { benchmarkLabel: "Next best" as const, target: "Hold the lead" } : { benchmarkLabel: "Leader" as const, target: `${compact(Math.round(e(mine) + (e(lead) - e(mine)) / 2))} (half the gap)` }),
      });
  }

  const notes = [
    "Les Binet links share of search to future market share. Brand-term searches from Google Keyword Planner: a proxy, not market share.",
    voice.basis,
    "Excess share of voice = share of voice minus share of search. Binet & Field link excess share of voice (spend) to growth; we only see counts, so read the chart as a question, not a forecast.",
    trend.changeBasis ? `Search-share change = ${trend.changeBasis}, so one unusual month does not set the trend.` : "",
    dc.empty ? "" : dc.ctrNote,
    shelf.empty ? "" : "Share of shelf = physical availability online (Byron Sharp); share of search = mental availability.",
    kpis.length ? `KPI targets are proposals (half the gap to the leader, or hold the lead), not forecasts. Re-checked weekly; data as of ${dayMonYear(ds.asOf)}.` : "",
    ws.length ? `Open searches = tracked keywords where no tracked brand and no marketplace is in Google's top 3 (and you are not either).` : "",
  ].filter(Boolean);
  const sources = [
    parts.kw && !parts.kw.empty ? parts.kw.source : "",
    "Meta Ad Library, Google Ads Transparency Center, Instagram, AI assistants",
    f.rows.length ? `${f.platforms.join(", ")} search results, ${f.rows[0].location}` : "",
  ].filter(Boolean);

  const wsVol = ws.reduce((a, w) => a + w.volume, 0);
  return {
    empty: false,
    answer: { situation, complication, resolution, line },
    marketShare: { shareOfSearch: sos, sosTrend: trend, sovVsSos: svs, sovBasis: voice.basis, shareOfAI: ai, shareOfShelf: shelf },
    demandCapture: dc,
    outExecution: oe,
    moves,
    kpis,
    notes,
    source: sources.join("; "),
    strengths: strengthsOf(parts, ai),
    whiteSpace: { keywords: ws, volume: wsVol, volumeLabel: kfmt(wsVol), rule: "No tracked brand and no marketplace in Google's top 3; you are not top 3 either." },
    inaction: inactionOf(parts, trend),
    threat: threatOf(parts),
  };
}

/** 36.5 -> "37", 3.3 -> "3.3". */
function fmtN(v: number): string {
  return v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
}
