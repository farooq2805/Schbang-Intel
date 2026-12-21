"use client";

/**
 * Overview screen (prototype OVERVIEW section of gen/app.py): ink hero with the
 * month's headline and five tiles, the client's best creatives, the competitor
 * pulse and the winning / losing lists. Everything comes from the view model:
 * d.overview (hero copy, tiles, winning, losing), d.items, d.comp.
 */
import type { Comp, Dashboard, Item, StatTile as StatTileView } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import { Button, CARD, DarkPanel, GRID4, H2, INK, SCREEN, SECTION, SectionHead, StatGrid, StatTile, css, sx, useTheme } from "../ui";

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
    <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
      <b style={{ fontSize: 16 }}>{title}</b>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", gap: 12, alignItems: "baseline" }}>
          <b style={{ fontSize: 26, color, width: 74, flex: "none" }}>{r.v}</b>
          <span style={{ fontSize: 14 }}>{r.t}</span>
        </div>
      ))}
    </div>
  );
}

function PulseCard({ k, onClick }: { k: Comp; onClick: () => void }) {
  const sub = { fontSize: 11, color: "#3D3A00" } as const;
  const cells: [string, string][] = [
    ["Followers", k.followers],
    ["Engagement", k.er],
    ["Meta ads live", k.meta],
    ["AI answers", k.ai],
  ];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${k.short}: open competitor view`}
      style={sx(
        { all: "unset", cursor: "pointer" },
        css(k.card),
        { borderRadius: 20, padding: 16, display: "flex", flexDirection: "column", gap: 12 },
      )}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={k.logo}
          alt=""
          style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover", border: "1px solid #ECECEC" }}
        />
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <b style={{ fontSize: 15 }}>{k.short}</b>
          <span style={sub}>{k.pos}</span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
        {cells.map(([l, v]) => (
          <div key={l} style={{ display: "flex", flexDirection: "column" }}>
            <span style={sub}>{l}</span>
            <b style={{ fontSize: 17 }}>{v}</b>
          </div>
        ))}
      </div>
    </button>
  );
}

export default function OverviewScreen({ d, go, open }: ScreenProps) {
  const theme = useTheme();
  const client = clientBrand(d);
  const ov = d.overview;
  const hl = ov?.headline;
  const stats = ov?.stats?.length ? ov.stats : fallbackStats(d.comp);
  const best = bestCreatives(d.items, client);
  const winning = ov?.winning ?? [];
  const losing = ov?.losing ?? [];

  return (
    <div style={SCREEN}>
      <DarkPanel>
        {hl && (hl.title || hl.accent || hl.body) ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 620 }}>
            {hl.badge ? (
              <span
                style={{
                  alignSelf: "flex-start",
                  padding: "5px 12px",
                  borderRadius: 999,
                  background: theme.primary,
                  color: INK,
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {hl.badge}
              </span>
            ) : null}
            <p style={{ margin: 0, fontSize: 38, lineHeight: "44px", fontWeight: 700, letterSpacing: "-0.03em" }}>
              {hl.title}
              {hl.title && hl.accent ? " " : null}
              {hl.accent ? <span style={{ color: theme.primary }}>{hl.accent}</span> : null}
            </p>
            {hl.body ? <p style={{ margin: 0, fontSize: 15, lineHeight: "23px", color: "#D4D4D4" }}>{hl.body}</p> : null}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 620 }}>
            <span
              style={{
                alignSelf: "flex-start",
                padding: "5px 12px",
                borderRadius: 999,
                background: theme.primary,
                color: INK,
                fontSize: 12,
                fontWeight: 700,
              }}
            >
              {hl?.badge || "This month's headline"}
            </span>
            <p style={{ margin: 0, fontSize: 38, lineHeight: "44px", fontWeight: 700, letterSpacing: "-0.03em" }}>
              {d.client?.short || client}{" "}
              <span style={{ color: theme.primary }}>vs {d.comp.filter((c) => !c.me).length} competitors.</span>
            </p>
          </div>
        )}
        {stats.length ? (
          <StatGrid>
            {stats.map((s, i) => (
              <StatTile key={i} dark label={s.l} value={s.v} sub={s.s} tone={s.tone} />
            ))}
          </StatGrid>
        ) : null}
      </DarkPanel>

      {best.length ? (
        <section style={SECTION}>
          <SectionHead
            title="Your best creatives right now"
            sub="Ranked by engagement vs your normal post, and by how long ads keep running. Click any creative."
          >
            <Button onClick={() => go("content", { brand: client })}>See all content</Button>
          </SectionHead>
          <div style={GRID4}>
            {best.map((it) => (
              <CreativeCard key={it.id} item={it} open={open} />
            ))}
          </div>
        </section>
      ) : null}

      {d.comp.length ? (
        <section style={SECTION}>
          <H2 title="Competitor pulse" sub={`Same metrics, same day, ${d.comp.length} brands`} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
            {d.comp.map((k) => (
              <PulseCard key={k.brand} k={k} onClick={() => go("comp", k.me ? undefined : { compBrand: k.brand })} />
            ))}
          </div>
        </section>
      ) : null}

      {winning.length || losing.length ? (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16 }}>
          {winning.length ? <PointList title="Where you're winning" rows={winning} color="#006C10" /> : null}
          {losing.length ? <PointList title="Where you're losing" rows={losing} color="#DC3C3D" /> : null}
        </section>
      ) : null}
    </div>
  );
}
