import type { Dashboard } from "@/lib/model/dashboard";
import type { Dataset } from "@/lib/model/rows";
import { buildAds } from "./ads";
import { buildAi } from "./ai";
import { buildClient } from "./client";
import { buildCompetitors } from "./competitors";
import { buildCreatives } from "./creatives";
import { buildInfluencers } from "./influencers";
import { buildOverview } from "./overview";
import { buildPlan } from "./plan";
import { buildProspects } from "./prospects";
import { buildSeo } from "./seo";
import { buildSocial } from "./social";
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
  return {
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
    overview: buildOverview(ds),
    plan: buildPlan(ds),
    seo: buildSeo(ds),
    goodFit: buildProspects(ds),
  };
}
