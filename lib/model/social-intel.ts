/**
 * View-model types for the ad-intelligence panels (Ads screen) and the
 * creator-niche finder (Influencers screen). Built by lib/insights/adintel.ts
 * and lib/insights/niches.ts. Re-exported through Dashboard (lib/model/dashboard.ts).
 *
 * Genericity rule (golden.test.ts): scraped copy, handles and hosts sit under
 * `t` / `text` / `title` keys; every other string is built from BrandRow
 * names or fixed copy.
 */
import type { BrandSeries } from "./dashboard";

/** One slice of a mix (format, destination, CTA). */
export interface IntelShare {
  k: string;
  label: string;
  n: number;
  pct: number; // 0-100, integer
}

/** A message hook found in ad copy by a transparent keyword rule. */
export interface IntelHook {
  k: string;
  label: string;
  n: number; // readable ads using it
  pct: number; // of the brand's readable ads, 0-100
  t: string; // one example line quoted from an ad (scraped)
}

/** One of a brand's longest-running ads, as a thumbnail. */
export interface IntelAd {
  id: string;
  days: number;
  img: string | null; // local /demo/... image; null when not captured
  link: string; // public library URL
  format: string;
  t: string; // headline / first line (scraped)
}

export interface AdIntelBrand extends BrandSeries {
  n: number; // ads read for this brand
  small: boolean; // fewer than 5 ads: read with care
  formats: IntelShare[];
  new7: number;
  new30: number;
  new7Pct: number;
  new30Pct: number;
  longestDays: number | null;
  medianDays: number | null;
  readable: number; // ads with copy we could read (catalogue templates and empty copy excluded)
  hooks: IntelHook[]; // n > 0 only, most used first
  dests: IntelShare[];
  hosts: { t: string; n: number }[]; // top landing hosts (scraped)
  ctas: IntelShare[];
  surfaces: IntelShare[]; // Google only: Search / YouTube / Shopping coverage (a creative can be on several)
  top: IntelAd[]; // up to 3, by the channel's pick rule
  soWhat: string;
}

export interface AdIntelChannel {
  key: "meta" | "google";
  label: string;
  empty: boolean;
  source: string;
  pickRule: string; // how "top ads" are chosen, in plain words
  formatKeys: { k: string; label: string }[]; // legend order
  hookRules: { k: string; label: string; rule: string }[]; // the keyword rules, shown on screen
  brands: AdIntelBrand[]; // client first, then BrandRow.sort
  insights: { h: string; p: string; exemplars?: import("./dashboard").Exemplar[] }[]; // cross-brand "so what"; a claim naming an item carries it
  notes: string[];
}

export interface AdIntelView {
  empty: boolean;
  meta: AdIntelChannel;
  google: AdIntelChannel;
}

// ---------------------------------------------------------------- creator niches

export interface NicheCreator {
  t: string; // handle without @ (scraped)
  title: string; // display name (scraped; may be empty)
  pic: string | null; // local profile picture
  followers: number;
  followersLabel: string;
  er: number | null; // median likes per post / followers, %
  erLabel: string;
  source: "tagged" | "discovered"; // tagged a tracked brand, or found through category hashtags
  link: string; // instagram profile
  rivalTags: string[]; // short names of competitors this creator already tagged / mentioned
  clientTag: boolean; // already tagged / mentioned the client
}

export interface NicheView {
  k: string;
  label: string;
  rule: string; // the keyword rule that puts a creator in this niche
  creators: number; // creators found in the niche
  medianFollowers: number;
  medianFollowersLabel: string;
  medianEr: number | null; // %
  medianErLabel: string;
  relevance: number; // 0-100: creators whose bio or posts use the client's category words
  rivals: (BrandSeries & { n: number })[]; // competitors already tagged by creators in this niche (n = tagged posts / mentions), most first
  clientN: number; // client tags by creators in this niche
  saturation: number; // 0-100: share of the niche's creators who already tagged or mentioned a competitor
  fit: number; // 0-100, see NicheFinder.formula
  opportunity: number; // 0-100, ranking key
  examples: NicheCreator[]; // up to 3
  idea: string; // one content idea for the client
  verdict: "tap" | "test" | "crowded";
}

export interface NicheFinder {
  empty: boolean;
  niches: NicheView[]; // ranked by opportunity, only niches with >= 3 creators
  pool: number; // creators classified
  unclassified: number; // creators who matched no niche
  formula: string; // fit + opportunity formula in words
  method: string; // how creators were assigned
  notes: string[];
}
