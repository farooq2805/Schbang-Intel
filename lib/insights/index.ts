import type { Dashboard } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { buildAds } from "./ads";
import { buildAdIntel } from "./adintel";
import { buildAi } from "./ai";
import { buildAiDeep } from "./ai-deep";
import { buildAttention } from "./attention";
import { buildAudit } from "./audit";
import { buildBoard } from "./board";
import { buildClient } from "./client";
import { buildCompetitors } from "./competitors";
import { buildCreatives } from "./creatives";
import { buildCreativeGroups } from "./creativeGroups";
import { buildOutliers } from "./outliers";
import { buildGoogleAds } from "./gads";
import { buildInfluencers } from "./influencers";
import { buildKeywords } from "./keywords";
import { buildKeywordTiers } from "./keywordTiers";
import { buildNiches } from "./niches";
import { buildOverview } from "./overview";
import { buildPlan } from "./plan";
import { buildProspects } from "./prospects";
import { buildReddit } from "./reddit";
import { buildScreens } from "./screens";
import { buildSeo } from "./seo";
import { buildShelf } from "./shelf";
import { buildSite } from "./site";
import { buildSocial } from "./social";
import { buildTabs } from "./tabs";
import { buildVersus } from "./versus";
import { buildWeek } from "./week";
import { buildWeb } from "./web";

/**
 * Builds the whole view model for one client from its dataset. Pure: no I/O,
 * no clock (every date comes from `ds.asOf` and the rows).
 */
export function buildDashboard(ds: Dataset): Dashboard {
  const { items } = buildCreatives(ds);
  const social = buildSocial(ds, items);
  const ads = buildAds(ds);
  const ai = buildAi(ds);
  const competitors = buildCompetitors(ds);
  const web = buildWeb(ds);
  const infl = buildInfluencers(ds);
  const gads = buildGoogleAds(ds);
  const base = {
    items,
    ...social,
    ...ads,
    ...ai,
    comp: competitors.comp,
    h2h: competitors.h2h,
    brands: competitors.brands,
    webIns: web.webIns,
    web: web.web,
    ...infl,
    client: buildClient(ds),
    overview: buildOverview(ds, gads),
    plan: buildPlan(ds),
    seo: buildSeo(ds),
    goodFit: buildProspects(ds),
    gads,
    site: buildSite(ds),
    attention: buildAttention(ds),
    week: buildWeek(ds),
    kw: buildKeywords(ds),
    kwTiers: buildKeywordTiers(ds),
    shelf: buildShelf(ds),
    reddit: buildReddit(ds),
    aiDeep: buildAiDeep(ds),
    adIntel: buildAdIntel(ds),
    niches: buildNiches(ds),
  };
  const versus = buildVersus(ds, base);
  const board = buildBoard(ds, { ...base, versus });
  const tabs = buildTabs(ds, { ...base, versus, board });
  const taggedAt = ds.taggedPosts.reduce<string | null>((a, t) => (a && a > t.captured_at ? a : t.captured_at), null);
  const creativeGroups = buildCreativeGroups(ds);
  const outliers = buildOutliers(ds, creativeGroups);
  const { screens, system } = buildScreens(ds, { ...base, versus, board, tabs, taggedAt, creativeGroups, outliers });
  const dash: Dashboard = { ...base, versus, board, tabs, screens, system, creativeGroups, outliers };
  buildAudit(ds, dash);
  return dash;
}
