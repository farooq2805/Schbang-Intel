"use client";

/**
 * The four-part SEO audit (d.site.deep): Schema markup, Technical, On-page,
 * Off-page. Each tab has a "you vs best rival" verdict, a check x brand
 * matrix (status icon + value text, never colour alone), the part's extras
 * (Product property completeness + paste-ready JSON-LD, scripts and hosts,
 * what Google reads, what is not measured) and the client's fixes, ranked.
 */
import { useState, type ReactNode } from "react";
import type { AuditArea, AuditAreaKey, AuditCell, Fix, SiteDeepView } from "@/lib/model/dashboard";
import { LevelDots, YouTag } from "../kit";
import { IconTile, SectionIcon, type SectionIconName } from "../icons";
import {
  BAD,
  BG,
  BORDER,
  BORDER_STRONG,
  BrandLogo,
  CARD,
  GOOD,
  GOOD_BG,
  INK,
  MUTED,
  NUM,
  PANEL_PAD,
  R,
  SP,
  ScrollTable,
  SectionHead,
  SegTabs,
  T,
  TD,
  TH,
  sx,
  useTheme,
} from "../ui";
import { SourceBadge, StateDot, StatusPill, WARN, WARN_BG } from "./parts";

const AREA_ICON: Record<AuditAreaKey, SectionIconName> = { schema: "schema", technical: "technical", onpage: "onpage", offpage: "offpage" };
const VERDICT: Record<AuditArea["verdict"]["state"], { t: string; tone: "good" | "warn" | "bad" | "neutral" }> = {
  ahead: { t: "You lead", tone: "good" },
  level: { t: "Level", tone: "warn" },
  behind: { t: "You trail", tone: "bad" },
  na: { t: "Not compared", tone: "neutral" },
};
const STATE_TEXT: Record<AuditCell["state"], string> = { pass: "Pass", warn: "Needs work", fail: "Fail", na: "Not read" };

// ---------------------------------------------------------------------------
// verdict strip
// ---------------------------------------------------------------------------

function ScoreBar({ label, logo, v, me }: { label: string; logo: string; v: number | null; me: boolean }) {
  const theme = useTheme();
  return (
    <div style={{ display: "grid", gridTemplateColumns: "22px minmax(70px, 100px) 1fr 40px", alignItems: "center", gap: SP.s }}>
      <BrandLogo src={logo} size={22} />
      <span style={{ ...T.meta, fontWeight: me ? 700 : 500, color: me ? INK : MUTED, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>
      <span style={{ height: 10, borderRadius: 5, background: "#EFEFEF", overflow: "hidden" }}>
        {v !== null ? (
          <span style={{ display: "block", height: 10, width: `${v}%`, borderRadius: 5, background: me ? theme.primary : "#4A4A4A", boxShadow: me ? `inset 0 0 0 1px ${INK}` : undefined }} />
        ) : null}
      </span>
      <span style={{ ...T.small, ...NUM, fontWeight: 700, textAlign: "right" }}>{v ?? "n/a"}</span>
    </div>
  );
}

function VerdictStrip({ a, clientShort, clientLogo }: { a: AuditArea; clientShort: string; clientLogo: string }) {
  const v = VERDICT[a.verdict.state];
  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))",
        gap: SP.l,
        padding: SP.l,
        borderRadius: R.m,
        background: BG,
        alignItems: "center",
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
          <StatusPill tone={v.tone}>{v.t}</StatusPill>
          {!a.measured ? <SourceBadge source="estimate" label="Partly measured" /> : null}
        </span>
        <p style={{ margin: 0, ...T.body, fontWeight: 600, color: INK }}>{a.verdict.text}</p>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }} aria-label="Like-for-like score, 0 to 100">
        <span style={{ ...T.meta, color: MUTED }}>Like-for-like score (pass 1, needs work ½)</span>
        <ScoreBar label={clientShort} logo={clientLogo} v={a.verdict.you} me />
        {a.verdict.bestShort ? <ScoreBar label={a.verdict.bestShort} logo={a.verdict.bestLogo} v={a.verdict.best} me={false} /> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// matrix: checks as rows, brands as columns
// ---------------------------------------------------------------------------

function Matrix({ a }: { a: AuditArea }) {
  const STICKY = { position: "sticky" as const, left: 0, zIndex: 1, background: "#FFFFFF" };
  return (
    <ScrollTable label={`${a.label} checks by brand`} minWidth={720}>
      <table style={{ borderCollapse: "collapse", width: "100%", tableLayout: "fixed" }}>
        <colgroup>
          <col style={{ width: "clamp(150px, 38vw, 250px)" }} />
          {a.rows.map((r) => (
            <col key={r.brand} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col" style={{ ...TH, ...STICKY, textAlign: "left", color: MUTED }}>
              Check
            </th>
            {a.rows.map((r) => (
              <th key={r.brand} scope="col" style={{ ...TH, textAlign: "left", background: r.me ? "#FAFAF5" : undefined, borderRadius: r.me ? `${R.s}px ${R.s}px 0 0` : undefined }}>
                <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 6, minWidth: 0, maxWidth: "100%" }}>
                  <BrandLogo src={r.logo} size={22} />
                  <span style={{ fontWeight: r.me ? 700 : 600, color: INK, overflowWrap: "anywhere" }}>{r.short}</span>
                  {r.me ? <YouTag /> : null}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {a.checks.map((c, i) => (
            <tr key={c.k}>
              <th scope="row" style={{ ...TD, ...STICKY, textAlign: "left", fontWeight: 400, verticalAlign: "top" }}>
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ ...T.small, fontWeight: 600, color: INK }}>{c.label}</span>
                  <span style={{ ...T.meta, fontSize: 12, lineHeight: "16px", color: MUTED }}>{c.why}</span>
                </span>
              </th>
              {a.rows.map((r) => {
                const x = r.cells[i];
                return (
                  <td
                    key={r.brand}
                    title={`${r.short}, ${c.label}: ${STATE_TEXT[x.state]}, ${x.v}${x.t ? ` (${x.t})` : ""}`}
                    style={{ ...TD, verticalAlign: "top", background: r.me ? "#FAFAF5" : undefined }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "flex-start", gap: 6, minWidth: 0 }}>
                      <StateDot state={x.state} size={18} />
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                        <span style={{ ...T.meta, ...NUM, fontWeight: 600, color: x.state === "na" ? MUTED : INK, overflowWrap: "anywhere" }}>{x.v}</span>
                        {x.state !== "pass" && x.state !== "na" ? (
                          <span style={{ ...T.meta, fontSize: 12, lineHeight: "16px", color: x.state === "fail" ? BAD : WARN }}>{STATE_TEXT[x.state]}</span>
                        ) : null}
                      </span>
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th scope="row" style={{ ...TD, ...STICKY, textAlign: "left", ...T.small, fontWeight: 700, borderTop: `2px solid ${BORDER_STRONG}` }}>
              Checks passed
            </th>
            {a.rows.map((r) => (
              <td key={r.brand} style={{ ...TD, ...T.small, ...NUM, fontWeight: 700, borderTop: `2px solid ${BORDER_STRONG}`, background: r.me ? "#FAFAF5" : undefined }}>
                {r.blocked && !r.of ? <span style={{ color: MUTED, fontWeight: 500 }}>site blocked</span> : `${r.pass} of ${r.of}`}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </ScrollTable>
  );
}

function Key() {
  const items: [AuditCell["state"], string][] = [
    ["pass", "Pass"],
    ["warn", "Needs work"],
    ["fail", "Fail"],
    ["na", "Not read / not applicable"],
  ];
  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", gap: SP.m, ...T.meta, color: MUTED }}>
      {items.map(([s, t]) => (
        <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <StateDot state={s} size={16} />
          {t}
        </span>
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// fixes: ranked list + impact / effort grid
// ---------------------------------------------------------------------------

const LV = { low: 0, medium: 1, high: 2 } as const;

function quickWin(f: Fix): boolean {
  return f.effort === "low" && f.impact !== "low";
}

function EffortGrid({ fixes }: { fixes: Fix[] }) {
  const theme = useTheme();
  const cells: number[][][] = [0, 1, 2].map(() => [0, 1, 2].map(() => []));
  fixes.forEach((f, i) => cells[2 - LV[f.impact]][LV[f.effort]].push(i + 1));
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: SP.s }} aria-label="Fixes by impact and effort">
      <div style={{ display: "grid", gridTemplateColumns: "auto repeat(3, 1fr)", gap: 4 }}>
        {(["high", "medium", "low"] as const).map((imp, r) => (
          <div key={imp} style={{ display: "contents" }}>
            <span style={{ ...T.meta, fontSize: 12, color: MUTED, alignSelf: "center", paddingRight: 6, textAlign: "right" }}>{imp}</span>
            {[0, 1, 2].map((c) => (
              <span
                key={c}
                style={{
                  minHeight: 44,
                  borderRadius: R.s,
                  background: r === 0 && c === 0 ? GOOD_BG : r === 2 && c === 2 ? "#F4F4F4" : BG,
                  display: "flex",
                  flexWrap: "wrap",
                  alignContent: "center",
                  justifyContent: "center",
                  gap: 4,
                  padding: 4,
                }}
              >
                {cells[r][c].map((n) => (
                  <span
                    key={n}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: "50%",
                      background: r === 0 && c === 0 ? theme.primary : INK,
                      color: r === 0 && c === 0 ? INK : "#FFFFFF",
                      boxShadow: r === 0 && c === 0 ? `inset 0 0 0 1px ${INK}` : undefined,
                      ...T.meta,
                      fontSize: 12,
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {n}
                  </span>
                ))}
              </span>
            ))}
          </div>
        ))}
        <span />
        {["low", "medium", "high"].map((e) => (
          <span key={e} style={{ ...T.meta, fontSize: 12, color: MUTED, textAlign: "center" }}>
            {e}
          </span>
        ))}
      </div>
      <figcaption style={{ ...T.meta, fontSize: 12, color: MUTED, display: "flex", justifyContent: "space-between" }}>
        <span>Impact ↑</span>
        <span>Effort →</span>
      </figcaption>
    </figure>
  );
}

function FixRow({ f, n }: { f: Fix; n: number }) {
  return (
    <li style={{ display: "grid", gridTemplateColumns: "28px 1fr", gap: SP.m, padding: `${SP.m}px 0`, borderTop: n > 1 ? `1px solid ${BORDER}` : undefined }}>
      <span
        aria-hidden="true"
        style={{ width: 28, height: 28, borderRadius: "50%", background: INK, color: "#FFFFFF", display: "inline-flex", alignItems: "center", justifyContent: "center", ...T.meta, fontWeight: 700 }}
      >
        {n}
      </span>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0 }}>
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
          <span style={{ ...T.title }}>{f.title}</span>
          {quickWin(f) ? <StatusPill tone="good">Quick win</StatusPill> : null}
        </span>
        <span style={{ ...T.small, color: "#3A3A3A" }}>
          <b style={{ color: BAD, fontWeight: 600 }}>Gap </b>
          {f.evidence}
        </span>
        <span style={{ ...T.small, color: "#3A3A3A" }}>
          <b style={{ color: INK, fontWeight: 600 }}>Do </b>
          {f.do}
        </span>
        <span style={{ ...T.small, color: "#3A3A3A" }}>
          <b style={{ color: GOOD, fontWeight: 600 }}>Result </b>
          {f.outcome}
        </span>
        <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
          <LevelDots label="Impact" level={f.impact} good />
          <LevelDots label="Effort" level={f.effort} />
          <SourceBadge source={f.source} label={f.source === "estimate" ? "Schbang judgement" : "Measured"} />
        </span>
      </div>
    </li>
  );
}

function Fixes({ fixes, label }: { fixes: Fix[]; label: string }) {
  const [all, setAll] = useState(false);
  if (!fixes.length)
    return (
      <p style={{ margin: 0, ...T.small, color: MUTED }}>
        <SectionIcon name="good" size={16} color={GOOD} /> Nothing to fix in {label.toLowerCase()} on the pages read.
      </p>
    );
  const shown = all ? fixes : fixes.slice(0, 5);
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xl, alignItems: "flex-start" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s, flex: "1 1 520px", minWidth: 0 }}>
        <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {shown.map((f, i) => (
            <FixRow key={`${f.title}-${i}`} f={f} n={i + 1} />
          ))}
        </ol>
        {fixes.length > 5 ? (
          <button
            type="button"
            onClick={() => setAll(!all)}
            aria-expanded={all}
            className="si-tap"
            style={{ alignSelf: "flex-start", background: "none", border: "none", padding: "6px 0", cursor: "pointer", ...T.small, fontWeight: 600, color: INK, textDecoration: "underline", fontFamily: "inherit" }}
          >
            {all ? "Show top 5" : `Show all ${fixes.length}`}
          </button>
        ) : null}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s, padding: SP.l, borderRadius: R.m, border: `1px solid ${BORDER}`, flex: "0 1 320px", minWidth: 0 }}>
        <span style={{ ...T.small, fontWeight: 700 }}>Where each fix sits</span>
        <span style={{ ...T.meta, color: MUTED }}>Numbers match the list. Top-left is high impact, low effort: start there.</span>
        <EffortGrid fixes={fixes} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// area extras
// ---------------------------------------------------------------------------

function SubHead({ icon, title, sub, right }: { icon: SectionIconName; title: string; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-start", gap: SP.m, flexWrap: "wrap" }}>
      <IconTile name={icon} size={32} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 240px", minWidth: 0 }}>
        <h4 style={{ margin: 0, ...T.title }}>{title}</h4>
        {sub ? <span style={{ ...T.meta, color: MUTED }}>{sub}</span> : null}
      </span>
      {right}
    </div>
  );
}

function ProductProps({ deep }: { deep: SiteDeepView }) {
  const p = deep.product;
  if (!p.rows.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <SubHead icon="product" title="Product markup, property by property" sub={p.note} />
      <ScrollTable label="Product schema properties by brand" minWidth={880}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, textAlign: "left", color: MUTED, position: "sticky", left: 0, background: "#FFFFFF", zIndex: 1 }}>
                Brand
              </th>
              {p.props.map((x) => (
                <th key={x.k} scope="col" title={x.why} style={{ ...TH, fontSize: 12, color: MUTED, textAlign: "center", padding: `${SP.s}px 2px`, whiteSpace: "nowrap" }}>
                  {x.label.replace("offers.", "offers.\u200b")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {p.rows.map((r) => (
              <tr key={r.brand} style={r.me ? { background: "#FAFAF5" } : undefined}>
                <td style={{ ...TD, position: "sticky", left: 0, background: r.me ? "#FAFAF5" : "#FFFFFF", zIndex: 1 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, whiteSpace: "nowrap" }}>
                    <BrandLogo src={r.logo} size={22} />
                    <span style={{ display: "flex", flexDirection: "column" }}>
                      <span style={{ ...T.small, fontWeight: r.me ? 700 : 600 }}>{r.short}</span>
                      <span style={{ ...T.meta, fontSize: 12, color: MUTED }}>{r.found ? `${r.n} of ${p.props.length}, ${r.pageLabel.toLowerCase()}` : r.pageLabel}</span>
                    </span>
                  </span>
                </td>
                {r.found ? (
                  r.cells.map((c) => (
                    <td key={c.k} style={{ ...TD, textAlign: "center", padding: `${SP.s}px 2px` }} title={`${r.short}: ${c.k} ${c.v}`}>
                      <StateDot state={c.state} size={18} />
                    </td>
                  ))
                ) : (
                  <td colSpan={p.props.length} style={{ ...TD, ...T.meta, color: MUTED, textAlign: "center", background: BG }}>
                    {r.blocked ? "Site blocked our read (HTTP 403)" : "No Product markup on the pages read"}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
    </div>
  );
}

function Snippet({ s }: { s: NonNullable<SiteDeepView["snippet"]> }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    void navigator.clipboard?.writeText(s.text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };
  const path = (() => {
    try {
      return new URL(s.url).pathname;
    } catch {
      return s.url;
    }
  })();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <SubHead
        icon="code"
        title="Ready-to-paste Product markup for your product pages"
        sub={`${s.note} Based on ${path}.`}
        right={
          <button
            type="button"
            onClick={copy}
            className="si-tap"
            style={{
              fontFamily: "inherit",
              ...T.small,
              fontWeight: 600,
              padding: "8px 14px",
              borderRadius: R.pill,
              border: `1px solid ${BORDER_STRONG}`,
              background: "#FFFFFF",
              cursor: "pointer",
              color: INK,
              minHeight: 40,
            }}
          >
            {copied ? "Copied" : "Copy code"}
          </button>
        }
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center", ...T.meta }}>
        <span style={{ color: MUTED }}>Already on your page:</span>
        {s.kept.map((k) => (
          <span key={k} style={{ padding: "2px 8px", borderRadius: R.pill, background: GOOD_BG, color: GOOD, fontWeight: 600 }}>
            {k}
          </span>
        ))}
        <span style={{ color: MUTED, marginLeft: SP.s }}>Added:</span>
        {s.added.map((k) => (
          <span key={k} style={{ padding: "2px 8px", borderRadius: R.pill, background: WARN_BG, color: WARN, fontWeight: 600 }}>
            + {k}
          </span>
        ))}
      </div>
      <pre
        tabIndex={0}
        aria-label="Product JSON-LD code"
        style={{
          margin: 0,
          padding: SP.l,
          borderRadius: R.m,
          background: "#141314",
          color: "#EDEDED",
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
          fontSize: 12.5,
          lineHeight: "19px",
          overflow: "auto",
          maxHeight: 420,
          whiteSpace: "pre",
        }}
      >
        {s.text}
      </pre>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, padding: SP.m, borderRadius: R.m, border: `1px dashed ${BORDER_STRONG}` }}>
        <span style={{ ...T.small, fontWeight: 700 }}>Before it goes live</span>
        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4, ...T.small, color: "#3A3A3A" }}>
          {s.placeholders.map((p) => (
            <li key={p}>{p}</li>
          ))}
          <li>Check one product URL in Google&apos;s Rich Results Test after publishing.</li>
        </ul>
      </div>
    </div>
  );
}

function Scripts({ deep }: { deep: SiteDeepView }) {
  const theme = useTheme();
  const rows = deep.scripts;
  if (!rows.length) return null;
  const max = Math.max(1, ...rows.map((r) => r.scripts ?? 0));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <SubHead icon="code" title="Scripts and outside hosts" sub="<script> tags on the heavier of home and listing, and the outside domains those scripts load from." />
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        {rows.map((r) => (
          <div
            key={r.brand}
            style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center", padding: `${SP.s}px 0`, borderTop: `1px solid ${BORDER}` }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, minWidth: 0, flex: "0 0 140px" }}>
              <BrandLogo src={r.logo} size={22} />
              <span style={{ ...T.small, fontWeight: r.me ? 700 : 600, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{r.short}</span>
            </span>
            {r.blocked || r.scripts === null ? (
              <span style={{ ...T.meta, color: MUTED }}>Site blocked our read</span>
            ) : (
              <>
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, flex: "1 1 200px", minWidth: 0 }}>
                  <span style={{ flex: 1, height: 10, borderRadius: 5, background: "#EFEFEF", overflow: "hidden" }}>
                    <span
                      style={{
                        display: "block",
                        height: 10,
                        width: `${((r.scripts ?? 0) / max) * 100}%`,
                        background: r.me ? theme.primary : "#7A7A7A",
                        boxShadow: r.me ? `inset 0 0 0 1px ${INK}` : undefined,
                        borderRadius: 5,
                      }}
                    />
                  </span>
                  <span style={{ ...T.meta, ...NUM, fontWeight: 700, minWidth: 74, textAlign: "right" }}>{r.scripts} scripts</span>
                </span>
                <span style={{ display: "flex", flexWrap: "wrap", gap: 4, flex: "1 1 280px", minWidth: 0 }}>
                  {r.hosts.length ? (
                    r.hosts.map((h) => (
                      <span key={h} style={{ ...T.meta, fontSize: 12, padding: "1px 8px", borderRadius: R.pill, background: BG, border: `1px solid ${BORDER}` }}>
                        {h}
                      </span>
                    ))
                  ) : (
                    <span style={{ ...T.meta, color: MUTED }}>no outside hosts</span>
                  )}
                </span>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function WhatGoogleReads({ deep }: { deep: SiteDeepView }) {
  const rows = deep.pagesRead.filter((b) => b.pages.some((p) => p.ok));
  if (!rows.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
      <SubHead icon="search" title="What Google reads on each page" sub="Title tag and H1 exactly as found in the page HTML." />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(320px, 100%), 1fr))", gap: SP.m }}>
        {rows.map((b) => (
          <div key={b.brand} style={{ padding: SP.l, borderRadius: R.m, border: `1px solid ${b.me ? INK : BORDER}`, display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
              <BrandLogo src={b.logo} size={22} />
              <span style={{ ...T.small, fontWeight: 700 }}>{b.short}</span>
              {b.me ? <YouTag /> : null}
            </span>
            {b.pages
              .filter((p) => p.ok)
              .map((p) => {
                const n = p.title?.length ?? 0;
                const h1 = p.text[0] ?? "";
                const imgH1 = /^\[image\]/i.test(h1);
                return (
                  <div key={p.url} style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
                    <span style={{ ...T.meta, fontSize: 12, color: MUTED, textTransform: "uppercase", letterSpacing: 0.4 }}>{p.label}</span>
                    <span style={{ ...T.small, color: "#1A0DAB", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={p.title ?? ""}>
                      {p.title ? decodeEntities(p.title) : "no title"}
                    </span>
                    <span style={{ ...T.meta, fontSize: 12, ...NUM, color: n > 65 ? BAD : GOOD }}>
                      {n} characters{n > 65 ? ", cut in Google" : ""}
                    </span>
                    <span style={{ ...T.meta, color: "#3A3A3A" }}>
                      <b style={{ fontWeight: 600 }}>H1 </b>
                      {h1 ? (imgH1 ? <span style={{ color: WARN }}>logo image only</span> : decodeEntities(h1)) : <span style={{ color: BAD }}>none</span>}
                    </span>
                  </div>
                );
              })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Titles arrive with HTML entities as written in the page ("&ndash;"). */
function decodeEntities(s: string): string {
  return s
    .replace(/&ndash;/g, "\u2013")
    .replace(/&mdash;/g, "\u2014")
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ");
}

function NotMeasured({ deep }: { deep: SiteDeepView }) {
  if (!deep.notMeasured.length) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.m, padding: SP.l, borderRadius: R.m, border: `1px dashed ${BORDER_STRONG}`, background: "#FCFCFA" }}>
      <SubHead
        icon="offpage"
        title="Not measured yet: backlinks and authority"
        sub="These are the core of off-page SEO. They need a link index this audit does not have, so no number is shown rather than a guess."
      />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(250px, 100%), 1fr))", gap: SP.m }}>
        {deep.notMeasured.map((m) => (
          <div key={m.t} style={{ display: "flex", flexDirection: "column", gap: 4, padding: SP.m, borderRadius: R.s, background: "#FFFFFF", border: `1px solid ${BORDER}` }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.small, fontWeight: 700 }}>
              <SectionIcon name="help" size={14} color={MUTED} />
              {m.t}
            </span>
            <span style={{ ...T.meta, color: "#3A3A3A" }}>{m.why}</span>
            <span style={{ ...T.meta, fontSize: 12, color: MUTED }}>Needs: {m.tool}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

export default function AuditTabs({ deep }: { deep: SiteDeepView | undefined }) {
  const [k, setK] = useState<AuditAreaKey>("schema");
  if (!deep || deep.empty || !deep.areas.length) return null;
  const a = deep.areas.find((x) => x.k === k) ?? deep.areas[0];
  const client = a.rows.find((r) => r.me) ?? a.rows[0];
  const options = deep.areas.map((x) => {
    const v = VERDICT[x.verdict.state];
    const dot = v.tone === "good" ? GOOD : v.tone === "bad" ? BAD : v.tone === "warn" ? WARN : MUTED;
    return {
      key: x.k,
      label: (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <SectionIcon name={AREA_ICON[x.k]} size={16} />
          {x.label}
          <span aria-label={v.t} title={v.t} style={{ width: 8, height: 8, borderRadius: "50%", background: dot, display: "inline-block" }} />
        </span>
      ),
    };
  });
  return (
    <section style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.xl, minWidth: 0 })} aria-labelledby="site-audit-h">
      <SectionHead
        title={
          <span id="site-audit-h" style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
            <SectionIcon name="seo" size={24} />
            SEO audit in four parts
          </span>
        }
        sub={`${deep.captured}. Each part: who leads, every check by brand, then your fixes in order.`}
      />
      <SegTabs options={options} value={a.k} onChange={setK} label="SEO audit part" idPrefix="site-audit" />
      <div id="site-audit-panel" role="tabpanel" aria-labelledby={`site-audit-${a.k}`} style={{ display: "flex", flexDirection: "column", gap: SP.xl, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: SP.m }}>
          <IconTile name={AREA_ICON[a.k]} size={40} />
          <span style={{ display: "flex", flexDirection: "column" }}>
            <h3 style={{ margin: 0, ...T.h2 }}>{a.label}</h3>
            <span style={{ ...T.small, color: MUTED }}>{a.sub}</span>
          </span>
        </div>
        <VerdictStrip a={a} clientShort={client.short} clientLogo={client.logo} />
        {a.k === "offpage" ? <NotMeasured deep={deep} /> : null}
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          {a.k === "offpage" ? <SubHead icon="chart" title="Off-page signals the data does have" /> : null}
          <Matrix a={a} />
          <Key />
          <span style={{ ...T.meta, color: MUTED }}>{a.note}</span>
        </div>
        {a.k === "schema" ? <ProductProps deep={deep} /> : null}
        {a.k === "technical" ? <Scripts deep={deep} /> : null}
        {a.k === "onpage" ? <WhatGoogleReads deep={deep} /> : null}
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, paddingTop: SP.l, borderTop: `1px solid ${BORDER}` }}>
          <SubHead icon="move" title={`Your ${a.label.toLowerCase()} fixes, in order`} sub="Ranked by impact, then effort. Outcomes follow Google's own guidance; no invented uplift numbers." />
          <Fixes fixes={a.fixes} label={a.label} />
        </div>
        {a.k === "schema" && deep.snippet ? <Snippet s={deep.snippet} /> : null}
      </div>
    </section>
  );
}

