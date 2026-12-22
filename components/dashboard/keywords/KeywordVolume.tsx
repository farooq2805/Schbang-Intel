"use client";

/**
 * Keyword search volume (top of the SEO screen): Google Keyword Planner
 * monthly searches per keyword, demand by cluster, branded search demand per
 * brand, opportunities, and a labelled AI-assistant scenario. Reads
 * Dashboard.kw (lib/insights/keywords.ts).
 */
import { useMemo, useState } from "react";
import type { KeywordRowView, KeywordView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { ActionCard, YouTag } from "../kit";
import {
  BG,
  BORDER,
  BrandLogo,
  Button,
  Card,
  Chips,
  GOOD,
  GRID_GAP,
  INK,
  InsightGrid,
  LABEL,
  Live,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  R,
  SECTION,
  SP,
  ScrollTable,
  SectionHead,
  T,
  useTheme,
} from "../ui";
import { CompMeter, IntentChip, TopSlot, VolSpark, Yoy } from "./parts";

type Filter = "seed" | "category" | "trend" | "brand" | "all";

const TWO: React.CSSProperties = { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(420px, 100%), 1fr))", gap: GRID_GAP };
const PANEL: React.CSSProperties = { display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 };

function fmt(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
  if (v >= 1e5) return `${Math.round(v / 1e3)}K`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  return String(Math.round(v));
}

// ---------------------------------------------------------------------------

function Hero({ kw, clientShort }: { kw: KeywordView; clientShort: string }) {
  const theme = useTheme();
  const tracked = kw.rows.filter((r) => r.serpTracked && r.group === "seed");
  const won = tracked.filter((r) => r.clientTop3);
  const wonVol = won.reduce((a, r) => a + (r.volume ?? 0), 0);
  const trackedVol = tracked.reduce((a, r) => a + (r.volume ?? 0), 0);
  const wonPct = trackedVol ? Math.round((wonVol / trackedVol) * 100) : 0;
  const lostVol = trackedVol - wonVol;
  return (
    <Card style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: SP.xl, alignItems: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
        <span style={LABEL}>People searching Google every month</span>
        <span style={{ fontSize: "clamp(48px, 8vw, 72px)", lineHeight: 1, fontWeight: 700, letterSpacing: "-0.03em", ...NUM }}>{kw.total.volumeLabel}</span>
        <span style={{ ...T.small, color: MUTED }}>
          across {kw.total.keywords} category keywords · {kw.seedTotal.volumeLabel} on the {kw.seedTotal.keywords} main keywords
        </span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
        <span style={{ ...T.title }}>
          {clientShort} is top 3 on {won.length} of {tracked.length} main keywords
        </span>
        <div
          role="img"
          aria-label={`${clientShort} holds top 3 on ${wonPct}% of main-keyword searches`}
          style={{ display: "flex", height: 28, borderRadius: R.s, overflow: "hidden", background: "#F2F2F2" }}
        >
          <span style={{ width: `${wonPct}%`, background: theme.primary, minWidth: wonPct ? 4 : 0 }} />
          <span style={{ flex: 1, background: `repeating-linear-gradient(135deg, #E9E9E9 0 6px, #F4F4F4 6px 12px)` }} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: SP.s, ...T.meta }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
            <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: theme.primary, border: `1px solid ${BORDER}` }} />
            <b style={NUM}>{fmt(wonVol)}</b> searches where {clientShort} is top 3
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, color: "#B42318", fontWeight: 600 }}>
            <b style={NUM}>{fmt(lostVol)}</b> go to others
          </span>
        </div>
      </div>
    </Card>
  );
}

function Clusters({ kw }: { kw: KeywordView }) {
  const theme = useTheme();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card style={PANEL}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <h3 style={{ ...T.title, margin: 0 }}>Where the demand is</h3>
        <span style={{ ...T.meta, color: MUTED }}>Monthly searches by product family. Tap a row for its biggest searches.</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        {kw.clusters.map((c, i) => {
          const isOpen = open === c.k;
          return (
            <div key={c.k} style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
              <button
                type="button"
                className="si-row"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : c.k)}
                style={{
                  all: "unset",
                  cursor: "pointer",
                  display: "grid",
                  gridTemplateColumns: "minmax(88px, 132px) 1fr auto",
                  alignItems: "center",
                  gap: SP.m,
                  padding: "4px 0",
                  borderRadius: R.s,
                }}
              >
                <span style={{ ...T.small, fontWeight: 600, textTransform: "capitalize", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.label}</span>
                <span style={{ position: "relative", height: 22, borderRadius: 6, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ position: "absolute", inset: 0, width: c.w, background: i === 0 ? INK : c.k === "other" ? "#CFCFCF" : "#4A4A4A", borderRadius: 6 }} />
                </span>
                <span style={{ display: "flex", alignItems: "baseline", justifyContent: "flex-end", gap: 6, minWidth: 92 }}>
                  <span style={{ ...T.small, fontWeight: 700, ...NUM }}>{c.volumeLabel}</span>
                  <span style={{ ...T.meta, color: MUTED, minWidth: 30, textAlign: "right", ...NUM }}>{c.share}%</span>
                </span>
              </button>
              {isOpen ? (
                <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, padding: `0 0 ${SP.s}px` }}>
                  {c.top.map((t) => (
                    <span key={t.keyword} style={{ padding: "4px 10px", borderRadius: R.pill, background: BG, ...T.meta }}>
                      {t.keyword} <b style={NUM}>{t.volumeLabel}</b>
                    </span>
                  ))}
                  {c.tracked ? (
                    <span style={{ padding: "4px 10px", borderRadius: R.pill, background: c.clientTop3 ? theme.primary : "#FDECEC", color: INK, ...T.meta, fontWeight: 600 }}>
                      Top 3 on {c.clientTop3} of {c.tracked} checked
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Card>
  );
}

const TERM_OPACITY = [1, 0.7, 0.5, 0.38, 0.28, 0.2, 0.15];

function BrandRace({ kw, go }: { kw: KeywordView; go: ScreenProps["go"] }) {
  const max = Math.max(1, ...kw.brandDemand.map((b) => b.volume));
  return (
    <Card style={PANEL}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <h3 style={{ ...T.title, margin: 0 }}>Who people search for by name</h3>
        <span style={{ ...T.meta, color: MUTED }}>Branded searches a month (awareness proxy). Each segment is one searched term.</span>
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.m }}>
        {kw.brandDemand.map((b) => (
          <li key={b.brand} style={{ display: "grid", gridTemplateColumns: "28px 1fr", gap: SP.m, alignItems: "center" }}>
            <BrandLogo src={b.logo} size={28} alt="" />
            <div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: SP.s, flexWrap: "wrap" }}>
                <span style={{ ...T.small, fontWeight: 700 }}>
                  #{b.rank} {b.short}
                </span>
                {b.me ? <YouTag /> : null}
                <span style={{ flex: 1 }} />
                <span style={{ ...T.small, fontWeight: 700, ...NUM }}>{b.volumeLabel}</span>
                <Yoy v={b.yoy} label={b.yoyLabel} />
              </div>
              <div
                role="img"
                aria-label={`${b.short}: ${b.volumeLabel} branded searches a month across ${b.terms.length} terms`}
                style={{ display: "flex", height: 14, borderRadius: 7, background: "#F2F2F2", overflow: "hidden" }}
              >
                {b.terms.map((t, i) => (
                  <span
                    key={t.keyword}
                    title={`${t.keyword}: ${t.volumeLabel}`}
                    style={{
                      width: `${(t.volume / max) * 100}%`,
                      background: b.color,
                      opacity: TERM_OPACITY[Math.min(i, TERM_OPACITY.length - 1)],
                      borderRight: "1px solid #FFFFFF",
                    }}
                  />
                ))}
              </div>
              {b.terms[0] ? (
                <span style={{ ...T.meta, color: MUTED, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  &ldquo;{b.terms[0].keyword}&rdquo; {b.terms[0].volumeLabel}
                  {b.terms.length > 1 ? ` + ${b.terms.length - 1} more` : ""}
                </span>
              ) : (
                <span style={{ ...T.meta, color: MUTED }}>No branded terms searched</span>
              )}
            </div>
          </li>
        ))}
      </ol>
      <div>
        <Button light onClick={() => go("content")}>
          See what their content does to build that name →
        </Button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------

const COLS = "minmax(180px, 1.4fr) minmax(150px, 1fr) 104px 76px 56px 92px minmax(300px, 1.8fr)";

function KeywordTable({ kw, logos }: { kw: KeywordView; logos: Map<string, string> }) {
  const theme = useTheme();
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const r of kw.rows) m[r.group] = (m[r.group] ?? 0) + 1;
    return m;
  }, [kw.rows]);
  const [f, setF] = useState<Filter>("seed");
  const [all, setAll] = useState(false);
  const rows = kw.rows.filter((r) => f === "all" || r.group === f);
  const shown = all ? rows : rows.slice(0, 12);
  const max = Math.max(1, ...rows.map((r) => r.volume ?? 0));
  const opts: { key: Filter; label: string }[] = [
    { key: "seed", label: `Main keywords (${counts.seed ?? 0})` },
    { key: "category", label: `Category (${counts.category ?? 0})` },
    { key: "trend", label: `Trends queries (${counts.trend ?? 0})` },
    { key: "brand", label: `Brand terms (${counts.brand ?? 0})` },
    { key: "all", label: `All (${kw.rows.length})` },
  ];
  const head = (s: string, right = false) => <span style={{ ...LABEL, textAlign: right ? "right" : "left" }}>{s}</span>;
  return (
    <Card style={PANEL}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: SP.m }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <h3 style={{ ...T.title, margin: 0 }}>Every keyword: searches, trend, cost, who ranks</h3>
          <span style={{ ...T.meta, color: MUTED }}>Top 3 shows Google page one where it was checked. Bar width is relative to the biggest keyword in this view.</span>
        </div>
      </div>
      <Chips options={opts} value={f} onChange={(k) => (setF(k), setAll(false))} label="Keyword group" />
      <style>{`.kw-cards{display:none}@media (max-width: 720px){.kw-table{display:none}.kw-cards{display:flex}}`}</style>
      <ol className="kw-cards" style={{ listStyle: "none", margin: 0, padding: 0, flexDirection: "column", gap: SP.s }}>
        {shown.map((r) => (
          <MobileRow key={r.keyword} r={r} max={max} logos={logos} accent={theme.accent} />
        ))}
      </ol>
      <div className="kw-table">
      <ScrollTable label="Keyword search volume" minWidth={1040}>
        <div role="table" aria-label="Keyword search volume" style={{ display: "grid", gridTemplateColumns: COLS }}>
          <div role="row" style={{ display: "contents" }}>
            {["Keyword", "Searches / month", "12 months", "Year on year", "CPC", "Ad competition", "Who ranks top 3"].map((h, i) => (
              <div key={h} role="columnheader" data-sticky={i === 0 ? "" : undefined} style={{ padding: `${SP.s}px ${SP.s}px`, background: "#FFFFFF", borderBottom: `1px solid ${BORDER}` }}>
                {head(h)}
              </div>
            ))}
          </div>
          {shown.map((r) => (
            <Row key={r.keyword} r={r} max={max} logos={logos} accent={theme.accent} />
          ))}
        </div>
      </ScrollTable>
      </div>
      {rows.length > 12 ? (
        <div>
          <Button light onClick={() => setAll(!all)} ariaExpanded={all}>
            {all ? "Show top 12" : `Show all ${rows.length}`}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function MobileRow({ r, max, logos, accent }: { r: KeywordRowView; max: number; logos: Map<string, string>; accent: string }) {
  const w = r.volume ? `${Math.max(2, Math.round((r.volume / max) * 100))}%` : "0%";
  return (
    <li style={{ border: `1px solid ${BORDER}`, borderRadius: R.m, padding: SP.m, display: "flex", flexDirection: "column", gap: SP.s }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
        <span style={{ ...T.small, fontWeight: 700, overflowWrap: "anywhere" }}>{r.keyword}</span>
        <IntentChip intent={r.intent} />
        {r.opportunity ? <span style={{ padding: "1px 8px", borderRadius: R.pill, background: "#FDECEC", color: "#B42318", ...T.meta, fontWeight: 600 }}>Gap</span> : null}
        <span style={{ flex: 1 }} />
        <span style={{ ...T.title, color: r.volume === null ? MUTED : INK, ...NUM }}>{r.volumeLabel}</span>
      </div>
      <span style={{ display: "block", height: 8, borderRadius: 4, background: "#F2F2F2", overflow: "hidden" }}>
        <span style={{ display: "block", height: 8, width: w, borderRadius: 4, background: r.brand ? r.brand.color : INK }} />
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: SP.m, flexWrap: "wrap" }}>
        <VolSpark points={r.spark} w={80} h={24} label={`${r.keyword}: monthly searches, last ${r.spark.length} months`} color={r.yoy !== null && r.yoy < 0 ? "#B42318" : INK} />
        <Yoy v={r.yoy} label={r.yoyLabel} />
        <span style={{ ...T.meta, color: MUTED, ...NUM }}>CPC {r.cpcLabel}</span>
        <CompMeter level={r.competition} />
      </div>
      {r.top3.length ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
          {r.top3.map((t) => (
            <TopSlot key={t.pos} t={t} logo={t.short ? (logos.get(t.short) ?? null) : null} accent={accent} />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function Row({ r, max, logos, accent }: { r: KeywordRowView; max: number; logos: Map<string, string>; accent: string }) {
  const cell: React.CSSProperties = { padding: `${SP.s}px ${SP.s}px`, borderBottom: "1px solid #F0F0F0", display: "flex", alignItems: "center", gap: SP.s, minWidth: 0, background: "#FFFFFF" };
  const w = r.volume ? `${Math.max(2, Math.round((r.volume / max) * 100))}%` : "0%";
  return (
    <div role="row" style={{ display: "contents" }}>
      <div role="cell" data-sticky="" style={{ ...cell, flexDirection: "column", alignItems: "flex-start", gap: 4 }}>
        <span style={{ ...T.small, fontWeight: 600, overflowWrap: "anywhere" }}>{r.keyword}</span>
        <span style={{ display: "flex", gap: 4, flexWrap: "wrap", alignItems: "center" }}>
          <IntentChip intent={r.intent} />
          {r.opportunity ? <span style={{ padding: "1px 8px", borderRadius: R.pill, background: "#FDECEC", color: "#B42318", ...T.meta, fontWeight: 600 }}>Gap</span> : null}
          {r.brand ? <BrandLogo src={r.brand.logo} size={16} alt={r.brand.short} /> : null}
        </span>
      </div>
      <div role="cell" style={cell}>
        <span style={{ flex: 1, height: 10, borderRadius: 5, background: "#F2F2F2", overflow: "hidden" }}>
          <span style={{ display: "block", height: 10, width: w, borderRadius: 5, background: r.brand ? r.brand.color : INK }} />
        </span>
        <span style={{ ...T.small, fontWeight: 700, minWidth: 48, textAlign: "right", color: r.volume === null ? MUTED : INK, ...NUM }}>{r.volumeLabel}</span>
      </div>
      <div role="cell" style={cell}>
        <VolSpark points={r.spark} label={`${r.keyword}: monthly searches, last ${r.spark.length} months`} color={r.yoy !== null && r.yoy < 0 ? "#B42318" : INK} />
      </div>
      <div role="cell" style={cell}>
        <Yoy v={r.yoy} label={r.yoyLabel} />
      </div>
      <div role="cell" style={{ ...cell, ...T.small, ...NUM }}>{r.cpcLabel}</div>
      <div role="cell" style={cell}>
        <CompMeter level={r.competition} />
      </div>
      <div role="cell" style={{ ...cell, flexWrap: "wrap", gap: 4 }}>
        {r.top3.length ? (
          r.top3.map((t) => <TopSlot key={t.pos} t={t} logo={t.short ? (logos.get(t.short) ?? null) : null} accent={accent} />)
        ) : (
          <span style={{ ...T.meta, color: MUTED }}>Not checked</span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------

function Opportunities({ kw, logos }: { kw: KeywordView; logos: Map<string, string> }) {
  const [open, setOpen] = useState<number | null>(0);
  const [more, setMore] = useState(false);
  if (!kw.opportunities.length) return null;
  const list = more ? kw.opportunities : kw.opportunities.slice(0, 5);
  const max = Math.max(1, ...kw.opportunities.map((o) => o.volume));
  return (
    <Card style={PANEL}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <h3 style={{ ...T.title, margin: 0 }}>Big searches you are missing</h3>
        <span style={{ ...T.meta, color: MUTED }}>High-volume keywords where you are not top 3. Tap one for the move.</span>
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: SP.s }}>
        {list.map((o, i) => {
          const isOpen = open === i;
          const logo = o.leader ? logos.get(o.leader) : undefined;
          return (
            <li key={o.keyword} style={{ border: `1px solid ${BORDER}`, borderRadius: R.m, overflow: "hidden" }}>
              <button
                type="button"
                className="si-row"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : i)}
                style={{ all: "unset", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6, padding: SP.m, width: "100%", boxSizing: "border-box" }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
                  <span style={{ ...T.small, fontWeight: 700 }}>{o.keyword}</span>
                  <IntentChip intent={o.intent} />
                  <span style={{ flex: 1 }} />
                  <span style={{ ...T.title, ...NUM }}>{o.volumeLabel}</span>
                </span>
                <span style={{ display: "block", height: 6, borderRadius: 3, background: "#F2F2F2", overflow: "hidden" }}>
                  <span style={{ display: "block", height: 6, width: `${Math.round((o.volume / max) * 100)}%`, background: "#B42318", borderRadius: 3 }} />
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, ...T.meta, color: MUTED, flexWrap: "wrap" }}>
                  #1: {logo ? <BrandLogo src={logo} size={16} alt="" /> : null}
                  <b style={{ color: INK }}>{o.leader ?? "n/a"}</b>
                  <span aria-hidden="true">·</span>
                  You: <b style={{ color: "#B42318" }}>{o.clientRank ? `#${o.clientRank}` : "not on page 1"}</b>
                </span>
              </button>
              {isOpen ? (
                <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, padding: `0 ${SP.m}px ${SP.m}px` }}>
                  <div style={{ background: BG, borderRadius: R.s, padding: `${SP.s}px ${SP.m}px` }}>
                    <span style={{ ...LABEL, display: "block" }}>Do</span>
                    <span style={T.small}>{o.do}</span>
                  </div>
                  <div style={{ background: "#E8F7EE", borderRadius: R.s, padding: `${SP.s}px ${SP.m}px` }}>
                    <span style={{ ...LABEL, color: GOOD, display: "block" }}>Expected outcome</span>
                    <span style={{ ...T.small, color: "#0B3D19" }}>{o.outcome}</span>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {kw.opportunities.length > 5 ? (
        <div>
          <Button light onClick={() => setMore(!more)} ariaExpanded={more}>
            {more ? "Show top 5" : `Show all ${kw.opportunities.length}`}
          </Button>
        </div>
      ) : null}
    </Card>
  );
}

function AiScenario({ kw, go }: { kw: KeywordView; go: ScreenProps["go"] }) {
  const theme = useTheme();
  const a = kw.ai;
  const [pct, setPct] = useState(a.defaultPct);
  const implied = Math.round((a.basis * pct) / 100);
  return (
    <section
      aria-label="AI search scenario"
      style={{ background: INK, color: "#FFFFFF", borderRadius: R.l, padding: "var(--si-pad, 24px)", display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
        <h3 style={{ ...T.title, margin: 0 }}>How many could ask an AI instead</h3>
        <span style={{ padding: "2px 10px", borderRadius: R.pill, border: `1px dashed ${theme.primary}`, color: theme.primary, ...T.meta, fontWeight: 700 }}>{a.label}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <span style={{ ...T.meta, color: MUTED_ON_DARK }}>Implied AI-assistant queries a month (scenario)</span>
        <output htmlFor="kw-ai-pct" style={{ fontSize: "clamp(44px, 7vw, 64px)", lineHeight: 1, fontWeight: 700, letterSpacing: "-0.03em", color: theme.primary, ...NUM }}>
          ~{fmt(implied)}
        </output>
        <span style={{ ...T.small, color: "#D4D4D4" }}>
          if <b style={{ color: "#FFFFFF" }}>{pct}%</b> of the {a.basisLabel} monthly Google searchers also ask ChatGPT, Gemini or Perplexity
        </span>
      </div>
      <label htmlFor="kw-ai-pct" style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={{ ...T.meta, color: MUTED_ON_DARK }}>Assumed share: {pct}%</span>
        <input
          id="kw-ai-pct"
          type="range"
          min={a.minPct}
          max={a.maxPct}
          step={a.stepPct}
          value={pct}
          onChange={(e) => setPct(Number(e.target.value))}
          style={{ width: "100%", accentColor: theme.primary, minHeight: 32 }}
        />
        <span style={{ display: "flex", justifyContent: "space-between", ...T.meta, color: MUTED_ON_DARK }}>
          <span>{a.minPct}%</span>
          <span>{a.maxPct}%</span>
        </span>
      </label>
      <p style={{ ...T.meta, color: MUTED_ON_DARK, margin: 0 }}>{a.note}</p>
      <div>
        <Button onClick={() => go("ai")} style={{ background: theme.primary, color: INK }}>
          See which brands AI names today →
        </Button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------

export default function KeywordVolume({ d, go }: Pick<ScreenProps, "d" | "go">) {
  const kw = d.kw;
  const logos = useMemo(() => new Map((kw?.brandDemand ?? []).map((b) => [b.short, b.logo])), [kw]);
  if (!kw || kw.empty) return null;
  const clientShort = kw.brandDemand.find((b) => b.me)?.short ?? d.client.name;
  return (
    <section id="keyword-volume" aria-labelledby="kw-title" style={{ ...SECTION, gap: SP.l }}>
      <SectionHead
        title={<span id="kw-title">Search demand: how many people look for this</span>}
        sub={kw.headline.title}
      >
        <Live>Google Keyword Planner · {kw.capturedLabel}</Live>
      </SectionHead>

      <Hero kw={kw} clientShort={clientShort} />

      {kw.insights.length ? <InsightGrid items={kw.insights} /> : null}

      <div style={TWO}>
        <Clusters kw={kw} />
        <BrandRace kw={kw} go={go} />
      </div>

      <KeywordTable kw={kw} logos={logos} />

      <div style={TWO}>
        <Opportunities kw={kw} logos={logos} />
        <AiScenario kw={kw} go={go} />
      </div>

      {kw.actions.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: GRID_GAP }}>
          {kw.actions.map((x, i) => (
            <ActionCard key={i} n={i + 1} title={x.title} why={x.why} do={x.do} outcome={x.outcome} impact={x.impact} effort={x.effort} />
          ))}
        </div>
      ) : null}

      <details style={{ ...T.meta, color: MUTED }}>
        <summary style={{ cursor: "pointer", fontWeight: 600, minHeight: 32, display: "flex", alignItems: "center" }}>How these numbers are measured</summary>
        <ul style={{ margin: `${SP.s}px 0 0`, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: 4 }}>
          {kw.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
      </details>
      <span style={{ ...T.meta, color: MUTED }}>Source: {kw.source}</span>
    </section>
  );
}
