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
import { BORDER, BrandLogo, CARD, Chips, GRID4, H2, INK, MUTED, brandChipOptions, css, sx, useTheme } from "../ui";

const TH: CSSProperties = { padding: 12, fontWeight: 600 };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = { padding: 12, borderTop: "1px solid #F0F0F0" };
const TDR: CSSProperties = { ...TD, textAlign: "right" };

/** The competitor's creatives for the deep dive: Instagram first, then Meta ads, each by `eng` desc (no Google ads). */
export function competitorCreatives(items: Item[], brand: string): Item[] {
  return items
    .filter((i) => i.brand === brand && i.src !== "google")
    .slice()
    .sort((a, b) => Number(b.src === "ig") - Number(a.src === "ig") || b.eng - a.eng);
}

function Tile({ label, color, text }: { label: string; color: string; text?: string }) {
  return (
    <div style={{ background: "#1A1A1A", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 4 }}>
      <span style={{ fontSize: 11, fontWeight: 700, color }}>{label}</span>
      <span style={{ fontSize: 13, lineHeight: "19px" }}>{text ?? ""}</span>
    </div>
  );
}

function HBar({ w, color }: { w: string; color: string }) {
  return (
    <span style={{ flex: "1 1 auto", height: 10, background: "#F2F2F2", borderRadius: 5 }}>
      <span style={{ display: "block", height: 10, borderRadius: 5, background: color, width: w }} />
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
  const list = useMemo(() => competitorCreatives(d.items, compBrand), [d.items, compBrand]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={sx(CARD, { padding: "8px 8px 4px", overflowX: "auto" })}>
        <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", minWidth: 980, fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: "left", color: MUTED, fontSize: 12 }}>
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
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                    <BrandLogo src={k.logo} size={32} />
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <b>{k.short}</b>
                      <span style={{ fontSize: 11, color: MUTED }}>{k.handle}</span>
                    </span>
                  </span>
                </td>
                <td style={{ ...TD, fontSize: 13 }}>{k.pos}</td>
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
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <H2 title="Competitor deep dive" sub="Pick a brand: what they do better, what to borrow, and where they are weak" />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <Chips
            label="Competitor"
            options={brandChipOptions(d.brands, { exclude: [clientBrand] })}
            value={compBrand}
            onChange={setCompBrand}
          />
        </div>
      </div>

      {cp ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
          <div style={{ background: INK, color: "#FFFFFF", borderRadius: 24, padding: 22, display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <BrandLogo src={cp.logo} size={52} style={{ background: "#FFFFFF", border: "none" }} />
              <div style={{ display: "flex", flexDirection: "column", flex: "1 1 auto" }}>
                <b style={{ fontSize: 20 }}>{cp.short}</b>
                <span style={{ fontSize: 12, color: "#A3A3A3" }}>
                  {cp.handle} · {cp.pos}
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
                <b style={{ fontSize: 22, color: theme.primary }}>{cp.topPlays}</b>
                <span style={{ fontSize: 11, color: "#A3A3A3" }}>{cp.topLabel}</span>
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
              <Tile label="WHAT THEY DO BETTER" color="#7CE08A" text={cp.better} />
              <Tile label={`WHAT ${clientShort.toUpperCase()} CAN BORROW`} color={theme.primary} text={cp.borrow} />
              <Tile label="THEIR WEAK SPOT" color="#FF8FB4" text={cp.weak} />
              <Tile label="WATCH OUT FOR" color="#7FC4FF" text={cp.watch} />
            </div>
          </div>

          <div style={sx(CARD, { padding: 22, display: "flex", flexDirection: "column", gap: 14 })}>
            <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
              <b style={{ fontSize: 16 }}>
                Head to head: {clientShort} vs {cp.short}
              </b>
              <div style={{ display: "flex", gap: 14, fontSize: 12, color: MUTED }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: theme.accent }} />
                  {clientShort}
                </span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: INK }} />
                  {cp.short}
                </span>
              </div>
            </div>
            {h2h.map((r) => (
              <div key={r.l} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", fontSize: 13 }}>
                  <b style={{ flex: "1 1 auto" }}>{r.l}</b>
                  <span style={sx({ fontSize: 12, fontWeight: 700 }, r.ls)}>{r.lead}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <HBar w={r.yw} color={theme.accent} />
                  <b style={{ width: 64, fontSize: 12, textAlign: "right" }}>{r.yv}</b>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <HBar w={r.cw} color={INK} />
                  <b style={{ width: 64, fontSize: 12, textAlign: "right" }}>{r.cv}</b>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {cp ? (
        <>
          <H2 title={`${cp.short}’s best creatives`} sub="Their top posts and longest-running ads. Click to see why they work." />
          {list.length ? (
            <div style={GRID4}>
              {list.map((it) => (
                <CreativeCard key={it.id} item={it} open={open} />
              ))}
            </div>
          ) : (
            <span style={{ fontSize: 13, color: MUTED, border: `1px dashed ${BORDER}`, borderRadius: 14, padding: 14 }}>
              No creatives collected for {cp.short} yet.
            </span>
          )}
        </>
      ) : null}
    </div>
  );
}
