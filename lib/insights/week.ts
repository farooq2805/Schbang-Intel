import type {
  Action,
  BrandSeries,
  Insight,
  Metric,
  WeekBrandStat,
  WeekDominant,
  WeekFormatKey,
  WeekFormatLeader,
  WeekNumbers,
  WeekPostView,
  WeekStoriesPanel,
  WeekStoryBrand,
  WeekView,
  WeekWindow,
} from "@/lib/model/dashboard";
import type { BrandRow, Dataset, IgStoryRow, IgWeekPostRow } from "@/lib/model/rows";
import { sortedBrands } from "./competitors";
import { dayMon, kfmt, median } from "./format";
import { brandColorMap } from "./palette";

const possessive = (s: string) => (/s$/i.test(s) ? `${s}'` : `${s}'s`);

/**
 * This week on Instagram (Content screen): every format (reels, carousels,
 * images), collabs counted apart, and stories live at capture, brand vs brand,
 * this week vs last week. Pure: no I/O, no clock.
 *
 * Ranking: a brand's own-post engagement (visible likes + comments) this week.
 * Collabs (posted by another account with the brand as co-author) are shown
 * apart and never added to a brand's own totals. Stories are a 24-hour
 * snapshot at capture, with no public view counts.
 */

const addDays = (isoDate: string, n: number): string => {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

const windowOf = (from: string, to: string): WeekWindow => {
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return { from, to, label: sameMonth ? `${+from.slice(8, 10)}–${dayMon(to)}` : `${dayMon(from)} – ${dayMon(to)}` };
};

/** This week = the 7 days ending on the newest igWeekPosts / igStories capture date (else ds.asOf); last week = the 7 before. */
export function weekWindows(ds: Dataset): { thisWeek: WeekWindow; lastWeek: WeekWindow } {
  let end = ds.asOf;
  for (const r of [...(ds.igWeekPosts ?? []), ...(ds.igStories ?? [])]) {
    const d = r.captured_at.slice(0, 10);
    if (d > end) end = d;
  }
  return {
    thisWeek: windowOf(addDays(end, -6), end),
    lastWeek: windowOf(addDays(end, -13), addDays(end, -7)),
  };
}

export const FORMATS: WeekFormatKey[] = ["reel", "carousel", "image"];
const FORMAT_LABEL: Record<WeekFormatKey, string> = { reel: "Reels", carousel: "Carousels", image: "Images" };
const FORMAT_ONE: Record<WeekFormatKey, string> = { reel: "Reel", carousel: "Carousel", image: "Image" };
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const inWin = (iso: string, w: WeekWindow) => {
  const d = iso.slice(0, 10);
  return d >= w.from && d <= w.to;
};
const postEng = (p: IgWeekPostRow) => (p.likes ?? 0) + p.comments;
const r2 = (v: number) => Math.round(v * 100) / 100;
const r1 = (v: number) => Math.round(v * 10) / 10;

/** Integer % change; null when `prev` is 0. */
export function wowPct(cur: number, prev: number): number | null {
  if (!(prev > 0)) return null;
  return Math.round(((cur - prev) / prev) * 100);
}
export function wowLabelOf(cur: number, prev: number): string {
  const v = wowPct(cur, prev);
  if (v === null) return cur > 0 ? "new" : "n/a";
  if (v >= 200) return `${Math.round((cur / prev) * 10) / 10}×`;
  return `${v > 0 ? "+" : ""}${v}%`;
}

/** Likes per comment above this (comments under 0.1% of likes) plus 20x+ the brand's median: unusual. */
const UNUSUAL_MULTIPLE = 20;
const UNUSUAL_COMMENT_RATIO = 0.001;

/**
 * A post whose likes run far above its comments and far above the brand's
 * own median. Public data cannot show why (a paid boost is not visible), so it
 * is set aside from rankings and kept as a creative to study.
 */
export function isUnusual(p: Pick<IgWeekPostRow, "likes" | "comments">, med: number): boolean {
  const likes = p.likes ?? 0;
  if (!(likes > 0) || !(med > 0)) return false;
  return (likes + p.comments) / med >= UNUSUAL_MULTIPLE && p.comments / likes < UNUSUAL_COMMENT_RATIO;
}

function numbers(own: IgWeekPostRow[], collabs: IgWeekPostRow[], followers: number | null, med = 0): WeekNumbers {
  const byFormat: Record<WeekFormatKey, number> = { reel: 0, carousel: 0, image: 0 };
  for (const p of own) byFormat[p.format]++;
  const eng = own.reduce((a, p) => a + postEng(p), 0);
  const plays = own.reduce((a, p) => a + (p.plays ?? 0), 0);
  const avgEng = own.length ? r1(eng / own.length) : null;
  return {
    posts: own.length,
    byFormat,
    collabs: collabs.length,
    eng,
    plays,
    avgEng,
    engPer1k: avgEng !== null && followers ? r2((avgEng / followers) * 1000) : null,
    engClean: own.filter((p) => !isUnusual(p, med)).reduce((a, p) => a + postEng(p), 0),
    unusual: own.filter((p) => isUnusual(p, med)).length,
  };
}

type Ser = BrandSeries & { id: string; row: BrandRow };

const bs = (s: Ser): BrandSeries => ({ brand: s.brand, short: s.short, logo: s.logo, me: s.me, color: s.color });

function dayLabel(iso: string): string {
  const d = new Date(iso);
  return `${DOW[d.getUTCDay()]} ${dayMon(iso.slice(0, 10))}`;
}

function postView(p: IgWeekPostRow, s: Ser, med: number, followers: number | null, thisWeek: boolean): WeekPostView {
  const eng = postEng(p);
  const multiple = med > 0 ? r1(eng / med) : null;
  const metricLabel =
    p.plays !== null && p.plays > 0 ? `${kfmt(p.plays)} plays` : p.likes !== null ? `${kfmt(p.likes)} likes` : `${kfmt(p.comments)} comments`;
  return {
    ...bs(s),
    shortcode: p.shortcode,
    url: p.url,
    img: p.image_path,
    format: p.format,
    formatLabel: p.format === "carousel" && p.child_count > 0 ? `Carousel (${p.child_count})` : FORMAT_ONE[p.format],
    postedAt: p.posted_at,
    dayLabel: dayLabel(p.posted_at),
    thisWeek,
    collab: p.is_collab,
    owner: p.owner_username,
    paid: p.paid_partnership,
    likes: p.likes,
    comments: p.comments,
    plays: p.plays,
    eng,
    engPer1k: followers ? r2((eng / followers) * 1000) : null,
    multiple,
    multipleLabel: multiple !== null ? `${multiple >= 10 ? Math.round(multiple) : multiple}× median` : "n/a",
    metricLabel,
    text: p.caption,
    unusual: !p.is_collab && isUnusual(p, med),
  };
}

function storyBrand(s: Ser, rows: IgStoryRow[]): WeekStoryBrand {
  const sorted = [...rows].sort((a, b) => (a.taken_at < b.taken_at ? -1 : a.taken_at > b.taken_at ? 1 : 0));
  const stickerN = new Map<string, number>();
  for (const r of sorted) for (const k of r.stickers) stickerN.set(k, (stickerN.get(k) ?? 0) + 1);
  const spanHours =
    sorted.length > 1 ? r1((Date.parse(sorted[sorted.length - 1].taken_at) - Date.parse(sorted[0].taken_at)) / 3_600_000) : null;
  const n = sorted.length;
  const span = spanHours === null ? "" : spanHours < 1 ? `${Math.max(1, Math.round(spanHours * 60))} min` : `${spanHours} h`;
  return {
    ...bs(s),
    n,
    video: sorted.filter((r) => r.media === "video").length,
    image: sorted.filter((r) => r.media === "image").length,
    withLink: sorted.filter((r) => r.has_link || r.stickers.includes("link")).length,
    withMusic: sorted.filter((r) => r.music || r.stickers.includes("music")).length,
    withFeedPost: sorted.filter((r) => r.stickers.includes("feed_post")).length,
    stickers: [...stickerN.entries()].map(([k, v]) => ({ k, n: v })).sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1)),
    spanHours,
    cadenceLabel: n === 0 ? "none live" : n === 1 ? "1 story" : `${n} in ${span}`,
    thumbs: sorted.map((r) => ({
      id: r.id,
      img: r.image_path,
      at: r.taken_at,
      timeLabel: r.taken_at.slice(11, 16),
      media: r.media,
      stickers: r.stickers,
      hasLink: r.has_link || r.stickers.includes("link"),
    })),
  };
}

const empty = (thisWeek: WeekWindow, lastWeek: WeekWindow): WeekView => ({
  empty: true,
  thisWeek,
  lastWeek,
  headline: { title: "", body: "" },
  rankBasis: "",
  brands: [],
  dominant: null,
  formats: [],
  formatTotals: [],
  outliers: [],
  posts: [],
  stories: { empty: true, capturedLabel: "", brands: [], leader: "", note: "" },
  insights: [],
  actions: [],
  notes: [],
  source: "",
});

const OUTLIER_MIN = 6;
const ACCENT = "#F80060";
const BAD = "#B42318";
const GOOD = "#0B5A23";
const WATCH = "#E0A43A";

export function buildWeek(ds: Dataset): WeekView {
  const { thisWeek, lastWeek } = weekWindows(ds);
  const rows = ds.igWeekPosts ?? [];
  const storyRows = ds.igStories ?? [];
  if (!rows.length && !storyRows.length) return empty(thisWeek, lastWeek);

  const brands = sortedBrands(ds);
  const colors = brandColorMap(ds, brands);
  const ser: Ser[] = brands.map((b) => ({
    id: b.id,
    row: b,
    brand: b.name,
    short: b.short,
    logo: b.logo_path ?? "",
    me: b.is_client,
    color: colors.get(b.id)!,
  }));
  const followersOf = new Map(ds.igProfiles.map((p) => [p.brand_id, p.followers]));
  const client = ser.find((s) => s.me) ?? ser[0];

  // ---- per-brand numbers ----
  const postViews: WeekPostView[] = [];
  const stats: (WeekBrandStat & { id: string; medianEng: number })[] = ser.map((s) => {
    const mine = rows.filter((p) => p.brand_id === s.id && (inWin(p.posted_at, thisWeek) || inWin(p.posted_at, lastWeek)));
    const own = mine.filter((p) => !p.is_collab);
    const followers = followersOf.get(s.id) ?? null;
    const med = median(own.map(postEng));
    const tw = mine.filter((p) => inWin(p.posted_at, thisWeek));
    const lw = mine.filter((p) => inWin(p.posted_at, lastWeek));
    const twN = numbers(tw.filter((p) => !p.is_collab), tw.filter((p) => p.is_collab), followers, med);
    const lwN = numbers(lw.filter((p) => !p.is_collab), lw.filter((p) => p.is_collab), followers, med);
    for (const p of tw) postViews.push(postView(p, s, med, followers, true));
    // best format this week by average engagement on own posts
    let bestFormat: WeekFormatKey | null = null;
    let bestAvg = -1;
    for (const k of FORMATS) {
      const fp = tw.filter((p) => !p.is_collab && p.format === k);
      if (!fp.length) continue;
      const avg = fp.reduce((a, p) => a + postEng(p), 0) / fp.length;
      if (avg > bestAvg) {
        bestAvg = avg;
        bestFormat = k;
      }
    }
    return {
      ...bs(s),
      id: s.id,
      medianEng: med,
      followers,
      rank: 0,
      thisWeek: twN,
      lastWeek: lwN,
      wow: {
        posts: wowPct(twN.posts, lwN.posts),
        // like for like: both weeks without unusual posts, so one outlier does not read as growth
        eng: wowPct(twN.engClean ?? twN.eng, lwN.engClean ?? lwN.eng),
        plays: wowPct(twN.plays, lwN.plays),
        avgEng: wowPct(twN.avgEng ?? 0, lwN.avgEng ?? 0),
      },
      wowLabel: {
        posts: wowLabelOf(twN.posts, lwN.posts),
        eng: wowLabelOf(twN.engClean ?? twN.eng, lwN.engClean ?? lwN.eng),
        plays: wowLabelOf(twN.plays, lwN.plays),
        avgEng: wowLabelOf(twN.avgEng ?? 0, lwN.avgEng ?? 0),
      },
      collabEng: tw.filter((p) => p.is_collab).reduce((a, p) => a + postEng(p), 0),
      stories: storyRows.filter((r) => r.brand_id === s.id).length,
      hiddenLikes: tw.filter((p) => !p.is_collab && p.likes === null).length,
      bestFormat,
    };
  });

  // rank: own engagement this week without unusual posts, then own posts, then display order
  const clean = (s: { thisWeek: WeekNumbers }) => s.thisWeek.engClean ?? s.thisWeek.eng;
  const ranked = [...stats].sort((a, b) => clean(b) - clean(a) || b.thisWeek.posts - a.thisWeek.posts);
  ranked.forEach((s, i) => (s.rank = i + 1));
  const totalEng = stats.reduce((a, s) => a + clean(s), 0);
  const share = (eng: number) => (totalEng > 0 ? Math.round((eng / totalEng) * 100) : 0);

  postViews.sort((a, b) => (a.postedAt < b.postedAt ? 1 : a.postedAt > b.postedAt ? -1 : 0));
  const serById = new Map(ser.map((s) => [s.id, s]));
  const statById = new Map(stats.map((s) => [s.id, s]));
  const nameToId = new Map(ser.map((s) => [s.brand, s.id]));
  const bestPostOf = (id: string, ownOnly = true) =>
    postViews
      .filter((p) => nameToId.get(p.brand) === id && (!ownOnly || !p.collab) && !p.unusual)
      .sort((a, b) => b.eng - a.eng)[0] ?? null;

  // ---- dominant ----
  const top = ranked[0];
  let dominant: WeekDominant | null = null;
  if (top && clean(top) > 0) {
    const post = bestPostOf(top.id);
    const sh = share(clean(top));
    const bits = [`${sh}% of this week's engagement (${kfmt(clean(top))}) from ${top.thisWeek.posts} own post${top.thisWeek.posts === 1 ? "" : "s"}`];
    if (post) bits.push(`best: a ${post.formatLabel.toLowerCase()} with ${post.metricLabel}${post.multiple !== null && post.multiple >= 2 ? `, engagement ${post.multipleLabel.replace(" median", "")} the brand's median` : ""}`);
    const st: Metric[] = [
      { l: "Share of engagement", v: `${sh}%` },
      { l: "Engagement", v: kfmt(clean(top)) },
      { l: "Own posts", v: String(top.thisWeek.posts) },
    ];
    if (top.thisWeek.plays > 0) st.push({ l: "Reel plays", v: kfmt(top.thisWeek.plays) });
    else if (top.thisWeek.collabs > 0) st.push({ l: "Collabs", v: String(top.thisWeek.collabs) });
    dominant = { ...bs(serById.get(top.id)!), title: `${top.brand} owned the week`, reason: bits.join("; "), stats: st, post };
  }

  // ---- format comparison ----
  const ownThis = rows.filter((p) => !p.is_collab && inWin(p.posted_at, thisWeek));
  const fmtAvg = (ps: IgWeekPostRow[]) => (ps.length ? Math.round(ps.reduce((a, p) => a + postEng(p), 0) / ps.length) : null);
  const formats: WeekFormatLeader[] = ser.map((s) => {
    const mine = ownThis.filter((p) => p.brand_id === s.id);
    const cells = FORMATS.map((k) => {
      const fp = mine.filter((p) => p.format === k);
      const avg = fmtAvg(fp);
      return { k, label: FORMAT_LABEL[k], posts: fp.length, avgEng: avg, avgLabel: avg === null ? "–" : kfmt(avg), best: false, w: "0%" };
    });
    const max = Math.max(0, ...cells.map((c) => c.avgEng ?? 0));
    let winner: WeekFormatKey | null = null;
    for (const c of cells) {
      c.w = max > 0 && c.avgEng !== null ? `${Math.max(2, Math.round((c.avgEng / max) * 100))}%` : "0%";
      if (max > 0 && c.avgEng === max && !winner) {
        c.best = true;
        winner = c.k;
      }
    }
    return { ...bs(s), winner, cells };
  });
  // Totals use the same basis as the ranking: unusual posts (likes far above comments) left out.
  const unusualCodes = new Set(postViews.filter((p) => p.unusual).map((p) => p.shortcode));
  const formatTotals = FORMATS.map((k) => {
    const fp = ownThis.filter((p) => p.format === k && !unusualCodes.has(p.shortcode));
    const avg = fmtAvg(fp);
    // Median over every own post of the format: the same basis as the format move's finding.
    const all = ownThis.filter((p) => p.format === k);
    const med = all.length ? median(all.map(postEng)) : null;
    return { k, label: FORMAT_LABEL[k], posts: fp.length, avgEng: avg, avgLabel: avg === null ? "–" : kfmt(avg), medPosts: all.length, medEng: med, medLabel: med === null ? "–" : kfmt(med) };
  });

  // ---- outliers: >= 2x the brand's own median, topped up by engagement per follower ----
  const byMultiple = (a: WeekPostView, b: WeekPostView) => (b.multiple ?? 0) - (a.multiple ?? 0) || b.eng - a.eng;
  // own posts first (the brand's own audience), then collabs, each by multiple
  let outliers = postViews
    .filter((p) => p.multiple !== null && p.multiple >= 2)
    .sort((a, b) => Number(a.collab) - Number(b.collab) || byMultiple(a, b));
  if (outliers.length < OUTLIER_MIN) {
    const rest = postViews
      .filter((p) => !outliers.includes(p) && p.engPer1k !== null)
      .sort((a, b) => (b.engPer1k ?? 0) - (a.engPer1k ?? 0))
      .slice(0, OUTLIER_MIN - outliers.length);
    outliers = [...outliers, ...rest];
  }
  outliers = outliers.slice(0, 8);

  // ---- stories ----
  const storyBrands = ser.map((s) => storyBrand(s, storyRows.filter((r) => r.brand_id === s.id)));
  const storyLeader = [...storyBrands].sort((a, b) => b.n - a.n)[0];
  const capAt = storyRows.reduce((m, r) => (r.captured_at > m ? r.captured_at : m), "");
  const stories: WeekStoriesPanel = {
    empty: storyRows.length === 0,
    capturedLabel: capAt ? `Live at ${dayMon(capAt.slice(0, 10))}, ${capAt.slice(11, 16)} UTC (last 24 h)` : "",
    brands: storyBrands,
    leader: storyLeader && storyLeader.n > 0 ? storyLeader.short : "",
    note: "Instagram shows no public story views: counts, cadence and stickers only.",
  };

  // ---- insights ----
  const cs = statById.get(client.id)!;
  const insights: Insight[] = [];
  if (dominant && top) {
    const p = dominant.post;
    insights.push({
      h: top.me ? `${top.short} led the week` : `${top.short} took ${share(clean(top))}% of the week's engagement`,
      p: p
        ? `Its top ${p.formatLabel.toLowerCase()} (${p.dayLabel}) drew ${p.metricLabel}${p.multiple !== null ? `; engagement ${p.multipleLabel.replace(" median", "")} the brand's median` : ""}. ${client.short} got ${share(clean(cs))}%.`
        : `${client.short} got ${share(clean(cs))}%.`,
      c: top.me ? GOOD : BAD,
    });
  }
  const odd = postViews.filter((p) => p.unusual).sort((a, b) => b.eng - a.eng)[0];
  if (odd) {
    insights.push({
      h: `One ${odd.short} ${FORMAT_ONE[odd.format].toLowerCase()} drew ${kfmt(odd.likes ?? 0)} likes and ${odd.comments} comments`,
      p: `${odd.multipleLabel.replace(" median", "")} the brand's median, with likes far above comments. Public data does not show why, so it is left out of the ranking. Worth studying as a creative.`,
      c: WATCH,
    });
  }
  const mostPosts = [...stats].sort((a, b) => b.thisWeek.posts - a.thisWeek.posts)[0];
  if (mostPosts && mostPosts.thisWeek.posts > 0 && mostPosts.id !== client.id) {
    const mix = FORMATS.filter((k) => mostPosts.thisWeek.byFormat[k] > 0)
      .map((k) => {
        const n = mostPosts.thisWeek.byFormat[k];
        return `${n} ${n === 1 ? FORMAT_ONE[k].toLowerCase() : FORMAT_LABEL[k].toLowerCase()}`;
      })
      .join(", ");
    insights.push({
      h: `${mostPosts.short} posted most: ${mostPosts.thisWeek.posts} vs your ${cs.thisWeek.posts}`,
      p: `Mix: ${mix}. Plus ${mostPosts.thisWeek.collabs} collab${mostPosts.thisWeek.collabs === 1 ? "" : "s"}.`,
      c: WATCH,
    });
  }
  const medBy = (k: WeekFormatKey) => {
    const fp = ownThis.filter((p) => p.format === k);
    return fp.length ? median(fp.map(postEng)) : null;
  };
  const fmtMed = FORMATS.map((k) => ({ k, m: medBy(k), n: ownThis.filter((p) => p.format === k).length })).filter((x) => x.m !== null && x.n >= 2);
  fmtMed.sort((a, b) => (b.m ?? 0) - (a.m ?? 0));
  if (fmtMed.length >= 2) {
    const [a, b] = fmtMed;
    insights.push({
      h: `${FORMAT_LABEL[a.k]} beat ${FORMAT_LABEL[b.k].toLowerCase()} on a typical post`,
      p: `Median ${kfmt(a.m!)} vs ${kfmt(b.m!)} likes + comments across all brands this week (${a.n} vs ${b.n} posts).`,
      c: WATCH,
    });
  }
  if (storyLeader && storyLeader.n > cs.stories) {
    insights.push({
      h: `${storyLeader.short} had ${storyLeader.n} stories live, you had ${cs.stories}`,
      p: `${storyLeader.cadenceLabel}; ${storyLeader.withFeedPost} reshared feed posts. Views are not public.`,
      c: BAD,
    });
  }
  insights.push({
    h: `You: ${cs.thisWeek.posts} posts, ${kfmt(cs.thisWeek.eng)} likes + comments (${cs.wowLabel.eng} vs last week)`,
    p: `Rank ${cs.rank} of ${stats.length}. ${cs.thisWeek.collabs} collab${cs.thisWeek.collabs === 1 ? "" : "s"} added ${kfmt(cs.collabEng)} more.`,
    c: ACCENT,
  });

  // ---- actions (do X -> expected outcome) ----
  const actions: Action[] = [];
  if (fmtMed.length >= 2 && cs.thisWeek.byFormat[fmtMed[0].k] < 2) {
    const k = fmtMed[0].k;
    const lead = [...stats].filter((s) => !s.me).sort((a, b) => b.thisWeek.byFormat[k] - a.thisWeek.byFormat[k])[0];
    actions.push({
      title: `Post 2 ${FORMAT_LABEL[k].toLowerCase()} a week`,
      why: `${FORMAT_LABEL[k]} had the highest median engagement this week (${kfmt(fmtMed[0].m!)}); ${lead ? `${lead.short} posted ${lead.thisWeek.byFormat[k]}, ` : ""}you posted ${cs.thisWeek.byFormat[k]}.`,
      do: k === "carousel" ? "Turn one reel idea and one product story into 6–8 slide carousels with a save-worthy last slide." : `Plan two ${FORMAT_ONE[k].toLowerCase()} slots in next week's calendar.`,
      outcome: "More likes and comments per post than the current mix, measured next week on this screen.",
      effort: "low",
      impact: "medium",
      topic: `ig:format:${k}`,
      proof: { label: `${FORMAT_LABEL[k]} posted ${thisWeek.label}`, them: lead ? String(lead.thisWeek.byFormat[k]) : "", us: String(cs.thisWeek.byFormat[k]), leader: lead?.short ?? "" },
    });
  }
  if (storyLeader && storyLeader.n >= cs.stories + 3) {
    const interactive = storyBrands.filter((b) => !b.me && b.stickers.some((x) => ["poll", "question", "quiz", "countdown"].includes(x.k)));
    actions.push({
      title: "Run a daily story sequence",
      why: `${storyLeader.short} had ${storyLeader.n} stories live (${storyLeader.cadenceLabel}); you had ${cs.stories}.${interactive.length ? ` ${interactive.map((b) => b.short).join(", ")} used poll or question stickers.` : ""}`,
      do: "Post 4–6 frames a day: reshare the day's post, add a poll or question sticker and one link sticker to the shop.",
      outcome: `Stories live, re-counted here weekly: you ${cs.stories}, ${storyLeader.short} ${storyLeader.n} today. Track link taps in Instagram Insights.`,
      effort: "low",
      impact: "low",
      topic: "stories:cadence",
      proof: { label: "Stories live at capture", them: String(storyLeader.n), us: String(cs.stories), leader: storyLeader.short },
    });
  }
  const bigOut = outliers.find((p) => !p.me && p.multiple !== null && p.multiple >= 3);
  if (bigOut) {
    actions.push({
      title: `Study ${possessive(bigOut.short)} ${bigOut.multipleLabel} ${FORMAT_ONE[bigOut.format].toLowerCase()}`,
      why: `${bigOut.dayLabel}: ${bigOut.metricLabel}, ${kfmt(bigOut.eng)} likes + comments${bigOut.collab ? " (a collab post)" : ""}${bigOut.unusual ? "; likes far above comments, so treat it as one creative, not a trend" : ""}.`,
      do: "Note its hook, length, audio and offer, then brief one test post in the same pattern for next week.",
      outcome: "A test of whether that pattern lifts your posts above your own median; compare on this screen next week.",
      effort: "low",
      impact: "medium",
      topic: `ig:outlier:${bigOut.short}`,
      proof: { label: "Likes + comments vs the brand's own median", them: bigOut.multipleLabel, us: cs.medianEng > 0 ? `${kfmt(cs.medianEng)} your median` : "", leader: bigOut.short },
    });
  }
  const collabLead = [...stats].filter((s) => !s.me).sort((a, b) => b.thisWeek.collabs - a.thisWeek.collabs)[0];
  if (actions.length < 3 && collabLead && collabLead.thisWeek.collabs > cs.thisWeek.collabs) {
    actions.push({
      title: "Add one creator collab a week",
      why: `${collabLead.short} appeared in ${collabLead.thisWeek.collabs} collab posts this week; you had ${cs.thisWeek.collabs}.`,
      do: "Co-author one post a week with a creator or partner account so it shows on both profiles.",
      outcome: "Collab posts on this screen next week, with the partner's plays counted apart from your own.",
      effort: "medium",
      impact: "medium",
      topic: "ig:collab",
      proof: { label: `Collab posts ${thisWeek.label}`, them: String(collabLead.thisWeek.collabs), us: String(cs.thisWeek.collabs), leader: collabLead.short },
    });
  }

  // ---- headline, notes ----
  const headline = dominant
    ? {
        title: top.me ? `${client.short} won the week on Instagram` : `${top.short} won the week on Instagram`,
        body: `${share(clean(top))}% of own-post engagement in ${thisWeek.label}. ${client.short}: ${share(clean(cs))}%, rank ${cs.rank} of ${stats.length}.${odd ? ` One unusual ${odd.short} post is left out.` : ""}`,
      }
    : { title: "A quiet week on Instagram", body: `No own-post engagement recorded in ${thisWeek.label}.` };

  const hidden = stats.reduce((a, s) => a + s.hiddenLikes, 0);
  const notes = [
    `This week = ${thisWeek.label}; last week = ${lastWeek.label}. Latest public posts per brand handle from one capture (a sample, not a full export).`,
    "Collabs = posts by another account with the brand as co-author; shown apart, never added to own totals.",
    "Engagement = visible likes + comments. Plays are reels only.",
    hidden ? `${hidden} own post${hidden === 1 ? "" : "s"} this week hid likes; those count comments only.` : "",
    "Stories: what was live at capture (24 h), no view counts.",
  ].filter(Boolean);
  const cap = [...rows, ...storyRows].reduce((m, r) => (r.captured_at > m ? r.captured_at : m), "");

  return {
    empty: false,
    thisWeek,
    lastWeek,
    headline,
    rankBasis: "Ranked by likes + comments on own posts this week (collabs shown apart). Posts with likes far above comments and 20×+ the brand's median are left out of the ranking and flagged.",
    brands: stats.map(({ id: _id, medianEng: _m, ...s }) => {
      void _id;
      void _m;
      return s;
    }),
    dominant,
    formats,
    formatTotals,
    outliers,
    posts: postViews,
    stories,
    insights,
    actions: actions.slice(0, 3),
    notes,
    source: `Instagram public posts and stories, captured ${cap ? dayMon(cap.slice(0, 10)) + " " + cap.slice(0, 4) : ""}`.trim(),
  };
}
