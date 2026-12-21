/**
 * Social insights: one Instagram block per brand (stats, content themes,
 * comment pulse, posting week), the reel-reach bars and the social insight
 * cards. Port of gen/enrich.py ("per-brand social insight blocks").
 * Pure: no I/O. Takes the already-built creatives (`items`).
 */
import type { BrandRow, Dataset } from "@/lib/model/rows";
import type { BrandBar, Dashboard, Insight, Item, Seg, SocialBlock } from "@/lib/model/dashboard";
import { kfmt, mean, median } from "./format";
import { brandsInOrder, commas0, pyFmt, commentTheme, postTags, pyFloatStr, recipeTopic, type CommentTheme } from "./creatives";

const GREEN = "#006C10";
const RED = "#DC3C3D";
const ORANGE = "#FF6428";
const INK = "#0B0A0B";
const EMPTY = "#ECECEC";
const PULSE: [CommentTheme, string][] = [["Praise", "#0AAC23"], ["Question", "#257DE0"], ["Complaint", RED], ["Other", "#BDBDBD"]];
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
/** Evening window (IST hours, inclusive) for the timing line. */
const EVE_FROM = 17;
const EVE_TO = 21;
const COLLAB = "Creator / partner collab";

/** How each content theme reads in insight copy: plural noun and "<brand> ... average" form. */
const THEME_COPY: Record<string, { plural: string; body: string }> = {
  [COLLAB]: { plural: "creator collabs", body: "creator collabs" },
  "Recipe / how-to": { plural: "recipes", body: "recipe reels" },
  "Event recap": { plural: "event recaps", body: "on-ground event recaps" },
  Festive: { plural: "festive posts", body: "festive posts" },
  "Product launch": { plural: "launch posts", body: "product launch posts" },
  "Sport & fandom": { plural: "sport posts", body: "sport and fandom posts" },
  "Brand / lifestyle": { plural: "lifestyle posts", body: "brand lifestyle posts" },
};
const themeCopy = (t: string) => THEME_COPY[t] ?? { plural: `${t.toLowerCase()} posts`, body: `${t.toLowerCase()} posts` };
/** Possessive: "Brand’s", or "Elements’" when the name ends in s. */
const possessive = (s: string) => (s.endsWith("s") ? `${s}’` : `${s}’s`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Python max(xs, key=...): the first element with the largest key. */
function maxBy<T>(xs: T[], key: (x: T) => number[]): T | undefined {
  let best: T | undefined;
  let bk: number[] = [];
  for (const x of xs) {
    const k = key(x);
    const d = k.map((v, i) => v - bk[i]).find((v) => v !== 0) ?? 0;
    if (best === undefined || d > 0) {
      best = x;
      bk = k;
    }
  }
  return best;
}

const igOf = (items: Item[], b: BrandRow) => items.filter((i) => i.src === "ig" && i.brand === b.name);
const playsOf = (xs: Item[]) => xs.filter((i) => i.hasPlays).map((i) => i.plays ?? 0);
/** Mean plays of the posts that have plays (0 when none). */
const avgPlays = (xs: Item[]) => {
  const v = xs.map((i) => i.plays ?? 0).filter(Boolean);
  return v.length ? mean(v) : 0;
};

function profile(ds: Dataset, b: BrandRow) {
  return ds.igProfiles.find((p) => p.brand_id === b.id);
}

// ---------------------------------------------------------------- per-brand block

function socialBlock(ds: Dataset, b: BrandRow, items: Item[]): SocialBlock {
  const { primary, accent } = ds.client.brand_colors;
  const xs = igOf(items, b);
  const s = profile(ds, b);
  const followers = s?.followers ?? 0;
  const reels = xs.filter((i) => i.hasPlays);
  const mp = reels.length ? median(reels.map((i) => i.plays ?? 0)) : 0;
  const best = maxBy(xs, (i) => [i.plays ?? 0, i.eng]);

  // theme performance
  const groups = new Map<string, Item[]>();
  for (const i of xs) groups.set(i.theme, [...(groups.get(i.theme) ?? []), i]);
  const entries = [...groups.entries()];
  const maxv = entries.length ? Math.max(...entries.map(([, v]) => mean(v.map((j) => j.plays || j.eng * 60)))) : 1;
  const sortKey = (v: Item[]) => -mean(v.map((j) => j.plays ?? 0));
  const themes = entries
    .map((e, k) => ({ e, k }))
    .sort((p, q) => sortKey(p.e[1]) - sortKey(q.e[1]) || p.k - q.k)
    .map(({ e: [t, v] }) => {
      const ap = avgPlays(v);
      const ae = mean(v.map((j) => j.eng));
      return {
        t,
        n: `${v.length} post${v.length > 1 ? "s" : ""}`,
        v: ap ? `${kfmt(ap)} avg plays` : `${commas0(ae)} avg interactions`,
        w: `${pyFmt(Math.max(6, ((ap || ae * 60) / maxv) * 100), 0)}%`,
      };
    });

  // comment pulse
  const cc = new Map<CommentTheme, number>();
  const post = new Map(ds.igPosts.map((p) => [p.url, p]));
  for (const i of xs) {
    for (const c of post.get(i.link)?.latest_comments ?? []) {
      const k = commentTheme(c.text ?? "");
      if (k) cc.set(k, (cc.get(k) ?? 0) + 1);
    }
  }
  const read = [...cc.values()].reduce((a, v) => a + v, 0);
  const tot = read || 1;
  const pulse: Seg[] = PULSE.map(([k, col]) => {
    const n = cc.get(k) ?? 0;
    const p = `${pyFmt((n / tot) * 100, 0)}%`;
    return { k, n, p, w: p, c: `background: ${col}` };
  });

  // posting week
  const days = new Map<string, number>();
  for (const i of xs) days.set(i.dow ?? "", (days.get(i.dow ?? "") ?? 0) + 1);
  const top = Math.max(0, ...days.values());
  const week = WEEK.map((d) => {
    const n = days.get(d) ?? 0;
    return { d, n: String(n), h: `${8 + n * 14}px`, c: `background: ${n && n === top ? accent : n ? primary : EMPTY}` };
  });
  const eve = xs.filter((i) => (i.hour ?? 0) >= EVE_FROM && (i.hour ?? 0) <= EVE_TO).length;
  const sampleN = s?.sample_n ?? xs.length;

  return {
    stats: [
      { l: "Followers", v: kfmt(followers), s: b.ig_handle ? `@${b.ig_handle}` : "" },
      { l: "Engagement rate", v: `${pyFmt(s?.er ?? 0, 2)}%`, s: "median likes + comments ÷ followers" },
      { l: "Median reel plays", v: mp ? kfmt(mp) : "–", s: mp ? `${pyFmt((mp / followers) * 100, 0)}% of followers` : "no reels in sample" },
      { l: "Posts per week", v: pyFloatStr(s?.posts_per_week ?? 0), s: `${s?.video_share ?? 0}% Reels` },
      { l: "Collab posts", v: `${xs.filter((i) => i.collab).length}/${xs.length}`, s: "posted with a creator or partner" },
      { l: "Best post", v: best?.engLabel ?? "–", s: best?.theme ?? "" },
    ],
    themes,
    pulse,
    pulseN: `${read} recent comments read`,
    week,
    timing: `${eve} of ${xs.length} posts went out between 5 and 9 pm IST`,
    sample: b.is_client ? `Latest ${xs.length} posts` : `Their top ${xs.length} posts of the last ${sampleN} (so numbers skew high)`,
  };
}

// ---------------------------------------------------------------- insight cards

/** Analyst-written social cards (optional `notes.socialInsights`, same shape as `notes.webInsights`). */
type ToneCard = { h: string; p: string; tone: "good" | "bad" | "warn" };
const TONE: Record<ToneCard["tone"], string> = { good: GREEN, bad: RED, warn: ORANGE };

function socialInsights(ds: Dataset, items: Item[]): Insight[] {
  const out: Insight[] = [];
  const client = ds.brands.find((b) => b.is_client);
  if (client) {
    const yb = igOf(items, client);
    const followers = profile(ds, client)?.followers ?? 0;
    const plays = yb.map((i) => i.plays ?? 0).filter(Boolean);
    const mp = plays.length ? median(plays) : 0;

    // 1. best-performing theme vs the theme posted most
    const groups = new Map<string, Item[]>();
    for (const i of yb) if (i.theme !== COLLAB) groups.set(i.theme, [...(groups.get(i.theme) ?? []), i]);
    const scored = [...groups.entries()].map(([t, v]) => ({ t, v, a: avgPlays(v) })).filter((g) => g.a > 0);
    const winner = maxBy(scored, (g) => [g.a]);
    const most = maxBy(scored.filter((g) => g !== winner), (g) => [g.v.length]);
    if (winner && most && winner.a > most.a && most.v.length >= winner.v.length) {
      const w = themeCopy(winner.t);
      const m = themeCopy(most.t);
      out.push({
        h: `${cap(w.plural)} beat ${m.plural} by ${pyFmt((winner.a / most.a - 1) * 100, 0)}%`,
        p: `${client.name} ${w.body} average ${kfmt(winner.a)} plays; ${m.body} average ${kfmt(most.a)}. ${most.v.length} of the last ${yb.length} posts were ${m.plural}.`,
        c: GREEN,
      });
    }

    // 2. creator collabs vs the median reel
    const collabs = yb.filter((i) => i.collab);
    const col = avgPlays(collabs);
    if (col && mp && col > mp) {
      const owners = [...new Set(collabs.map((i) => i.owner ?? ""))];
      const best = maxBy(yb, (i) => [i.plays ?? 0, i.eng]);
      out.push({
        h: `Creator posts reach ${pyFmt(col / mp, 1)}× further`,
        p:
          `Posts made with creators (${owners.join(", ")}) average ${kfmt(col)} plays vs a ${kfmt(mp)} median.` +
          (best?.collab ? ` The ${best.owner} collab is the best post of the month.` : ""),
        c: GREEN,
      });
    }

    // 3. reel reach vs the competitor whose reels travel furthest
    if (mp && followers) {
      const rivals = brandsInOrder(ds)
        .filter((b) => !b.is_client)
        .map((b) => ({ b, v: playsOf(igOf(items, b)), f: profile(ds, b)?.followers ?? 0 }))
        .filter((r) => r.v.length && r.f)
        .map((r) => ({ ...r, reach: median(r.v) / r.f }));
      const lead = maxBy(rivals, (r) => [r.reach]);
      if (lead && lead.reach > mp / followers) {
        const reels = igOf(items, lead.b).filter((i) => i.hasPlays);
        const top = maxBy(reels, (i) => [i.plays ?? 0])!;
        const post = ds.igPosts.find((p) => p.url === top.link);
        const recipe = top.theme === "Recipe / how-to" || (post ? postTags(post).includes("Recipe") : false);
        const desc = [top.collab ? "creator" : "", recipe ? "recipe" : ""].filter(Boolean).join(" ");
        const topic = post ? recipeTopic(post.caption) : null;
        out.push({
          h: `Reels reach only ${pyFmt((mp / followers) * 100, 0)}% of followers`,
          p:
            `${possessive(lead.b.short)} top ${desc ? desc + " " : ""}reels reach ${pyFmt(lead.reach * 100, 0)}% of its follower count; ` +
            `one ${topic ? topic + " " : ""}reel${top.collab ? ` with ${top.owner}` : ""} hit ${kfmt(top.plays ?? 0)} plays.`,
          c: RED,
        });
      }
    }
  }

  // 4. analyst judgement (e.g. a sponsorship drawing backlash)
  for (const n of ds.notes.socialInsights ?? []) out.push({ h: n.h, p: n.p, c: TONE[n.tone] ?? RED });
  return out;
}

// ---------------------------------------------------------------- reel bars

function brandBars(ds: Dataset, items: Item[]): BrandBar[] {
  const brands = brandsInOrder(ds);
  const meds = brands.map((b) => {
    const v = items.filter((i) => i.brand === b.name && i.hasPlays).map((i) => i.plays ?? 0);
    return v.length ? median(v) : 0;
  });
  const mx = Math.max(0, ...meds);
  return brands.map((b, k) => {
    const m = meds[k];
    return {
      short: b.short,
      logo: b.logo_path ?? "",
      v: m ? kfmt(m) : "No reels",
      w: `${pyFmt(mx ? (m / mx) * 100 : 0, 0)}%`,
      er: `${pyFmt(profile(ds, b)?.er ?? 0, 2)}%`,
      fill: b.is_client ? ds.client.brand_colors.accent : INK,
    };
  });
}

// ---------------------------------------------------------------- builder

export function buildSocial(ds: Dataset, items: Item[]): Pick<Dashboard, "social" | "socialIns" | "brandBars"> {
  const social: Record<string, SocialBlock> = {};
  for (const b of brandsInOrder(ds)) social[b.name] = socialBlock(ds, b, items);
  return { social, socialIns: socialInsights(ds, items), brandBars: brandBars(ds, items) };
}
