"use client";

/**
 * "Which AI chatbots send visits in <region>": StatCounter referral share,
 * ranked by the window average, with a 12-month sparkline per platform and the
 * stability caveat. Renders a short "not measured" note when there is no data.
 */
import type { AiPlatformPanel, AiPlatformRow } from "@/lib/model/dashboard";
import { pyFixed } from "@/lib/insights/format";
import { BAD, BAD_BG, BG, BORDER, Card, INK, LABEL, MUTED, NUM, R, SP, SUBTLE, T, useTheme } from "../ui";
import { IconTile, PlatformLogo, SectionIcon } from "../icons";

const CSS = `
.si-aip-row { display: grid; grid-template-columns: minmax(200px, 250px) minmax(0, 1fr) 72px 120px 92px; gap: 16px; align-items: center; }
@media (max-width: 760px) {
  .si-aip-row { grid-template-columns: minmax(0, 1fr) 64px; row-gap: 6px; }
  .si-aip-row .si-aip-bar { grid-column: 1 / -1; grid-row: 2; }
  .si-aip-row .si-aip-hide { display: none; }
  .si-aip-head { display: none !important; }
}`;

function Spark({ s, color, label }: { s: number[]; color: string; label: string }) {
  const w = 120;
  const h = 28;
  const max = 100;
  const pts = s.map((v, i) => `${((i / Math.max(s.length - 1, 1)) * (w - 4) + 2).toFixed(1)},${(h - 2 - (v / max) * (h - 4)).toFixed(1)}`);
  const last = pts[pts.length - 1]?.split(",");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} style={{ display: "block" }}>
      <line x1={0} x2={w} y1={h - 2} y2={h - 2} stroke={BORDER} />
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      {last ? <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} /> : null}
    </svg>
  );
}

function Row({ r, max, months }: { r: AiPlatformRow; max: number; months: string[] }) {
  const theme = useTheme();
  const tested = !!r.engine;
  const fill = tested ? INK : SUBTLE;
  return (
    <div className="si-aip-row" style={{ padding: `${SP.m}px 0`, borderTop: `1px solid ${BORDER}` }}>
      <span style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
        <PlatformLogo id={r.label} size={22} title="" />
        <b style={{ ...T.body, fontWeight: 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.label}</b>
        {tested ? (
          <span style={{ ...T.meta, fontWeight: 600, padding: "1px 8px", borderRadius: R.pill, background: theme.primary, color: INK, flex: "none" }}>Tested</span>
        ) : null}
      </span>
      <span className="si-aip-bar" aria-hidden="true" style={{ height: 14, background: "#F2F2F2", borderRadius: 7 }}>
        <span style={{ display: "block", height: 14, borderRadius: 7, background: fill, width: `${Math.max((r.avg / max) * 100, r.avg > 0 ? 1.5 : 0)}%` }} />
      </span>
      <b style={{ ...T.title, textAlign: "right", ...NUM }}>{r.avg < 0.1 ? "<0.1" : pyFixed(r.avg, 1)}%</b>
      <span className="si-aip-hide">
        <Spark s={r.series} color={fill} label={`${r.label} by month, ${months[0]} to ${months[months.length - 1]}: ${r.series.map((v) => `${v}%`).join(", ")}`} />
      </span>
      <span className="si-aip-hide" style={{ ...T.small, color: MUTED, textAlign: "right", ...NUM }}>{pyFixed(r.latest, 1)}%</span>
    </div>
  );
}

export function PlatformShare({ p, focus }: { p: AiPlatformPanel | null; focus?: string | null }) {
  if (!p) {
    return (
      <Card style={{ display: "flex", gap: SP.m, alignItems: "center" }}>
        <IconTile name="ai" />
        <span style={{ ...T.small, color: MUTED }}>
          Which AI chatbots people use: <b style={{ color: INK }}>not measured</b> for this client yet.
        </span>
      </Card>
    );
  }
  const max = Math.max(...p.rows.map((r) => r.avg), 1);
  return (
    <Card as="section" style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <style>{CSS}</style>
      <div style={{ display: "flex", gap: SP.m, alignItems: "flex-start" }}>
        <IconTile name="ai" size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <h2 id="ai-platforms" style={{ margin: 0, ...T.h2 }}>Which AI chatbots send people to websites in {p.region}</h2>
          <span style={{ ...T.small, color: MUTED }}>
            Share of visits that AI chatbots referred to websites, {p.window}. Ranked by the {p.months.length}-month average.
          </span>
        </div>
      </div>

      <div style={{ background: BG, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs, borderLeft: `4px solid ${INK}` }}>
        <b style={T.title}>{p.soWhat.h}</b>
        <span style={{ ...T.small, lineHeight: "20px" }}>{p.soWhat.p}</span>
        {focus ? <span style={{ ...T.small, lineHeight: "20px", fontWeight: 600 }}>{focus}</span> : null}
      </div>

      <div>
        <div className="si-aip-row si-aip-head" style={{ ...LABEL, paddingBottom: SP.s }}>
          <span>Chatbot</span>
          <span>{p.months.length}-month average share</span>
          <span style={{ textAlign: "right" }}>Avg</span>
          <span>Month by month</span>
          <span style={{ textAlign: "right" }}>{p.latestLabel}</span>
        </div>
        {p.rows.map((r) => (
          <Row key={r.label} r={r} max={max} months={p.months} />
        ))}
      </div>

      {p.unstable && p.swing ? (
        <div role="note" style={{ display: "flex", gap: SP.s, alignItems: "flex-start", background: BAD_BG, color: BAD, borderRadius: R.m, padding: `${SP.m}px ${SP.l}px` }}>
          <SectionIcon name="alert" size={16} style={{ marginTop: 1 }} />
          <span style={{ ...T.small, lineHeight: "20px" }}>
            <b>Treat the latest month with care.</b> {p.swing.label} moved {pyFixed(p.swing.pts, 1)} points in one month ({p.swing.fromMonth} to {p.swing.toMonth}). Read the trend, not a single month.
          </span>
        </div>
      ) : null}

      <span style={{ ...T.meta, color: MUTED, lineHeight: "18px" }}>
        StatCounter counts visits that chatbots send to the websites carrying its tracker. It is not a count of chatbot users.{" "}
        {p.partialNote ? `${p.partialNote} ` : ""}Source:{" "}
        <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: INK, textDecoration: "underline" }}>
          {p.source}
        </a>
        , {p.region}, captured {p.captured}. “Tested” marks the engines whose answers we captured.
      </span>
    </Card>
  );
}
