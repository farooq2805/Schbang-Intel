import type { SourceKey } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { aiAnswers } from "./ai-answers";
import { creators } from "./creators";
import { googleAds } from "./google-ads";
import { igPosts } from "./ig-posts";
import { igProfiles } from "./ig-profiles";
import { igTagged } from "./ig-tagged";
import { metaAds } from "./meta-ads";

export { aiAnswers, creators, googleAds, igPosts, igProfiles, igTagged, metaAds };
export { scanWebsite, detectMartech, analyseHomepage } from "./website";

/** Apify-backed sources by key ("website" is a direct fetch, see ./website). */
export const ACTOR_SOURCES: Record<Exclude<SourceKey, "website">, ActorSource<object>> = {
  ig_profiles: igProfiles,
  ig_posts: igPosts,
  meta_ads: metaAds,
  google_ads: googleAds,
  ai_answers: aiAnswers,
  ig_tagged: igTagged,
  creators,
};
