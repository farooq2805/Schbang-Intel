import type { SourceKey } from "@/lib/model/rows";
import type { ActorSource } from "../types";
import { aiAnswers } from "./ai-answers";
import { creators } from "./creators";
import { googleAds } from "./google-ads";
import { googleSearch } from "./google-search";
import { googleTrends } from "./google-trends";
import { instagramHashtag } from "./instagram-hashtag";
import { prospects } from "./prospects";
import { igPosts } from "./ig-posts";
import { igProfiles } from "./ig-profiles";
import { igTagged } from "./ig-tagged";
import { metaAds } from "./meta-ads";

export { aiAnswers, creators, googleAds, googleSearch, googleTrends, igPosts, igProfiles, igTagged, instagramHashtag, metaAds, prospects };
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
  serp: googleSearch,
  trends: googleTrends,
  ig_hashtag: instagramHashtag,
  prospects,
};
