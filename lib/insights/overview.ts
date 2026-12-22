/**
 * Overview: the hero (analyst headline + four stat tiles) and "Where you're
 * winning / losing". Port of the OVERVIEW section of gen/app.py: the tiles are
 * computed from the dataset, the copy comes from the analyst notes.
 */
import type { BrandRow, Dataset } from "@/lib/model/rows";
import type { GoogleAdsView, OverviewView, StatTile } from "@/lib/model/dashboard";
import { pyFmt, aiMentions, clientBrand, competitorBrands, googleStat, metaActive, sortedBrands } from "./competitors";

/** 1-based rank of the client among all brands on a metric (ties share the better rank). */
function rankOf(brands: BrandRow[], client: BrandRow, f: (b: BrandRow) => number): number {
  const v = f(client);
  return 1 + brands.filter((b) => b.id !== client.id && f(b) > v).length;
}

function rankTone(rank: number, n: number): StatTile["tone"] {
  if (rank === 1) return "accent";
  return rank > Math.ceil(n / 2) ? "bad" : "neutral";
}

export function buildOverview(ds: Dataset, gads?: GoogleAdsView): OverviewView {
  const client = clientBrand(ds);
  const brands = sortedBrands(ds);
  const n = brands.length;
  const notes = ds.notes;
  const stats: StatTile[] = [];

  // AI answers
  const aiRank = rankOf(brands, client, (b) => aiMentions(ds, b));
  stats.push({
    l: "Named in AI answers",
    v: `${aiMentions(ds, client)}/${ds.aiAnswers.length}`,
    s: `#${aiRank} of ${n} brands`,
    tone: rankTone(aiRank, n),
  });

  // Instagram engagement
  const er = (b: BrandRow) => ds.igProfiles.find((p) => p.brand_id === b.id)?.er ?? 0;
  const erRank = rankOf(brands, client, er);
  stats.push({ l: "Instagram engagement", v: `${pyFmt(er(client), 2)}%`, s: `#${erRank} of ${n} brands`, tone: rankTone(erRank, n) });

  // Active Meta ads, with the competitor running the most (exact page counts win over keyword lower bounds)
  const mine = metaActive(ds, client);
  const rivals = competitorBrands(ds)
    .map((b) => ({ b, m: metaActive(ds, b) }))
    .filter((x) => x.m.n != null);
  const pool = rivals.some((x) => !x.m.capped) ? rivals.filter((x) => !x.m.capped) : rivals;
  const leader = pool.reduce<(typeof pool)[number] | null>((best, x) => (!best || (x.m.n as number) > (best.m.n as number) ? x : best), null);
  let metaS = "";
  if (leader && (mine.n == null || (leader.m.n as number) > mine.n)) metaS = `${leader.b.short} runs ${leader.m.label}`;
  else if (leader) metaS = `the most of ${n} brands`;
  stats.push({ l: "Active Meta ads", v: mine.n == null ? "–" : mine.label, s: metaS, tone: "neutral" });

  // Google ads: the same count as the Ads tab when the Transparency Center sample is in
  const live = gads && !gads.empty ? gads.stats.find((x) => /^Live now/.test(x.l)) : undefined;
  const sample = gads && !gads.empty ? gads.stats.find((x) => /^Creatives in sample/.test(x.l)) : undefined;
  if (sample) {
    stats.push({ l: "Google ad creatives in sample", v: sample.v, s: live ? `${live.v} live now; ${live.s}` : sample.s, tone: "neutral" });
  } else {
    const g = googleStat(ds, client);
    stats.push({
      l: "Google ads found",
      v: g.n ? g.label : "0",
      s: g.daysN != null ? `median ${pyFmt(g.daysN, 0)} days live` : "none on its main domain",
      tone: "neutral",
    });
  }

  return {
    headline: { ...notes.headline },
    stats,
    winning: (notes.winning ?? []).map((x) => ({ v: x.v, t: x.t })),
    losing: (notes.losing ?? []).map((x) => ({ v: x.v, t: x.t })),
  };
}
