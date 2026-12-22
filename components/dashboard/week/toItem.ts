import type { Item, Metric, WeekPostView } from "@/lib/model/dashboard";

const n = (v: number) => v.toLocaleString("en-US");

/** A week post as a DetailModal Item (local id, so it never collides with d.items). */
export function weekPostItem(p: WeekPostView): Item {
  const metrics: Metric[] = [];
  if (p.plays !== null) metrics.push({ l: "Plays", v: n(p.plays) });
  metrics.push({ l: "Likes", v: p.likes === null ? "Hidden" : n(p.likes) });
  metrics.push({ l: "Comments", v: n(p.comments) });
  if (p.multiple !== null) metrics.push({ l: "Engagement vs the brand's median", v: p.multipleLabel.replace(" median", "") });
  if (p.engPer1k !== null) metrics.push({ l: "Per 1K followers", v: String(p.engPer1k) });
  const tags = [p.collab ? `Collab by @${p.owner}` : "", p.paid ? "Paid partnership" : "", p.multiple !== null && p.multiple >= 2 ? "Outlier this week" : ""].filter(Boolean);
  return {
    id: `wk-${p.shortcode}`,
    src: "ig",
    brand: p.brand,
    image: p.img ?? p.logo,
    logo: p.logo,
    kind: p.formatLabel,
    kindKey: p.format,
    title: p.text.split("\n")[0].slice(0, 90) || `${p.short} ${p.formatLabel}`,
    text: p.text,
    date: p.postedAt,
    dateLabel: p.dayLabel,
    eng: p.eng,
    engLabel: p.metricLabel,
    likes: p.likes ?? undefined,
    comments: p.comments,
    vsMed: p.multiple ?? undefined,
    vsLabel: p.multipleLabel,
    top: p.multiple !== null && p.multiple >= 2,
    link: p.url,
    linkLabel: "Open on Instagram",
    channel: p.collab ? `Instagram collab (@${p.owner})` : "Instagram",
    tags,
    metrics,
    plays: p.plays ?? undefined,
    hasPlays: p.plays !== null,
    playsLabel: p.plays !== null ? n(p.plays) : undefined,
    theme: "–",
    owner: p.owner,
    collab: p.collab,
    posted: p.postedAt,
    hashtags: "–",
    mentions: "–",
    audio: "–",
    slides: undefined,
    comm: [],
    isIG: false,
    isVideo: p.format === "reel",
    watchLabel: "Open on Instagram",
  };
}
