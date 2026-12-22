import type {
  BoardKpi,
  BoardView,
  BrandSeries,
  Dashboard,
  DemandCapture,
  Level,
  Move,
  OutExecution,
  ProxyCell,
  ShareProxy,
  ShareTrend,
  SourceTag,
  SovVsSos,
} from "@/lib/model/dashboard";
import type { Dataset, ShelfRow } from "@/lib/model/rows";
import { sortedBrands } from "./competitors";
import { kfmt } from "./format";
import { brandColorMap } from "./palette";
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
  "Reach is an estimate: keyword volume x a typical benchmark organic CTR by position (#1 28%, #2 15%, #3 10%), not measured for these keywords. Only keywords with page-one data count.";

/** Excess share of voice within +/- this many points reads as "in balance". */
const ESOV_BAND = 5;

function emptyProxy(k: ShareProxy["k"], label: string): ShareProxy {
  return { k, label, basis: "", source: "measured", cells: [], leader: "", clientShare: 0, empty: true };
}

export function emptyBoard(): BoardView {
  return {
    empty: true,
    answer: { situation: "", complication: "", resolution: "", line: "" },
    marketShare: {
      shareOfSearch: emptyProxy("search", "Share of Search"),
      sosTrend: { months: [], series: [], clientChange: null, clientChangeLabel: "n/a" },
      sovVsSos: [],
      sovBasis: "",
      shareOfAI: emptyProxy("ai", "Share of AI answers"),
      shareOfShelf: emptyProxy("shelf", "Share of Shelf"),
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

const levelN: Record<Level, number> = { low: 1, medium: 2, high: 3 };

// ---------------------------------------------------------------------------
// market share proxies
// ---------------------------------------------------------------------------

function shareOfSearch(ser: Ser[], p: BoardInputs): ShareProxy {
  const bd = p.kw && !p.kw.empty ? p.kw.brandDemand : [];
  const vols = ser.map((s) => bd.find((b) => b.brand === s.brand)?.volume ?? 0);
  const total = vols.reduce((a, b) => a + b, 0);
  return proxy(
    "search",
    "Share of Search",
    `Monthly Google searches for each brand's name and product terms (${kfmt(total)} in all). A leading indicator of market share.`,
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
  const change = cv.length >= 2 ? cv[cv.length - 1] - cv[0] : null;
  return { months, series, clientChange: change, clientChangeLabel: change == null ? "n/a" : signed(change) };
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
  const basis = parts.length ? `Share of voice = ${parts.join(" + ")}. Counts, not spend: no ad spend is public.` : "";
  return { counts, basis, parts };
}

function sovVsSos(ser: Ser[], sos: ShareProxy, voice: number[]): SovVsSos[] {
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
    const quadrantLabel = { investing: "Buying growth", efficient: "In balance", "at-risk": "Share at risk", "under-investing": "Under-voiced" }[quadrant];
    return { ...strip(s), sov: sov[i], sos: sh, excess, excessLabel: signed(excess), quadrant, quadrantLabel };
  });
}

function shareOfAI(ser: Ser[], p: BoardInputs): ShareProxy {
  const ch = p.attention && !p.attention.empty ? p.attention.channels.find((c) => c.k === "ai") : undefined;
  if (!ch || ch.empty) return emptyProxy("ai", "Share of AI answers");
  // the attention channel's shares (largest-remainder rounded there), so both screens show one number
  const pcts = ser.map((s) => ch.shares.find((x) => x.brand === s.brand)?.pct ?? 0);
  return proxy("ai", "Share of AI answers", `Share of brand mentions in AI answers. ${ch.basis}.`, ch.source, ser, pcts, pcts.every((x) => x === 0));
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
  const label = "Share of Shelf";
  if (!f.rows.length) return emptyProxy("shelf", label);
  const view = p.shelf && !p.shelf.empty ? p.shelf : null;
  const positions = ser.map((s) => f.rows.filter((r) => r.brand_id && f.idToName.get(r.brand_id) === s.brand).length);
  const shares = view
    ? ser.map((s) => view.brands.find((b) => b.brand === s.brand)?.share ?? 0)
    : positions.map((n) => Math.round((n / f.rows.length) * 100));
  const others = Math.max(0, 100 - shares.reduce((a, b) => a + b, 0));
  const basis = `Share of the top-${f.topN} search positions on ${f.platforms.length} apps x ${f.queries.length} searches (${f.rows.length} positions); ${others}% sit with brands not tracked here. Physical availability online.`;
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

function moveMeta(p: BoardInputs): Draft | null {
  const m = attCell(p, "meta");
  if (!m || m.lead.n < m.me.n * 1.5) return null;
  return {
    id: "meta-volume",
    tag: "Meta creative volume",
    title: `Match ${m.lead.short}'s creative volume on Meta`,
    gap: `${m.lead.short} runs ${times(m.lead.n, Math.max(1, m.me.n))} your active Meta ads: more variants, more reach, faster learning.`,
    proof: { label: "Active Meta ads", them: `${m.lead.n}`, us: `${m.me.n}`, leader: m.lead.short },
    do: "Set up a weekly creative sprint: new variants per hero product every week, sized for Reels, Stories and Feed; retire fatigued ads.",
    outcome: "Closes the share-of-voice gap that tends to lead share of search (Binet & Field: excess share of voice).",
    timeToImpact: "2-4 weeks",
    effort: "medium",
    impact: "high",
    team: "Performance marketing",
    screen: "ads",
  };
}

function moveGoogle(p: BoardInputs): Draft | null {
  // Same basis as the channel scoreboard (unique creatives in the Transparency
  // Center sample), so the Overview shows one Google ads number per brand.
  const ch = p.versus && !p.versus.empty ? p.versus.channels.find((c) => c.k === "gads") : undefined;
  if (!ch || ch.empty) return null;
  const mine = ch.cells.find((c) => c.me);
  const top = ch.cells.filter((c) => !c.me && c.v != null).sort((a, b) => (b.v ?? 0) - (a.v ?? 0))[0];
  if (!mine || mine.v == null || !top || top.v == null) return null;
  const us = mine.v;
  const them = top.v;
  const leader = top.short;
  if (them < us * 1.3) return null;
  return {
    id: "google-coverage",
    tag: "Google Search and Shopping",
    title: "Widen Google Search and Shopping coverage",
    gap: `${leader} shows ${times(them, Math.max(1, us))} your Google ad creatives (Search, YouTube, Shopping).`,
    proof: { label: "Google ad creatives in sample", them: top.label, us: mine.label, leader },
    do: "Add Shopping feeds for every SKU, and Search ads on category terms where rivals bid and you do not.",
    outcome: "More of the high-intent category searches land on your listings, not a rival's.",
    timeToImpact: "2-4 weeks",
    effort: "medium",
    impact: "medium",
    team: "Performance marketing",
    screen: "ads",
  };
}

function moveSeo(dc: DemandCapture): Draft | null {
  const top = dc.missed[0];
  if (!top) return null;
  const more = dc.missed.slice(1, 3).map((m) => `"${m.keyword}"`);
  return {
    id: "category-seo",
    tag: "category search",
    title: `Rank top 3 for "${top.keyword}"`,
    gap: `${top.volumeLabel} searches a month${top.holder ? `; ${top.holder} holds #1` : ""}. You are not in the top 3${more.length ? `, nor for ${more.join(" or ")}` : ""}.`,
    proof: { label: "Searches a month: top 5 you miss vs what you reach now (est.)", them: kfmt(dc.missed.reduce((a, m) => a + m.volume, 0)), us: dc.clientReachLabel, leader: "Missed" },
    do: `Build a category page and buying guide for "${top.keyword}" with product schema, FAQs and links from your best sellers.`,
    outcome: "A top-3 rank captures part of these searches (benchmark CTR, estimate).",
    timeToImpact: "2-3 months",
    effort: "medium",
    impact: "high",
    team: "SEO",
    screen: "seo",
  };
}

function moveSocial(p: BoardInputs): Draft | null {
  const wk = p.week && !p.week.empty ? p.week : null;
  const dom = wk?.dominant;
  const me = wk?.brands.find((b) => b.me);
  if (!wk || !dom || dom.me || !me) return null;
  const them = wk.brands.find((b) => b.brand === dom.brand);
  if (!them || them.thisWeek.eng <= me.thisWeek.eng) return null;
  const fmt = dom.post?.formatLabel.replace(/\s*\(.*\)$/, "").toLowerCase() ?? (them.bestFormat ?? "post");
  return {
    id: "ig-outlier",
    tag: "the winning Instagram format",
    title: `Brief a reply to ${dom.short}'s winning ${fmt}`,
    gap: `${dom.short} got ${times(them.thisWeek.eng, Math.max(1, me.thisWeek.eng))} your Instagram engagement ${wk.thisWeek.label}.`,
    proof: { label: `Likes + comments, ${wk.thisWeek.label}`, them: compact(them.thisWeek.eng), us: compact(me.thisWeek.eng), leader: dom.short },
    do: `Take the hook and format of their outlier ${fmt}, make your own version for your hero product, and test 3 cuts this week.`,
    outcome: "More engagement per post; outliers are where share of attention moves fastest.",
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
    tag: "Stories cadence",
    title: "Post Stories every day",
    gap: `${lead.short} had ${lead.n} Stories live in the last 24 h; you had ${me.n}.`,
    proof: { label: "Stories live at capture", them: `${lead.n}`, us: `${me.n}`, leader: lead.short },
    do: "Run a daily Stories plan: product, polls, reposts and a link sticker to your quick-commerce listing.",
    outcome: "Keeps you top of mind for followers between posts.",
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
    tag: "AI answers",
    title: behind ? `Overtake ${leadCell.short} in AI answers` : `Get named in more ${weak.name} answers`,
    gap: behind
      ? `${leadCell.short} takes ${leadCell.share}% of AI-answer mentions; you take ${me.share}%.`
      : `You appear in ${weak.hits} of ${weak.of} ${weak.name} answers, vs ${best.pct}% on ${best.name}.`,
    proof: behind
      ? { label: "Share of AI-answer mentions", them: `${leadCell.share}%`, us: `${me.share}%`, leader: leadCell.short }
      : { label: `Answers naming you, ${weak.name} vs ${best.name}`, them: `${best.pct}%`, us: `${weak.pct}%`, leader: best.name },
    do: "Publish comparison and FAQ content the assistants cite (ingredients, nutrition, price per serving), and get listed on the review sites they quote.",
    outcome: "More AI answers that name you when shoppers ask what to buy.",
    timeToImpact: "4-8 weeks",
    effort: "medium",
    impact: "medium",
    team: "AI search/GEO",
    screen: "ai",
  };
}

function moveShelf(ds: Dataset, f: ShelfFacts): Draft | null {
  if (!f.rows.length) return null;
  const client = ds.brands.find((b) => b.is_client);
  if (!client) return null;
  const slices = f.platforms.length;
  const holderOf = (r: ShelfRow) => (r.brand_id ? ds.brands.find((b) => b.id === r.brand_id)?.short ?? null : r.brand_raw?.trim() || null);
  let pick: { q: string; ours: number; holder: string; holderN: number; present: number } | null = null;
  for (const q of f.queries) {
    const rows = f.rows.filter((r) => r.query === q);
    const present = new Set(rows.filter((r) => r.brand_id === client.id).map((r) => r.platform)).size;
    if (!present) continue; // the client does not sell into this search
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
  return {
    id: "shelf-top3",
    tag: "quick-commerce top 3",
    title: `Win a top-3 slot for "${pick.q}" on the apps`,
    gap: `${pick.holder} sits in the top 3 for "${pick.q}" on ${pick.holderN} of ${slices} apps; you are top 3 on ${pick.ours}, though you are listed on ${pick.present}.`,
    proof: { label: `Apps with a top-3 slot for "${pick.q}"`, them: `${pick.holderN} of ${slices}`, us: `${pick.ours} of ${slices}`, leader: pick.holder },
    do: "Fix titles and images for the search term, buy sponsored slots on the quick-commerce apps, and push ratings on the lead SKU.",
    outcome: "Higher rank where the basket is built; physical availability online (Sharp).",
    timeToImpact: "4-6 weeks",
    effort: "medium",
    impact: "high",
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
    tag: "mobile site speed",
    title: "Make the mobile site fast",
    gap: `${best.short} scores ${best.label} on mobile speed; you score ${me.label}.`,
    proof: { label: "Mobile performance score", them: best.label, us: me.label, leader: best.short },
    do: "Compress hero images, defer third-party scripts and cache the product pages.",
    outcome: "Faster load time on mobile, fewer visitors lost before the page shows.",
    timeToImpact: "2-4 weeks",
    effort: "medium",
    impact: "medium",
    team: "Tech/Web",
    screen: "web",
  };
}

function moveReddit(p: BoardInputs): Draft | null {
  const r = p.reddit && !p.reddit.empty ? p.reddit : null;
  const m = r?.moves[0];
  if (!r || !m || m.impact !== "high" || r.risk.level === "low") return null;
  return { ...m, tag: m.title.replace(/^(fix|set up|publish)\s+/i, "").toLowerCase() };
}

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
  const svs = sovVsSos(ser, sos, voice.counts);
  const ai = shareOfAI(ser, parts);
  const shelf = shareOfShelf(ser, parts, f);
  const dc = demandCapture(ser, parts);
  const oe = outExecution(parts);

  const drafts = [moveMeta(parts), moveSeo(dc), moveShelf(ds, f), moveGoogle(parts), moveAi(parts, ai), moveSocial(parts), moveStories(parts), moveSpeed(parts)].filter(
    (m): m is Draft => !!m,
  );
  // Reddit reputation: the strongest consumer-pulse move joins the board only
  // when it is high impact and the board already has its own evidence. Added
  // last so it ranks after board moves of the same impact and effort.
  const rep = moveReddit(parts);
  if (rep && drafts.length) drafts.push(rep);
  drafts.sort((a, b) => levelN[b.impact] - levelN[a.impact] || levelN[a.effort] - levelN[b.effort]);
  const top = drafts.slice(0, 8);
  const moves: Move[] = top.map(({ tag, ...m }) => {
    void tag;
    return m;
  });

  if (sos.empty && ai.empty && shelf.empty && !top.some((m) => m !== rep)) return emptyBoard();

  // --- the answer (situation, complication, resolution) ---
  const me = svs.find((s) => s.me);
  const sosMe = sos.cells.find((c) => c.me);
  const n = ser.length;
  const trendBit = trend.clientChange != null && trend.clientChange !== 0 ? `, ${trend.clientChange > 0 ? "up" : "down"} ${Math.abs(trend.clientChange)} pts in ${trend.months.length} months` : "";
  const situation = sosMe ? `${client.short} holds ${sosMe.share}% of brand searches, #${sosMe.rank} of ${n}${trendBit}.` : `${client.short} vs ${n - 1} competitors.`;
  const buyer = svs.filter((s) => !s.me && s.excess > 0).sort((a, b) => b.excess - a.excess)[0];
  let complication = "";
  if (buyer && me && me.excess < buyer.excess) {
    complication = `${buyer.short} takes ${buyer.sov}% of the voice on ${buyer.sos}% of searches; you take ${me.sov}% on ${me.sos}%. Voice tends to lead share.`;
  } else if (oe[0]) {
    complication = `${oe[0].gap}.`;
  }
  const tags = top.slice(0, 3).map((m) => m.tag);
  const resolution = tags.length ? `${tags.length === 1 ? "One move" : `${["", "", "Two", "Three"][tags.length]} moves`} first: ${tags.join(", ")}.` : "";
  let line: string;
  if (buyer && me && sosMe && me.excess < 0) {
    const sovRank = 1 + svs.filter((s) => !s.me && s.sov > me.sov).length;
    const searchBit = sosMe.rank === 1 ? "You lead search" : `You are #${sosMe.rank} in search`;
    const voiceBit = sovRank > sosMe.rank ? `#${sovRank} in voice` : `only ${me.sov}% of the voice`;
    line = `${searchBit} but ${voiceBit}: ${buyer.short} is buying the growth.`;
  } else if (sosMe && sosMe.rank === 1) {
    line = `You lead search with ${sosMe.share}%. The job now is to defend it where rivals out-execute you.`;
  } else if (sosMe) {
    line = `${sos.leader} leads search; you hold ${sosMe.share}%. Here is where to take share.`;
  } else line = situation;

  // --- KPIs tracked weekly ---
  const kpis: BoardKpi[] = [];
  const kpiFrom = (label: string, p: ShareProxy, screen: BoardKpi["screen"]) => {
    if (p.empty) return;
    const mine = p.cells.find((c) => c.me);
    const lead = p.cells.filter((c) => !c.me).sort((a, b) => b.share - a.share)[0];
    if (mine && lead) kpis.push({ label, current: mine.label, leader: `${lead.label} (${lead.short})`, direction: "up", screen });
  };
  kpiFrom("Share of Search", sos, "seo");
  if (me) {
    const lead = svs.filter((s) => !s.me).sort((a, b) => b.sov - a.sov)[0];
    if (lead) kpis.push({ label: "Share of Voice (counts)", current: `${me.sov}%`, leader: `${lead.sov}% (${lead.short})`, direction: "up", screen: "ads" });
  }
  kpiFrom("Share of AI answers", ai, "ai");
  kpiFrom("Share of Shelf", shelf, "shelf");
  if (!dc.empty) {
    kpis.push({
      label: "Category searches reached (est.)",
      current: `${dc.clientReachShare}%`,
      leader: dc.best ? `${dc.best.share}% (${dc.best.short})` : "n/a",
      direction: "up",
      screen: "seo",
    });
  }
  const wk = parts.week && !parts.week.empty ? parts.week : null;
  if (wk) {
    const mine = wk.brands.find((b) => b.me);
    const lead = wk.brands.filter((b) => !b.me).sort((a, b) => b.thisWeek.eng - a.thisWeek.eng)[0];
    if (mine && lead) kpis.push({ label: `Instagram engagement, ${wk.thisWeek.label}`, current: compact(mine.thisWeek.eng), leader: `${compact(lead.thisWeek.eng)} (${lead.short})`, direction: "up", screen: "content" });
  }

  const notes = [
    "Share of Search is a leading indicator of market share (Les Binet). Brand-term searches from Google Keyword Planner.",
    voice.basis,
    "Excess share of voice = share of voice minus share of search (standing in for market share). Positive tends to grow share (Binet & Field).",
    dc.empty ? "" : dc.ctrNote,
    shelf.empty ? "" : "Share of Shelf = physical availability online (Byron Sharp); Share of Search = mental availability.",
  ].filter(Boolean);
  const sources = [
    parts.kw && !parts.kw.empty ? parts.kw.source : "",
    "Meta Ad Library, Google Ads Transparency Center, Instagram, AI assistants",
    f.rows.length ? `${f.platforms.join(", ")} search results, ${f.rows[0].location}` : "",
  ].filter(Boolean);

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
  };
}
