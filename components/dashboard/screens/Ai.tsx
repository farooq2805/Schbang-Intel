"use client";

/**
 * AI visibility screen (prototype aiS in gen/app.py and its client logic:
 * qrows / selQ). The client brand comes from `d.client`; engine names and
 * counts come from `d.eng`, `d.qrows`, `d.aiTotal`, `d.aiN`.
 */
import { useState } from "react";
import type { Dashboard, Qrow } from "@/lib/model/dashboard";
import { pyFixed } from "@/lib/insights/format";
import type { ScreenProps } from "../types";
import { BG, CARD, H2, INK, InsightGrid, MUTED, sx, useTheme } from "../ui";

const COL20 = { display: "flex", flexDirection: "column", gap: 20 } as const;
const PANEL = sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 });

/** Grid template of the question table: question, one 96px column per engine, score. */
export function qGrid(engines: number): string {
  return `minmax(0, 1fr) repeat(${Math.max(engines, 1)}, 96px) 56px`;
}

/** Headline share of answers naming the client: Python round() (half to even) like the prototype. */
export function aiHeadline(d: Pick<Dashboard, "aiTotal" | "aiN" | "qrows" | "eng">): { pct: string; sub: string } {
  const pct = d.aiN ? pyFixed((d.aiTotal / d.aiN) * 100, 0) : "0";
  const q = d.qrows.length;
  const e = d.eng.length;
  return {
    pct: `${pct}%`,
    sub: `${d.aiTotal} of ${d.aiN} answers · ${q} buyer question${q === 1 ? "" : "s"} × ${e} engine${e === 1 ? "" : "s"}`,
  };
}

/** Toggle selection like the prototype's r.pick. */
export function toggleQ(cur: number | null, i: number): number | null {
  return cur === i ? null : i;
}

function QuestionDetail({ r }: { r: Qrow }) {
  return (
    <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 14, border: `2px solid ${INK}` })}>
      <b style={{ fontSize: 17 }}>“{r.q}”</b>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 12 }}>
        {r.answers.map((a) => (
          <div key={a.engine} style={{ background: BG, borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <b style={{ fontSize: 14 }}>{a.engine}</b>
              <span style={sx({ padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700 }, a.clientStyle)}>{a.client}</span>
            </div>
            <span style={{ fontSize: 13, lineHeight: "20px", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{a.excerpt}</span>
            <span style={{ fontSize: 12, color: MUTED }}>
              <b>Brands named:</b> {a.named}
            </span>
            <span style={{ fontSize: 12, color: MUTED }}>
              <b>Sources:</b> {a.sources}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AiScreen({ d }: ScreenProps) {
  const theme = useTheme();
  const [q, setQ] = useState<number | null>(null);
  const name = d.client?.short || d.client?.name || d.comp.find((c) => c.me)?.short || "";
  const head = aiHeadline(d);
  const grid = qGrid(d.eng.length);
  const sel = q === null ? null : (d.qrows.find((r) => r.i === q) ?? null);
  const selBg = `color-mix(in srgb, ${theme.primary} 16%, #FFFFFF)`;

  return (
    <div style={COL20}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>
        <div style={{ background: INK, color: "#FFFFFF", borderRadius: 20, padding: 20, display: "flex", flexDirection: "column", gap: 6 }}>
          <span style={{ fontSize: 12, color: "#A3A3A3" }}>AI answers that name {name}</span>
          <b style={{ fontSize: 44, lineHeight: "48px", color: theme.primary }}>{head.pct}</b>
          <span style={{ fontSize: 13, color: "#D4D4D4" }}>{head.sub}</span>
        </div>
        {d.eng.map((e) => (
          <div key={e.name} style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 8 })}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{e.name}</span>
            <b style={{ fontSize: 32, lineHeight: "36px" }}>
              {e.hits}/{e.of}
            </b>
            <span style={{ height: 10, background: "#F2F2F2", borderRadius: 5 }}>
              <span style={{ display: "block", height: 10, borderRadius: 5, background: theme.accent, width: e.w }} />
            </span>
            <span style={{ fontSize: 12, color: MUTED }}>Ranked #1 in {e.first} answers</span>
          </div>
        ))}
      </div>

      <InsightGrid items={d.aiIns} />

      {d.lost.length ? (
        <div style={PANEL}>
          <H2 title={`Where AI leaves ${name} out, and who it names instead`} sub="Every question where at least one engine skipped you, with the fix" />
          {d.lost.map((l) => (
            <div
              key={l.q}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.4fr)",
                gap: 16,
                padding: "14px 0",
                borderTop: "1px solid #F0F0F0",
                alignItems: "start",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <b style={{ fontSize: 14 }}>“{l.q}”</b>
                <span
                  style={{ alignSelf: "flex-start", padding: "3px 9px", borderRadius: 999, background: "#FDE7EF", color: "#A1003E", fontSize: 11, fontWeight: 700 }}
                >
                  Missing on {l.eng}
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 11, color: MUTED }}>NAMED INSTEAD</span>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{l.win}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 11, color: MUTED }}>THE FIX</span>
                <span style={{ fontSize: 13 }}>{l.fix}</span>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(360px, 100%), 1fr))", gap: 16 }}>
        <div style={PANEL}>
          <H2 title="Share of AI answers" sub={`How often each brand is named, out of ${d.aiN} answers`} />
          {d.sov.map((s) => (
            <div key={s.brand} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.logo} alt="" style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
              <span style={sx({ width: 104 }, s.bold)}>{s.short}</span>
              <span style={{ flex: "1 1 auto", height: 16, background: "#F2F2F2", borderRadius: 5 }}>
                <span style={{ display: "block", height: 16, borderRadius: 5, background: s.fill, width: s.w }} />
              </span>
              <b style={{ width: 44, textAlign: "right" }}>{s.n}</b>
            </div>
          ))}
        </div>
        <div style={PANEL}>
          <H2 title="Sources AI trusts in this category" sub={`Get ${name} into these and AI follows. A PR and SEO list.`} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {d.domains.map((x) => (
              <span key={x.d} style={{ padding: "8px 12px", borderRadius: 12, background: BG, fontSize: 13 }}>
                <b>{x.d}</b> · cited {x.n}×
              </span>
            ))}
          </div>
        </div>
      </div>

      {d.hidden.length ? (
        <div style={PANEL}>
          <H2
            title="Brands AI recommends that you don’t track"
            sub={`Named in the same answers as ${name} or instead of it. The challengers to watch.`}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {d.hidden.map((x) => (
              <span key={x.b} style={{ padding: "8px 14px", borderRadius: 999, background: INK, color: "#FFFFFF", fontSize: 13, fontWeight: 600 }}>
                {x.b} <span style={{ color: theme.primary }}>· {x.n}×</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}

      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 10 })}>
        <H2 title="Question by question" sub="Click a question to read what each AI actually said" />
        <div style={{ overflowX: "auto" }}>
          <div style={{ minWidth: 560, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "grid", gridTemplateColumns: grid, gap: 8, fontSize: 12, color: MUTED, padding: "0 12px" }}>
              <span>Buyer question</span>
              {d.eng.map((e) => (
                <span key={e.name}>{e.name}</span>
              ))}
              <span>Score</span>
            </div>
            {d.qrows.map((r) => {
              const on = q === r.i;
              return (
                <button
                  key={r.i}
                  type="button"
                  aria-expanded={on}
                  onClick={() => setQ((cur) => toggleQ(cur, r.i))}
                  style={{
                    fontFamily: "inherit",
                    fontStyle: "inherit",
                    lineHeight: "inherit",
                    fontSize: "inherit",
                    fontWeight: "inherit",
                    color: INK,
                    textAlign: "left",
                    cursor: "pointer",
                    display: "grid",
                    gridTemplateColumns: grid,
                    gap: 8,
                    alignItems: "center",
                    minHeight: 48,
                    padding: "8px 12px",
                    borderRadius: 12,
                    ...(on ? { background: selBg, border: `1px solid ${theme.primary}` } : { background: "#FFFFFF", border: "1px solid #F0F0F0" }),
                  }}
                >
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{r.q}</span>
                  {r.cells.map((x, j) => (
                    <span key={j} style={sx({ textAlign: "center", padding: "6px 0", borderRadius: 8, fontSize: 12, fontWeight: 700 }, x.style)}>
                      {x.label}
                    </span>
                  ))}
                  <b style={{ textAlign: "right" }}>{r.hits}</b>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {sel ? <QuestionDetail r={sel} /> : null}
    </div>
  );
}
