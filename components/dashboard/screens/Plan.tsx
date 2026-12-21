"use client";

/**
 * Growth plan screen (prototype planS): one card per gap (evidence, move,
 * KPI target, owning Schbang team) from d.plan.rows, then the 90-day roadmap.
 */
import type { ScreenProps } from "../types";
import { CARD, H2, INK, MUTED, sx, useTheme } from "../ui";

const LABEL = { fontSize: 11, fontWeight: 700 } as const;

export default function PlanScreen({ d }: ScreenProps) {
  const theme = useTheme();
  const plan = d.plan ?? { rows: [], roadmap: [] };
  // Roadmap phase colours cycle through client primary, client accent, ink (prototype YBY, YBP, INK).
  const phase = [
    { bg: theme.primary, fg: INK },
    { bg: theme.accent, fg: "#FFFFFF" },
    { bg: INK, fg: "#FFFFFF" },
  ];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <p style={{ margin: 0, fontSize: 15, color: "#4A4A4A", maxWidth: 760 }}>
        Every gap in this dashboard turned into a move, a number to shift and the Schbang team that owns it. Targets are proposals to agree with the
        brand team.
      </p>
      {plan.rows.length === 0 ? (
        <div style={sx(CARD, { padding: 20, fontSize: 14, color: MUTED })}>The growth plan for this client is being prepared by your Schbang team.</div>
      ) : null}
      {plan.rows.map((r, i) => (
        <div
          key={`${r.area}-${i}`}
          style={sx(CARD, {
            padding: 20,
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 18,
            alignItems: "start",
            borderLeft: `6px solid ${r.color}`,
          })}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <b style={{ fontSize: 17 }}>{r.area}</b>
            <span
              style={{ alignSelf: "flex-start", padding: "6px 12px", borderRadius: 999, background: INK, color: "#FFFFFF", fontSize: 12, fontWeight: 700 }}
            >
              {r.service}
            </span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ ...LABEL, color: "#A1003E" }}>THE EVIDENCE</span>
            <span style={{ fontSize: 14, lineHeight: "20px" }}>{r.evidence}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ ...LABEL, color: "#0B5A23" }}>THE MOVE</span>
            <span style={{ fontSize: 14, lineHeight: "20px" }}>{r.move}</span>
          </div>
          <div style={{ background: "#F6F5F2", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 11, color: MUTED }}>{r.kpi}</span>
            <b style={{ fontSize: 22, letterSpacing: "-0.02em" }}>{r.target}</b>
            <span style={{ fontSize: 11, color: MUTED }}>in 90 days (proposed)</span>
          </div>
        </div>
      ))}
      {plan.roadmap.length ? (
        <>
          <H2 title="The 90-day roadmap" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
            {plan.roadmap.map((p, i) => {
              const c = phase[i % phase.length];
              return (
                <div
                  key={`${p.days}-${i}`}
                  style={{ background: c.bg, color: c.fg, borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 10 }}
                >
                  <span style={{ fontSize: 12, fontWeight: 700, opacity: 0.8 }}>{p.days}</span>
                  <b style={{ fontSize: 20 }}>{p.title}</b>
                  {p.items.map((x, j) => (
                    <span key={j} style={{ fontSize: 13, lineHeight: "19px", display: "flex", gap: 8 }}>
                      <span style={{ flex: "none" }}>●</span>
                      {x}
                    </span>
                  ))}
                </div>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}
