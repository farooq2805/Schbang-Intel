"use client";

/**
 * Overview: the system on one page. (1) The answer: which rivals win what, with
 * numbers, and where the client wins. (2) The journey map: Discover, Search,
 * Consider, Buy, each with its weakest measure and state, who leads each
 * screen, the biggest leak marked. (2b) Who beats you where: one row per
 * rival and the measures it leads. (3) What to do first: 3 actions,
 * one per stage, each the first action on its home screen. The journey map's
 * per-screen lines (leader, measure, numbers) replace the screen-by-screen
 * table, which only repeated them (d.system.scoreboard stays in the view
 * model). Reads d.system only; the detail lives on the stage screens.
 * docs/redesign/system-spec.md section 4.
 */
import { SCREEN_TITLES, type Comp, type Dashboard, type Item, type StatTile as StatTileView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { JourneyMap } from "../kit/JourneyMap";
import { ScreenFrame } from "../kit/ScreenFrame";
import { WhatToDo } from "../kit/ActionCard";
import { RivalsSection } from "../overview/Rivals";

/** The audited brand's name: d.client.name, else the first brand. */
export function clientBrand(d: Pick<Dashboard, "brands" | "comp"> & { client?: { name?: string } }): string {
  return d.client?.name || d.comp.find((c) => c.me)?.brand || d.brands[0]?.b || "";
}

/**
 * Prototype bestYB: the client's top 4 Instagram posts by engagement vs its
 * median post, then its 4 longest-running Meta ads. (Shown on Social content.)
 */
export function bestCreatives(items: Item[], client: string): Item[] {
  const posts = items
    .filter((i) => i.src === "ig" && i.brand === client)
    .sort((a, b) => (b.vsMed ?? 0) - (a.vsMed ?? 0))
    .slice(0, 4);
  const ads = items
    .filter((i) => i.src === "meta" && i.brand === client)
    .sort((a, b) => (b.days ?? 0) - (a.days ?? 0))
    .slice(0, 4);
  return posts.concat(ads);
}

const num = (s: string | undefined): number => {
  const m = /-?[\d.,]+/.exec(s ?? "");
  if (!m) return NaN;
  let v = parseFloat(m[0].replace(/,/g, ""));
  const tail = (s ?? "").slice(m.index + m[0].length).trim().charAt(0).toUpperCase();
  if (tail === "K") v *= 1e3;
  else if (tail === "M") v *= 1e6;
  return v;
};

/** 1-based rank of the client among d.comp on a metric (higher is better). */
function rankOf(comp: Comp[], me: Comp, pick: (c: Comp) => string): number {
  const v = num(pick(me));
  return comp.filter((c) => num(pick(c)) > v).length + 1;
}

/** Stat tiles derived from d.comp, for views that have no computed stats yet. */
export function fallbackStats(comp: Comp[]): StatTileView[] {
  const me = comp.find((c) => c.me) ?? comp[0];
  if (!me) return [];
  const n = comp.length;
  const tone = (r: number): StatTileView["tone"] => (r === 1 ? "accent" : r > n / 2 ? "bad" : "neutral");
  const rAi = rankOf(comp, me, (c) => c.ai);
  const rEr = rankOf(comp, me, (c) => c.er);
  const rivals = comp.filter((c) => !c.me);
  const topMeta = rivals.slice().sort((a, b) => num(b.meta) - num(a.meta))[0];
  return [
    { l: "Named in AI answers", v: me.ai, s: `#${rAi} of ${n} brands`, tone: tone(rAi) },
    { l: "Instagram engagement", v: me.er, s: `#${rEr} of ${n} brands`, tone: tone(rEr) },
    { l: "Active Meta ads", v: me.meta, s: topMeta ? `${topMeta.short} runs ${topMeta.meta}` : "", tone: "neutral" },
    { l: "Google ads found", v: me.google, s: me.gdays ? `median ${me.gdays} live` : "", tone: "neutral" },
  ];
}

export default function OverviewScreen({ d, go }: ScreenProps) {
  const s = d.system;
  const clientShort = d.client?.short || clientBrand(d);
  if (!s || s.empty) {
    return (
      <ScreenFrame stage="all" title="Overview" answer="" source="">
        <div className="si-k-card">
          <p className="si-t-body" style={{ margin: 0 }}>
            Your Schbang team is capturing this client&apos;s data. The overview fills in after the first refresh.
          </p>
        </div>
      </ScreenFrame>
    );
  }
  return (
    <ScreenFrame stage="all" title="Overview" answer={s.answer} source={s.source}>
      <JourneyMap stages={s.stages} leakLine={s.leakLine} clientShort={clientShort} go={(k) => go(k)} titles={SCREEN_TITLES} />
      <RivalsSection rivals={s.rivals ?? []} untracked={s.untracked ?? []} go={(k) => go(k)} titles={SCREEN_TITLES} />
      <WhatToDo
        title="What to do first"
        actions={s.top}
        showStage
        titles={SCREEN_TITLES}
        onOpen={(a) => go(a.screen, a.evidenceId ? { anchor: a.evidenceId } : undefined)}
      />
    </ScreenFrame>
  );
}
