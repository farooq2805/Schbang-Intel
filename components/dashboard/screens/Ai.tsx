"use client";

/**
 * AI visibility screen (prototype aiS in gen/app.py and its client logic:
 * qrows / selQ). The client brand comes from `d.client`; engine names and
 * counts come from `d.eng`, `d.qrows`, `d.aiTotal`, `d.aiN`.
 */
import { useEffect, useRef, useState, type Ref } from "react";
import type { Dashboard, Qrow } from "@/lib/model/dashboard";
import { pyFixed } from "@/lib/insights/format";
import type { ScreenProps } from "../types";
import {
  BAD,
  BAD_BG,
  BG,
  BORDER_STRONG,
  CARD,
  Card,
  GRID_GAP,
  H2,
  H3,
  INK,
  InsightGrid,
  LABEL,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  R,
  SCREEN,
  SCREEN_CLASS,
  SP,
  ScrollTable,
  T,
  css,
  sx,
  brandHue,
  useTheme,
  SECTION,
  StatTile,
} from "../ui";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

const PANEL = { display: "flex", flexDirection: "column", gap: SP.m } as const;

/** "#1" cells: ink with white text (the engine's style string puts white on the client accent, which fails contrast). */
function cellStyle(label: string, style: string) {
  if (label.trim() === "#1") return { background: INK, color: "#FFFFFF" };
  return css(style);
}

/** "X missing" tags use the shared bad pair; "X named" keeps the client colour (it marks the client). */
function clientTagStyle(label: string, style: string) {
  if (/missing/i.test(label)) return { background: BAD_BG, color: BAD };
  return css(style);
}

/** Phone: the "where AI leaves you out" rows stack to one column. */
const LOST_CSS = `@media (max-width: 600px) { .si-ai-lost { grid-template-columns: minmax(0, 1fr) !important; gap: 8px !important; } }`;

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

const QuestionDetail = ({ r, ref }: { r: Qrow; ref?: Ref<HTMLDivElement> }) => (
  <div
    ref={ref}
    id="ai-question-detail"
    tabIndex={-1}
    style={sx(CARD, { padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: SP.l, border: `1px solid ${INK}`, scrollMarginTop: 72 })}
  >
    <H3>“{r.q}”</H3>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: SP.m }}>
      {r.answers.map((a) => (
        <div key={a.engine} style={{ background: BG, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.s }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
            <b style={T.body}>{a.engine}</b>
            <span style={sx({ padding: "2px 8px", borderRadius: R.pill, ...T.meta, fontWeight: 600 }, clientTagStyle(a.client, a.clientStyle))}>{a.client}</span>
          </div>
          <span style={{ ...T.small, lineHeight: "20px", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{a.excerpt}</span>
          <span style={{ ...T.meta, color: MUTED }}>
            <b>Brands named:</b> {a.named}
          </span>
          <span style={{ ...T.meta, color: MUTED }}>
            <b>Sources:</b> {a.sources}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export default function AiScreen({ d }: ScreenProps) {
  const theme = useTheme();
  const [q, setQ] = useState<number | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const name = d.client?.short || d.client?.name || d.comp.find((c) => c.me)?.short || "";
  const head = aiHeadline(d);
  const grid = qGrid(d.eng.length);
  const sel = q === null ? null : (d.qrows.find((r) => r.i === q) ?? null);
  const clientName = d.client?.name || d.comp.find((c) => c.me)?.brand || "";
  // Share of AI answers: the client first, then by value (a sorted copy; the view model keeps brand order).
  const sov = [...d.sov].sort((a, b) => Number(b.brand === clientName) - Number(a.brand === clientName) || b.n - a.n);

  useEffect(() => {
    if (q === null) return;
    const el = detailRef.current;
    if (!el) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [q]);

  return (
    <div style={SCREEN} className={SCREEN_CLASS}>
      <style>{LOST_CSS}</style>
      {d.tabs?.ai ? (
        // One dark answer per tab: the engine tiles join the verdict.
        <TabVerdict d={d} tab="ai">
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, calc(50% - 8px)), 1fr))", gap: SP.m }}>
            <StatTile dark label={`AI answers that name ${name}`} value={head.pct} sub={head.sub.replace(/ · /g, ", ")} subColor={MUTED_ON_DARK} />
            {d.eng.map((e) => (
              <div key={e.name} style={{ background: "#1A1A1A", border: "1px solid #2B2B2B", borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
                <span style={{ ...LABEL, color: MUTED_ON_DARK }}>{e.name}</span>
                <b style={{ ...T.stat, color: "#FFFFFF" }}>
                  {e.hits} of {e.of}
                </b>
                <span aria-hidden="true" style={{ height: 6, background: "rgba(255,255,255,0.1)", borderRadius: 3 }}>
                  <span style={{ display: "block", height: 6, borderRadius: 3, background: theme.primary, width: e.w }} />
                </span>
                <span style={{ ...T.meta, color: MUTED_ON_DARK, ...NUM }}>Ranked #1 in {e.first} answers</span>
              </div>
            ))}
          </div>
        </TabVerdict>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: GRID_GAP }}>
          <div style={{ background: INK, color: "#FFFFFF", borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={{ ...LABEL, color: MUTED_ON_DARK }}>AI answers that name {name}</span>
            <b style={{ fontSize: 36, lineHeight: "42px", fontWeight: 700, letterSpacing: "-0.02em", color: theme.primary, ...NUM }}>{head.pct}</b>
            <span style={{ ...T.small, color: "#D4D4D4", ...NUM }}>{head.sub.replace(/ · /g, ", ")}</span>
          </div>
          {d.eng.map((e) => (
            <div key={e.name} style={sx(CARD, { borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.s })}>
              <span style={{ ...T.small, fontWeight: 600 }}>{e.name}</span>
              <b style={T.stat}>
                {e.hits} of {e.of}
              </b>
              <span style={{ height: 10, background: "#F2F2F2", borderRadius: 5 }}>
                <span style={{ display: "block", height: 10, borderRadius: 5, background: theme.primary, width: e.w }} />
              </span>
              <span style={{ ...T.meta, color: MUTED, ...NUM }}>Ranked #1 in {e.first} answers</span>
            </div>
          ))}
        </div>
      )}

      <section style={SECTION} aria-labelledby="ai-ins">
        <H2 title={<span id="ai-ins">What the AI data says</span>} />
      <InsightGrid items={d.aiIns} />
      </section>

      {d.lost.length ? (
        <Card style={PANEL}>
          <H2 title={`Where AI leaves ${name} out, and who it names instead`} sub="Every question where at least one engine skipped you, with the fix" />
          {d.lost.map((l) => (
            <div
              key={l.q}
              className="si-ai-lost"
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.4fr)",
                gap: SP.l,
                padding: `${SP.l}px 0`,
                borderTop: "1px solid #F0F0F0",
                alignItems: "start",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <b style={T.body}>“{l.q}”</b>
                <span
                  style={{ alignSelf: "flex-start", padding: "2px 8px", borderRadius: R.pill, background: BAD_BG, color: BAD, ...T.meta, fontWeight: 600 }}
                >
                  Missing on {l.eng}
                </span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={LABEL}>Named instead</span>
                <span style={{ ...T.small, fontWeight: 600 }}>{l.win}</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={LABEL}>Do</span>
                <span style={T.small}>{l.fix}</span>
              </div>
            </div>
          ))}
        </Card>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(360px, 100%), 1fr))", gap: GRID_GAP }}>
        <Card style={PANEL}>
          <H2 title={`Answers naming each brand, of ${d.aiN}`} sub="One answer can name several brands, so these do not add up to the total." />
          {sov.map((s) => (
            <div key={s.brand} style={{ display: "flex", alignItems: "center", gap: SP.m, ...T.small }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={s.logo} alt="" width={24} height={24} style={{ width: 24, height: 24, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
              <span style={sx({ width: 104, flex: "none" }, s.bold)}>{s.short}</span>
              <span style={{ flex: "1 1 auto", height: 16, background: "#F2F2F2", borderRadius: 8 }}>
                <span
                  style={{
                    display: "block",
                    height: 16,
                    borderRadius: 8,
                    width: s.w,
                    background: s.brand === clientName ? theme.primary : brandHue(d, s.brand, s.fill),
                    boxShadow: s.brand === clientName ? `inset 0 0 0 1.5px ${INK}` : undefined,
                  }}
                />
              </span>
              <b style={{ width: 44, textAlign: "right", ...NUM }}>{s.n}</b>
            </div>
          ))}
        </Card>
        <Card style={PANEL}>
          <H2 title="Sources AI trusts in this category" sub="The pages these engines cited most in your category: a PR and SEO target list." />
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            {d.domains.map((x) => (
              <span key={x.d} style={{ padding: "8px 12px", borderRadius: R.pill, background: BG, ...T.small, ...NUM }}>
                <b>{x.d}</b> <span style={{ color: MUTED }}>cited {x.n}×</span>
              </span>
            ))}
          </div>
        </Card>
      </div>

      {d.hidden.length ? (
        <Card style={PANEL}>
          <H2
            title="Brands AI recommends that you don’t track"
            sub={`Named in the same answers as ${name}, or instead of it.`}
          />
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            {d.hidden.map((x) => (
              <span
                key={x.b}
                style={{ padding: "8px 12px", borderRadius: R.pill, background: "#FFFFFF", border: `1px solid ${BORDER_STRONG}`, color: INK, ...T.small, fontWeight: 600, ...NUM }}
              >
                {x.b} <span style={{ color: MUTED, fontWeight: 400 }}>{x.n}×</span>
              </span>
            ))}
          </div>
        </Card>
      ) : null}

      <Card style={PANEL}>
        <H2 title="Question by question" sub="Click a question to read what each AI actually said" />
        <ScrollTable label="Buyer questions by AI engine" minWidth={560}>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
            <div style={{ display: "grid", gridTemplateColumns: grid, gap: SP.s, ...T.meta, color: MUTED, padding: `0 ${SP.m}px` }}>
              <span data-sticky="">Buyer question</span>
              {d.eng.map((e) => (
                <span key={e.name} style={{ textAlign: "center" }}>
                  {e.name}
                </span>
              ))}
              <span style={{ textAlign: "right" }}>Score</span>
            </div>
            {d.qrows.map((r) => {
              const on = q === r.i;
              const bg = on ? BG : "#FFFFFF";
              return (
                <button
                  key={r.i}
                  type="button"
                  aria-expanded={on}
                  aria-controls={on ? "ai-question-detail" : undefined}
                  onClick={() => setQ((cur) => toggleQ(cur, r.i))}
                  className={on ? undefined : "si-row"}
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
                    gap: SP.s,
                    alignItems: "center",
                    minHeight: 48,
                    padding: `${SP.s}px ${SP.m}px`,
                    borderRadius: R.m,
                    background: bg,
                    border: on ? `1px solid ${INK}` : "1px solid #F0F0F0",
                    ["--si-sticky-bg" as string]: bg,
                  }}
                >
                  <span data-sticky="" style={{ ...T.body, fontWeight: 600 }}>
                    {r.q}
                  </span>
                  {r.cells.map((x, j) => (
                    <span key={j} style={sx({ textAlign: "center", padding: "4px 0", borderRadius: R.s, ...T.meta, fontWeight: 700 }, cellStyle(x.label, x.style))}>
                      {x.label}
                    </span>
                  ))}
                  <b style={{ textAlign: "right", ...NUM }}>{r.hits}</b>
                </button>
              );
            })}
          </div>
        </ScrollTable>
      </Card>

      {sel ? <QuestionDetail r={sel} ref={detailRef} /> : null}
      <TabMoves d={d} tab="ai" />
    </div>
  );
}
