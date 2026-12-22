import type { BrandRow, ClientRow, TrendPoint, TrendQueryRow, TrendRegionRow, TrendSeriesRow } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { bool, isObj, list, num, str } from "../util";
import { seoKeywords } from "./google-search";

/**
 * apify/google-trends-scraper, past 12 months, weekly, geo = client.country.
 * Inputs: the head terms of client.seo_keywords, each scraped on its own, plus
 * one comparison of the client and competitor names on a shared 0-100 scale.
 * Output: TrendSeriesRow (interest over time) + extra tables trend_regions
 * (interestBySubregion: Google withholds city detail for most terms) and
 * trend_queries (related queries, top and rising).
 */

export const MAX_TREND_TERMS = 10;
/** Google Trends compares at most 5 terms. */
export const MAX_COMPARE = 5;
export const TIME_RANGE_LABEL = "past 12 months";

/**
 * Head terms of the SEO keywords: shortest first, a keyword is dropped when it
 * contains a term already chosen ("best protein bar in india" -> "protein bar").
 */
export function trendTerms(keywords: string[] | undefined, max = MAX_TREND_TERMS): string[] {
  const ks = seoKeywords(keywords, 1000);
  const sorted = [...ks].sort((a, b) => a.split(" ").length - b.split(" ").length || a.length - b.length || ks.indexOf(a) - ks.indexOf(b));
  const out: string[] = [];
  for (const k of sorted) {
    if (out.some((t) => (" " + k + " ").includes(" " + t + " "))) continue;
    out.push(k);
  }
  // Keep the keyword list's own order for display.
  return ks.filter((k) => out.includes(k)).slice(0, max);
}

/** Search term for a brand: "The Whole Truth" (name = "The " + short), else the short name ("RiteBite"). Lower-case. */
export function brandTerm(b: Pick<BrandRow, "name" | "short">): string {
  const name = b.name.trim();
  const short = (b.short || b.name).trim();
  return (name.toLowerCase() === `the ${short.toLowerCase()}` ? name : short).toLowerCase();
}

/** Client first, then competitors in sort order; at most 5 (Google's limit). */
export function comparisonTerms(brands: BrandRow[]): string[] {
  const ordered = [...brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  const out: string[] = [];
  for (const b of ordered) {
    const t = brandTerm(b);
    if (t && !out.includes(t)) out.push(t);
  }
  return out.slice(0, MAX_COMPARE);
}

/** BrandRow.id for a comparison term (name, short, "the <short>" or an alias), else null. */
export function brandIdForTerm(term: string, brands: BrandRow[]): string | null {
  const t = term.trim().toLowerCase();
  for (const b of brands) {
    const names = [b.name, b.short, `the ${b.short}`, ...(b.aliases ?? [])].map((x) => str(x).trim().toLowerCase());
    if (names.includes(t)) return b.id;
  }
  return null;
}

export function trendsInput(client: ClientRow, brands: BrandRow[]): Record<string, unknown> | null {
  const singles = trendTerms(client.seo_keywords);
  const compare = comparisonTerms(brands);
  const searchTerms = [...singles, ...(compare.length > 1 ? [compare.join(",")] : [])];
  if (!searchTerms.length) return null;
  const geo = (client.country || "IN").toUpperCase();
  return { searchTerms, isMultiple: true, geo, timeRange: "", viewedFrom: geo.toLowerCase(), maxItems: 0 };
}

/** Unix seconds (string or number) -> YYYY-MM-DD. */
function unixDay(v: unknown): string {
  const n = num(v, NaN);
  return Number.isFinite(n) ? new Date(n * 1000).toISOString().slice(0, 10) : "";
}

const vals = (v: unknown): number[] => list(v).map((x) => num(x));

export const googleTrends: ActorSource<TrendSeriesRow> = {
  source: "trends",
  actorId: "apify~google-trends-scraper",
  table: "trend_series",
  onConflict: "client_id,term,fetched_at",
  timeoutSecs: 600,
  memoryMbytes: 2048,
  maxTotalChargeUsd: 1,
  maxItems: MAX_TREND_TERMS + 1,

  buildInput: trendsInput,

  normalise(items, ctx) {
    const rows: TrendSeriesRow[] = [];
    const regions: TrendRegionRow[] = [];
    const queries: TrendQueryRow[] = [];
    const seen = new Set<string>();
    const fetched_at = ctx.capturedAt;
    const client_id = ctx.client.id;
    const geo = (ctx.client.country || "IN").toUpperCase();
    for (const it of items) {
      if (!isObj(it) || it.error) continue;
      const term = str(it.searchTerm || it.inputUrlOrTerm).trim().toLowerCase();
      if (!term || seen.has(term)) continue;
      const terms = term.split(",").map((t) => t.trim()).filter(Boolean);
      const isComparison = terms.length > 1;
      const points: TrendPoint[] = list(it.interestOverTime_timelineData)
        .filter(isObj)
        .map((p) => ({
          date: unixDay(p.time),
          label: str(p.formattedTime).replace(/\u2009/g, " "),
          values: terms.map((_, i) => num(vals(p.value)[i])),
          ...(bool(p.isPartial) ? { partial: true } : {}),
        }))
        .filter((p) => p.date);
      if (!points.length) continue;
      seen.add(term);
      const google = vals(it.interestOverTime_averages);
      const full = points.filter((p) => !p.partial);
      const base = full.length ? full : points;
      const averages =
        google.length === terms.length
          ? google
          : terms.map((_, i) => Math.round(base.reduce((s, p) => s + p.values[i], 0) / base.length));
      rows.push({
        client_id,
        term,
        terms,
        is_comparison: isComparison,
        brand_ids: isComparison ? terms.map((t) => brandIdForTerm(t, ctx.brands)) : [],
        geo,
        time_range: TIME_RANGE_LABEL,
        points,
        averages,
        fetched_at,
      });
      for (const r of list(it.interestBySubregion).filter(isObj)) {
        const has = list(r.hasData).map(bool);
        if (!has.some(Boolean)) continue;
        const code = str(r.geoCode).trim();
        if (!code) continue;
        regions.push({
          client_id,
          term,
          region: str(r.geoName).trim(),
          geo_code: code,
          values: terms.map((_, i) => num(vals(r.value)[i])),
          fetched_at,
        });
      }
      for (const kind of ["top", "rising"] as const) {
        const seenQ = new Set<string>();
        let rank = 0;
        for (const q of list(it[`relatedQueries_${kind}`]).filter(isObj)) {
          const query = str(q.query).trim();
          if (!query || seenQ.has(query.toLowerCase())) continue;
          seenQ.add(query.toLowerCase());
          queries.push({
            client_id,
            term,
            kind,
            rank: ++rank,
            query,
            value: num(Array.isArray(q.value) ? q.value[0] : q.value),
            formatted: str(Array.isArray(q.formattedValue) ? q.formattedValue[0] : q.formattedValue),
            fetched_at,
          });
        }
      }
    }
    return {
      rows,
      media: [],
      extra: [
        { table: "trend_regions", onConflict: "client_id,term,geo_code,fetched_at", rows: regions },
        { table: "trend_queries", onConflict: "client_id,term,kind,query,fetched_at", rows: queries },
      ],
    };
  },
};

