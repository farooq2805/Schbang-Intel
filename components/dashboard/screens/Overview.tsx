"use client";

/**
 * Overview screen (prototype OVERVIEW section of gen/app.py): ink hero with the
 * month's headline and five tiles, the client's best creatives, the competitor
 * pulse and the winning / losing lists. Everything comes from the view model:
 * d.overview (hero copy, tiles, winning, losing), d.items, d.comp.
 */
import type { Comp, Dashboard, Item, StatTile as StatTileView } from "@/lib/model/dashboard";
import ShareOfAttention from "../attention/ShareOfAttention";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import {
  BAD,
  Button,
  Card,
  DarkPanel,
  GOOD,
  GRID4,
  GRID4_CLASS,
  GRID_GAP,
  H2,
  H3,
  HERO,
  HERO_CLASS,
  INK,
  MUTED,
  NUM,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  SectionHead,
  StatGrid,
  StatTile,
  T,
  css,
  sx,
  useTheme,
} from "../ui";
import { metaFootnote } from "./Ads";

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

/** Definition of "engagement rate" as the Content screen states it (from the client's social block), if present. */
function engagementDefinition(d: Dashboard, client: string): string | undefined {
  return d.social?.[client]?.stats.find((s) => /engagement/i.test(s.l))?.s || undefined;
}

function PulseCard({ k, onClick, erDef }: { k: Comp; onClick: () => void; erDef?: string }) {
  // On the client's own (tinted) card the secondary text takes the dark olive that reads on the brand colour.
  const sub = { ...T.meta, color: k.me ? "#3D3A00" : MUTED } as const;
  const cells: [string, string, string | undefined][] = [
    ["Followers", k.followers, undefined],
    ["Engagement", k.er, erDef],
    ["Meta ads live", k.meta, undefined],
    ["AI answers", k.ai, undefined],
  ];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${k.short}: open competitor view`}
      className="si-card"
      style={sx(
        { all: "unset", cursor: "pointer", boxSizing: "border-box", minWidth: 0 },
        css(k.card),
        { borderRadius: R.l, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m },
      )}
    >
      <div style={{ display: "flex", alignItems: "center", gap: SP.m }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={k.logo}
          alt=""
          width={44}
          height={44}
          style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", border: "1px solid #ECECEC", flex: "none" }}
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={{ ...T.title }}>{k.short}</span>
          <span
            style={{
              ...sub,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              minHeight: 32,
            }}
            title={k.pos}
          >
            {k.pos}
          </span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: SP.s }}>
        {cells.map(([l, v, def]) => (
          <div key={l} style={{ display: "flex", flexDirection: "column" }}>
            <span style={sub} title={def}>
              {l}
            </span>
            <span style={{ ...T.title, fontWeight: 700, ...NUM }}>{v}</span>
          </div>
        ))}
      </div>
    </button>
  );
}

const BADGE = { alignSelf: "flex-start", padding: "4px 12px", borderRadius: R.pill, color: INK, ...T.meta, fontWeight: 600 } as const;

export default function OverviewScreen({ d, go, open }: ScreenProps) {
  const theme = useTheme();
  const client = clientBrand(d);
  const ov = d.overview;
  const hl = ov?.headline;
  const stats = ov?.stats?.length ? ov.stats : fallbackStats(d.comp);
  const best = bestCreatives(d.items, client);
  const bestPosts = best.filter((i) => i.src !== "meta");
  const bestAds = best.filter((i) => i.src === "meta");
  const winning = ov?.winning ?? [];
  const losing = ov?.losing ?? [];
  const erDef = engagementDefinition(d, client);
  const starred = d.comp.some((c) => c.meta.trim().endsWith("*"));
  const foot = starred ? metaFootnote(d) : "";

  return (
    <div style={SCREEN} className={SCREEN_CLASS}>
      <DarkPanel>
        {hl && (hl.title || hl.accent || hl.body) ? (
          <div style={{ display: "flex", flexDirection: "column", gap: SP.m, maxWidth: 680 }}>
            {hl.badge ? <span style={{ ...BADGE, background: theme.primary }}>{hl.badge}</span> : null}
            <p className={HERO_CLASS} style={HERO}>
              {hl.title}
              {hl.title && hl.accent ? " " : null}
              {hl.accent ? <span style={{ color: theme.primary }}>{hl.accent}</span> : null}
            </p>
            {hl.body ? <p style={{ margin: 0, fontSize: 16, lineHeight: "24px", color: "#D4D4D4", maxWidth: "60ch" }}>{hl.body}</p> : null}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: SP.m, maxWidth: 680 }}>
            <span style={{ ...BADGE, background: theme.primary }}>{hl?.badge || "This month's headline"}</span>
            <p className={HERO_CLASS} style={HERO}>
              {d.client?.short || client}{" "}
              <span style={{ color: theme.primary }}>vs {d.comp.filter((c) => !c.me).length} competitors.</span>
            </p>
          </div>
        )}
        {stats.length ? (
          <StatGrid>
            {stats.map((s, i) => (
              <StatTile
                key={i}
                dark
                label={erDef && /engagement/i.test(s.l) ? <span title={erDef}>{s.l}</span> : s.l}
                value={s.v}
                sub={s.s}
                tone={s.tone}
              />
            ))}
          </StatGrid>
        ) : null}
      </DarkPanel>

      <ShareOfAttention d={d} go={go} />

      {best.length ? (
        <section style={SECTION}>
          <SectionHead
            title="Your best creatives right now"
            sub="Ranked by engagement vs your normal post, and by how long ads keep running. Click any creative."
          >
            <Button onClick={() => go("content", { brand: client })}>See all content</Button>
          </SectionHead>
          {bestPosts.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
              <H3>Top posts vs your median</H3>
              <div style={GRID4} className={GRID4_CLASS}>
                {bestPosts.map((it) => (
                  <CreativeCard key={it.id} item={it} open={open} />
                ))}
              </div>
            </div>
          ) : null}
          {bestAds.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.m, marginTop: bestPosts.length ? SP.l : 0 }}>
              <H3>Longest-running ads</H3>
              <div style={GRID4} className={GRID4_CLASS}>
                {bestAds.map((it) => (
                  <CreativeCard key={it.id} item={it} open={open} />
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {d.comp.length ? (
        <section style={SECTION}>
          <H2 title="Competitor pulse" sub={`Same metrics, same day, ${d.comp.length} brands`} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: GRID_GAP }}>
            {d.comp.map((k) => (
              <PulseCard key={k.brand} k={k} erDef={erDef} onClick={() => go("comp", k.me ? undefined : { compBrand: k.brand })} />
            ))}
          </div>
          {foot ? <span style={{ ...T.meta, color: MUTED }}>{foot}</span> : null}
        </section>
      ) : null}

      {winning.length || losing.length ? (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: GRID_GAP }}>
          {winning.length ? <PointList title="Where you're winning" rows={winning} color={GOOD} /> : null}
          {losing.length ? <PointList title="Where you're losing" rows={losing} color={BAD} /> : null}
        </section>
      ) : null}
    </div>
  );
}
