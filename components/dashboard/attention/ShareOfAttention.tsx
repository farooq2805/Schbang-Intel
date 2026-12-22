"use client";

/**
 * Share of attention on the Overview screen: each brand's share per channel
 * (Google Search / YouTube / Shopping ads, Meta ads, organic top 3, Instagram
 * engagement, AI answers) as 100% stacked bars, the blended equal-weight index
 * as a donut with the client's rank, the biggest gap and 2-3 prescriptive
 * actions, all from `d.attention` (AttentionView).
 */
import type { AttentionChannel, AttentionView, ShareCell } from "@/lib/model/dashboard";
import type { ScreenKey, ScreenProps } from "../types";
import { ActionCard, readableOn } from "../kit";
import { BAD, BORDER, BrandLogo, Card, GOOD, INK, LABEL, MUTED, MUTED_ON_DARK, NUM, R, SECTION, SP, SUBTLE, SectionHead, T, useTheme } from "../ui";

export interface ShareOfAttentionProps {
  d: ScreenProps["d"];
  go?: ScreenProps["go"];
  /** Hide the blended donut/ranking (shown elsewhere, e.g. the Overview hero race) and fold the method note. */
  compact?: boolean;
}

/** Where each channel's detail lives. */
const SCREEN_FOR: Record<AttentionChannel["k"], ScreenKey> = {
  gsearch: "ads",
  youtube: "ads",
  shopping: "ads",
  meta: "ads",
  organic: "seo",
  instagram: "content",
  ai: "ai",
};

function Seg({ s, h }: { s: ShareCell; h: number }) {
  if (s.pct <= 0) return null;
  return (
    <span
      title={`${s.brand}: ${s.label} (${s.v})`}
      style={{
        width: s.w,
        height: h,
        background: s.color,
        color: readableOn(s.color),
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 11,
        fontWeight: s.me ? 700 : 600,
        overflow: "hidden",
        whiteSpace: "nowrap",
        boxShadow: s.me ? `inset 0 0 0 2px ${INK}` : undefined,
        position: "relative",
        zIndex: s.me ? 1 : 0,
        ...NUM,
      }}
    >
      {s.pct >= 11 ? s.label : ""}
    </span>
  );
}

function ChannelRow({ c, onGo }: { c: AttentionChannel; onGo?: () => void }) {
  const H = 26;
  const me = c.shares.find((s) => s.me);
  const rankColor = c.clientRank === 1 ? GOOD : c.clientRank != null && c.clientRank >= 4 ? BAD : MUTED;
  return (
    <div className="si-att-row" style={{ display: "grid", gridTemplateColumns: "minmax(0,196px) minmax(0,1fr) 56px", alignItems: "center", gap: SP.m }}>
      <button
        type="button"
        onClick={onGo}
        disabled={!onGo}
        title={c.basis + (c.note ? `. ${c.note}` : "")}
        className={onGo ? "si-link" : undefined}
        style={{ all: "unset", cursor: onGo ? "pointer" : "default", display: "flex", alignItems: "center", gap: SP.xs, minWidth: 0, minHeight: 32, ...T.small, fontWeight: 600, color: INK }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.label}</span>
        {c.source === "estimate" ? (
          <span style={{ ...T.meta, fontSize: 11, padding: "0 6px", borderRadius: R.pill, background: "#F2F2F2", color: MUTED, flex: "none" }}>est.</span>
        ) : null}
      </button>
      {c.empty ? (
        <span style={{ height: H, borderRadius: H / 2, border: `1px dashed ${SUBTLE}`, display: "flex", alignItems: "center", paddingLeft: SP.m, ...T.meta, color: MUTED }}>
          No data yet
        </span>
      ) : (
        <span role="img" aria-label={`${c.label}: ${c.shares.map((s) => `${s.short} ${s.label}`).join(", ")}`} style={{ display: "flex", height: H, borderRadius: H / 2, overflow: "hidden", background: "#F2F2F2" }}>
          {c.shares.map((s) => (
            <Seg key={s.brand} s={s} h={H} />
          ))}
        </span>
      )}
      <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", lineHeight: 1.1 }}>
        <span style={{ ...T.title, ...NUM }}>{c.empty ? "–" : `${me?.pct ?? 0}%`}</span>
        <span style={{ ...T.meta, fontSize: 11, fontWeight: 600, color: rankColor }}>{c.clientRank ? `#${c.clientRank}` : ""}</span>
      </span>
    </div>
  );
}

function Donut({ v }: { v: AttentionView }) {
  const size = 168;
  const stroke = 22;
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const me = v.blended.find((b) => b.me);
  const offs = v.blended.map((_, i) => v.blended.slice(0, i).reduce((a, b) => a + (b.pct / 100) * circ, 0));
  return (
    <div style={{ position: "relative", width: size, height: size, flex: "none" }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`Blended share: ${v.blended.map((b) => `${b.short} ${b.label}`).join(", ")}`}>
        <g transform={`rotate(-90 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#2B2B2B" strokeWidth={stroke} />
          {v.blended.map((b, i) => {
            const len = (b.pct / 100) * circ;
            return (
              <circle
                key={b.brand}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={b.color}
                strokeWidth={b.me ? stroke + 6 : stroke}
                strokeDasharray={`${Math.max(0, len - 2)} ${circ}`}
                strokeDashoffset={-offs[i]}
              >
                <title>{`${b.brand}: ${b.label}, #${b.rank}`}</title>
              </circle>
            );
          })}
        </g>
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: 34, lineHeight: "36px", fontWeight: 700, letterSpacing: "-0.02em", color: "#FFFFFF", ...NUM }}>{me?.label ?? "–"}</span>
        <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{me ? `#${me.rank} of ${v.blended.length}` : ""}</span>
      </div>
    </div>
  );
}

function BlendPanel({ v }: { v: AttentionView }) {
  const theme = useTheme();
  const g = v.gaps[0];
  const ranked = [...v.blended].sort((a, b) => a.rank - b.rank);
  return (
    <div style={{ background: INK, color: "#FFFFFF", borderRadius: R.l, padding: SP.xl, display: "flex", flexDirection: "column", gap: SP.l }}>
      <span style={{ ...LABEL, color: MUTED_ON_DARK }}>Overall share of attention, an equal-weight blend</span>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.xl }}>
        <Donut v={v} />
        <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.s, flex: "1 1 140px", minWidth: 0 }}>
          {ranked.map((b) => (
            <li key={b.brand} style={{ display: "flex", alignItems: "center", gap: SP.s, ...T.small, color: b.me ? "#FFFFFF" : "#D4D4D4", fontWeight: b.me ? 700 : 400 }}>
              <span style={{ width: 18, color: MUTED_ON_DARK, ...NUM }}>{b.rank}</span>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: b.color, flex: "none" }} />
              <span style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.short}</span>
              <span style={NUM}>{b.label}</span>
            </li>
          ))}
        </ol>
      </div>
      {g ? (
        <div style={{ borderTop: "1px solid #2B2B2B", paddingTop: SP.l, display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={{ ...T.meta, fontWeight: 600, color: "#FF9C8F" }}>Biggest gap</span>
          <span style={{ ...T.title }}>{g.label}</span>
          <GapBar label={g.leader} pct={g.leaderPct} color="#D4D4D4" />
          <GapBar label="You" pct={g.clientPct} color={theme.primary} bold />
          <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{`${g.leaderPct - g.clientPct}-point gap to close`}</span>
        </div>
      ) : null}
    </div>
  );
}

function GapBar({ label, pct, color, bold }: { label: string; pct: number; color: string; bold?: boolean }) {
  return (
    <span style={{ display: "grid", gridTemplateColumns: "minmax(0,96px) 1fr 40px", alignItems: "center", gap: SP.s, ...T.meta, fontWeight: bold ? 700 : 500 }}>
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
      <span style={{ height: 8, borderRadius: 4, background: "#2B2B2B", overflow: "hidden" }}>
        <span style={{ display: "block", height: 8, width: `${pct}%`, background: color, borderRadius: 4 }} />
      </span>
      <span style={{ textAlign: "right", ...NUM }}>{pct}%</span>
    </span>
  );
}

/** Layout that inline styles cannot express: two columns on desktop, stacked rows on phones. */
const ATT_CSS = `
.si-att-grid{grid-template-columns:minmax(300px,1fr) minmax(0,2fr)}
@media (max-width:960px){.si-att-grid{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){.si-att-acts{display:flex !important;overflow-x:auto;scroll-snap-type:x mandatory;gap:12px !important;margin:0 -16px;padding:0 16px 6px;scroll-padding-inline:16px}.si-att-acts>*{flex:0 0 84%;scroll-snap-align:start}}
@media (max-width:560px){.si-att-row{grid-template-columns:minmax(0,1fr) 52px !important;row-gap:4px !important}.si-att-row>button{grid-column:1 / -1 !important}}
`;

export default function ShareOfAttention({ d, go, compact = false }: ShareOfAttentionProps) {
  const v = d.attention;
  if (!v || v.empty) return null;
  const legend = v.channels.find((c) => !c.empty)?.shares ?? [];
  const skipped = v.channels.filter((c) => c.empty);
  return (
    <section style={SECTION} aria-labelledby="si-att-h">
      <SectionHead title={<span id="si-att-h">Share of attention</span>} sub={v.headline.body || v.headline.title} />
      <style>{ATT_CSS}</style>
      <div style={{ display: "grid", gap: SP.l, alignItems: "stretch" }} className={compact ? undefined : "si-att-grid"}>
        {compact ? null : <BlendPanel v={v} />}
        <Card pad={SP.xl} style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }}>
            {legend.map((s) => (
              <span key={s.brand} style={{ display: "inline-flex", alignItems: "center", gap: SP.xs, ...T.meta, fontWeight: s.me ? 700 : 500, color: s.me ? INK : "#4A4A4A" }}>
                <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: s.color, boxShadow: s.me ? `0 0 0 1.5px ${INK}` : undefined }} />
                {s.logo ? <BrandLogo src={s.logo} size={16} /> : null}
                {s.short}
              </span>
            ))}
            <span style={{ flex: "1 1 auto" }} />
            <span style={{ ...T.meta, color: MUTED }}>You, rank</span>
          </div>
          {v.channels.map((c) => (
            <ChannelRow key={c.k} c={c} onGo={go && !c.empty ? () => go(SCREEN_FOR[c.k]) : undefined} />
          ))}
          {compact ? (
            <details style={{ paddingTop: SP.s, borderTop: `1px solid ${BORDER}`, ...T.meta, color: MUTED }}>
              <summary style={{ cursor: "pointer", fontWeight: 600 }}>How share of attention is measured</summary>
              <p style={{ margin: `${SP.xs}px 0 0`, fontWeight: 400 }}>{[v.blendedNote, ...v.notes].filter(Boolean).join(" ")}</p>
            </details>
          ) : (
            <p style={{ margin: 0, paddingTop: SP.s, borderTop: `1px solid ${BORDER}`, ...T.meta, fontWeight: 400, color: MUTED }}>
              {[v.blendedNote, ...v.notes, skipped.length ? "" : "Hover a bar for counts; click a channel for detail."].filter(Boolean).join(" ")}
            </p>
          )}
        </Card>
      </div>
      {v.actions.length ? (
        <div className="si-att-acts" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: SP.l }}>
          {v.actions.map((a, i) => (
            <ActionCard key={a.title} n={i + 1} title={a.title} why={a.why} do={a.do} outcome={a.outcome} impact={a.impact} effort={a.effort} />
          ))}
        </div>
      ) : null}
    </section>
  );
}
