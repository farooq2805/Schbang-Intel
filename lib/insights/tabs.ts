import type {
  Action,
  Dashboard,
  DeepLink,
  Fix,
  Level,
  Move,
  SchbangTeam,
  TabKey,
  TabVerdict,
  VersusChannel,
  VersusChannelKey,
  VersusEdge,
} from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";

/**
 * The consulting pattern on every tab: a dark "So what" verdict at the top
 * (one headline: how the client stands vs the leader, with the proof number
 * and the client's rank) and two or three "Moves from this tab" at the bottom
 * (gap -> do -> outcome, effort / impact, the Schbang team that runs it).
 *
 * Built only from the other computed views (versus, week, gads, kw, site,
 * AI, influencers): no recomputation, no new numbers. Pure: no I/O, no clock;
 * brand names come from the views, which come from the dataset. Outcomes are
 * searches, rank, share or load time; never rupees.
 */

/** The already-built views buildTabs reads. */
export type TabsInputs = Pick<
  Dashboard,
  | "board"
  | "versus"
  | "shelf"
  | "kw"
  | "week"
  | "seo"
  | "gads"
  | "site"
  | "attention"
  | "eng"
  | "lost"
  | "aiN"
  | "inflRows"
  | "inflStats"
  | "goodFit"
> &
  Partial<Pick<Dashboard, "reddit">>;

const MAX_MOVES = 3;

type Tone = TabVerdict["tone"];

const TEAM_BY_CHANNEL: Record<VersusChannelKey, SchbangTeam> = {
  instagram: "Social",
  meta: "Performance marketing",
  gads: "Performance marketing",
  organic: "SEO",
  branded: "SEO",
  ai: "AI search/GEO",
  speed: "Tech/Web",
  attention: "Social",
};

/** Time to impact per channel for rival-edge moves; matches the Overview's moves on the same channel. */
const TIME_BY_CHANNEL: Record<VersusChannelKey, string> = {
  instagram: "1-2 weeks",
  meta: "2-4 weeks",
  gads: "2-4 weeks",
  organic: "2-3 months",
  branded: "2-3 months",
  ai: "4-8 weeks",
  speed: "2-4 weeks",
  attention: "4-8 weeks",
};

/** How long a move takes to show, from its effort (a planning convention, not a forecast). */
export function timeFor(effort: Level): string {
  return effort === "low" ? "2-4 weeks" : effort === "medium" ? "4-8 weeks" : "1 quarter";
}

/** "True Elements'" / "RiteBite's". */
export function possessive(name: string): string {
  return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

export function slug(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** "7.3x" when a is clearly bigger than b, else "". */
export function times(a: number | null | undefined, b: number | null | undefined): string {
  if (a == null || b == null || !(a > 0) || !(b > 0) || a <= b) return "";
  const x = a / b;
  if (x < 1.1) return "";
  return `${x >= 10 ? Math.round(x) : Math.round(x * 10) / 10}x`;
}

/** Good when #1, warn in the top half, bad below; neutral without a rank. */
export function toneFor(rank: number | null | undefined, n: number): Tone {
  if (rank == null || !n) return "neutral";
  if (rank === 1) return "good";
  return rank <= Math.ceil(n / 2) ? "warn" : "bad";
}

/** The client's brand name, from any view that marks it. */
function clientName(parts: TabsInputs): string {
  return parts.versus.channels.flatMap((c) => c.cells).find((x) => x.me)?.brand ?? parts.week.brands.find((b) => b.me)?.brand ?? "";
}

function ch(parts: TabsInputs, k: VersusChannelKey): VersusChannel | null {
  const c = parts.versus.channels.find((x) => x.k === k);
  return c && !c.empty ? c : null;
}

function ranked(c: VersusChannel): number {
  return c.cells.filter((x) => x.rank != null).length;
}

/** The leader's cell (first rank-1 cell that is not the client), or null. */
function leaderCell(c: VersusChannel) {
  return c.cells.find((x) => x.winner && !x.me) ?? c.cells.find((x) => x.rank === 1 && !x.me) ?? null;
}

function clientCell(c: VersusChannel) {
  return c.cells.find((x) => x.me) ?? null;
}

/**
 * One-line verdict for a versus channel:
 * "Whole Truth leads Meta ads: 754 active ads vs your 103 (7.3x). You rank #4 of 5."
 * or "You lead AI answers: 15 answers, #1 of 5. Next: Whole Truth, 12 answers."
 */
export function channelLine(c: VersusChannel): string {
  const me = clientCell(c);
  const n = ranked(c);
  if (!me) return "";
  if (c.clientRank === 1) {
    const next = c.cells.filter((x) => !x.me && x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0];
    const tie = next && next.rank === 1 ? ` (tied with ${c.cells.filter((x) => !x.me && x.rank === 1).map((x) => x.short).join(", ")})` : "";
    return `You lead ${c.label}: ${me.label}, #1 of ${n}${tie}.${next && !tie ? ` Next: ${next.short}, ${next.label}.` : ""}`;
  }
  const lead = leaderCell(c);
  if (!lead) return `${c.label}: you have ${me.label}.`;
  const x = c.higherIsBetter ? times(lead.v, me.v) : times(me.v, lead.v);
  return `${lead.short} leads ${c.label}: ${lead.label} vs your ${me.label}${x ? ` (${x} yours)` : ""}. You rank #${c.clientRank ?? "-"} of ${n}.`;
}

function proofOf(c: VersusChannel | null): Move["proof"] {
  if (!c) return { label: "", them: "", us: "", leader: "" };
  const lead = c.clientRank === 1 ? c.cells.filter((x) => !x.me && x.rank != null).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99))[0] : leaderCell(c);
  return { label: c.label, them: lead?.label ?? "", us: clientCell(c)?.label ?? "", leader: lead?.short ?? "" };
}

function fromAction(a: Action, screen: DeepLink, team: SchbangTeam, proof: Move["proof"]): Move {
  return {
    id: `${screen}-${slug(a.title)}`,
    title: a.title,
    gap: a.why,
    proof,
    do: a.do,
    outcome: a.outcome,
    timeToImpact: timeFor(a.effort),
    effort: a.effort,
    impact: a.impact,
    team,
    screen,
  };
}

function fromFix(f: Fix, proof: Move["proof"]): Move {
  return {
    id: `web-${slug(f.title)}`,
    title: f.title,
    gap: f.evidence,
    proof,
    do: f.do,
    outcome: f.outcome,
    timeToImpact: timeFor(f.effort),
    effort: f.effort,
    impact: f.impact,
    team: "Tech/Web",
    screen: "web",
  };
}

function fromEdge(e: VersusEdge, screen: DeepLink, channelLabel = ""): Move {
  return {
    id: `${screen}-${slug(e.short)}-${e.channel}`,
    title: channelLabel ? `Close the gap with ${e.short} on ${channelLabel}` : `Close the gap with ${e.short}`,
    gap: e.why || e.title,
    proof: { label: e.proof.label, them: e.proof.them, us: e.proof.us, leader: e.short },
    do: e.do,
    outcome: e.outcome,
    timeToImpact: TIME_BY_CHANNEL[e.channel],
    effort: "medium",
    impact: "high",
    team: TEAM_BY_CHANNEL[e.channel],
    screen,
  };
}

const IMPACT_N: Record<Level, number> = { low: 1, medium: 2, high: 3 };

/** Board moves for this screen first, then the tab's own; deduped, highest impact / lowest effort first, max 3. */
function pickMoves(parts: TabsInputs, screen: DeepLink, own: Move[]): Move[] {
  const fromBoard = parts.board.moves.filter((m) => m.screen === screen);
  const seen = new Set<string>();
  const out: Move[] = [];
  for (const m of [...fromBoard, ...own]) {
    const key = m.id || m.title;
    if (seen.has(key) || seen.has(m.title)) continue;
    seen.add(key);
    seen.add(m.title);
    out.push(m);
  }
  const board = out.slice(0, fromBoard.length);
  const rest = out
    .slice(fromBoard.length)
    .map((m, i) => ({ m, i }))
    .sort((a, b) => IMPACT_N[b.m.impact] - IMPACT_N[a.m.impact] || IMPACT_N[a.m.effort] - IMPACT_N[b.m.effort] || a.i - b.i)
    .map((x) => x.m);
  return [...board, ...rest].slice(0, MAX_MOVES);
}

// ---------------------------------------------------------------------------
// Per tab
// ---------------------------------------------------------------------------

function contentTab(parts: TabsInputs): TabVerdict | null {
  const w = parts.week;
  const c = ch(parts, "instagram");
  if (w.empty && !c) return null;
  const me = w.brands.find((b) => b.me);
  const n = w.brands.length;
  const dom = w.dominant;
  let headline = c ? channelLine(c) : w.headline.title;
  if (!c && dom && !dom.me && me) {
    const share = dom.stats.find((x) => /share/i.test(x.l))?.v;
    headline = `${dom.short} owned the week on Instagram${share ? ` with ${share} of engagement` : ""}. You rank #${me.rank} of ${n}.`;
  }
  const lead = w.formats.find((f) => !f.me && f.winner);
  const sub = [
    me ? `You: ${me.thisWeek.posts} posts, ${Math.round(me.thisWeek.eng).toLocaleString("en-IN")} likes + comments (${me.wowLabel.eng} vs last week).` : "",
    dom && !dom.me ? `${dom.short} did it with ${dom.stats.find((x) => /own posts/i.test(x.l))?.v ?? "few"} own ${dom.stats.find((x) => /own posts/i.test(x.l))?.v === "1" ? "post" : "posts"}.` : "",
    lead ? `Rivals' best format: ${lead.cells.find((x) => x.k === lead.winner)?.label.toLowerCase() ?? lead.winner}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const proof = proofOf(c);
  const own = w.actions.map((a) => fromAction(a, "content", "Social", proof));
  const edge = parts.versus.edges.find((e) => e.channel === "instagram");
  if (edge && own.length < MAX_MOVES) own.push(fromEdge(edge, "content"));
  // What shoppers say on Reddit: its strongest move competes with the Instagram ones.
  const rep = parts.reddit && !parts.reddit.empty ? parts.reddit.moves[0] : undefined;
  if (rep) own.push(rep);
  return { headline, sub, tone: toneFor(me?.rank ?? c?.clientRank, n), moves: pickMoves(parts, "content", own) };
}

function adsTab(parts: TabsInputs): TabVerdict | null {
  const meta = ch(parts, "meta");
  const gads = ch(parts, "gads");
  if (!meta && !gads) return null;
  const main = meta ?? gads!;
  const other = meta && gads ? gads : null;
  const live = parts.gads.empty ? null : parts.gads.stats[0];
  const sub = [other ? channelLine(other) : "", live ? `${live.l}: you ${live.v}, ${live.s}.` : ""].filter(Boolean).join(" ");
  const own: Move[] = [];
  for (const e of parts.versus.edges.filter((x) => x.channel === "meta" || x.channel === "gads")) own.push(fromEdge(e, "ads", e.channel === "meta" ? (meta?.label ?? "") : (gads?.label ?? "")));
  for (const a of parts.gads.actions) own.push(fromAction(a, "ads", "Performance marketing", proofOf(gads)));
  const worst = [meta?.clientRank, gads?.clientRank].filter((r): r is number => r != null);
  return {
    headline: channelLine(main),
    sub,
    tone: toneFor(worst.length ? Math.max(...worst) : null, ranked(main)),
    moves: pickMoves(parts, "ads", own),
  };
}

function aiTab(parts: TabsInputs): TabVerdict | null {
  const c = ch(parts, "ai");
  if (!c) return null;
  const engines = parts.eng.filter((e) => e.of > 0);
  const weak = [...engines].sort((a, b) => a.pct - b.pct || a.first - b.first)[0];
  const strong = [...engines].sort((a, b) => b.pct - a.pct)[0];
  const sub = [
    weak && strong && weak.name !== strong.name ? `Weakest engine: ${weak.name}, named in ${weak.hits} of ${weak.of} (vs ${strong.hits} of ${strong.of} on ${strong.name}).` : "",
    parts.lost.length ? `${parts.lost.length} questions where AI names others and not you.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const own: Move[] = [];
  if (weak && strong && weak.pct < strong.pct) {
    own.push({
      id: `ai-engine-${slug(weak.name)}`,
      title: `Get named more often on ${weak.name}`,
      gap: `${weak.name} names you in ${weak.hits} of ${weak.of} answers and puts you first in ${weak.first}; ${strong.name} names you in ${strong.hits} of ${strong.of}.`,
      proof: { label: `${weak.name} answers naming you`, them: `${strong.hits}/${strong.of} on ${strong.name}`, us: `${weak.hits}/${weak.of}`, leader: strong.name },
      do: `Publish product pages, comparison tables and review roundups written for answer engines, and get them onto the pages ${weak.name} cites.`,
      outcome: `More ${weak.name} answers that name you, re-checked on the same questions each week.`,
      timeToImpact: timeFor("medium"),
      effort: "medium",
      impact: "high",
      team: "AI search/GEO",
      screen: "ai",
    });
  }
  parts.lost.slice(0, 2).forEach((l, i) => {
    own.push({
      id: `ai-lost-${i + 1}`,
      title: `Win the answer: “${l.q}”`,
      gap: `${l.eng} answers this without you (${l.n} ${l.n === "1" ? "answer" : "answers"}).`,
      proof: { label: "Answers that miss you", them: l.n, us: "0", leader: "" },
      do: "Publish a page that answers this question directly (nutrition table, comparison, FAQ) and pitch it to the roundups the engine cites.",
      outcome: "Named in this answer on the next weekly re-check.",
      timeToImpact: timeFor("low"),
      effort: "low",
      impact: "medium",
      team: "AI search/GEO",
      screen: "ai",
    });
  });
  return { headline: channelLine(c), sub, tone: toneFor(c.clientRank, ranked(c)), moves: pickMoves(parts, "ai", own) };
}

function seoTab(parts: TabsInputs): TabVerdict | null {
  const kw = parts.kw;
  const branded = ch(parts, "branded");
  const organic = ch(parts, "organic");
  if (kw.empty && !branded && !organic) return null;
  const bd = kw.brandDemand;
  const me = bd.find((b) => b.me);
  const top = bd.find((b) => !b.me && b.rank === 1) ?? bd.find((b) => !b.me);
  let headline = branded ? channelLine(branded) : organic ? channelLine(organic) : kw.headline.title;
  if (me && top && bd.length > 1) {
    headline =
      me.rank === 1
        ? `You lead Share of Search at ${me.share}%, #1 of ${bd.length}. Next: ${top.short} at ${top.share}%.`
        : `${top.short} leads Share of Search at ${top.share}% vs your ${me.share}%. You rank #${me.rank} of ${bd.length}.`;
  }
  const sub = [
    !kw.empty ? `${kw.total.volumeLabel} category searches a month.` : "",
    organic ? `Google top 3: you hold ${clientCell(organic)?.label ?? "n/a"}.` : "",
    kw.opportunities[0] ? `Biggest open keyword: “${kw.opportunities[0].keyword}”, ${kw.opportunities[0].volumeLabel}/mo.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  const proof = branded ? proofOf(branded) : proofOf(organic);
  const own = kw.actions.map((a) => fromAction(a, "seo", "SEO", proof));
  return { headline, sub, tone: toneFor(me?.rank ?? branded?.clientRank, bd.length || (branded ? ranked(branded) : 0)), moves: pickMoves(parts, "seo", own) };
}

function compTab(parts: TabsInputs): TabVerdict | null {
  const v = parts.versus;
  if (v.empty) return null;
  const att = ch(parts, "attention");
  const r = v.record;
  const lead = att ? leaderCell(att) : null;
  const me = att ? clientCell(att) : null;
  const n = att ? ranked(att) : v.overall.length;
  const headline =
    att && me && lead && att.clientRank !== 1
      ? `${lead.short} leads share of attention at ${lead.label} vs your ${me.label}. You win ${r.wins} of ${r.channels} channels and rank #${att.clientRank} of ${n}.`
      : att && me
        ? `You lead share of attention at ${me.label} and win ${r.wins} of ${r.channels} channels.`
        : `You win ${r.wins} of ${r.channels} channels tracked.`;
  const sub = [r.winLabels.length ? `Ahead on: ${r.winLabels.join(", ")}.` : "", r.lossLabels.length ? `Behind on: ${r.lossLabels.join(", ")}.` : ""]
    .filter(Boolean)
    .join(" ");
  const clientRank = (k: VersusChannelKey) => v.channels.find((c) => c.k === k)?.clientRank ?? null;
  const rankOf = (k: VersusChannelKey, brand: string) => v.channels.find((c) => c.k === k)?.cells.find((x) => x.brand === brand)?.rank ?? null;
  const own = v.edges
    .filter((e) => {
      const cr = clientRank(e.channel);
      const br = rankOf(e.channel, e.brand);
      return cr != null && br != null && br < cr;
    })
    .map((e) => fromEdge(e, "comp", v.channels.find((c) => c.k === e.channel)?.label ?? ""));
  return { headline, sub, tone: toneFor(att?.clientRank ?? null, n), moves: pickMoves(parts, "comp", own) };
}

function inflTab(parts: TabsInputs): TabVerdict | null {
  const rows = parts.inflRows;
  if (!rows.length) return null;
  const byPlays = [...rows].sort((a, b) => b.playsN - a.playsN);
  const s = parts.inflStats;
  const client = clientName(parts);
  const meRow = byPlays.find((r) => r.brand === client) ?? null;
  const top = byPlays[0];
  const rank = meRow ? byPlays.indexOf(meRow) + 1 : null;
  const x = meRow ? times(top.playsN, meRow.playsN) : "";
  const headline =
    meRow && top && top !== meRow
      ? `${possessive(top.short)} creator tags earn ${x || "more than"} your plays: ${top.plays} vs ${meRow.plays}. You rank #${rank} of ${rows.length}.`
      : meRow
        ? `Your creator tags earn the most plays: ${meRow.plays}, #1 of ${rows.length}.`
        : `${s.creators} creators tagged the brands tracked.`;
  const sub = `${s.creators} creators, ${s.posts} tagged posts; ${s.paid} disclosed as paid; ${s.shared} creators tag you and a rival.`;
  const proof: Move["proof"] = { label: "Plays on tagged posts", them: top?.plays ?? "", us: meRow?.plays ?? "", leader: top?.short ?? "" };
  const own: Move[] = [];
  if (top && meRow && top !== meRow && top.topCat) {
    const fit = parts.goodFit.empty ? 0 : parts.goodFit.prospects.length;
    own.push({
      id: `infl-${slug(top.topCat)}-creators`,
      title: `Brief ${top.topCat.toLowerCase()} creators the way ${top.short} does`,
      gap: `${possessive(top.short)} tags come mostly from ${top.topCat.toLowerCase()} creators (${top.topCatN} of ${top.n}); your top category is ${meRow.topCat.toLowerCase()} (${meRow.topCatN} of ${meRow.n}).`,
      proof,
      do: `Shortlist${fit ? ` from the ${fit} good-fit creators` : ""} and brief 5 ${top.topCat.toLowerCase()} creators for one product each this month.`,
      outcome: "More plays per tagged post, tracked weekly against the leader.",
      timeToImpact: timeFor("medium"),
      effort: "medium",
      impact: "high",
      team: "Influencer",
      screen: "infl",
    });
  }
  if (s.shared > 0) {
    own.push({
      id: "infl-lock-shared",
      title: "Lock in the creators who also tag rivals",
      gap: `${s.shared} creators tag you and a competitor.`,
      proof: { label: "Creators shared with rivals", them: String(s.shared), us: "", leader: "" },
      do: "Offer light ambassador terms (product, early access, a monthly brief) to the creators who already post about you and a rival.",
      outcome: "Fewer rival tags from your own creators; steadier tagged-post volume.",
      timeToImpact: timeFor("low"),
      effort: "low",
      impact: "medium",
      team: "Influencer",
      screen: "infl",
    });
  }
  if (meRow && meRow.paid === 0) {
    own.push({
      id: "infl-paid-programme",
      title: "Start a small disclosed creator programme",
      gap: `${s.paid} of ${s.posts} tagged posts across the brands are disclosed as paid; none are yours.`,
      proof: { label: "Paid tagged posts", them: String(s.paid), us: "0", leader: "" },
      do: "Run a monthly cohort of nano creators on a fixed brief, with paid-partnership labels and one format per product.",
      outcome: "A steady base of creator posts you control, measured in plays per post.",
      timeToImpact: timeFor("medium"),
      effort: "medium",
      impact: "medium",
      team: "Influencer",
      screen: "infl",
    });
  }
  return { headline, sub, tone: toneFor(rank, rows.length), moves: pickMoves(parts, "infl", own) };
}

function webTab(parts: TabsInputs): TabVerdict | null {
  const site = parts.site;
  const speed = ch(parts, "speed");
  if (site.empty && !speed) return null;
  const headline = speed ? channelLine(speed) : site.headline.title;
  const sub = site.empty ? "" : [site.headline.title.replace(/\.$/, "") + ".", ...site.stats.slice(2, 4).map((t) => `${t.l}: ${t.v} (${t.s}).`)].join(" ");
  const proof = proofOf(speed);
  const own = site.empty ? [] : site.fixes.map((f) => fromFix(f, proof));
  return { headline, sub, tone: toneFor(speed?.clientRank ?? null, speed ? ranked(speed) : 0), moves: pickMoves(parts, "web", own) };
}

export function buildTabs(ds: Dataset, parts: TabsInputs): Partial<Record<TabKey, TabVerdict>> {
  void ds;
  const out: Partial<Record<TabKey, TabVerdict>> = {};
  const add = (k: TabKey, v: TabVerdict | null) => {
    if (v && v.headline) out[k] = v;
  };
  add("content", contentTab(parts));
  add("ads", adsTab(parts));
  add("ai", aiTab(parts));
  add("seo", seoTab(parts));
  add("comp", compTab(parts));
  add("infl", inflTab(parts));
  add("web", webTab(parts));
  return out;
}
