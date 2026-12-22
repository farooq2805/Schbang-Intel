"use client";

/**
 * Growth plan screen (prototype planS): one card per gap (evidence, move,
 * KPI target, owning Schbang team) from d.plan.rows, then the 90-day roadmap.
 */
import type { ScreenProps } from "../types";
import { BG, BORDER_STRONG, Card, H2, H3, INK, LABEL, MUTED, MUTED_ON_DARK, NUM, R, SCREEN, SCREEN_CLASS, SECTION, SP, T, useTheme } from "../ui";

/** Plain-word definitions for service names that are jargon to a brand team. */
const SERVICE_TERMS: { re: RegExp; def: string }[] = [
  { re: /\bAEO\b/, def: "Answer-engine optimisation plus PR placements on sites AI engines cite" },
];
export function serviceTitle(service: string): string | undefined {
  return SERVICE_TERMS.find((t) => t.re.test(service))?.def;
}

export default function PlanScreen({ d }: ScreenProps) {
  const theme = useTheme();
  const plan = d.plan ?? { rows: [], roadmap: [] };
  // Roadmap phases cycle through client primary, client accent, ink. Text on the client colours is ink.
  const phase = [
    { bg: theme.primary, fg: INK, sub: INK },
    { bg: theme.accent, fg: INK, sub: INK },
    { bg: INK, fg: "#FFFFFF", sub: MUTED_ON_DARK },
  ];
  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <section style={SECTION}>
        <p style={{ margin: 0, ...T.body, color: "#4A4A4A", maxWidth: "70ch" }}>
          Every gap in this dashboard turned into a move, a number to shift and the Schbang team that owns it. Targets are proposals to agree with
          the brand team.
        </p>
        {plan.rows.length === 0 ? (
          <Card style={{ ...T.body, color: MUTED }}>The growth plan for this client is being prepared by your Schbang team.</Card>
        ) : null}
        {plan.rows.map((r, i) => {
          const def = serviceTitle(r.service);
          return (
            <Card
              key={`${r.area}-${i}`}
              as="article"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
                gap: SP.xl,
                alignItems: "start",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
                <H3>{r.area}</H3>
                <span
                  title={def}
                  style={{
                    alignSelf: "flex-start",
                    padding: "4px 12px",
                    borderRadius: R.pill,
                    border: `1px solid ${BORDER_STRONG}`,
                    color: INK,
                    ...T.meta,
                    fontWeight: 600,
                    cursor: def ? "help" : undefined,
                  }}
                >
                  {r.service}
                </span>
                {def ? <span style={{ ...T.meta, color: MUTED }}>{def}</span> : null}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={LABEL}>The evidence</span>
                <span style={T.body}>{r.evidence}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={LABEL}>The move</span>
                <span style={T.body}>{r.move}</span>
              </div>
              <div style={{ background: BG, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={{ ...T.meta, color: MUTED }}>{r.kpi}</span>
                <span style={{ ...T.statSm, ...NUM }}>{r.target}</span>
                <span style={{ ...T.meta, color: MUTED }}>in 90 days (proposed)</span>
              </div>
            </Card>
          );
        })}
      </section>
      {plan.roadmap.length ? (
        <section style={SECTION}>
          <H2 title="The 90-day roadmap" />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: SP.l }}>
            {plan.roadmap.map((p, i) => {
              const c = phase[i % phase.length];
              return (
                <article
                  key={`${p.days}-${i}`}
                  style={{ background: c.bg, color: c.fg, borderRadius: R.l, padding: SP.xl, display: "flex", flexDirection: "column", gap: SP.m }}
                >
                  <span style={{ ...T.meta, fontWeight: 600, color: c.sub, ...NUM }}>{p.days}</span>
                  <h3 style={{ margin: 0, ...T.h2 }}>{p.title}</h3>
                  <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
                    {p.items.map((x, j) => (
                      <li key={j} style={{ ...T.small, display: "flex", gap: SP.s, alignItems: "baseline" }}>
                        <span aria-hidden="true" style={{ flex: "none", width: 6, height: 6, borderRadius: "50%", background: "currentColor", transform: "translateY(-2px)" }} />
                        {x}
                      </li>
                    ))}
                  </ul>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
