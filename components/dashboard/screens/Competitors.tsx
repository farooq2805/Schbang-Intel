"use client";

/**
 * Competitors screen (prototype cmpS + compChips / compList / cp / h2h):
 * the comparison table, a per-competitor deep dive with a head-to-head
 * against the client, and that competitor's best creatives.
 */
import { useMemo, useState, type CSSProperties } from "react";
import type { Comp, Item } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import {
  BAD,
  BORDER,
  BrandLogo,
  CARD,
  Chips,
  GOOD,
  GRID4,
  GRID4_CLASS,
  H2,
  H3,
  INK,
  LABEL,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  PANEL_PAD,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  ScrollTable,
  T,
  TD as TD0,
  TH as TH0,
  brandChipOptions,
  css,
  sx,
  toneColor,
  useTheme,
  brandHue,
} from "../ui";
import { metaFootnote } from "./Ads";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

const TH: CSSProperties = { ...TH0, verticalAlign: "bottom" };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = TD0;
const TDR: CSSProperties = { ...TD, textAlign: "right", ...NUM };

/** The view model's lead colours predate the status pair: map them to GOOD / BAD at render. */
export function leadStyle(ls: string): CSSProperties {
  const st = { ...css(ls) };
  const c = String(st.color ?? "").toUpperCase();
  if (c === "#DC3C3D" || c === "#C2003F") st.color = BAD;
  else if (c === "#006C10") st.color = GOOD;
  return st;
}

/** The competitor's creatives for the deep dive: Instagram first, then Meta ads, each by `eng` desc (no Google ads). */
export function competitorCreatives(items: Item[], brand: string): Item[] {
  return items
    .filter((i) => i.brand === brand && i.src !== "google")
    .slice()
    .sort((a, b) => Number(b.src === "ig") - Number(a.src === "ig") || b.eng - a.eng);
}

function Tile({ label, color, text }: { label: string; color: string; text?: string }) {
  return (
    <div
      style={{
        background: "#1A1A1A",
        borderRadius: R.m,
        padding: SP.l,
        display: "flex",
        flexDirection: "column",
        gap: SP.xs,
      }}
    >
      <span style={{ ...LABEL, color }}>{label}</span>
      <span style={T.small}>{text ?? ""}</span>
    </div>
  );
}

function HBar({ w, color }: { w: string; color: string }) {
  return (
    <span
      style={{
        flex: "1 1 auto",
        height: 10,
        background: "#F2F2F2",
        borderRadius: 5,
        overflow: "hidden",
      }}
    >
      <span
        style={{
          display: "block",
          height: 10,
          borderRadius: 5,
          background: color,
          width: w,
        }}
      />
    </span>
  );
}

export default function CompetitorsScreen({ d, open, initial }: ScreenProps) {
  const theme = useTheme();
  const me: Comp | undefined = d.comp.find((c) => c.me);
  const clientBrand = me?.brand ?? d.client.name;
  const clientShort = me?.short ?? d.client.short;
  const rivals = d.brands.filter((b) => b.b !== clientBrand);
  const [compBrand, setCompBrand] = useState<string>(() => {
    const want = initial?.compBrand ?? initial?.brand;
    return want && rivals.some((r) => r.b === want) ? want : (rivals[0]?.b ?? "");
  });
  const cp = d.comp.find((c) => c.brand === compBrand);
  const h2h = d.h2h[compBrand] ?? [];
  const cpHue = brandHue(d, compBrand);
  const list = useMemo(() => competitorCreatives(d.items, compBrand), [d.items, compBrand]);
  const foot = d.comp.some((c) => c.meta.trim().endsWith("*")) ? metaFootnote(d) : "";

  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <TabVerdict d={d} tab="comp" />
      <section style={SECTION}>
        <div style={sx(CARD, { padding: SP.s, overflow: "hidden" })}>
          <ScrollTable label="Competitor comparison" minWidth={980}>
            <table
              style={{
                borderCollapse: "separate",
                borderSpacing: 0,
                width: "100%",
                ...T.body,
              }}
            >
              <thead>
                <tr style={{ textAlign: "left", color: MUTED }}>
                  <th style={TH}>Brand</th>
                  <th style={TH}>Positioning</th>
                  <th style={THR}>Followers</th>
                  <th style={THR}>Engagement</th>
                  <th style={THR}>Posts / wk</th>
                  <th style={THR}>Reels share</th>
                  <th style={THR}>Meta ads live</th>
                  <th style={THR}>Google ads</th>
                  <th style={THR}>Google ad life</th>
                  <th style={THR}>AI answers</th>
                </tr>
              </thead>
              <tbody>
                {d.comp.map((k) => (
                  <tr key={k.brand} style={css(k.row)}>
                    <td style={TD}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: SP.m,
                        }}
                      >
                        <BrandLogo src={k.logo} size={32} />
                        <span style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{k.short}</span>
                          <span
                            style={{
                              ...T.meta,
                              color: MUTED,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {k.handle}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td style={{ ...TD, ...T.small, minWidth: 180 }}>{k.pos}</td>
                    <td style={TDR}>{k.followers}</td>
                    <td style={TDR}>{k.er}</td>
                    <td style={TDR}>{k.ppw}</td>
                    <td style={TDR}>{k.reels}</td>
                    <td style={TDR}>{k.meta}</td>
                    <td style={TDR}>{k.google}</td>
                    <td style={TDR}>{k.gdays}</td>
                    <td style={TDR}>{k.ai}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
        {foot ? <span style={{ ...T.meta, color: MUTED }}>{foot}</span> : null}
        {d.gads && !d.gads.empty ? (
          <span style={{ ...T.meta, color: MUTED }}>
            Google ads and ad life come from an earlier Transparency Center pull that did not reach every advertiser (&quot;0 found&quot; = none in that pull). Overview and the Ads tab use the latest pull, sampled per platform, so their Google numbers differ from these.
          </span>
        ) : null}
      </section>

      <section style={SECTION}>
        <div style={SECTION}>
          <H2 title="Competitor deep dive" sub="Pick a brand: what they do better, what to borrow, and where they are weak" />
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: SP.s,
              alignItems: "center",
            }}
          >
            <Chips label="Competitor" options={brandChipOptions(d.brands, { exclude: [clientBrand] })} value={compBrand} onChange={setCompBrand} />
          </div>
        </div>

        {cp ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))",
              gap: SP.l,
              alignItems: "start",
            }}
          >
            <div
              className="si-panel"
              style={{
                background: INK,
                color: "#FFFFFF",
                borderRadius: R.l,
                padding: PANEL_PAD,
                display: "flex",
                flexDirection: "column",
                gap: SP.l,
              }}
            >
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
                <BrandLogo src={cp.logo} size={48} style={{ background: "#FFFFFF", border: "none" }} />
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: "1 1 180px",
                    minWidth: 0,
                  }}
                >
                  <h3 style={{ margin: 0, ...T.h2 }}>{cp.short}</h3>
                  <span style={{ ...T.meta, color: MUTED_ON_DARK }}>
                    {cp.handle}, {cp.pos}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "flex-end",
                    flex: "none",
                  }}
                >
                  <span style={{ ...T.statSm, color: "#FFFFFF" }}>{cp.topPlays}</span>
                  <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{cp.topLabel}</span>
                </div>
              </div>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
                  gap: SP.m,
                }}
              >
                <Tile label="What they do better" color={toneColor("good", true)} text={cp.better} />
                <Tile label={`What ${clientShort} can borrow`} color={theme.primary} text={cp.borrow} />
                <Tile label="Their weak spot" color={toneColor("bad", true)} text={cp.weak} />
                <Tile label="Watch out for" color="#7FC4FF" text={cp.watch} />
              </div>
            </div>

            <div
              style={sx(CARD, {
                padding: PANEL_PAD,
                display: "flex",
                flexDirection: "column",
                gap: SP.l,
              })}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <H3>
                  Head to head: {clientShort} vs {cp.short}
                </H3>
                <div
                  style={{
                    display: "flex",
                    gap: SP.l,
                    ...T.meta,
                    color: MUTED,
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: SP.s,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: theme.primary,
                      }}
                    />
                    {clientShort}
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: SP.s,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: cpHue,
                      }}
                    />
                    {cp.short}
                  </span>
                </div>
              </div>
              {h2h.map((r) => (
                <div
                  key={r.l}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: SP.xs,
                  }}
                >
                  <div style={{ display: "flex", gap: SP.s, ...T.small }}>
                    <span style={{ flex: "1 1 auto", fontWeight: 600 }}>{r.l}</span>
                    <span style={sx({ ...T.meta, fontWeight: 600 }, leadStyle(r.ls))}>{r.lead}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                    <HBar w={r.yw} color={theme.primary} />
                    <span
                      style={{
                        width: 64,
                        flex: "none",
                        ...T.meta,
                        fontWeight: 600,
                        textAlign: "right",
                        ...NUM,
                      }}
                    >
                      {r.yv}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                    <HBar w={r.cw} color={cpHue} />
                    <span
                      style={{
                        width: 64,
                        flex: "none",
                        ...T.meta,
                        fontWeight: 600,
                        textAlign: "right",
                        ...NUM,
                      }}
                    >
                      {r.cv}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      {cp ? (
        <section style={SECTION}>
          <H2 title={`${cp.short}’s best creatives`} sub="Their top posts and longest-running ads. Click to see why they work." />
          {list.length ? (
            <div style={GRID4} className={GRID4_CLASS}>
              {list.map((it) => (
                <CreativeCard key={it.id} item={it} open={open} />
              ))}
            </div>
          ) : (
            <span
              style={{
                ...T.small,
                color: MUTED,
                border: `1px dashed ${BORDER}`,
                borderRadius: R.m,
                padding: SP.l,
              }}
            >
              No creatives collected for {cp.short} yet.
            </span>
          )}
        </section>
      ) : null}
      <TabMoves d={d} tab="comp" />
    </div>
  );
}
