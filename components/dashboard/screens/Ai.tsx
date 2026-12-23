"use client";

/**
 * AI visibility (Search stage). The screen template from
 * docs/redesign/system-spec.md section 3: the answer, the scorecard, what to
 * do (at most 3 actions), the evidence each action rests on, then one closed
 * "More detail" (question table, the captured answers, brand counts, untracked
 * brands, which chatbots send visits). Words and order come from
 * d.screens.ai (lib/insights/screens.ts); the parts read d.eng, d.qrows,
 * d.lost, d.aiDeep and d.domains. The client comes from d.client.
 */
import { useEffect, useState, type ReactNode } from "react";
import { SCREEN_TITLES, type Dashboard, type EvidenceView } from "@/lib/model/dashboard";
import { pyFixed } from "@/lib/insights/format";
import type { ScreenProps } from "../types";
import { BAD, BAD_BG, BG, BORDER, BORDER_STRONG, INK, LABEL, MUTED, NUM, R, SP, ScrollTable, brandHue, css, sx, useTheme } from "../ui";
import { BrandMark, PlatformLogo, type SectionIconName } from "../icons";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { KpiRow } from "../kit/KpiRow";
import { MoreDetail } from "../kit/MoreDetail";
import { ScreenFrame } from "../kit/ScreenFrame";
import { WhatToDo } from "../kit/ActionCard";
import { PlatformShare } from "../ai/PlatformShare";
import { EngineScorecard, WeightedView } from "../ai/EngineScorecard";
import { AnswerTranscripts, type QSel } from "../ai/AnswerTranscripts";
import { T } from "../ai/type";

/** "#1" cells: ink with white text (the engine's style string puts white on the client accent, which fails contrast). */
function cellStyle(label: string, style: string) {
  if (label.trim() === "#1") return { background: INK, color: "#FFFFFF" };
  return css(style);
}

/**
 * Phone: the "where AI leaves you out" rows stack to one column. The tab and
 * chip buttons in ui.tsx are 13 px; on a stage screen they take the body size.
 */
const SCREEN_CSS = `
@media (max-width: 760px) { .si-ai-lost { grid-template-columns: minmax(0, 1fr) !important; gap: 8px !important; } }
.si-scr-ai .si-seg, .si-scr-ai .si-chip, .si-scr-ai .si-tap { font-size: var(--fs-body) !important; line-height: var(--lh-body) !important; }
.si-scr-ai .si-more-sec { display: flex; flex-direction: column; gap: var(--sp-4); }
.si-scr-ai .si-more-sec + .si-more-sec { padding-top: var(--gap-blocks); border-top: 1px solid var(--border); }
.si-scr-ai .si-more-sec h3 { margin: 0; }
`;

const ICON: Record<string, SectionIconName> = { "ai.lost": "risk", "ai.engines": "rank", "ai.sources": "external" };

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

/** One plain line on which engine to win first: the top referral engine we test, and the client's showing on it. */
export function focusLine(d: Pick<Dashboard, "aiDeep">, client: string): string | null {
  const p = d.aiDeep?.platforms;
  const top = p?.rows.find((r) => r.engine);
  if (!p || !top) return null;
  const e = d.aiDeep.engines.find((x) => x.key === top.engine);
  if (!e || !e.of) return null;
  const others = d.aiDeep.engines.filter((x) => x !== e && x.of);
  const lowest = others.length && others.every((x) => e.hits / e.of <= x.hits / x.of);
  const joint = lowest && others.some((x) => e.hits / e.of === x.hits / x.of);
  return `${top.label} names ${client} in ${e.hits} of ${e.of} answers${lowest ? `, ${joint ? "joint lowest" : "the lowest"} of the engines we tested` : ""}. That is the engine to win first.`;
}

/** "Named instead" names: a tracked brand gets its logo; others stay plain text. */
function WinnerNames({ win }: { win: string }) {
  const names = win.includes(": ") ? [win] : win.split(", ");
  return (
    <span style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
      {names.map((n) => (
        <span key={n} style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.body, fontWeight: 600 }}>
          <BrandMark brandId={n} size={20} />
          {n}
        </span>
      ))}
    </span>
  );
}

function MoreSec({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="si-more-sec" aria-label={title}>
      <h3 className="si-t-title">{title}</h3>
      {children}
    </section>
  );
}

const ANSWERS_ID = "ai-answers";
const MORE_ID = "ai-more";

export default function AiScreen({ d }: ScreenProps) {
  const theme = useTheme();
  const [qSel, setQSel] = useState<QSel>("missing");
  const [jump, setJump] = useState(0);
  const deep = d.aiDeep;

  // "Read the answers": open More detail (its children mount on open), then scroll to the transcripts.
  useEffect(() => {
    if (!jump) return;
    const more = document.getElementById(MORE_ID) as HTMLDetailsElement | null;
    if (more && !more.open) more.open = true;
    let tries = 0;
    let raf = 0;
    const go = () => {
      const el = document.getElementById(ANSWERS_ID);
      if (!el) {
        if (tries++ < 30) raf = requestAnimationFrame(go);
        return;
      }
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
      el.focus({ preventScroll: true });
    };
    raf = requestAnimationFrame(go);
    return () => cancelAnimationFrame(raf);
  }, [jump]);

  const v = d.screens?.ai;
  if (!v || v.empty) return <EmptyScreen stage="search" title={SCREEN_TITLES.ai} />;

  const name = d.client?.short || d.client?.name || d.comp.find((c) => c.me)?.short || "";
  const clientName = d.client?.name || d.comp.find((c) => c.me)?.brand || "";
  const clientDomain = d.client?.roster?.find((b) => b.isClient)?.domain?.toLowerCase() ?? "";
  const grid = qGrid(d.eng.length);
  const engKey = (label: string) => deep?.engines.find((e) => e.label === label)?.key ?? label;
  const has = (item: string) => v.more.some((m) => m === item || m.startsWith(item));
  // Answers naming each brand: the client first, then by value (a sorted copy; the view model keeps brand order).
  const sov = [...d.sov].sort((a, b) => Number(b.brand === clientName) - Number(a.brand === clientName) || b.n - a.n);
  const canRead = !!deep?.answers.length;

  const pickQuestion = (i: number) => {
    setQSel(`q${i}`);
    setJump((n) => n + 1);
  };

  const body = (e: EvidenceView): ReactNode => {
    switch (e.id) {
      case "ai.lost":
        return (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div className="si-ai-lost si-ai-lost-head" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.4fr)", gap: SP.l, paddingBottom: SP.s }}>
              <span style={LABEL}>Shopper question</span>
              <span style={LABEL}>Named instead</span>
              <span style={LABEL}>Fix</span>
            </div>
            {[...d.lost]
              .sort((a, b) => Number(b.n) - Number(a.n))
              .map((l) => {
                const qi = d.qrows.find((r) => r.q === l.q)?.i;
                return (
                  <div
                    key={l.q}
                    className="si-ai-lost"
                    style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.4fr)", gap: SP.l, padding: `${SP.m}px 0`, borderTop: `1px solid ${BORDER}`, alignItems: "start" }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, alignItems: "flex-start" }}>
                      <b style={T.body}>“{l.q}”</b>
                      <span style={{ display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: R.pill, background: BAD_BG, color: BAD, ...T.meta, fontWeight: 600 }}>
                        Missing on {l.eng}
                      </span>
                      {qi !== undefined && canRead ? (
                        <button
                          type="button"
                          onClick={() => pickQuestion(qi)}
                          aria-controls={MORE_ID}
                          style={{ fontFamily: "inherit", ...T.meta, fontWeight: 600, background: "none", border: 0, padding: "4px 0", minHeight: 44, color: INK, textDecoration: "underline", cursor: "pointer" }}
                        >
                          Read the answers
                        </button>
                      ) : null}
                    </div>
                    <WinnerNames win={l.win} />
                    <span style={T.body}>{l.fix}</span>
                  </div>
                );
              })}
          </div>
        );
      case "ai.engines":
        return deep?.engines.length ? (
          <EngineScorecard d={d} engines={deep.engines} note={deep.countNote} win={deep.platforms?.months.length ?? 12} />
        ) : null;
      case "ai.sources": {
        // Your own site's count comes from the engine scorecard, the same number as the claim above.
        const ownCited = deep?.engines.length ? deep.engines.reduce((n, e) => n + e.cited, 0) : null;
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
              {d.domains.map((x) => {
                const own = !!clientDomain && x.d.toLowerCase().endsWith(clientDomain);
                return (
                  <span
                    key={x.d}
                    style={{ padding: "6px 12px", borderRadius: R.pill, background: BG, border: own ? `1px solid ${INK}` : "1px solid transparent", ...T.body, ...NUM }}
                  >
                    <b style={{ fontWeight: 600 }}>{x.d}</b>{" "}
                    <span style={{ color: MUTED }}>
                      {own && ownCited != null ? `in ${ownCited} answers, your site` : `in ${x.n} ${x.n === 1 ? "answer" : "answers"}`}
                    </span>
                  </span>
                );
              })}
            </div>
            <span style={{ ...T.meta, color: MUTED }}>The sites these engines cite most in your category. A mention on them is what gets a brand named.</span>
          </div>
        );
      }
      default:
        return null;
    }
  };

  return (
    <div className="si-scr-ai">
      <style>{SCREEN_CSS}</style>
      <ScreenFrame stage={v.stage} title={v.title} answer={v.answer} source={v.source}>
        <KpiRow kpis={v.kpis} clientShort={name} />
        <WhatToDo actions={v.actions} />
        <EvidenceList>
          {v.evidence.map((e) => (
            <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "ai"}>
              {body(e)}
            </Evidence>
          ))}
          <MoreDetail items={v.more} id={MORE_ID}>
            {has("Question by question") ? (
              <MoreSec title="Question by question">
                <span style={{ ...T.meta, color: MUTED }}>{canRead ? "Pick a question to read what each AI said." : "Where each engine ranked you, question by question."}</span>
                <ScrollTable label="Buyer questions by AI engine" minWidth={560}>
                  <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
                    <div style={{ display: "grid", gridTemplateColumns: grid, gap: SP.s, ...T.meta, color: MUTED, padding: `0 ${SP.m}px` }}>
                      <span data-sticky="">Buyer question</span>
                      {d.eng.map((e) => (
                        <span key={e.name} style={{ textAlign: "center", display: "inline-flex", justifyContent: "center", alignItems: "center", gap: 4 }}>
                          <PlatformLogo id={engKey(e.name)} size={14} title="" />
                          {e.name}
                        </span>
                      ))}
                      <span style={{ textAlign: "right" }}>Score</span>
                    </div>
                    {d.qrows.map((r) => {
                      const on = qSel === `q${r.i}`;
                      const bg = on ? BG : "#FFFFFF";
                      return (
                        <button
                          key={r.i}
                          type="button"
                          aria-pressed={on}
                          aria-controls={ANSWERS_ID}
                          onClick={() => pickQuestion(r.i)}
                          className={on ? undefined : "si-row"}
                          style={{
                            fontFamily: "inherit",
                            ...T.body,
                            color: INK,
                            textAlign: "left",
                            cursor: "pointer",
                            display: "grid",
                            gridTemplateColumns: grid,
                            gap: SP.s,
                            alignItems: "center",
                            minHeight: 48,
                            padding: `${SP.s}px ${SP.m}px`,
                            borderRadius: R.s,
                            background: bg,
                            border: on ? `1px solid ${INK}` : `1px solid ${BORDER}`,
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
              </MoreSec>
            ) : null}

            {has("See the answers") && deep?.answers.length ? (
              <MoreSec title="See the answers">
                <AnswerTranscripts d={d} deep={deep} qSel={qSel} onQSel={setQSel} />
              </MoreSec>
            ) : null}

            {has("Answers naming each brand") ? (
              <MoreSec title={`Answers naming each brand, of ${d.aiN}`}>
                <span style={{ ...T.meta, color: MUTED }}>One answer can name several brands, so these do not add up to the total.</span>
                <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
                  {sov.map((s) => (
                    <div key={s.brand} style={{ display: "flex", alignItems: "center", gap: SP.m, ...T.body }}>
                      <BrandMark brandId={s.brand} size={24} />
                      <span style={sx({ width: 112, flex: "none" }, s.bold)}>{s.short}</span>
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
                </div>
              </MoreSec>
            ) : null}

            {has("Brands AI recommends that you don't track") && d.hidden.length ? (
              <MoreSec title="Brands AI recommends that you don't track">
                <span style={{ ...T.meta, color: MUTED }}>Named in the same answers as {name}, or instead of it.</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
                  {d.hidden.map((x) => (
                    <span key={x.b} style={{ padding: "6px 12px", borderRadius: R.pill, background: "#FFFFFF", border: `1px solid ${BORDER_STRONG}`, color: INK, ...T.body, fontWeight: 600, ...NUM }}>
                      {x.b} <span style={{ color: MUTED, fontWeight: 400 }}>{x.n}×</span>
                    </span>
                  ))}
                </div>
              </MoreSec>
            ) : null}

            {has("Which AI chatbots send people to websites") && deep ? (
              <MoreSec title={v.more.find((m) => m.startsWith("Which AI chatbots")) ?? "Which AI chatbots send people to websites"}>
                <PlatformShare p={deep.platforms} focus={focusLine(d, name)} />
                {deep.weighted ? <WeightedView weighted={deep.weighted} win={deep.platforms?.months.length ?? 12} clientName={name} /> : null}
              </MoreSec>
            ) : null}
          </MoreDetail>
        </EvidenceList>
      </ScreenFrame>
    </div>
  );
}
