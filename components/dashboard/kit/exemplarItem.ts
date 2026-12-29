import type { Exemplar, Item } from "@/lib/model/dashboard";

const SRC: Record<string, Item["src"]> = { "meta-ad": "meta", "google-ad": "google" };
const LINK_LABEL: Record<string, string> = {
  "meta-ad": "Open in Meta Ad Library",
  "google-ad": "Open in Ads Transparency",
  "ig-post": "Open on Instagram",
  "tagged-post": "Open on Instagram",
  creator: "Open the profile",
  listing: "Open the listing",
  "serp-result": "Open the result",
};

/** An exemplar as a DetailModal item: the picture, the claim's number, the date and the source link. */
export function exemplarItem(e: Exemplar, logo = ""): Item {
  const src = SRC[e.kind] ?? "ig";
  return {
    id: `ex-${e.kind}-${e.id}`,
    src,
    brand: e.brand,
    image: e.img ?? logo,
    logo,
    kind: e.format ?? "",
    kindKey: src === "ig" ? "image" : src === "meta" ? "ad" : "gad",
    title: e.title,
    text: e.title,
    date: "",
    dateLabel: e.date,
    eng: 0,
    engLabel: e.num,
    top: false,
    link: e.link ?? "",
    linkLabel: LINK_LABEL[e.kind] ?? "Open the source",
    channel: src === "meta" ? "Meta ad" : src === "google" ? "Google ad" : "Instagram",
    tags: e.variants && e.variants > 1 ? [`Runs as ${e.variants} ads`] : [],
    metrics: [{ l: "Measure", v: e.num }, ...(e.date ? [{ l: "Date", v: e.date }] : [])],
    hasPlays: false,
    theme: "–",
    hashtags: "–",
    mentions: "–",
    audio: "–",
    comm: [],
    isIG: false,
    isVideo: false,
    watchLabel: LINK_LABEL[e.kind] ?? "Open the source",
  };
}
