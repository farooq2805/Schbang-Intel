"use client";

/**
 * Overview: the audit summary (docs/redesign/v3-premium-spec.md section 4). Meta and scope line, the
 * verdict built from the stage verdicts, the journey strip (one cell per stage), the top 3 outliers, the 3
 * recommendations this month as one line each, then the rival scorecard and How we know, closed.
 *
 * Before v3: the system on one page. (1) The answer: which rivals win what, with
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
import { useCallback, useState } from "react";
import type { ScreenProps } from "../types";
import DetailModal from "../DetailModal";
import { AuditFrame, Part } from "../kit/AuditFrame";
import { Closers, FullData, HowWeKnow } from "../kit/FullData";
import { JourneyStrip } from "../kit/JourneyStrip";
import { OutlierStrip } from "../kit/OutlierStrip";
import { exemplarItem } from "../kit/exemplarItem";
import { RecommendationLines } from "../kit/Recommendation";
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
  const [sel, setSel] = useState<Item | null>(null);
  const open = useCallback((it: Item) => setSel(it), []);
  if (!s || s.empty) {
    return (
      <AuditFrame stage="all" title="Overview" metaWord="Audit summary" scope={null} verdict="">
        <p className="v3-copy" style={{ margin: 0 }}>
          Your Schbang team is capturing this client&apos;s data. The overview fills in after the first refresh.
        </p>
      </AuditFrame>
    );
  }
  const rivals = s.rivals ?? [];
  return (
    <AuditFrame stage="all" title="Overview" metaWord="Audit summary" scope={s.audit?.line} verdict={s.verdict ?? s.answer}>
      <JourneyStrip stages={s.stages} titles={SCREEN_TITLES} go={(k) => go(k)} />
      {(s.outliers ?? []).length ? (
        <Part id="overview-outliers" title="Top 3 outliers this audit">
          <OutlierStrip outliers={s.outliers ?? []} rule={s.outlierRule} onOpen={open} showChannel />
        </Part>
      ) : null}
      {s.top.length ? (
        <Part id="overview-recommend" title="What we recommend this month">
          <RecommendationLines
            recs={s.top}
            screenTitle={(a) => SCREEN_TITLES[a.screen]}
            onOpen={(a) => go(a.screen)}
            itemsOf={(a) => d.screens?.[a.screen]?.findings?.find((f) => f.id === a.findingId)?.exemplars ?? []}
            onItem={(e) => open(exemplarItem(e))}
          />
        </Part>
      ) : null}
      <Closers>
        <FullData id="rival-scorecard" title="Rival scorecard" items={rivals.length ? ["Who beats you where, rival by rival"] : []}>
          <RivalsSection rivals={rivals} untracked={s.untracked ?? []} go={(k) => go(k)} titles={SCREEN_TITLES} />
        </FullData>
        <HowWeKnow lines={s.howWeKnow ?? []} />
      </Closers>
      <DetailModal item={sel} items={d.items} open={open} onClose={() => setSel(null)} />
    </AuditFrame>
  );
}
