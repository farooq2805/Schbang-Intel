import type {
  Action,
  AiSearchScenario,
  BrandDemand,
  BrandSeries,
  Insight,
  KeywordCluster,
  KeywordOpportunity,
  KeywordRowView,
  KeywordView,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, KeywordVolumeRow, SerpResultRow } from "@/lib/model/rows";
import { brandTermMatcher, normTerm } from "@/lib/shared/brand-terms";
import { dayMonYear } from "./format";
import { brandColorMap } from "./palette";
import { domainClassifier, isOffTopic } from "./seo";

/**
 * Keyword search volume (SEO screen) from keywordVolumes (Google Keyword
 * Planner), joined with serpResults for who ranks top 3. AI-assistant demand
 * is only a labelled, user-adjustable scenario: nothing is measured.
 * Pure: no I/O, no clock.
 *
 * Rules:
 *  - Close variants: Keyword Planner reports spellings it merges ("x bar" /
 *    "xbar") with the same 24-month series, CPC and competition index. Those
 *    are counted once (the first spelling is kept) so totals are not doubled.
 *  - Totals and clusters use non-brand keywords only (seed, category, trend
 *    queries). Tracked-brand terms feed branded demand instead.
 *  - Clusters come from the seed keywords: a seed that contains no shorter seed
 *    is a head term; a keyword joins the head whose words it contains (most
 *    words wins), else the head whose last word (the noun) it contains.
 *  - Opportunity: the keyword has page-one data, the page is on-topic, the
 *    client is not in the top 3 and volume is at least OPPORTUNITY_MIN.
 *  - Year-on-year change is computed from the monthly series (last 12 months
 *    vs the 12 before), not taken from the provider's label.
 */

/** Default share of Google searchers assumed to also ask an AI assistant (scenario input, not data). */
export const AI_SCENARIO_DEFAULT_PCT = 10;

/** Minimum avg monthly searches for a keyword to be listed as an opportunity. */
export const OPPORTUNITY_MIN = 1000;

const GROUP_LABEL: Record<KeywordRowView["group"], string> = {
  seed: "Seed",
  brand: "Brand term",
  category: "Category",
  trend: "Trends query",
};

const w100 = (v: number, max: number): string => `${max > 0 ? Math.max(0, Math.min(100, Math.round((v / max) * 100))) : 0}%`;
/** Volume label that keeps Keyword Planner's buckets readable: 3600 -> "3.6K", 40500 -> "40.5K", 110000 -> "110K", 3131070 -> "3.1M". */
export function vfmt(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1e5) return `${Math.round(v / 1e3)}K`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(v));
}
const volLabel = (v: number | null): string => (v === null ? "no data" : vfmt(v));
const signed = (n: number | null): string => (n === null ? "n/a" : `${n > 0 ? "+" : ""}${n}%`);
const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
const bareHost = (d: string): string => d.toLowerCase().replace(/^(www\d?|m)\./, "");
const stem = (w: string): string => (w.length > 4 && w.endsWith("s") ? w.slice(0, -1) : w);
const words = (s: string): string[] => normTerm(s).split(" ").filter(Boolean).map(stem);
const vocabTokens = (s: string): string[] => (s.toLowerCase().match(/\p{L}+/gu) ?? []).filter((w) => w.length >= 4).map(stem);

function countryName(code: string): string {
  const c = (code || "").toUpperCase();
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(c) ?? c;
  } catch {
    return c;
  }
}

/** Yearly change from a monthly series: last 12 months vs the 12 before, integer %. */
export function yoyFromMonthly(monthly: { month: string; volume: number }[]): number | null {
  if (monthly.length < 24) return null;
  const s = [...monthly].sort((a, b) => a.month.localeCompare(b.month)).slice(-24);
  const prev = s.slice(0, 12).reduce((a, m) => a + m.volume, 0);
  const last = s.slice(12).reduce((a, m) => a + m.volume, 0);
  return prev > 0 ? Math.round((last / prev - 1) * 100) : null;
}

/** Drops Keyword Planner close variants (same series, CPC and competition index). Returns kept rows and merged spellings. */
export function mergeVariants(rows: KeywordVolumeRow[]): { kept: KeywordVolumeRow[]; merged: { keyword: string; into: string }[] } {
  const seen = new Map<string, string>();
  const byKeyword = new Set<string>();
  const kept: KeywordVolumeRow[] = [];
  const merged: { keyword: string; into: string }[] = [];
  for (const r of rows) {
    const k = r.keyword.toLowerCase().trim();
    if (byKeyword.has(k)) continue; // exact duplicate
    byKeyword.add(k);
    if (r.volume === null || r.monthly.length < 12) {
      kept.push(r);
      continue;
    }
    const sig = JSON.stringify([r.volume, r.monthly.map((m) => [m.month, m.volume]), r.cpc_usd, r.competition_index]);
    const into = seen.get(sig);
    if (into !== undefined) {
      merged.push({ keyword: r.keyword, into });
      continue;
    }
    seen.set(sig, r.keyword);
    kept.push(r);
  }
  return { kept, merged };
}

/** Head terms from the seed keywords: seeds that contain no shorter seed, in seed order. */
export function clusterHeads(seeds: string[]): string[] {
  const ws = seeds.map((s) => ({ s, w: words(s) }));
  return ws
    .filter(({ s, w }) => !ws.some((o) => o.s !== s && o.w.length < w.length && o.w.every((x) => w.includes(x))))
    .map(({ s }) => s);
}

/** The head a keyword belongs to, or null. */
export function headFor(keyword: string, heads: string[]): string | null {
  const kw = words(keyword);
  let best: { h: string; n: number } | null = null;
  for (const h of heads) {
    const hw = words(h);
    if (hw.every((x) => kw.includes(x)) && (!best || hw.length > best.n)) best = { h, n: hw.length };
  }
  if (best) return best.h;
  for (const h of heads) {
    const hw = words(h);
    if (hw.length > 1 && kw.includes(hw[hw.length - 1])) return h;
  }
  return null;
}

function emptyView(): KeywordView {
  return {
    empty: true,
    headline: { title: "", body: "" },
    capturedLabel: "",
    total: { volume: 0, volumeLabel: "0", keywords: 0, noData: 0 },
    seedTotal: { volume: 0, volumeLabel: "0", keywords: 0 },
    rows: [],
    clusters: [],
    brandDemand: [],
    opportunities: [],
    ai: aiScenario(0),
    insights: [],
    actions: [],
    notes: [],
    source: "",
  };
}

function aiScenario(basis: number): AiSearchScenario {
  const res = Math.round((basis * AI_SCENARIO_DEFAULT_PCT) / 100);
  return {
    label: "Scenario, not measured",
    basis,
    basisLabel: vfmt(basis),
    defaultPct: AI_SCENARIO_DEFAULT_PCT,
    minPct: 0,
    maxPct: 50,
    stepPct: 5,
    defaultResult: res,
    defaultResultLabel: vfmt(res),
    note:
      "No AI-assistant search volume is published for this market (the keyword tool returned none). This applies an assumed share to Google searches. Move the slider to test the assumption.",
  };
}

export function buildKeywords(ds: Dataset): KeywordView {
  // Planned seeds not looked up yet carry no measurement: only the tier view (keywordTiers.ts) counts them.
  const raw = (ds.keywordVolumes ?? []).filter((r) => !r.not_measured);
  if (!raw.length) return emptyView();

  const brands: BrandRow[] = [...ds.brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  const client = brands.find((b) => b.is_client) ?? brands[0];
  const cShort = client?.short || ds.client.name;
  const colors = brandColorMap(ds, brands);
  const byId = new Map(brands.map((b) => [b.id, b]));
  const series = (b: BrandRow): BrandSeries => ({
    brand: b.name,
    short: b.short,
    logo: b.logo_path ?? "",
    me: b.is_client,
    color: colors.get(b.id) ?? "#9AA5B1",
  });
  const matcher = brandTermMatcher(brands);
  const classify = domainClassifier(brands);
  const accent = ds.client.brand_colors.accent;
  const primary = ds.client.brand_colors.primary;

  const capturedIso = raw.map((r) => r.captured_at.slice(0, 10)).sort().pop() ?? ds.asOf;
  const capturedLabel = dayMonYear(capturedIso);
  const country = countryName(raw[0].country || ds.client.country);

  const { kept, merged } = mergeVariants(raw);

  // page one per keyword
  const serp = new Map<string, SerpResultRow[]>();
  for (const r of ds.serpResults ?? []) serp.set(r.keyword.toLowerCase(), [...(serp.get(r.keyword.toLowerCase()) ?? []), r]);
  for (const rs of serp.values()) rs.sort((a, b) => a.position - b.position);
  const vocabSrc = [ds.client.category ?? "", ...raw.map((r) => r.keyword)];

  const brandOf = (r: KeywordVolumeRow): BrandRow | null => {
    const id = r.brand_id ?? (r.group === "brand" ? matcher(r.keyword) : null);
    return id ? (byId.get(id) ?? null) : null;
  };

  const maxVol = Math.max(0, ...kept.map((r) => r.volume ?? 0));
  const rows: (KeywordRowView & { offTopic: boolean })[] = kept.map((r) => {
    const b = brandOf(r);
    const rs = serp.get(r.keyword.toLowerCase()) ?? [];
    const cls = rs.map((x) => ({ x, ...classify(x.domain, x.title) }));
    const own = new Set(vocabTokens(r.keyword));
    const vocab = new Set(vocabSrc.flatMap(vocabTokens).filter((w) => !own.has(w)));
    const offTopic = rs.length ? isOffTopic(rs, vocab) : false;
    const top3 = cls.slice(0, 3).map((c) => ({
      pos: c.x.position,
      domain: bareHost(c.x.domain),
      short: c.brand?.short ?? null,
      me: !!c.brand?.is_client,
      color: c.brand ? (colors.get(c.brand.id) ?? null) : null,
    }));
    const clientRank = cls.find((c) => c.brand?.is_client)?.x.position ?? null;
    const clientTop3 = clientRank !== null && clientRank <= 3;
    const months = [...r.monthly].sort((a, z) => a.month.localeCompare(z.month)).slice(-12);
    const yoy = yoyFromMonthly(r.monthly);
    const group = r.group;
    return {
      keyword: r.keyword,
      group,
      groupLabel: GROUP_LABEL[group] ?? group,
      brand: b ? series(b) : null,
      volume: r.volume,
      volumeLabel: r.volume === null && r.volume_range ? r.volume_range : volLabel(r.volume),
      w: w100(r.volume ?? 0, maxVol),
      cpc: r.cpc_usd,
      cpcLabel: r.cpc_usd === null ? "n/a" : `$${r.cpc_usd.toFixed(2)}`,
      competition: r.competition,
      competitionIndex: r.competition_index,
      difficulty: r.difficulty,
      intent: r.intent,
      trend: r.trend,
      mom: r.mom_change_pct,
      yoy,
      yoyLabel: signed(yoy),
      spark: months.map((m) => m.volume),
      sparkMonths: months.map((m) => m.month),
      top3,
      serpTracked: rs.length > 0,
      clientRank,
      clientTop3,
      opportunity: rs.length > 0 && !offTopic && !clientTop3 && (r.volume ?? 0) >= OPPORTUNITY_MIN,
      offTopic,
    };
  });
  rows.sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || a.keyword.localeCompare(b.keyword));

  const nonBrand = rows.filter((r) => !r.brand && r.group !== "brand");
  const sum = (xs: { volume: number | null }[]) => xs.reduce((a, r) => a + (r.volume ?? 0), 0);
  const totalVol = sum(nonBrand);
  const seeds = rows.filter((r) => r.group === "seed");
  const seedVol = sum(seeds);

  // -------- clusters --------
  const seedOrder = (ds.client.seo_keywords ?? []).map((k) => k.toLowerCase());
  const seedList = [...seedOrder.filter((k) => seeds.some((s) => s.keyword === k)), ...seeds.map((s) => s.keyword).filter((k) => !seedOrder.includes(k))];
  const heads = clusterHeads(seedList);
  const cmap = new Map<string, typeof nonBrand>();
  for (const r of nonBrand) {
    if (r.volume === null) continue;
    const h = headFor(r.keyword, heads) ?? "";
    cmap.set(h, [...(cmap.get(h) ?? []), r]);
  }
  const cmaxRaw = Math.max(0, ...[...cmap.values()].map(sum));
  const clusters: KeywordCluster[] = [...cmap.entries()]
    .map(([h, xs]) => {
      const v = sum(xs);
      const tracked = xs.filter((x) => x.serpTracked);
      return {
        k: h ? normTerm(h).replace(/ /g, "-") : "other",
        label: h || "Other",
        keywords: xs.length,
        volume: v,
        volumeLabel: vfmt(v),
        share: totalVol ? Math.round((v / totalVol) * 100) : 0,
        w: w100(v, cmaxRaw),
        top: xs.slice(0, 5).map((x) => ({ keyword: x.keyword, volume: x.volume ?? 0, volumeLabel: vfmt(x.volume ?? 0) })),
        clientTop3: tracked.filter((x) => x.clientTop3).length,
        tracked: tracked.length,
      };
    })
    .sort((a, b) => Number(a.k === "other") - Number(b.k === "other") || b.volume - a.volume || a.label.localeCompare(b.label));

  // -------- branded demand --------
  const bterms = new Map<string, typeof rows>();
  // a brand's summed monthly series across its terms: yearly change of the total, not an average of per-term %
  const bmonthly = new Map<string, Map<string, number>>();
  const monthlyOf = new Map(kept.map((k) => [k.keyword, k.monthly]));
  for (const r of rows) {
    if (!r.brand || r.volume === null) continue;
    const b = brands.find((x) => x.name === r.brand?.brand);
    if (!b) continue;
    bterms.set(b.id, [...(bterms.get(b.id) ?? []), r]);
    const acc = bmonthly.get(b.id) ?? new Map<string, number>();
    for (const m of monthlyOf.get(r.keyword) ?? []) acc.set(m.month, (acc.get(m.month) ?? 0) + m.volume);
    bmonthly.set(b.id, acc);
  }
  const allBrandVol = [...bterms.values()].reduce((a, xs) => a + sum(xs), 0);
  const bmax = Math.max(0, ...[...bterms.values()].map(sum));
  const brandDemand: BrandDemand[] = brands
    .map((b) => {
      const xs = bterms.get(b.id) ?? [];
      const v = sum(xs);
      const yoy = yoyFromMonthly([...(bmonthly.get(b.id) ?? new Map<string, number>())].map(([month, volume]) => ({ month, volume })));
      return {
        ...series(b),
        volume: v,
        volumeLabel: vfmt(v),
        share: allBrandVol ? Math.round((v / allBrandVol) * 100) : 0,
        w: w100(v, bmax),
        rank: 0,
        terms: xs.map((x) => ({ keyword: x.keyword, volume: x.volume ?? 0, volumeLabel: vfmt(x.volume ?? 0) })),
        yoy,
        yoyLabel: signed(yoy),
      };
    })
    .sort((a, b) => b.volume - a.volume || Number(b.me) - Number(a.me) || a.brand.localeCompare(b.brand))
    .map((x, i) => ({ ...x, rank: i + 1 }));

  // -------- opportunities --------
  const opportunities: KeywordOpportunity[] = rows
    .filter((r) => r.opportunity)
    .slice(0, 8)
    .map((r) => {
      const t1 = r.top3[0];
      const leader = t1 ? (t1.short ?? t1.domain) : null;
      const t1Kind = t1 ? classify(t1.domain).kind : null;
      const rankTxt = r.clientRank === null ? `${cShort} is not on page one` : `${cShort} is #${r.clientRank}`;
      const why = `${r.volumeLabel} searches a month. ${rankTxt}; ${leader ?? "another site"} holds #1.`;
      const pageKind = r.intent === "transactional" || r.intent === "commercial" ? "product or collection page" : "guide page";
      let doText: string;
      if (t1Kind === "marketplace")
        doText = `A marketplace holds #1 for "${r.keyword}": put the phrase in the ${cShort} listing title on ${t1?.domain}, then build a ${pageKind} on the ${cShort} site that targets it.`;
      else if (t1Kind === "competitor" || t1Kind === "client")
        doText = `${leader} wins with its own page. Build a ${cShort} ${pageKind} for "${r.keyword}" with the phrase in the title, H1 and first paragraph, and link it from the home page.`;
      else if (t1Kind === "publisher")
        doText = `Publishers and lists hold the top spots. Pitch ${cShort} to the ranking lists, and publish a ${pageKind} for "${r.keyword}" with clear answers and comparisons.`;
      else doText = `Build a ${cShort} ${pageKind} for "${r.keyword}" with the phrase in the title and H1, and earn links from category sites.`;
      return {
        keyword: r.keyword,
        volume: r.volume ?? 0,
        volumeLabel: r.volumeLabel,
        intent: r.intent,
        cpcLabel: r.cpcLabel,
        leader,
        clientRank: r.clientRank,
        why,
        do: doText,
        outcome: `A top-3 result on a ${r.volumeLabel}/month search, checked on the next page-one capture. The top three get most clicks (benchmark CTR, an estimate).`,
      };
    });

  // -------- headline, insights, actions --------
  const tracked = rows.filter((r) => r.serpTracked);
  const cTop3 = tracked.filter((r) => r.clientTop3);
  const missedVol = sum(tracked.filter((r) => !r.clientTop3));
  const me = brandDemand.find((b) => b.me);
  const lead = brandDemand[0];
  const topCluster = clusters.find((c) => c.k !== "other");
  const rising = nonBrand.filter((r) => r.yoy !== null && r.yoy >= 50 && (r.volume ?? 0) >= 5000).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));

  const headline = {
    title: `${vfmt(totalVol)} searches a month in ${cShort}'s category. ${cShort} is top 3 on ${cTop3.length} of ${tracked.length} main keywords.`,
    body: tracked.length
      ? `${vfmt(missedVol)} monthly searches land on page-one spots ${cShort} does not hold.${me && lead && !lead.me ? ` On its own name, ${cShort} gets ${me.volumeLabel} searches vs ${lead.volumeLabel} for ${lead.short}.` : ""}`
      : `Search demand across ${plural(nonBrand.length, "non-brand keyword")} in ${country}.`,
  };

  const insights: Insight[] = [];
  if (topCluster)
    insights.push({
      h: `${topCluster.label[0].toUpperCase()}${topCluster.label.slice(1)} is the biggest pool: ${topCluster.volumeLabel}/month`,
      p: `${topCluster.share}% of tracked category demand, across ${plural(topCluster.keywords, "keyword")}.${topCluster.tracked ? ` ${cShort} is top 3 on ${topCluster.clientTop3} of ${topCluster.tracked} with page-one data.` : ""}`,
      c: accent,
    });
  if (me && lead)
    insights.push(
      lead.me
        ? { h: `${cShort} leads branded search: ${me.volumeLabel}/month`, p: `${me.share}% of all branded searches across the tracked brands.`, c: "#0B5A23" }
        : {
            h: `${lead.short} gets ${lead.volume && me.volume ? `${(lead.volume / me.volume).toFixed(1)}×` : "more"} ${cShort}'s branded searches`,
            p: `${lead.short} ${lead.volumeLabel}/month vs ${cShort} ${me.volumeLabel} (#${me.rank} of ${brandDemand.length}). Branded search is an awareness proxy.`,
            c: "#B42318",
          },
    );
  const growth = brandDemand.filter((b) => b.yoy !== null && b.volume > 0).sort((a, b) => (b.yoy ?? 0) - (a.yoy ?? 0));
  if (growth[0] && growth.length > 1)
    insights.push({
      h: `Fastest-growing brand search: ${growth[0].short} ${growth[0].yoyLabel} a year`,
      p: growth
        .slice(1, 4)
        .map((b) => `${b.short} ${b.yoyLabel}`)
        .join(", ") + ". Last 12 months vs the 12 before.",
      c: growth[0].me ? "#0B5A23" : "#B42318",
    });
  if (rising.length)
    insights.push({
      h: `${plural(rising.length, "big keyword")} grew 50%+ in a year`,
      p: `${rising
        .slice(0, 3)
        .map((r) => `${r.keyword} (${r.yoyLabel})`)
        .join(", ")}. Demand is moving here.`,
      c: primary,
    });

  const actions: Action[] = [];
  const o1 = opportunities[0];
  if (o1) {
    const o1Row = rows.find((r) => r.keyword === o1.keyword);
    const brandHeld = !!o1Row?.top3.some((t) => t.short);
    actions.push({
      title: brandHeld ? `Rank top 3 for "${o1.keyword}" (${o1.volumeLabel}/month)` : `Test a page for "${o1.keyword}" (${o1.volumeLabel}/month)`,
      why: o1Row && !brandHeld ? `${o1.why} The top 3 are ${o1Row.top3.map((t) => t.domain).join(", ")}: retailers and marketplaces, no brand page.` : o1.why,
      do: brandHeld ? o1.do : `If "${o1.keyword}" fits your range, ${o1.do.charAt(0).toLowerCase()}${o1.do.slice(1)}`,
      outcome: o1.outcome,
      effort: "medium",
      impact: (o1.volume ?? 0) >= 100_000 ? "high" : (o1.volume ?? 0) >= 20_000 ? "medium" : "low",
      proof: { label: `Searches a month for "${o1.keyword}"`, them: o1.volumeLabel, us: o1.clientRank == null ? "not on page one" : `#${o1.clientRank}`, leader: o1.leader ?? "" },
      topic: `kw:${o1.keyword}`,
    });
  }
  if (me && lead && !lead.me)
    actions.push({
      title: `Close the branded-search gap with ${lead.short}`,
      why: `${lead.short} ${lead.volumeLabel} vs ${cShort} ${me.volumeLabel} monthly branded searches.`,
      do: `Put the ${cShort} name in every reel hook, ad and pack shot, and run brand-name Search ads so the demand you create lands on your own site.`,
      outcome: `Branded searches for ${cShort}, re-checked monthly in Keyword Planner (${me.volumeLabel} today).`,
      effort: "high",
      impact: "high",
      proof: { label: "Branded searches a month", them: lead.volumeLabel, us: me.volumeLabel, leader: lead.short },
      topic: "branded",
    });
  if (rising[0])
    actions.push({
      title: `Ride rising demand: "${rising[0].keyword}"`,
      why: `${rising[0].volumeLabel}/month, ${rising[0].yoyLabel} year on year.`,
      do: `Publish a ${cShort} page and two reels built around "${rising[0].keyword}".`,
      outcome: `A page-one position on "${rising[0].keyword}", checked on the next capture.`,
      effort: "low",
      impact: "medium",
      proof: { label: `Searches a month for "${rising[0].keyword}"`, them: rising[0].volumeLabel, us: rising[0].clientRank == null ? "not on page one" : `#${rising[0].clientRank}`, leader: rising[0].yoyLabel },
      topic: `kw:${rising[0].keyword}`,
    });

  const noData = rows.filter((r) => r.volume === null);
  const offTopic = rows.filter((r) => r.offTopic);
  const notes: string[] = [
    "Avg monthly searches over the last 12 months, as Google Keyword Planner reports them: rounded into Google's buckets (e.g. 1.3K, 2.4K, 3.6K), not exact counts.",
    "Totals and clusters count non-brand keywords only. Exact keyword volumes do not overlap, so they add up.",
  ];
  if (merged.length)
    notes.push(`Close variants Google reports as one search are counted once: ${merged.map((m) => `"${m.keyword}" = "${m.into}"`).join(", ")}.`);
  if (noData.length) notes.push(`No Google data for ${noData.map((r) => `"${r.keyword}"`).join(", ")}.`);
  if (offTopic.length)
    notes.push(`Page one for ${offTopic.map((r) => `"${r.keyword}"`).join(", ")} is mostly about something outside the category, so it is not listed as an opportunity.`);
  notes.push("Branded demand sums each brand's searched terms; the number of terms differs by brand, so read it as a proxy for awareness, not a share of market.");
  notes.push("Who ranks top 3 comes from Google page one (desktop), only for the keywords that were also searched there.");

  return {
    empty: false,
    headline,
    capturedLabel,
    total: { volume: totalVol, volumeLabel: vfmt(totalVol), keywords: nonBrand.length, noData: noData.length },
    seedTotal: { volume: seedVol, volumeLabel: vfmt(seedVol), keywords: seeds.length },
    rows: rows.map((r) => {
      const { offTopic, ...rest } = r;
      void offTopic;
      return rest;
    }),
    clusters,
    brandDemand,
    opportunities,
    ai: aiScenario(totalVol),
    insights,
    actions,
    notes,
    source: `Google Keyword Planner, ${country}, English, avg monthly searches (Google's rounded buckets), ${raw.length} keywords sampled, captured ${capturedLabel}`,
  };
}
