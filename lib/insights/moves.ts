import type { Level, Move, SchbangTeam } from "@/lib/model/dashboard";

/**
 * One scoring table for every move, keyed by `topic`, so the same idea gets
 * the same effort, impact and time to impact on the Overview and on every tab.
 *
 * Time to impact comes from the channel, never from effort: low effort does
 * not mean fast results (SEO is slow even when cheap; restocking is fast).
 * These are planning conventions, not forecasts.
 */

/** Time to impact by channel family (the part of the topic before the first ":"). */
export const TIME_BY_FAMILY: Record<string, string> = {
  stock: "a few days",
  shelf: "4-6 weeks",
  gads: "1-2 weeks",
  meta: "1-2 weeks",
  ig: "1-2 weeks",
  stories: "1-2 weeks",
  infl: "2-4 weeks",
  web: "2-4 weeks",
  speed: "2-4 weeks",
  proof: "4-8 weeks",
  reddit: "4-8 weeks",
  ai: "4-8 weeks",
  kw: "2-3 months",
  serp: "4-6 weeks",
  branded: "1 quarter",
  attention: "1 quarter",
};

export function timeForTopic(topic: string, fallback = "4-8 weeks"): string {
  return TIME_BY_FAMILY[topic.split(":")[0]] ?? fallback;
}

/** Effort and impact per topic family when the builder has no computed impact. */
export const LEVEL_BY_FAMILY: Record<string, { effort: Level; impact: Level }> = {
  stock: { effort: "low", impact: "high" },
  "gads:reenable": { effort: "low", impact: "high" },
  meta: { effort: "medium", impact: "high" },
  gads: { effort: "medium", impact: "medium" },
  ig: { effort: "low", impact: "medium" },
  stories: { effort: "low", impact: "low" },
  ai: { effort: "medium", impact: "medium" },
  speed: { effort: "medium", impact: "medium" },
  branded: { effort: "high", impact: "high" },
  attention: { effort: "high", impact: "high" },
  proof: { effort: "medium", impact: "high" },
};

export function levelsFor(topic: string): { effort: Level; impact: Level } | null {
  const fam = topic.split(":")[0];
  const two = topic.split(":").slice(0, 2).join(":");
  return LEVEL_BY_FAMILY[two] ?? LEVEL_BY_FAMILY[fam] ?? null;
}

/** SEO impact from addressable monthly searches. */
export function seoImpact(volume: number): { impact: Level; basis: string } {
  if (volume >= 100_000) return { impact: "high", basis: "High: 100K+ searches a month addressable" };
  if (volume >= 20_000) return { impact: "medium", basis: "Medium: 20K-100K searches a month addressable" };
  return { impact: "low", basis: "Low: under 20K searches a month addressable" };
}

/** Impact from a gap multiple (rival / you) on a count channel. */
export function gapImpact(multiple: number): { impact: Level; basis: string } {
  if (multiple >= 3) return { impact: "high", basis: "High: rival at 3× or more of your number" };
  if (multiple >= 1.5) return { impact: "medium", basis: "Medium: rival at 1.5×-3× of your number" };
  return { impact: "low", basis: "Low: rival under 1.5× of your number" };
}

/** Shelf impact from first-3 slots at stake. */
export function shelfImpact(atStake: number, of: number): { impact: Level; basis: string } {
  const share = of > 0 ? atStake / of : 0;
  if (share >= 0.25) return { impact: "high", basis: `High: ${atStake} of ${of} top-3 slots at stake` };
  if (share >= 0.1) return { impact: "medium", basis: `Medium: ${atStake} of ${of} top-3 slots at stake` };
  return { impact: "low", basis: `Low: ${atStake} of ${of} top-3 slots at stake` };
}

/** What happens after "yes". Marked until Schbang supplies its own wording. */
export function nextStepFor(team: SchbangTeam): string {
  const first: Record<SchbangTeam, string> = {
    SEO: "a page brief and target keyword list",
    "Performance marketing": "a test plan with the first ad variants",
    Social: "three post briefs for next week",
    "Tech/Web": "a ticket list with the pages to change",
    Influencer: "a shortlist of creators and the brief",
    "AI search/GEO": "the question list and the pages to publish",
    "Quick-commerce/Marketplace": "the listing changes per app",
    Community: "the reply plan and the proof page outline",
  };
  return `Schbang's ${team} team sends ${first[team]} [NEED: Schbang confirm wording and timing].`;
}

export const LEVEL_N: Record<Level, number> = { low: 1, medium: 2, high: 3 };

/** Highest impact, then lowest effort; stable. */
export function byPriority<T extends { impact: Level; effort: Level }>(a: T, b: T): number {
  return LEVEL_N[b.impact] - LEVEL_N[a.impact] || LEVEL_N[a.effort] - LEVEL_N[b.effort];
}

/** First occurrence of a topic wins; moves without a topic dedupe on id or title. */
export function dedupeMoves(moves: Move[]): Move[] {
  const seen = new Set<string>();
  const out: Move[] = [];
  for (const m of moves) {
    const keys = [m.topic ? `t:${m.topic}` : "", `i:${m.id}`, `n:${m.title.toLowerCase()}`].filter(Boolean);
    if (keys.some((k) => seen.has(k))) continue;
    keys.forEach((k) => seen.add(k));
    out.push(m);
  }
  return out;
}

/** Fill topic-based time to impact and the next step on a move. */
export function finish(m: Move): Move {
  return {
    ...m,
    timeToImpact: m.topic ? timeForTopic(m.topic, m.timeToImpact) : m.timeToImpact,
    nextStep: m.nextStep ?? nextStepFor(m.team),
  };
}
