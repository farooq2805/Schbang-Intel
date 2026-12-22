"use client";

/**
 * Overview (homepage) as the boardroom story, competitor-first:
 * (1) the answer (one line + 4 share proofs), (2) market share as the board
 * sees it (Share of Search, Voice vs Search, AI answers, Shelf), (3) demand
 * you are and aren't catching, (4) where rivals out-execute you (visual
 * cards, channel scoreboard, this week's outliers), (5) the moves (impact x
 * effort + "Brief Schbang on this move"), (6) what we'll track weekly, and only
 * then (7) your brand, compact. Reads d.board, d.versus, d.week, d.overview,
 * d.items, d.comp. Falls back to the versus layout while d.board is empty.
 */
import type { Comp, Dashboard, Item, StatTile as StatTileView } from "@/lib/model/dashboard";
import ShareOfAttention from "../attention/ShareOfAttention";
import { ReputationRisk } from "../reddit/RedditPulse";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import { IconTile } from "../icons";
import { AnswerHero, BoardStyles, DemandCapture, Inaction, KpiStrip, MarketShare, Moves, OutExecutionCards, Strengths, Threat, WhiteSpace } from "../board/Board";
import { CompetitorEdges, KeywordTeaser, OutlierStrip, Scoreboard, VersusHero, VersusStyles } from "../versus/VersusOverview";
import {
  BAD,
  BAD_BG,
  Button,
  Card,
  GOOD,
  GOOD_BG,
  GRID4,
  GRID4_CLASS,
  GRID_GAP,
  H3,
  INK,
  MUTED,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  SectionHead,
  StatGrid,
  StatTile,
  T,
} from "../ui";

/** The audited brand's name: d.client.name, else the first brand. */
export function clientBrand(d: Pick<Dashboard, "brands" | "comp"> & { client?: { name?: string } }): string {
  return d.client?.name || d.comp.find((c) => c.me)?.brand || d.brands[0]?.b || "";
}

/**
 * Prototype bestYB: the client's top 4 Instagram posts by engagement vs its
 * median post, then its 4 longest-running Meta ads.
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

/**
 * Fallback hero tiles derived from d.comp, used only while d.overview.stats is
 * empty (before the insight engine fills it).
 */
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

function PointList({ title, rows, color }: { title: string; rows: { v: string; t: string }[]; color: string }) {
  return (
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <H3>{title}</H3>
      <div style={{ display: "grid", gridTemplateColumns: "max-content minmax(0, 1fr)", columnGap: SP.l, rowGap: SP.m, alignItems: "baseline" }}>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "contents" }}>
            <span style={{ ...T.statSm, color }}>{r.v}</span>
            <span style={{ ...T.body, color: INK }}>{r.t}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const CHIP = { padding: "4px 10px", borderRadius: R.pill, ...T.meta, fontWeight: 700, whiteSpace: "nowrap" } as const;

export default function OverviewScreen({ d, go, open }: ScreenProps) {
  const client = clientBrand(d);
  const ov = d.overview;
  const hl = ov?.headline;
  const stats = ov?.stats?.length ? ov.stats : fallbackStats(d.comp);
  const bestPosts = bestCreatives(d.items, client)
    .filter((i) => i.src !== "meta")
    .slice(0, 4);
  const winning = ov?.winning ?? [];
  const losing = ov?.losing ?? [];
  const v = d.versus;
  const rec = v && !v.empty ? v.record : null;
  const competitorFirst = !!v && !v.empty;

  const board = d.board && !d.board.empty ? d.board : null;

  return (
    <div style={SCREEN} className={SCREEN_CLASS}>
      <VersusStyles />
      <BoardStyles />
      {board ? (
        <>
          <AnswerHero d={d} />
          <MarketShare d={d} go={go} />
          <Strengths d={d} go={go} />
          <DemandCapture d={d} go={go} />
          <WhiteSpace d={d} go={go} />
          <section style={SECTION} aria-labelledby="si-ov-oe">
            <SectionHead title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="target" size={28} /><span id="si-ov-oe">Where rivals out-execute you</span></span>} sub="Each rival's biggest edge, with the picture and the number side by side." />
            <OutExecutionCards d={d} go={go} />
          </section>
          <Threat d={d} />
          <Scoreboard d={d} go={go} />
          <Inaction d={d} go={go} />
          <Moves d={d} go={go} />
          <KpiStrip d={d} go={go} />
          <ReputationRisk d={d} go={go} />
        </>
      ) : (
        <>
          {competitorFirst ? (
            <>
              <VersusHero d={d} go={go} />
              <Scoreboard d={d} go={go} />
              <CompetitorEdges d={d} go={go} />
              <OutlierStrip d={d} go={go} />
            </>
          ) : null}
          <ShareOfAttention d={d} go={go} compact={competitorFirst} />
          <KeywordTeaser d={d} go={go} />
        </>
      )}

      <section style={SECTION} aria-labelledby="si-ov-you">
        <SectionHead
          title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="flag" size={28} /><span id="si-ov-you">Your brand: {d.client?.short || client}</span></span>}
          sub={hl && (hl.title || hl.accent) ? `${hl.title}${hl.title && hl.accent ? " " : ""}${hl.accent}` : undefined}
        >
          <Button light onClick={() => go("content", { brand: client })}>
            See your content
          </Button>
        </SectionHead>
        {rec ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
            <span style={{ ...T.small, fontWeight: 700 }}>
              #1 on {rec.wins} of {rec.channels}:
            </span>
            {rec.winLabels.map((l) => (
              <span key={l} style={{ ...CHIP, background: GOOD_BG, color: GOOD }}>
                ▲ {l}
              </span>
            ))}
            {rec.lossLabels.map((l) => (
              <span key={l} style={{ ...CHIP, background: BAD_BG, color: BAD }}>
                ▼ {l}
              </span>
            ))}
          </div>
        ) : null}
        {!competitorFirst && hl?.body ? <p style={{ margin: 0, ...T.body, color: MUTED, maxWidth: "70ch" }}>{hl.body}</p> : null}
        {/* On the board path the scoreboard and KPI strip already carry these numbers. */}
        {stats.length && !board ? (
          <StatGrid min={150}>
            {stats.map((s, i) => (
              <StatTile key={i} label={s.l} value={s.v} sub={s.s} tone={s.tone === "accent" ? "good" : s.tone} />
            ))}
          </StatGrid>
        ) : null}
        {!board && (winning.length || losing.length) ? (
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: GRID_GAP }}>
            {winning.length ? <PointList title="Where you're winning" rows={winning} color={GOOD} /> : null}
            {losing.length ? <PointList title="Where you're losing" rows={losing} color={BAD} /> : null}
          </div>
        ) : null}
        {bestPosts.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: SP.m, marginTop: SP.s }}>
            <H3>Your top posts vs your median</H3>
            <div style={GRID4} className={GRID4_CLASS}>
              {bestPosts.map((it) => (
                <CreativeCard key={it.id} item={it} open={open} />
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
