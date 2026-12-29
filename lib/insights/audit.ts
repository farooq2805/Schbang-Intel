/**
 * The audit frame: every screen reads as a section of the audit Schbang runs on
 * the client and its rivals. "What we audited" (a scope line from the rows,
 * with the screen's own capture dates), "What we found" (at most 3 findings,
 * each Strength, Gap or Risk with the items it names), the outliers, and
 * "What we recommend" (at most 3, each answering one finding). Overview gets
 * the audit summary: the scope across channels, a verdict built from the
 * stages its top 3 recommendations fix, and the top 3 outliers.
 *
 * docs/redesign/v3-premium-spec.md sections 1, 3, 4 and 6. Built from the
 * dataset and the other views only: no new numbers, no brand names in code.
 * Pure: no I/O, no clock.
 */
import type {
  ActionView,
  AuditScope,
  CreativeGroupView,
  Dashboard,
  Exemplar,
  FindingView,
  KpiView,
  LeverageLevel,
  OutlierView,
  ScreenId,
  ScreenView,
  StageKey,
  StageView,
  SystemView,
  Verdict,
} from "@/lib/model/dashboard";
import type { Dataset, GoogleAdCreativeRow } from "@/lib/model/rows";
import { groupExemplar } from "./adintel";
import { PROVEN_DAYS, PROVEN_RULE, retailerAds } from "./creativeGroups";
import { commas, dayMonYear } from "./format";
import { ALWAYS_ON_DAYS, stoppedLongRunners, THEME_DEFS, themesIn } from "./gads";
import { TIME_BY_FAMILY } from "./moves";
import { compact, LEARN_NOTE, OUTLIER_RULE, outlierOf, stripWithout, UNUSUAL_NOTE } from "./outliers";
import { kpiPair, kpiSolo, STAGES } from "./screens";
import { possessive } from "./tabs";

export const JUDGEMENT_NOTE = "Impact and effort are Schbang's judgement.";
const MAX = 3;
const MAX_EXEMPLARS = 4;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "28 Dec 2026", "21–28 Dec 2026", "30 Nov – 28 Dec 2026", "" for none. Dates only (no clock times). */
export function dateRange(isos: (string | null | undefined)[]): string {
  const ds = [...new Set(isos.filter((x): x is string => !!x && /^\d{4}-\d{2}-\d{2}/.test(x)).map((x) => x.slice(0, 10)))].sort();
  if (!ds.length) return "";
  const [a, b] = [ds[0], ds[ds.length - 1]];
  if (a === b) return dayMonYear(a);
  const d = (x: string) => +x.slice(8, 10);
  const m = (x: string) => MONTHS[+x.slice(5, 7) - 1];
  if (a.slice(0, 7) === b.slice(0, 7)) return `${d(a)}–${d(b)} ${m(b)} ${b.slice(0, 4)}`;
  if (a.slice(0, 4) === b.slice(0, 4)) return `${d(a)} ${m(a)} – ${d(b)} ${m(b)} ${b.slice(0, 4)}`;
  return `${dayMonYear(a)} – ${dayMonYear(b)}`;
}

const plural = (n: number, unit: string, many = `${unit}s`) => `${commas(n)} ${n === 1 ? unit : many}`;
const brandsWith = (ds: Dataset, ids: (string | null | undefined)[]) => new Set(ids.filter((x) => x && ds.brands.some((b) => b.id === x))).size;

function scope(sources: string, brands: number, items: string[], dates: string): AuditScope {
  const list = items.filter(Boolean);
  const line = [`What we audited: ${sources}`, brands ? plural(brands, "brand") : "", list.join(", "), dates ? `captured ${dates}` : ""].filter(Boolean).join(" · ");
  return { sources, brands, items: list.join(", "), dates, line };
}

/** What we audited, per screen: sources, brands, items and that screen's own capture dates. */
export function auditScopeOf(ds: Dataset, k: ScreenId): AuditScope | null {
  switch (k) {
    case "content": {
      const posts = ds.igWeekPosts ?? [];
      const stories = ds.igStories ?? [];
      if (!posts.length && !stories.length) return null;
      return scope(
        "Instagram posts and stories",
        brandsWith(ds, [...posts, ...stories].map((r) => r.brand_id)),
        [posts.length ? `${plural(posts.length, "post")} from the last 2 weeks` : "", stories.length ? `${plural(stories.length, "story", "stories")} live at capture` : ""],
        dateRange([...posts, ...stories].map((r) => r.captured_at)),
      );
    }
    case "ads": {
      const meta = ds.metaAds ?? [];
      const g = ds.googleAdCreatives ?? [];
      if (!meta.length && !g.length) return null;
      return scope(
        [meta.length ? "Meta Ad Library" : "", g.length ? "Google Ads Transparency" : ""].filter(Boolean).join(" and "),
        brandsWith(ds, [...meta, ...g].map((r) => r.brand_id)),
        [meta.length ? plural(meta.length, "Meta ad") : "", g.length ? plural(g.length, "Google ad") : ""],
        dateRange([...meta, ...g].map((r) => r.captured_at)),
      );
    }
    case "infl": {
      const t = ds.taggedPosts ?? [];
      if (!t.length) return null;
      const creators = new Set(t.map((x) => x.owner_username.toLowerCase())).size;
      return scope(
        "Instagram posts that tag each brand, and the creators' profiles",
        brandsWith(ds, t.map((r) => r.brand_id)),
        [plural(t.length, "tagged post"), plural(creators, "creator")],
        dateRange(t.map((r) => r.captured_at)),
      );
    }
    case "seo": {
      const kw = (ds.keywordVolumes ?? []).filter((r) => !r.not_measured);
      const serp = ds.serpQueries ?? [];
      if (!kw.length && !serp.length) return null;
      return scope(
        "Google search results, search volumes and Google Trends",
        ds.brands.length,
        [serp.length ? plural(serp.length, "search", "searches") + " checked" : "", kw.length ? plural(kw.length, "keyword") + " measured" : ""],
        dateRange([...serp.map((r) => r.fetched_at), ...kw.map((r) => r.captured_at), ...(ds.trendSeries ?? []).map((r) => r.fetched_at)]),
      );
    }
    case "ai": {
      const a = ds.aiAnswers ?? [];
      if (!a.length) return null;
      const engines = new Set(a.map((r) => r.engine_label)).size;
      const qs = new Set(a.map((r) => r.question)).size;
      return scope(`${plural(engines, "AI engine")}`, ds.brands.length, [plural(qs, "shopper question"), plural(a.length, "answer")], dateRange(a.map((r) => r.captured_at)));
    }
    case "web": {
      const ps = ds.pageSpeed ?? [];
      const shots = ds.siteShots ?? [];
      if (!ps.length && !shots.length && !(ds.siteAudits ?? []).length) return null;
      return scope(
        "Each brand's website: speed, first screen and page code",
        brandsWith(ds, [...ps, ...shots].map((r) => r.brand_id)),
        [ps.length ? plural(ps.length, "speed test") : "", shots.length ? plural(shots.length, "page") + " captured" : ""],
        dateRange([...ps, ...shots, ...(ds.siteAudits ?? [])].map((r) => r.captured_at)),
      );
    }
    case "comp": {
      const g = ds.googleAdCreatives ?? [];
      const r = ds.reddit ?? [];
      if (!g.length && !r.length) return null;
      const threads = r.filter((x) => (x as { kind?: string }).kind !== "comment").length;
      return scope(
        [g.length ? "Google ad copy" : "", r.length ? "Reddit" : ""].filter(Boolean).join(" and "),
        ds.brands.length,
        [g.length ? plural(g.length, "Google ad") : "", r.length ? plural(threads, "Reddit post") : ""],
        dateRange([...g, ...r].map((x) => x.captured_at)),
      );
    }
    case "shelf": {
      const s = ds.shelf ?? [];
      if (!s.length) return null;
      const platforms = new Set(s.map((r) => r.platform)).size;
      const queries = new Set(s.map((r) => r.query)).size;
      const loc = s[0]?.location ? `, from ${s[0].location.replace(/\s+\d{6}$/, "")}` : "";
      return scope(`${plural(platforms, "shopping app")}, ${plural(queries, "search", "searches")}${loc}`, 0, [plural(s.length, "listing")], dateRange(s.map((r) => r.captured_at)));
    }
  }
  return null;
}

/** The Overview's scope: every channel with rows, the brands and the whole date range. */
export function overviewScope(ds: Dataset): AuditScope {
  const client = ds.brands.find((b) => b.is_client);
  const rivals = ds.brands.filter((b) => !b.is_client).length;
  const shelfApps = new Set((ds.shelf ?? []).map((r) => r.platform)).size;
  const channels = [
    (ds.igWeekPosts ?? []).length || (ds.igPosts ?? []).length ? "Instagram" : "",
    (ds.metaAds ?? []).length || (ds.googleAdCreatives ?? []).length ? "Meta and Google ads" : "",
    (ds.taggedPosts ?? []).length ? "creators" : "",
    (ds.serpQueries ?? []).length || (ds.keywordVolumes ?? []).length ? "Google search" : "",
    (ds.aiAnswers ?? []).length ? "AI answers" : "",
    (ds.pageSpeed ?? []).length || (ds.siteShots ?? []).length ? "websites" : "",
    shelfApps ? `${shelfApps} shopping apps` : "",
    (ds.reddit ?? []).length ? "Reddit" : "",
  ].filter(Boolean);
  const isoAll = [
    ...(ds.igWeekPosts ?? []).map((r) => r.captured_at),
    ...(ds.igStories ?? []).map((r) => r.captured_at),
    ...(ds.metaAds ?? []).map((r) => r.captured_at),
    ...(ds.googleAdCreatives ?? []).map((r) => r.captured_at),
    ...(ds.taggedPosts ?? []).map((r) => r.captured_at),
    ...(ds.aiAnswers ?? []).map((r) => r.captured_at),
    ...(ds.serpQueries ?? []).map((r) => r.fetched_at),
    ...(ds.pageSpeed ?? []).map((r) => r.captured_at),
    ...(ds.siteShots ?? []).map((r) => r.captured_at),
    ...(ds.shelf ?? []).map((r) => r.captured_at),
    ...(ds.reddit ?? []).map((r) => r.captured_at),
  ];
  const range = dateRange(isoAll);
  const join = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  const line = `Audit of ${client?.name ?? ds.client.name} and ${plural(rivals, "rival")} across ${join(channels)}${range ? ` · captured ${range}` : ""}`;
  return { sources: join(channels), brands: ds.brands.length, items: "", dates: range, line };
}

// ---------------------------------------------------------------- shared helpers

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
const kpi = (v: ScreenView | undefined, id: string) => v?.kpis.find((k) => k.id === id);

/** A recommendation built here (not from the move pool): same shape as the screen's actions. */
function rec(
  v: ScreenView,
  o: { id: string; topic: string; title: string; because: string; findingId: string; how: string; channel: string; measure: string; effort: ActionView["effort"]; impact: ActionView["impact"]; leverage: LeverageLevel; why: string },
): ActionView {
  const label: Record<LeverageLevel, ActionView["leverageLabel"]> = { 5: "Rule", 6: "Information", 7: "Loop", 10: "Structure", 11: "Buffer", 12: "More of the same" };
  return {
    id: o.id,
    topic: o.topic,
    stage: v.stage,
    screen: v.key,
    title: o.title,
    finding: o.because,
    proof: { label: "", you: "", them: "", themName: "" },
    why: o.why,
    how: o.how,
    channel: o.channel,
    measure: o.measure,
    effort: o.effort,
    impact: o.impact,
    timeToImpact: TIME_BY_FAMILY[o.topic.split(":")[0]] ?? "4-8 weeks",
    leverage: o.leverage,
    leverageLabel: label[o.leverage],
    findingId: o.findingId,
    because: o.because,
  };
}

/** A because-line: one short sentence, no parentheses; a long line keeps its first clause. */
export function shortBecause(s: string): string {
  let t = s.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
  if (words(t) > 22 && t.includes(";")) t = t.slice(0, t.indexOf(";"));
  t = t.replace(/[;,:]\s*$/, "");
  return /[.!?]$/.test(t) ? t : `${t}.`;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** A screen action, pointed at its finding, with a because-line (its finding sentence by default). */
function fromAction(a: ActionView, findingId: string, because?: string): ActionView {
  return { ...a, findingId, because: because ?? shortBecause(a.finding) };
}

/**
 * Logic rule: "do what <rival> does" is not a recommendation when you already match or lead that rival on the
 * measure the action rests on (its proof pair).
 */
export function copiesARivalYouLead(a: Pick<ActionView, "title" | "proof">): boolean {
  if (!/\bthe way .+ does\b|\blike .+ does\b/i.test(a.title)) return false;
  const n = (s: string) => {
    const m = /-?\d[\d,.]*/.exec(s ?? "");
    return m ? Number(m[0].replace(/,/g, "")) : NaN;
  };
  const y = n(a.proof.you);
  const t = n(a.proof.them);
  return Number.isFinite(y) && Number.isFinite(t) && y >= t;
}

/** The recommendations: the Overview's pick first when it lives here, then the mapped ones; at most 3, one per finding. */
function finishRecs(v: ScreenView, recs: (ActionView | null | undefined)[], findings: FindingView[]): ActionView[] {
  const ids = new Set(findings.map((f) => f.id));
  const top = v.actions.find((a) => a.overviewRank);
  const list = recs.filter((a): a is ActionView => !!a && !copiesARivalYouLead(a) && !!a.findingId && ids.has(a.findingId));
  const ordered = top ? [...list.filter((a) => a.id === top.id), ...list.filter((a) => a.id !== top.id)] : list;
  const seen = new Set<string>();
  return ordered.filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true))).slice(0, MAX);
}

function exemplarFromStory(id: string, img: string | null, brand: string, me: boolean, date: string): Exemplar {
  return { kind: "ig-post", id, brand, me, img, title: "Story", num: "", date, link: null, format: "Story" };
}

// ---------------------------------------------------------------- Social content

function content(ds: Dataset, d: Dashboard, v: ScreenView) {
  const w = d.week;
  const out = d.outliers?.byScreen.content ?? [];
  const share = kpi(v, "content.share");
  const posts = kpi(v, "content.posts");
  const me = w.brands.find((b) => b.me);
  const findings: FindingView[] = [];
  // 1. Who took the week, and the post it rests on.
  const leader = share?.themName && share.state !== "lead" ? w.brands.find((b) => b.short === share.themName) : undefined;
  const best = leader ? w.posts.filter((p) => p.brand === leader.brand && p.thisWeek && !p.collab).sort((a, b) => b.eng - a.eng)[0] : undefined;
  if (leader && best && share) {
    const of = leader.thisWeek.eng > 0 ? best.eng / leader.thisWeek.eng : 0;
    const what = best.plays ? `${compact(best.plays)} plays, ${commas(best.eng)} likes + comments` : `${commas(best.eng)} likes + comments`;
    findings.push({
      id: "content.rival",
      verdict: "gap",
      kpiId: "content.share",
      text: of >= 0.5 ? `${possessive(leader.short)} week rests on one ${best.formatLabel.toLowerCase().replace(/\s*\(.*\)$/, "")}: ${what}.` : `${possessive(leader.short)} best post this week drew ${what}.`,
      exemplars: [
        {
          kind: "ig-post",
          id: best.shortcode,
          brand: leader.short,
          me: false,
          img: best.img,
          title: best.text.split("\n")[0]?.slice(0, 70) ?? "",
          num: best.plays ? `${compact(best.plays)} plays` : `${commas(best.eng)} likes + comments`,
          date: `posted ${dayMonYear(best.postedAt.slice(0, 10))}`,
          link: best.url,
          format: best.formatLabel,
        },
      ],
    });
  }
  // 2. Your own pattern-breaker.
  const mine = out.find((o) => o.isClient);
  if (mine) {
    const fmt = (mine.item.format ?? "post").toLowerCase();
    findings.push({
      id: "content.own",
      verdict: "strength",
      text: `Your ${mine.flags.includes("collab") ? "collab " : ""}${fmt} drew ${mine.item.num}, ${mine.multipleLabel.replace(/ usual$/, "")} your own posts' usual.`,
      exemplars: [mine.item],
      ...(mine.flags.includes("small-sample") ? { note: `Usual is the median of your ${mine.n} own posts in the last 2 weeks, a small sample.` } : {}),
    });
  }
  // 3. Stories.
  const st = w.stories.empty ? null : w.stories;
  const stMe = st?.brands.find((b) => b.me);
  const stTop = st ? [...st.brands].filter((b) => !b.me).sort((a, b) => b.n - a.n)[0] : undefined;
  let storiesKpi: KpiView | null = null;
  const storyDate = dateRange((ds.igStories ?? []).map((r) => r.captured_at));
  if (stMe && stTop) {
    storiesKpi = kpiPair("content.stories", "Stories live at capture", { n: stMe.n, s: String(stMe.n) }, { n: stTop.n, s: String(stTop.n), name: stTop.short }, { note: storyDate ? `Captured ${storyDate}` : undefined });
    if (stTop.n > stMe.n)
      findings.push({
        id: "content.stories",
        verdict: "gap",
        kpiId: "content.stories",
        text: `${stTop.short} had ${stTop.n} stories live at capture; you had ${stMe.n}.`,
        exemplars: stTop.thumbs.filter((t) => t.img).slice(0, MAX_EXEMPLARS).map((t) => exemplarFromStory(t.id, t.img, stTop.short, false, storyDate ? `captured ${storyDate}` : "")),
      });
  }
  const few = leader && leader.thisWeek.posts < 3 ? ` from ${plural(leader.thisWeek.posts, "post")}, a small sample` : "";
  const verdict =
    leader && share && mine
      ? `${leader.short} took ${share.them} of this week's engagement${few}; your best post was a ${mine.flags.includes("collab") ? "collab " : ""}${(mine.item.format ?? "post").toLowerCase()} at ${mine.multipleLabel.replace(/ usual$/, "")} your usual.`
      : leader && share
        ? `${leader.short} took ${share.them} of this week's engagement${few}; you took ${share.you}.`
        : shortBecause(v.answer);
  // Recommendations, one per finding.
  const reply = v.actions.find((a) => a.topic?.startsWith("ig:rival:"));
  const story = v.actions.find((a) => a.topic?.startsWith("stories"));
  const recs = [
    mine
      ? rec(v, {
          id: "content-repeat-outlier",
          topic: "ig:repeat",
          title: mine.flags.includes("collab") ? "Make more collab reels like your best post" : `Make more ${(mine.item.format ?? "post").toLowerCase()}s like your best post`,
          because: `It drew ${mine.multipleLabel.replace(/ usual$/, "")} your own posts' usual.`,
          findingId: "content.own",
          how: `Brief the next posts on what this one has: ${mine.learn.replace(/^Likely why: /, "").replace(/\.$/, "")}. Keep one variable new each time.`,
          channel: "Instagram",
          measure: me ? `Likes + comments on your own posts: ${commas(me.thisWeek.eng)} this week. Re-counted on next week's refresh.` : "Likes + comments on your own posts. Re-counted on next week's refresh.",
          effort: "low",
          impact: "medium",
          leverage: 7,
          why: "A post far above your usual shows a format your audience already answers.",
        })
      : null,
    reply ? fromAction(reply, "content.rival") : null,
    story ? fromAction(story, "content.stories") : null,
  ];
  return {
    verdict,
    scoreline: [share, posts, storiesKpi].filter((x): x is KpiView => !!x),
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [
      `Sources: ${w.source}`,
      `This week = ${w.thisWeek.label}. Outliers use both weeks of posts; collabs are compared with the brand's own posts' median.`,
      "A post with likes far above its comments is flagged: reach may be paid, and public data can't show why.",
      w.stories.empty ? "" : `Stories: ${w.stories.note}`,
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Ads

function ads(ds: Dataset, d: Dashboard, v: ScreenView) {
  const groups = d.creativeGroups ?? [];
  const client = ds.brands.find((b) => b.is_client);
  const out = d.outliers?.byScreen.ads ?? [];
  const metaG = groups.filter((g) => g.src === "meta");
  const provenBy = new Map<string, CreativeGroupView[]>();
  for (const g of metaG) if (g.proven) provenBy.set(g.brandId, [...(provenBy.get(g.brandId) ?? []), g]);
  const rivals = ds.brands.filter((b) => !b.is_client);
  const provTop = [...rivals].sort((a, b) => (provenBy.get(b.id)?.length ?? 0) - (provenBy.get(a.id)?.length ?? 0) || a.sort - b.sort)[0];
  const myProven = client ? (provenBy.get(client.id) ?? []).sort((a, b) => (b.days ?? 0) - (a.days ?? 0)) : [];
  const topN = provTop ? (provenBy.get(provTop.id)?.length ?? 0) : 0;
  const provenKpi =
    client && provTop && metaG.length
      ? kpiPair("ads.proven", "Proven Meta creatives", { n: myProven.length, s: String(myProven.length) }, { n: topN, s: String(topN), name: provTop.short }, { gloss: PROVEN_RULE, note: `Own-page ads live ${PROVEN_DAYS}+ days` })
      : null;
  const stopped = client ? stoppedLongRunners(ds, client.id) : [];
  const lastStop = stopped.map((r) => r.last_shown.slice(0, 10)).sort().at(-1);
  const findings: FindingView[] = [];
  // 1. The longest-running creatives, shown.
  const longest = d.adIntel?.meta.insights.find((i) => i.exemplars?.length);
  if (longest?.exemplars?.length) {
    const ex = longest.exemplars;
    findings.push({ id: "ads.longest", verdict: ex[0].me ? "strength" : "gap", text: `${longest.h}.`, exemplars: ex.slice(0, MAX_EXEMPLARS), ...(ex.length > MAX_EXEMPLARS ? { more: ex.length } : {}) });
  }
  // 2. Proven Google ads switched off: your own system, so a Risk.
  if (stopped.length && client) {
    const seen = new Set<string>();
    const ex: Exemplar[] = [];
    for (const r of stopped) {
      const key = r.image_hash ?? `${r.headline}|${r.description}`;
      if (seen.has(key)) continue;
      seen.add(key);
      ex.push({
        kind: "google-ad",
        id: r.creative_id,
        brand: client.short,
        me: true,
        img: r.image_path && r.image_path.startsWith("/") ? r.image_path : null,
        hash: r.image_hash ?? null,
        title: r.headline || r.description || (r.format === "VIDEO" ? "Video ad" : r.format === "IMAGE" ? "Image ad" : "Text ad"),
        num: `${r.served_days} days`,
        date: `last shown ${dayMonYear(r.last_shown.slice(0, 10))}`,
        link: r.library_url || null,
        format: r.format === "TEXT" ? "Text ad" : r.format === "IMAGE" ? "Image ad" : "Video ad",
      });
    }
    findings.push({
      id: "ads.google-off",
      verdict: "risk",
      kpiId: "ads.google-live",
      text: `${stopped.length} of your Google ads that ran ${ALWAYS_ON_DAYS}+ days stopped${lastStop ? `; the last on ${dayMonYear(lastStop)}` : ""}.`,
      exemplars: ex.slice(0, MAX_EXEMPLARS),
      ...(stopped.length > MAX_EXEMPLARS ? { more: stopped.length } : {}),
    });
  }
  // 3. Your Meta mix: product-feed tiles and the one real creative that is proven.
  const mine = client ? metaG.filter((g) => g.brandId === client.id) : [];
  const ownN = mine.reduce((a, g) => a + g.ads, 0);
  const feed = mine.find((g) => g.catalogue);
  if (client && ownN && provenKpi) {
    const first = myProven[0];
    const feedPart = feed ? `${feed.ads} of your ${ownN} own Meta ads are product-feed tiles` : `You run ${plural(ownN, "own Meta ad")}`;
    const provenPart = !first ? "none of your real creatives has run 90+ days" : myProven.length === 1 ? `your only proven creative has run ${first.days} days` : `${myProven.length} real creatives are proven, the longest ${first.days} days`;
    findings.push({
      id: "ads.mix",
      verdict: myProven.length >= topN ? "strength" : "gap",
      kpiId: "ads.proven",
      text: `${feedPart}; ${provenPart}.`,
      exemplars: [...myProven.slice(0, 3).map(groupExemplar), ...(feed ? [groupExemplar(feed)] : [])].slice(0, MAX_EXEMPLARS),
      note: `${mine.length - (feed ? 1 : 0)} distinct creatives${feed ? ` plus ${feed.ads} product-feed ads in one card` : ""}`,
    });
  }
  const verdict =
    provTop && provenKpi
      ? `${provTop.short} keeps ${plural(topN, "proven creative")} running; you keep ${myProven.length}${stopped.length ? `, and ${stopped.length} of your proven Google ads are off` : ""}.`
      : v.answer;
  const live = kpi(v, "ads.google-live");
  const meta = kpi(v, "ads.meta");
  const reenable = v.actions.find((a) => a.topic === "gads:reenable" || a.topic === "gads:always-on");
  const myOut = out.find((o) => o.isClient && o.channel === "meta");
  const recs = [
    reenable ? fromAction(reenable, "ads.google-off", stopped.length ? `They ran ${ALWAYS_ON_DAYS}+ days, the best public sign an ad works.` : undefined) : null,
    myProven[0]
      ? rec(v, {
          id: "ads-variants",
          topic: "meta:variants",
          title: `Make variants of your ${myProven[0].days}-day ad`,
          because: myOut ? `It has run ${myOut.multipleLabel.replace(/ usual$/, "")} your usual days live.` : `It is your longest-running real creative.`,
          findingId: "ads.mix",
          how: myOut
            ? `Keep what it has (${myOut.learn.replace(/^Likely why: /, "").replace(/\.$/, "")}) and change one element per variant: headline, product or background. Judge each after 30 days live.`
            : "Change one element per variant: headline, product or background. Judge each after 30 days live.",
          channel: "Meta ads",
          measure: `Proven Meta creatives: you ${myProven.length} today. Re-counted on next week's refresh.`,
          effort: "low",
          impact: "medium",
          leverage: 7,
          why: "An ad a brand keeps paying for is the best public sign it works; its variants start from proof.",
        })
      : null,
    provTop && longest
      ? rec(v, {
          id: "ads-judge-days",
          topic: "meta:judge",
          title: "Judge new Meta ads by days live, not launches",
          because: `${provTop.short} keeps ${plural(topN, "creative")} live ${PROVEN_DAYS}+ days; you keep ${myProven.length}.`,
          findingId: "ads.longest",
          how: `Review every new ad at 30 days: keep and vary the ones still earning, switch off the rest. Report proven creatives (live ${PROVEN_DAYS}+ days) each month next to launches.`,
          channel: "Meta ads",
          measure: `Proven Meta creatives: you ${myProven.length} today. Re-counted on next week's refresh.`,
          effort: "low",
          impact: "medium",
          leverage: 5,
          why: "What a brand keeps running is what it trusts; launches alone count effort, not winners.",
        })
      : null,
  ];
  const retail = client ? retailerAds(ds, client.id) : [];
  const retailN = retail.reduce((a, r) => a + r.n, 0);
  return {
    verdict,
    scoreline: [provenKpi, live, meta ? { ...meta, note: "Ad Library count; counts, not spend" } : null].filter((x): x is KpiView => !!x),
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [
      `Sources: ${v.source}.`,
      PROVEN_RULE,
      "Same creative = the same image or the same title and body; product-feed (catalogue) ads are folded into one card and never count as proven.",
      client && ownN ? `We read ${plural(ownN, "ad")} from your own Meta page: ${mine.length - (feed ? 1 : 0)} distinct creatives${feed ? `, plus ${feed.ads} product-feed ads` : ""}.` : "",
      retailN ? `${plural(retailN, "more ad")} from retailers mention you (${retail.map((r) => `${r.page} ${r.n}`).join(", ")}); not counted as yours.` : "",
      "Meta shows no spend or results, and Google no impressions: we read how long an ad runs, counts not spend.",
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Influencers

function infl(ds: Dataset, d: Dashboard, v: ScreenView) {
  const rows = d.inflRows;
  const client = ds.brands.find((b) => b.is_client);
  const me = rows.find((r) => r.brand === client?.name);
  const top = [...rows].filter((r) => r !== me).sort((a, b) => b.playsN - a.playsN)[0];
  const byName = new Map(ds.brands.map((b) => [b.name, b]));
  const topRow = top ? byName.get(top.brand) : undefined;
  const findings: FindingView[] = [];
  // 1. The rival's creator lead, and how much of it is one reel.
  const best = topRow ? (ds.taggedPosts ?? []).filter((t) => t.brand_id === topRow.id).sort((a, b) => b.plays - a.plays)[0] : undefined;
  const share = best && top && top.playsN > 0 ? best.plays / top.playsN : 0;
  const followers = new Map((ds.creators ?? []).map((c) => [c.username.toLowerCase(), c.followers]));
  // A creator post that is also a brand's own (collab) post: its stored post image stands in when the tagged row has none.
  const postImg = new Map((ds.igWeekPosts ?? []).filter((p) => p.image_path).map((p) => [p.shortcode, p.image_path]));
  const taggedEx = (t: NonNullable<typeof best>, brand: string, mine: boolean): Exemplar => ({
    kind: "tagged-post",
    id: t.short_code || t.id,
    brand,
    me: mine,
    img: t.image_path ?? (t.short_code ? postImg.get(t.short_code) : undefined) ?? null,
    title: `@${t.owner_username}${followers.get(t.owner_username.toLowerCase()) ? ` · ${compact(followers.get(t.owner_username.toLowerCase())!)} followers` : ""}`,
    num: `${compact(t.plays)} plays`,
    date: `posted ${dayMonYear(t.posted_at.slice(0, 10))}`,
    link: t.url || null,
    format: t.product_type === "clips" ? "Reel" : "Post",
  });
  if (top && best && me && top.playsN > me.playsN) {
    findings.push({
      id: "infl.concentration",
      verdict: "gap",
      kpiId: "infl.plays",
      text: share >= 0.5 ? `${Math.round(share * 100)}% of ${possessive(top.short)} ${top.plays} creator plays come from one reel by @${best.owner_username}.` : `${top.short} leads creator plays, ${top.plays} to your ${me.plays}; its best reel drew ${compact(best.plays)}.`,
      exemplars: [taggedEx(best, top.short, false)],
    });
  }
  // 2. Disclosed paid posts.
  const paidTop = [...rows].filter((r) => r !== me).sort((a, b) => b.paid - a.paid)[0];
  const paidRow = paidTop ? byName.get(paidTop.brand) : undefined;
  if (me && paidTop && paidRow && paidTop.paid > me.paid) {
    const paidPosts = (ds.taggedPosts ?? []).filter((t) => t.brand_id === paidRow.id && t.paid_partnership).sort((a, b) => b.plays - a.plays);
    findings.push({
      id: "infl.paid",
      verdict: "gap",
      kpiId: "infl.paid",
      text: `You have ${me.paid === 0 ? "no" : me.paid} disclosed paid creator ${me.paid === 1 ? "post" : "posts"}; ${paidTop.short} has ${paidTop.paid}.`,
      exemplars: paidPosts.slice(0, MAX_EXEMPLARS).map((t) => taggedEx(t, paidTop.short, false)),
    });
  }
  // 3. Good-fit creators not yet posting for you.
  const fits = d.goodFit.empty ? [] : d.goodFit.prospects.filter((p) => !p.alsoSeen);
  if (fits.length) {
    const ex = fits.slice(0, MAX).map(
      (p): Exemplar => ({
        kind: "creator",
        id: p.u,
        brand: "",
        me: false,
        img: p.pic,
        title: `@${p.u}`,
        num: `fit score ${p.fit} of 100`,
        date: `${p.followersLabel} followers`,
        link: p.link,
        format: p.niche,
      }),
    );
    // Unsigned creators are room to win, not something the client leads on: a Gap, with the fit score labelled an estimate.
    findings.push({ id: "infl.goodfit", verdict: "gap", kpiId: "infl.goodfit", text: `${fits.length} good-fit creators already post in your category, none yet for you.`, exemplars: ex, more: fits.length, note: "Fit score is our estimate from public profiles and posts." });
  }
  const verdict =
    top && best && share >= 0.5
      ? `${possessive(top.short)} lead in creator plays is one reel: ${compact(best.plays)} of its ${top.plays} plays.`
      : top && me && top.playsN > me.playsN
        ? `${possessive(top.short)} creator tags earn ${top.plays} plays to your ${me.plays}${top.topCat ? `, mostly from ${top.topCat.toLowerCase()} creators` : ""}.`
        : shortBecause(v.answer.replace(/\s+\S[^.]*leads \w+ overall[^.]*\.$/, ""));
  const plays = kpi(v, "infl.plays");
  const paid = kpi(v, "infl.paid");
  const goodfit = fits.length ? kpiSolo("infl.goodfit", "Good-fit creators not yet yours", String(fits.length), { youN: fits.length, note: "Post in your category, not for you" }) : null;
  const outRival = (d.outliers?.byScreen.infl ?? []).find((o) => !o.isClient && o.item.brand === top?.short);
  const programme = v.actions.find((a) => a.id === "infl-paid-programme" || a.topic?.startsWith("infl:paid"));
  const recs = [
    fits.length
      ? rec(v, {
          id: "infl-sign-top",
          topic: "infl:sign",
          title: `Sign your top ${Math.min(MAX, fits.length)} good-fit creators`,
          because: `${fits.slice(0, MAX).map((p) => `@${p.u}`).join(", ")}: estimated fit scores ${fits.slice(0, MAX).map((p) => p.fit).join(", ")} of 100.`,
          findingId: "infl.goodfit",
          how: "Offer each a paid, disclosed post in the format their best recent reel used, with one product and one claim.",
          channel: "Creators",
          measure: me ? `Plays on posts that tag you: ${me.plays} today. Re-counted on next week's refresh.` : "Plays on posts that tag you. Re-counted on next week's refresh.",
          effort: "medium",
          impact: "medium",
          leverage: 12,
          why: "Plays follow the creator's audience; creators already in your category reach your shoppers.",
        })
      : null,
    programme ? fromAction(programme, "infl.paid") : null,
    outRival && top
      ? rec(v, {
          id: "infl-brief-like-outlier",
          topic: "infl:brief",
          title: `Brief a creator reel like ${possessive(top.short)} top one`,
          because: `One reel drew ${outRival.value} plays, ${outRival.multipleLabel.replace(/ usual$/, "")} ${possessive(top.short)} usual.`,
          findingId: "infl.concentration",
          how: `Brief on what that reel has: ${outRival.learn.replace(/^Likely why: /, "").replace(/\.$/, "")}.`,
          channel: "Creators",
          measure: me ? `Plays on posts that tag you: ${me.plays} today. Re-counted on next week's refresh.` : "Plays on posts that tag you.",
          effort: "medium",
          impact: "medium",
          leverage: 12,
          why: "One reel far above its brand's usual shows a creator format worth testing, not a trend.",
        })
      : null,
  ];
  return {
    verdict,
    scoreline: [plays, paid, goodfit].filter((x): x is KpiView => !!x),
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [`Sources: ${v.source}.`, d.goodFit.empty ? "" : `Good-fit creators: ${d.goodFit.method.fit}`, "Fit score is out of 100; tagged posts are a sample of each brand's latest."].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Part B helpers

const signedN = (n: number) => (n < 0 ? `−${Math.abs(n)}` : n > 0 ? `+${n}` : "0");
const noParens = (s: string) => s.replace(/\s*\([^)]*\)/g, "").replace(/\s+/g, " ").trim();
const joinAnd = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** At most `n` words of plain text; a cut ends with an ellipsis. */
export function clipWords(s: string, n: number): string {
  const ws = s.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return ws.length <= n ? ws.join(" ") : `${ws.slice(0, n).join(" ").replace(/[,;:.]$/, "")}…`;
}

/** Markdown to plain lines: no headings, emphasis, links or list marks. */
function plainLines(md: string): string[] {
  return md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`#>]+/g, "")
    .split(/\n+/)
    .map((l) => l.replace(/^\s*(?:[-•]|\d+[.)])\s+/, "").trim())
    .filter((l) => l.length > 2);
}

/** The line of an AI answer that names one of `names` (else its first line), as a quote of at most 30 words. */
export function answerExcerpt(md: string, names: string[]): string {
  const lines = plainLines(md);
  const hit = lines.find((l) => names.some((n) => n && l.toLowerCase().includes(n.toLowerCase())));
  return clipWords((hit ?? lines[0] ?? "").replace(/\[\d+\]/g, "").replace(/\s+([.,;:])/g, "$1"), 30);
}

/**
 * Share of a text's words that read as words (copy read off a screenshot can carry stray marks such as "= f fr |").
 * 0 for empty text; a headline cut short ("…" or "...") loses a tenth.
 */
export function readable(s: string): number {
  const ws = (s ?? "").split(/\s+/).filter((w) => w && !/^[-–—·]$/.test(w));
  if (!ws.length) return 0;
  const ok = ws.filter((w) => /^[("“]?[A-Za-z0-9₹#][A-Za-z0-9'’&%:,.!?+/₹-]*[)"”]?$/.test(w) && !/^[a-z]{1,2}$/.test(w.replace(/[^a-z]/g, "")) || /^(a|an|in|of|to|on|by|is|or|it|we|no|my|at|as|be|so|up|g)$/i.test(w)).length;
  return ok / ws.length - (/\.\.\.|…/.test(s) ? 0.1 : 0);
}

// ---------------------------------------------------------------- SEO & search

function seo(ds: Dataset, d: Dashboard, v: ScreenView) {
  const sos = kpi(v, "seo.sos");
  const client = ds.brands.find((b) => b.is_client);
  const ws = d.board.whiteSpace;
  const growth = (d.board.strengths ?? []).find((s) => s.screen === "seo" && /fastest/i.test(s.h));
  const copy = (d.outliers?.byScreen.seo ?? []).find((o) => o.kind === "copy");
  const findings: FindingView[] = [];
  if (sos?.them && sos.themName) {
    findings.push({
      id: "seo.sos",
      verdict: sos.state === "lead" ? "strength" : "gap",
      kpiId: "seo.sos",
      text: `${sos.themName} gets ${sos.them} of searches for the ${ds.brands.length} brands' names; you get ${sos.you}, on a 12-month average.`,
      exemplars: [],
    });
  }
  if (growth) findings.push({ id: "seo.growth", verdict: "strength", text: `${growth.h.replace(/\+(\d)/, "$1")}.`, exemplars: [] });
  if (ws && ws.keywords.length) {
    const top = ws.keywords[0];
    findings.push({
      id: "seo.open",
      verdict: "gap",
      kpiId: "seo.open",
      text: `${plural(ws.keywords.length, "search", "searches")}, ${ws.volumeLabel} a month, have no tracked brand or marketplace in Google's top 3; “${top.keyword}” alone gets ${top.volumeLabel}.`,
      exemplars: ws.keywords.slice(0, MAX_EXEMPLARS).map(
        (k): Exemplar => ({
          kind: "serp-result",
          id: k.keyword,
          brand: "",
          me: false,
          img: null,
          title: k.keyword,
          num: `${k.volumeLabel} a month`,
          date: k.holders[0] ? `#1 today: ${k.holders[0]}` : "",
          link: `https://www.google.com/search?q=${encodeURIComponent(k.keyword)}`,
          format: "Search",
        }),
      ),
      ...(ws.keywords.length > MAX_EXEMPLARS ? { more: ws.keywords.length } : {}),
    });
  }
  // The rival's #1 on a big category search: where it stands, for the scoreline and the recommendation.
  const copyKw = copy?.item.id;
  const dom = client?.domain?.replace(/^www\./, "") ?? "";
  const myPos = copyKw && dom ? (ds.serpResults ?? []).filter((r) => r.keyword === copyKw && (r.domain === dom || r.domain.endsWith(`.${dom}`))).sort((a, b) => a.position - b.position)[0]?.position : undefined;
  const scoreline: KpiView[] = [];
  if (sos) scoreline.push({ ...sos, note: "12-month average" });
  if (ws && ws.keywords.length)
    scoreline.push(kpiSolo("seo.open", "Open category searches", String(ws.keywords.length), { state: "behind", note: `${ws.volumeLabel} a month; no tracked brand or marketplace in the top 3`, youN: ws.keywords.length, higherIsBetter: false }));
  if (copy && copyKw)
    scoreline.push(kpiSolo("seo.copy", `“${copyKw}” on Google`, myPos ? `#${myPos}` : "Not on page 1", { state: "behind", note: `${copy.value} searches a month; ${copy.item.brand} holds #1` }));
  const verdict =
    sos?.them && sos.themName && sos.state !== "lead"
      ? `${sos.themName} owns ${sos.them} of brand searches to your ${sos.you}${growth ? ", though your brand search is growing fastest" : ""}.`
      : sos
        ? `You lead brand searches with ${sos.you}${ws?.keywords.length ? `, but ${plural(ws.keywords.length, "big search", "big searches")} have no brand in Google's top 3` : ""}.`
        : shortBecause(v.answer);
  const openAct = v.actions.find((a) => a.topic === "kw:white-space");
  const copyAct = copyKw ? v.actions.find((a) => a.topic === `kw:${copyKw}`) : undefined;
  const recs = [
    openAct ? fromAction({ ...openAct, title: noParens(openAct.title) }, "seo.open", ws ? `No tracked brand or marketplace holds Google's top 3 for them: ${ws.volumeLabel} searches a month.` : undefined) : null,
    copyAct && copy && findings.some((f) => f.id === "seo.sos")
      ? fromAction(
          { ...copyAct, title: noParens(copyAct.title), why: "Shoppers meet brands on category searches before they search a name: the brand at #1 there is the one they look up next." },
          "seo.sos",
          `${copy.item.brand} holds #1 for “${copyKw}”, ${copy.value} searches a month; you are ${myPos ? `#${myPos}` : "not on page one"}.`,
        )
      : null,
  ];
  const kws = ds.keywordVolumes ?? [];
  const measured = kws.filter((k) => !k.not_measured && k.volume != null).length;
  return {
    verdict,
    scoreline,
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [
      `Sources: ${v.source}.`,
      sos?.gloss ? `Share of search: ${lowerFirst(sos.gloss)}. We use the 12-month average everywhere on this screen.` : "",
      ws?.rule ? `Open category searches: ${lowerFirst(ws.rule)}` : "",
      kws.length ? `${measured} of ${kws.length} keywords measured.` : "",
      "Rankings are one snapshot and can differ by location and device.",
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- AI visibility

function ai(ds: Dataset, d: Dashboard, v: ScreenView) {
  const rows = ds.aiAnswers ?? [];
  const client = ds.brands.find((b) => b.is_client);
  const answers = kpi(v, "ai.answers");
  const weakest = kpi(v, "ai.weakest");
  const deep = d.aiDeep;
  const engines = [...new Set(rows.map((r) => r.engine))];
  const rivalNames = ds.brands.filter((b) => !b.is_client).map((b) => b.name);
  const shortOf = new Map(ds.brands.map((b) => [b.name, b.short]));
  const findings: FindingView[] = [];
  const answerEx = (r: (typeof rows)[number], num: string): Exemplar => {
    const named = r.brands_named.filter((n) => rivalNames.includes(n));
    return {
      kind: "ai-answer",
      id: r.id,
      brand: r.engine_label,
      me: false,
      img: null,
      title: r.question,
      num,
      date: `captured ${dayMonYear(r.captured_at.slice(0, 10))}`,
      link: null,
      format: "AI answer",
      excerpt: answerExcerpt(r.answer_md, named.length ? named : rivalNames),
    };
  };
  if (answers) {
    findings.push({
      id: "ai.answers",
      verdict: answers.state === "lead" ? "strength" : "gap",
      kpiId: "ai.answers",
      text:
        answers.state === "lead"
          ? `AI names you in ${answers.you} answers, more than any rival${answers.themName && answers.them ? `; ${answers.themName} is next with ${answers.them}` : ""}.`
          : `${answers.themName} is named in ${answers.them} AI answers; you in ${answers.you}.`,
      exemplars: [],
    });
  }
  // The weakest engine: the answers it gives without you, and its share of AI chatbot visits.
  const eng = [...(deep?.engines ?? [])].sort((a, b) => a.pct - b.pct)[0];
  if (eng && weakest && client) {
    const plat = deep.platforms?.rows.find((r) => r.engine === eng.key);
    const miss = rows.filter((r) => r.engine === eng.key && !r.client_mentioned && r.brands_named.some((n) => rivalNames.includes(n)));
    findings.push({
      id: "ai.weakest",
      verdict: weakest.state === "lead" ? "strength" : "gap",
      kpiId: "ai.weakest",
      text: `${eng.label} names you in ${eng.hits} of ${eng.of} answers${plat && deep.platforms ? `; it sent ${Math.round(plat.avg)}% of AI chatbot visits to websites in ${deep.platforms.region} over the year` : ""}.`,
      exemplars: miss.slice(0, 1).map((r) => answerEx(r, `names ${joinAnd(r.brands_named.filter((n) => rivalNames.includes(n)).slice(0, 2).map((n) => shortOf.get(n) ?? n))}, not you`)),
      ...(plat && deep.platforms ? { note: `Chatbot visits: ${deep.platforms.source}, average of ${deep.platforms.window}.` } : {}),
    });
  }
  // Questions every engine answers without you.
  const byQ = new Map<string, typeof rows>();
  for (const r of rows) byQ.set(r.question, [...(byQ.get(r.question) ?? []), r]);
  const allMiss = [...byQ.entries()].filter(([, rs]) => rs.length >= engines.length && !rs.some((r) => r.client_mentioned));
  if (allMiss.length && engines.length > 1) {
    const withRival = (rs: typeof rows) => rs.find((r) => r.brands_named.some((n) => rivalNames.includes(n)));
    const ex = [...allMiss]
      .sort((a, b) => Number(!!withRival(b[1])) - Number(!!withRival(a[1])))
      .map(([, rs]) => withRival(rs) ?? rs[0])
      .slice(0, 1)
      .map((r) => answerEx(r, `${engines.length} of ${engines.length} engines leave you out`));
    findings.push({
      id: "ai.allmiss",
      verdict: "gap",
      kpiId: "ai.allmiss",
      text: `All ${engines.length} engines answer ${plural(allMiss.length, "shopper question")} without you; the outliers below list them.`,
      exemplars: ex,
    });
  }
  const scoreline: KpiView[] = [
    ...(answers ? [answers] : []),
    ...(weakest ? [{ ...weakest, note: undefined }] : []),
    ...(allMiss.length ? [kpiSolo("ai.allmiss", "Questions no engine names you", String(allMiss.length), { state: "behind" as const, youN: allMiss.length, higherIsBetter: false, note: `Of ${byQ.size} questions asked` })] : []),
  ];
  const cited = [...new Map(allMiss.flatMap(([, rs]) => rs.flatMap((r) => r.cited_domains)).map((x) => [x, 0])).keys()].slice(0, 2);
  const engAct = eng ? v.actions.find((a) => a.topic === `ai:engine:${eng.label}`) : undefined;
  const verdict =
    answers?.state === "lead" && eng && weakest
      ? `AI names you in more answers than any rival, ${answers.you}, but ${eng.label} names you in only ${eng.hits} of ${eng.of}.`
      : answers && eng
        ? `${answers.themName ?? "A rival"} leads AI answers; ${eng.label} names you in ${eng.hits} of ${eng.of}.`
        : shortBecause(v.answer.replace(/\s+\S[^.]*leads \w+ overall[^.]*\.$/, ""));
  const recs = [
    allMiss.length
      ? rec(v, {
          id: "ai-win-missed",
          topic: "ai:lost",
          title: `Win the ${plural(allMiss.length, "question")} AI answers without you`,
          because: `All ${engines.length} engines answer them without naming you.`,
          findingId: "ai.allmiss",
          how: `For each question, publish a page that answers it in plain words and names your product and its proof${cited.length ? `; pitch the sites these answers cite, starting with ${joinAnd(cited)}` : ""}.`,
          channel: "Website and PR",
          measure: `Questions no engine names you on: ${allMiss.length} today. Re-asked on the same questions next refresh.`,
          effort: "medium",
          impact: "medium",
          leverage: 6,
          why: "Answer engines name the brands on the pages they cite.",
        })
      : null,
    engAct ? fromAction(engAct, "ai.weakest", `${eng!.label} names you in ${eng!.hits} of ${eng!.of} answers.`) : null,
  ];
  return {
    verdict,
    scoreline,
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [`Sources: ${v.source}.`, deep?.countNote ?? "", deep?.platforms ? `Chatbot visits: ${deep.platforms.source}, ${deep.platforms.window}.` : "", "AI answers change from day to day: this is one capture, not an average."].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Website

function web(ds: Dataset, d: Dashboard, v: ScreenView) {
  const site = d.site;
  const findings: FindingView[] = [];
  if (site.empty) return null;
  const client = ds.brands.find((b) => b.is_client);
  const rivals = ds.brands.filter((b) => !b.is_client).length;
  const shotOf = (short: string, page: string | undefined) => {
    const xs = site.shots.filter((s) => s.short === short && !s.blocked && s.fold && (!page || s.page === page));
    return xs.find((s) => s.device === "mob") ?? xs[0];
  };
  const captured = dateRange((ds.siteShots ?? []).map((r) => r.captured_at));
  const shotEx = (short: string, me: boolean, page: string | undefined, num: string): Exemplar | null => {
    const s = shotOf(short, page);
    return s
      ? { kind: "site-shot", id: `${short}:${s.page}:${s.device}`, brand: short, me, img: s.fold, title: `${s.pageLabel}, ${s.device === "mob" ? "mobile" : "desktop"}`, num, date: captured ? `captured ${captured}` : "", link: s.url, format: "First screen" }
      : null;
  };
  const review = site.fixes.filter((f) => f.area === "ux" && f.proof && f.passBy);
  const covers = review.find((f) => /cover|block|pop-?up|prompt/i.test(`${f.proof!.label} ${f.title}`));
  const others = review.filter((f) => f !== covers);
  const checkName = (f: (typeof review)[number]) => f.proof!.label.replace(/, expert review$/, "").replace(/^"|"$/g, "");
  if (covers && client) {
    const passer = covers.passBy![0];
    const popup = /prompt|pop-?up/i.test(`${covers.title} ${covers.evidence}`);
    findings.push({
      id: "web.covers",
      verdict: "risk",
      kpiId: "web.covers",
      text: `${popup ? "A pop-up" : "Something"} covers your first screen on every page we captured; ${covers.proof!.them} rivals keep theirs clear.`,
      exemplars: [shotEx(client.short, true, covers.page ?? "home", "first screen covered"), passer ? shotEx(passer, false, covers.page ?? "home", "first screen clear") : null].filter((x): x is Exemplar => !!x),
      note: "Expert review of captured screenshots, an estimate.",
    });
  }
  const plp = others[0];
  if (plp && client) {
    const passer = plp.passBy![0];
    findings.push({
      id: "web.review",
      verdict: "gap",
      text: `Your ${plp.page === "plp" ? "listing pages fail" : "site fails"} “${checkName(plp).toLowerCase()}”; ${plp.proof!.them} rivals pass.`,
      exemplars: [shotEx(client.short, true, plp.page, "fails"), passer ? shotEx(passer, false, plp.page, "passes") : null].filter((x): x is Exemplar => !!x),
    });
  }
  const schema = kpi(v, "web.schema");
  if (schema?.them && schema.themName) {
    findings.push({
      id: "web.schema",
      verdict: schema.state === "lead" ? "strength" : "gap",
      kpiId: "web.schema",
      text: `Google can read fewer product details on your pages: ${schema.you} of 100, against ${possessive(schema.themName)} ${schema.them}.`,
      exemplars: [],
    });
  }
  const speed = kpi(v, "web.speed");
  const scoreline: KpiView[] = [
    ...(schema ? [{ ...schema, label: "Product details Google can read", note: "Out of 100, the same pages for every brand", gloss: schema.gloss }] : []),
    ...(covers ? [kpiSolo("web.covers", "First screen clear on mobile", "Fails", { state: "behind" as const, note: `${covers.proof!.them} rivals pass; expert review, an estimate` })] : []),
    ...(speed ? [{ ...speed, you: speed.you.replace(/\/100$/, ""), them: speed.them?.replace(/\/100$/, "") ?? null, note: "Home page on mobile, out of 100" }] : []),
  ];
  const what = [covers ? `${/prompt|pop-?up/i.test(`${covers.title} ${covers.evidence}`) ? "a pop-up" : "something"} covers the first screen` : "", plp?.page === "plp" ? "listings show no products without scrolling" : ""].filter(Boolean);
  const verdict = what.length
    ? `Your site hides the product: ${joinAnd(what)}.`
    : schema?.themName
      ? `Google reads fewer product details on your site than on ${possessive(schema.themName)}.`
      : shortBecause(v.answer);
  const actOf = (title?: string) => (title ? v.actions.find((a) => a.title === title) : undefined);
  const recs = [
    covers && actOf(covers.title) ? fromAction(actOf(covers.title)!, "web.covers", `It covers your first screen on every page we captured.`) : null,
    plp && actOf(plp.title) ? fromAction(actOf(plp.title)!, "web.review", `${plp.proof!.them} rivals pass this check; you do not.`) : null,
    schema && v.actions.find((a) => a.proof.label.startsWith("Schema"))
      ? fromAction(
          { ...v.actions.find((a) => a.proof.label.startsWith("Schema"))!, measure: `Product details Google can read: you ${schema.you} of 100 today. Re-audited on the next site capture.` },
          "web.schema",
          `You score ${schema.you} of 100; ${schema.themName} ${schema.them}.`,
        )
      : null,
  ];
  return {
    verdict,
    scoreline,
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [
      `Sources: ${v.source}.`,
      "First-screen checks are Schbang's expert review of captured screenshots: an estimate.",
      `Scores are like for like: the same pages and checks for every brand${rivals ? `, ${rivals} rivals` : ""}.`,
      speed?.note && /averaged/.test(speed.note) ? `Speed: ${lowerFirst(speed.note)}.` : "",
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Proof & reputation

function comp(ds: Dataset, d: Dashboard, v: ScreenView) {
  const client = ds.brands.find((b) => b.is_client);
  const proof = d.gads.empty ? undefined : d.gads.themes.find((t) => t.k === "proof");
  const pMe = proof?.byBrand.find((b) => b.me);
  const pTop = proof?.byBrand.filter((b) => !b.me).sort((a, b) => b.pct - a.pct)[0];
  const r = d.reddit;
  const bad = r.empty ? [] : [...r.themes].filter((t) => t.net <= -50).sort((a, b) => b.upvotes - a.upvotes);
  const findings: FindingView[] = [];
  const threadEx = (t: (typeof bad)[number]): Exemplar[] => {
    const q = [...t.quotes].filter((x) => x.sentiment === "neg").sort((a, b) => b.upvotes - a.upvotes)[0] ?? t.quotes[0];
    return q && client
      ? [{ kind: "reddit-thread", id: q.url, brand: q.community, me: true, img: null, title: q.community, num: `${q.upvotesLabel} upvotes`, date: q.date, link: q.url, format: "Reddit", excerpt: clipWords(q.text, 25) }]
      : [];
  };
  const themeFinding = (t: (typeof bad)[number], id: string): FindingView => {
    const ex = threadEx(t);
    return {
      id,
      verdict: "risk",
      kpiId: id,
      text: `Reddit talk about your ${lowerFirst(t.label)} is mostly negative, net ${signedN(t.net)} of 100${ex[0] ? `; the top thread has ${ex[0].num}` : ""}.`,
      exemplars: ex,
      note: "Public opinion, not verified.",
    };
  };
  if (bad[0]) findings.push(themeFinding(bad[0], "comp.reddit-1"));
  if (pMe && pTop && pTop.pct > pMe.pct) {
    // The brand's ad whose proof line reads cleanest (copy read off screenshots can be noisy), longest-served first.
    const proofRe = THEME_DEFS.find((t) => t.k === "proof")?.re;
    const ads = (brandId: string | undefined) =>
      (ds.googleAdCreatives ?? [])
        .filter((g) => g.brand_id === brandId && themesIn(g).includes("proof"))
        .map((g) => {
          const lines = [...new Set([g.headline, g.description, ...g.headlines, ...g.descriptions].filter((x) => x && proofRe?.test(x)))];
          // The sentence that carries the proof, not the whole description.
          const sentences = lines.flatMap((l) => l.split(/(?<=[.!?])\s+/)).filter((x) => proofRe?.test(x));
          const line = sentences.sort((a, b) => readable(b) - readable(a))[0] ?? "";
          return { g, line };
        })
        .filter((x) => x.line)
        .sort((a, b) => readable(b.line) - readable(a.line) || b.g.served_days - a.g.served_days)[0];
    const topRow = ds.brands.find((b) => b.short === pTop.short);
    const ex = [
      [ads(topRow?.id), pTop.short, false],
      [ads(client?.id), client?.short ?? "", true],
    ]
      .filter((x): x is [{ g: GoogleAdCreativeRow; line: string }, string, boolean] => !!x[0])
      .map(
        ([{ g, line }, brand, me]): Exemplar => ({
          kind: "google-ad",
          id: g.creative_id,
          brand,
          me,
          img: g.format !== "TEXT" && g.image_path && g.image_path.startsWith("/") ? g.image_path : null,
          hash: g.image_hash ?? null,
          title: g.headline || g.description,
          num: "tested or certified line",
          date: `last shown ${dayMonYear(g.last_shown.slice(0, 10))}`,
          link: g.library_url || null,
          format: "Google ad",
          ...(g.format === "TEXT" || !g.image_path ? { excerpt: clipWords(line, 30) } : {}),
        }),
      );
    findings.push({
      id: "comp.proof",
      verdict: "gap",
      kpiId: "comp.proof",
      text: `${pTop.short} puts a tested or certified line in ${pTop.pct}% of its Google ads; you do in ${pMe.pct}%.`,
      exemplars: ex,
    });
  }
  if (bad[1]) findings.push(themeFinding(bad[1], "comp.reddit-2"));
  const opinion = "public opinion, not verified";
  const themeKpi = (t: (typeof bad)[number], id: string) => kpiSolo(id, `Reddit, ${lowerFirst(t.label)}`, `net ${signedN(t.net)}`, { state: "none", note: `Mostly negative, on a −100 to +100 scale; ${opinion}`, youN: t.net });
  const proofKpi = kpi(v, "comp.proof");
  const scoreline: KpiView[] = [
    ...(proofKpi ? [proofKpi] : []),
    ...(bad[0] ? [themeKpi(bad[0], "comp.reddit-1")] : []),
    ...(bad[1] ? [themeKpi(bad[1], "comp.reddit-2")] : []),
  ];
  const verdict =
    bad[0] && pMe && pTop
      ? `Shoppers doubt your ${lowerFirst(bad[0].label)}; ${pTop.short} proves its claims in ${pTop.pct}% of its Google ads, you in ${pMe.pct}%.`
      : pMe && pTop
        ? `${pTop.short} proves its claims in ${pTop.pct}% of its Google ads, you in ${pMe.pct}%.`
        : bad[0]
          ? `Shoppers doubt your ${lowerFirst(bad[0].label)}.`
          : shortBecause(v.answer);
  const actFor = (t: (typeof bad)[number] | undefined) => (t ? v.actions.find((a) => a.proof.label.includes(`“${t.label}”`)) : undefined);
  const a1 = actFor(bad[0]);
  const a3 = actFor(bad[1]);
  const recs = [
    a1 ? fromAction(a1, "comp.reddit-1", `Reddit talk about it is mostly negative, net ${signedN(bad[0].net)} of 100 (public opinion, not verified).`) : null,
    pMe && pTop && findings.some((f) => f.id === "comp.proof")
      ? rec(v, {
          id: "comp-proof-line",
          topic: "proof:google",
          title: "Add a tested or certified line to Google ads",
          because: `${pTop.short} carries one in ${pTop.pct}% of its Google ads; you in ${pMe.pct}%.`,
          findingId: "comp.proof",
          how: "Write one headline per ad group that names the test or certificate a shopper can check, and link it to the report.",
          channel: "Google ads",
          measure: `Google ads with a tested or certified line: ${pMe.pct}% today. Re-read on next week's refresh.`,
          effort: "low",
          impact: "medium",
          leverage: 6,
          why: "On a results page full of claims, a line a third party stands behind is the one a shopper can believe.",
        })
      : null,
    a3 ? fromAction(a3, "comp.reddit-2", `Reddit talk about it is mostly negative, net ${signedN(bad[1].net)} of 100 (public opinion, not verified).`) : null,
  ];
  return {
    verdict,
    scoreline,
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [
      `Sources: ${v.source}.`,
      "Tested or certified = a line naming a test, lab or certificate. “Patented” and “trusted by” are the brand's own claims and do not count.",
      r.empty ? "" : `Reddit: ${r.posts} threads and ${r.comments} comments about you; ${opinion}. Net sentiment runs from −100, all negative, to +100. Usernames are never shown.`,
    ].filter(Boolean),
  };
}

// ---------------------------------------------------------------- Shelf

function shelf(ds: Dataset, d: Dashboard, v: ScreenView) {
  const s = d.shelf;
  if (s.empty) return null;
  const client = ds.brands.find((b) => b.is_client);
  const stockMe = s.stock.filter((x) => x.me).sort((a, b) => a.rank - b.rank);
  const captured = dateRange((ds.shelf ?? []).map((r) => r.captured_at));
  const findings: FindingView[] = [];
  const best = stockMe[0];
  if (best) {
    findings.push({
      id: "shelf.stock",
      verdict: "risk",
      kpiId: "shelf.stock",
      text: `${plural(stockMe.length, "ranked listing")} of yours could not be bought, including #${best.rank} for “${best.query}” on ${best.platform}.`,
      // 3 items and "See all" keep the row to one line at desktop width.
      exemplars: stockMe.slice(0, MAX).map(
        (x): Exemplar => ({
          kind: "listing",
          id: x.url || `${x.platform}:${x.query}:${x.rank}`,
          brand: x.short,
          me: true,
          img: x.image || null,
          title: x.title,
          num: `#${x.rank}, out of stock`,
          date: `${x.platform}, “${x.query}”`,
          link: x.url || null,
          format: "Listing",
        }),
      ),
      ...(stockMe.length > MAX ? { more: stockMe.length } : {}),
    });
  }
  const strong = [...s.byQuery].map((q) => ({ q, me: q.cells.find((c) => c.me), rival: Math.max(0, ...q.cells.filter((c) => !c.me && c.key !== "others").map((c) => c.share)) })).sort((a, b) => (b.me?.share ?? 0) - (a.me?.share ?? 0))[0];
  if (strong?.me && strong.me.share > strong.rival) {
    findings.push({ id: "shelf.strong", verdict: "strength", text: `You hold ${strong.me.share}% of the ${strong.q.label.toLowerCase()} shelf, ahead of every tracked rival.`, exemplars: [] });
  }
  const top3Act = v.actions.find((a) => a.topic?.startsWith("shelf:top3:") && a.id === "shelf-top3") ?? v.actions.find((a) => a.topic?.startsWith("shelf:top3:"));
  const top3 = kpi(v, "shelf.top3");
  if (top3Act) {
    // The listings that hold that search's top 3: one per app, the holder's own where it has one.
    const q = top3Act.topic?.slice("shelf:top3:".length) ?? "";
    const owner = s.first3.find((r) => r.query === q)?.owner ?? "";
    const rows = (ds.shelf ?? []).filter((r) => r.query === q && r.rank <= 3).sort((a, b) => a.rank - b.rank);
    const seen = new Set<string>();
    const picks = [...rows.filter((r) => owner && (r.brand_raw ?? "").toLowerCase() === owner.toLowerCase()), ...rows].filter((r) => (seen.has(r.platform) ? false : (seen.add(r.platform), true)));
    const brandOf = new Map(ds.brands.map((b) => [b.id, b.short]));
    findings.push({
      id: "shelf.top3",
      verdict: "gap",
      kpiId: "shelf.top3",
      text: shortBecause(top3Act.finding.replace(/, though .*$/, "")),
      exemplars: picks.slice(0, MAX).map(
        (r): Exemplar => ({
          kind: "listing",
          id: r.url || `${r.platform}:${r.query}:${r.rank}`,
          brand: (r.brand_id && brandOf.get(r.brand_id)) || r.brand_raw || "",
          me: !!client && r.brand_id === client.id,
          img: r.image_path ?? null,
          title: r.name,
          num: `top 3 on ${r.platform}, #${r.rank}`,
          date: `“${r.query}”`,
          link: r.url || null,
          format: "Listing",
        }),
      ),
    });
  }
  const share = kpi(v, "shelf.share");
  const me = s.brands.find((b) => b.me);
  const untracked = s.first3.reduce((n, r) => n + r.cells.reduce((m, c) => m + c.slots.filter((x) => !x.me && !x.tracked).length, 0), 0);
  const slotsAll = s.first3.reduce((n, r) => n + r.slots, 0);
  const stock = kpi(v, "shelf.stock");
  const scoreline: KpiView[] = [
    ...(share ? [{ ...share, label: s.byQuery.length > 1 ? `${share.label}, all ${s.byQuery.length} searches` : share.label, note: [me ? `#${me.rank} of ${s.brands.length} tracked` : "", slotsAll ? `untracked brands hold ${untracked} of ${slotsAll} top-3 slots` : ""].filter(Boolean).join("; ") || share.note }] : []),
    ...(stock ? [stock] : []),
    // "10 of 54 vs 17 of 54" reads as "10 vs 17" with the total in the label.
    ...(top3 ? [top3.you.includes(" of ") && top3.them?.includes(" of ") ? { ...top3, you: top3.you.split(" of ")[0], them: top3.them.split(" of ")[0], label: `${top3.label}, of ${top3.you.split(" of ")[1]}` } : top3] : []),
  ];
  const verdict =
    strong?.me && strong.me.share > strong.rival && best
      ? `You lead the ${strong.q.label.toLowerCase()} shelf, but ${plural(stockMe.length, "ranked listing")} ${stockMe.length === 1 ? "is" : "are"} out of stock, including your #${best.rank} on ${best.platform}.`
      : best
        ? `${plural(stockMe.length, "ranked listing")} of yours ${stockMe.length === 1 ? "is" : "are"} out of stock, including your #${best.rank} on ${best.platform}.`
        : shortBecause(v.answer);
  const stockAct = v.actions.find((a) => a.id === "shelf-stock" || a.topic === "stock");
  const recs = [
    stockAct && best ? fromAction(stockAct, "shelf.stock", `It ranks #${best.rank} for “${best.query}” and could not be bought at capture.`) : null,
    top3Act ? fromAction(top3Act, "shelf.top3") : null,
  ];
  return {
    verdict,
    scoreline,
    findings: findings.slice(0, MAX),
    recs: finishRecs(v, recs, findings),
    howWeKnow: [`Sources: ${v.source}${captured ? `, captured ${captured}` : ""}.`, ...s.notes.slice(0, 3), "Out of stock = shown unavailable at capture; it may have been restocked since."],
  };
}

// ---------------------------------------------------------------- Overview

/** How a stage's problem reads in the Overview verdict, in shopper words. */
const PROBLEM: Record<StageKey, Record<Verdict, string>> = {
  discover: { gap: "before they search", risk: "before they search", strength: "" },
  search: { gap: "when they search", risk: "when they search", strength: "" },
  consider: { gap: "to better-proved rivals", risk: "on your own site", strength: "" },
  buy: { gap: "at the shelf", risk: "at empty shelf slots", strength: "" },
};

/** How a stage's strength reads, in shopper words. */
const STRENGTH: Record<StageKey, string> = {
  discover: "You reach shoppers first",
  search: "You win shoppers who are already looking",
  consider: "Shoppers who compare choose you",
  buy: "You win the shelf",
};

/** A lead on a non-stage measure, as the verdict's opening when no stage is a Strength. Keyed by KPI id. */
const LEAD_OPENING: Record<string, string> = {
  "ai.answers": "AI names you most",
  "ai.share": "AI names you most",
  "shelf.share": "You lead the shelf",
  "seo.branded": "Your brand search grows fastest",
};

export function overviewVerdict(stages: StageView[], top: ActionView[]): { text: string; problems: StageKey[] } {
  const problems = STAGES.map((s) => s.key).filter((k) => top.some((a) => a.stage === k));
  const parts = problems.map((k) => PROBLEM[k][stages.find((s) => s.key === k)?.verdict ?? "gap"]).filter(Boolean);
  const strengths = stages.filter((s) => s.verdict === "strength").map((s) => STRENGTH[s.key]);
  const leadId = stages.flatMap((s) => s.leads).find((l) => l.state === "lead" && LEAD_OPENING[l.kpiId])?.kpiId;
  const opening = strengths.length ? strengths.map((x, i) => (i ? lowerFirst(x) : x)).join(" and ") : leadId ? LEAD_OPENING[leadId] : "";
  const join = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);
  if (!parts.length) return { text: opening ? `${opening}.` : "", problems };
  const tail = `you lose shoppers ${join(parts)}`;
  return { text: opening ? `${opening}, but ${tail}.` : `${tail.charAt(0).toUpperCase()}${tail.slice(1)}.`, problems };
}

// ---------------------------------------------------------------- assembly

type Built = { verdict: string; scoreline: KpiView[]; findings: FindingView[]; recs: ActionView[]; howWeKnow: string[] } | null;
const BUILDERS: Record<ScreenId, (ds: Dataset, d: Dashboard, v: ScreenView) => Built> = { content, ads, infl, seo, ai, web, comp, shelf };
/** Screens whose outliers use the per-brand median rule (the others state their own rule). */
const PER_BRAND = new Set<ScreenId>(["content", "ads", "infl"]);

/** Fills the audit fields on every screen and on the system view. Mutates and returns them. */
export function buildAudit(ds: Dataset, d: Dashboard): { screens: Dashboard["screens"]; system: SystemView } {
  const screens = d.screens;
  for (const k of Object.keys(screens) as ScreenId[]) {
    const v = screens[k];
    if (!v) continue;
    const a = auditScopeOf(ds, k);
    if (a) v.audit = a;
    v.verdict = v.answer;
    v.outliers = d.outliers?.byScreen[k] ?? [];
    v.outlierRule = d.outliers?.rules[k] ?? null;
    v.outlierTooFew = d.outliers?.tooFew[k] ?? [];
    if (v.empty) continue;
    const built = BUILDERS[k](ds, d, v);
    if (!built) continue;
    v.verdict = built.verdict;
    v.scoreline = built.scoreline.slice(0, MAX);
    v.findings = built.findings;
    v.recommendations = built.recs;
    // Say-it-once for items: an outlier the findings already show leaves the strip (which backfills) and its
    // multiple rides on the finding's thumbnail. AI's strip is the list the finding points to, so it stays.
    const all = d.outliers?.all ?? [];
    if (k !== "ai" && all.length) {
      const shown = { ids: new Set<string>(), imgs: new Set<string>() };
      for (const f of v.findings)
        for (const e of f.exemplars) {
          shown.ids.add(e.id);
          if (e.img) shown.imgs.add(e.img);
          const o = outlierOf(all, k, e);
          // Only a pattern-break with a multiple: a rule-based Fix (out of stock, an open search) is the finding itself.
          if (o && o.kind !== "fix") {
            // The badge's multiple is of the outlier's metric, so the thumbnail shows that number (a reel can be an outlier on likes + comments, not plays).
            if (!e.num.includes(o.value)) e.num = `${o.value} ${o.metric}`;
            e.outlier = { label: o.multipleLabel, kind: o.kind, learn: o.flags.includes("unusual") ? UNUSUAL_NOTE : o.learn };
          }
        }
      v.outliers = stripWithout(all, k, shown);
    }
    const rule = v.outlierRule ?? (PER_BRAND.has(k) ? OUTLIER_RULE : null);
    v.howWeKnow = [...built.howWeKnow, ...(rule ? [rule, LEARN_NOTE] : []), JUDGEMENT_NOTE];
  }
  const s = d.system;
  s.audit = overviewScope(ds);
  const vd = overviewVerdict(s.stages, s.top);
  s.verdict = vd.text || s.answer;
  s.verdictStages = vd.problems;
  s.outliers = d.outliers?.top ?? [];
  s.outlierRule = OUTLIER_RULE;
  s.howWeKnow = [s.source ? `Sources: ${s.source}` : "", OUTLIER_RULE, LEARN_NOTE, JUDGEMENT_NOTE].filter(Boolean);
  // The Overview's one-line recommendations carry their screen's because-line when the screen has one.
  s.top = s.top.map((a) => {
    const r = screens[a.screen]?.recommendations?.find((x) => x.id === a.id);
    return r ? { ...a, findingId: r.findingId, because: r.because } : { ...a, because: a.because ?? shortBecause(a.finding) };
  });
  return { screens, system: s };
}

/** Outliers of a screen, re-exported for the UI's Full data. */
export type { OutlierView };
