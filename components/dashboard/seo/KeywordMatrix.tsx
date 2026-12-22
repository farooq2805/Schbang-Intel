"use client";

/**
 * Keyword ranking matrix: one row per keyword, one column per tracked brand
 * (client first), the #1 result's owner, Trends momentum and the opportunity
 * score. Sortable; a row expands to the full page one, People also ask,
 * related searches, the Trends line and the score's inputs.
 */
import { Fragment, useMemo, useState } from "react";
import type { SeoKeywordRow, SeoView } from "@/lib/model/dashboard";
import { BG, BrandLogo, Chips, INK, MUTED, NUM, Pill, R, SERIES, SP, ScrollTable, SectionHead, T, useTheme } from "../ui";
import { KIND_LABEL, KindDot, KindLegend, LABEL, Momentum, OppPill, PANEL, QCHIP, RankChip, SMALL, Spark } from "./parts";

type SortKey = "opp" | "mom" | "rank" | "az";

export function sortKeywords(rows: SeoKeywordRow[], key: SortKey): SeoKeywordRow[] {
  const r = [...rows];
  const m = (x: SeoKeywordRow) => x.trend?.momentum ?? -Infinity;
  switch (key) {
    case "opp":
      return r.sort((a, b) => b.opportunity.score - a.opportunity.score || a.keyword.localeCompare(b.keyword));
    case "mom":
      return r.sort((a, b) => m(b) - m(a) || a.keyword.localeCompare(b.keyword));
    case "rank":
      return r.sort((a, b) => (a.clientRank ?? 99) - (b.clientRank ?? 99) || b.opportunity.score - a.opportunity.score);
    default:
      return r.sort((a, b) => a.keyword.localeCompare(b.keyword));
  }
}

const TH = { padding: SP.m, ...T.meta, fontWeight: 600, color: MUTED, textAlign: "left", whiteSpace: "nowrap", background: "#FAFAF8" } as const;
const TD = { padding: SP.m, borderTop: "1px solid #F0F0F0", ...T.small, verticalAlign: "middle" } as const;
/** Trend lines that are not a brand use the first categorical series hue (client colours mark the client only). */
const TREND = SERIES[0];

function Detail({ k, clientShort }: { k: SeoKeywordRow; clientShort: string }) {
  const page = k.page1 ?? k.top3;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: SP.xl, padding: `${SP.s}px ${SP.xs}px ${SP.m}px` }}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
        <span style={LABEL}>Page one ({k.results} organic results)</span>
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
          {page.map((r, i) => (
            <li key={i} style={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", gap: SP.s, alignItems: "baseline" }}>
              <b style={{ ...T.meta, fontWeight: 700, ...NUM, color: MUTED }}>#{r.pos}</b>
              <span style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
                <a
                  href={r.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="si-link"
                  style={{ ...T.small, fontWeight: 600, color: INK, overflowWrap: "anywhere", textUnderlineOffset: 3 }}
                >
                  {r.title || r.domain}
                </a>
                <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, ...T.meta, color: MUTED }}>
                  <KindDot kind={r.kind} />
                  {r.domain}, {r.brandShort ?? KIND_LABEL[r.kind]}
                </span>
              </span>
            </li>
          ))}
        </ol>
        <a
          href={k.searchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="si-link si-tap-inline"
          style={{ alignSelf: "flex-start", ...T.meta, color: INK, fontWeight: 600, textUnderlineOffset: 3 }}
        >
          Open this search on Google
        </a>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>People also ask</span>
          {k.paa.length ? (
            <ul style={{ margin: 0, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: SP.xs, ...T.small }}>
              {k.paa.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ul>
          ) : (
            <span style={SMALL}>Google showed no questions for this search.</span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Related searches</span>
          {k.related.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
              {k.related.map((q, i) => (
                <span key={i} style={QCHIP}>
                  {q}
                </span>
              ))}
            </div>
          ) : (
            <span style={SMALL}>Not returned for this search.</span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <span style={LABEL}>Google AI Overview</span>
          <span style={T.small}>
            {!k.aiOverview.shown
              ? "Not shown for this search."
              : k.aiOverview.brandsNamed.length
                ? `Shown. Names ${k.aiOverview.brandsNamed.join(", ")}${k.aiOverview.namesClient ? "" : `, not ${clientShort}`}.`
                : "Shown. Names no tracked brand."}
          </span>
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Google Trends{k.trend && k.trend.term !== k.keyword ? `, “${k.trend.term}”` : ""}</span>
          {k.trend ? (
            <>
              <Spark
                points={k.trend.points}
                w={260}
                h={56}
                color={TREND}
                fill={`color-mix(in srgb, ${TREND} 14%, transparent)`}
                label={`Weekly interest for ${k.trend.term}, average ${k.trend.avg} of 100, momentum ${k.trend.momentumLabel}`}
              />
              <span style={SMALL}>
                Average {k.trend.avg}/100, peak {k.trend.peak.value} ({k.trend.peak.label}), last 8 weeks vs prior 8:{" "}
                <Momentum v={k.trend.momentum} label={k.trend.momentumLabel} />
              </span>
            </>
          ) : (
            <span style={SMALL}>No Trends series for this keyword or its head term.</span>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Opportunity score {k.opportunity.score}/100</span>
          <table style={{ borderCollapse: "collapse", ...T.meta, width: "100%" }}>
            <tbody>
              {k.opportunity.inputs.map((i) => (
                <tr key={i.l}>
                  <td style={{ padding: "4px 0", color: MUTED }}>{i.l}</td>
                  <td style={{ padding: "4px 8px", ...NUM }}>{i.v}</td>
                  <td style={{ padding: "4px 0", textAlign: "right", fontWeight: 700, ...NUM }}>
                    {i.pts > 0 ? `+${i.pts}` : i.pts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <span style={T.small}>{k.opportunity.note}</span>
        </div>
      </div>
    </div>
  );
}

export default function KeywordMatrix({ s, clientShort }: { s: SeoView; clientShort: string }) {
  const theme = useTheme();
  const [sort, setSort] = useState<SortKey>("opp");
  const [open, setOpen] = useState<string | null>(null);
  const rows = useMemo(() => sortKeywords(s.keywords, sort), [s.keywords, sort]);
  const brands = s.keywords[0]?.ranks ?? [];
  const cols = brands.length + 5;
  // An opened row is a selection, not "you": neutral tint (client colours mark only the client column).
  const selBg = BG;

  return (
    <section style={PANEL} aria-label="Keyword rankings">
      <SectionHead
        title="Who ranks for each category search"
        sub={`Google page one on ${s.asOfLabel}. Click a keyword for the full page, questions and trend.`}
      >
        <Chips<SortKey>
          label="Sort keywords"
          variant="sort"
          value={sort}
          onChange={setSort}
          options={[
            { key: "opp", label: "Opportunity" },
            { key: "mom", label: "Momentum" },
            { key: "rank", label: `${clientShort} rank` },
            { key: "az", label: "A–Z" },
          ]}
        />
      </SectionHead>
      <ScrollTable label="Keyword rankings by brand" minWidth={860} style={{ position: "relative" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, position: "sticky", left: 0, zIndex: 1, borderTopLeftRadius: 12 }}>
                Keyword
              </th>
              {brands.map((b) => (
                <th key={b.brand} scope="col" style={{ ...TH, textAlign: "center", whiteSpace: "normal", width: 84, padding: `${SP.s}px ${SP.xs}px` }}>
                  <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: SP.xs, color: b.me ? INK : MUTED, ...T.meta, fontWeight: b.me ? 700 : 600 }}>
                    {b.logo ? <BrandLogo src={b.logo} size={20} /> : null}
                    {b.short}
                  </span>
                </th>
              ))}
              <th scope="col" style={TH}>
                #1 result
              </th>
              <th scope="col" style={TH} aria-sort={sort === "mom" ? "descending" : "none"}>
                Momentum
              </th>
              <th scope="col" style={{ ...TH, borderTopRightRadius: 12 }} aria-sort={sort === "opp" ? "descending" : "none"}>
                Opportunity
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((k) => {
              const isOpen = open === k.keyword;
              const id = `kw-${k.keyword.replace(/[^a-z0-9]+/gi, "-")}`;
              const bg = isOpen ? selBg : "#FFFFFF";
              const top = k.top3[0];
              return (
                <Fragment key={k.keyword}>
                  <tr style={{ background: bg }}>
                    <th scope="row" style={{ ...TD, textAlign: "left", position: "sticky", left: 0, background: bg, zIndex: 1, minWidth: 170, maxWidth: 220 }}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={id}
                        onClick={() => setOpen(isOpen ? null : k.keyword)}
                        className="si-tap"
                        style={{
                          all: "unset",
                          cursor: "pointer",
                          display: "flex",
                          alignItems: "center",
                          gap: SP.s,
                          ...T.small,
                          fontWeight: 600,
                          minHeight: 32,
                          borderRadius: R.s,
                        }}
                      >
                        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" style={{ flex: "none", transform: isOpen ? "rotate(90deg)" : "none", transition: "transform 150ms ease-out" }}>
                          <path d="M3 1.5 7 5 3 8.5" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span>{k.keyword}</span>
                      </button>
                      {k.offTopic ? (
                        <Pill style={{ background: "#F2F2F2", color: "#4A4A4A", marginLeft: 18, marginTop: 4, display: "inline-block" }}>Off-topic page one</Pill>
                      ) : null}
                    </th>
                    {k.ranks.map((r) => (
                      <td key={r.brand} style={{ ...TD, padding: `${SP.m}px ${SP.xs}px`, textAlign: "center", background: r.me ? `color-mix(in srgb, ${theme.primary} 10%, ${bg})` : undefined }}>
                        {r.url ? (
                          <a href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`${r.short} ranks ${r.label} for ${k.keyword}`}
                            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 44 }}
                          >
                            <RankChip rank={r.rank} me={r.me} title={r.url} />
                          </a>
                        ) : (
                          <RankChip rank={null} me={r.me} />
                        )}
                      </td>
                    ))}
                    <td style={{ ...TD, maxWidth: 170 }}>
                      {top ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                          <KindDot kind={top.kind} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 140 }} title={top.title}>
                            {top.brandShort ?? top.domain}
                          </span>
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td style={TD}>
                      {k.trend ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
                          <Spark points={k.trend.points} w={56} h={22} color={INK} strokeWidth={1.25} label={`Trend for ${k.trend.term}`} />
                          <Momentum v={k.trend.momentum} label={k.trend.momentumLabel} />
                        </span>
                      ) : (
                        <span style={SMALL}>No series</span>
                      )}
                    </td>
                    <td style={TD}>
                      <OppPill score={k.opportunity.score} label={k.opportunity.label} />
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr id={id} style={{ background: selBg }}>
                      <td colSpan={cols} style={{ ...TD, borderTop: "none", padding: `${SP.xs}px ${SP.m}px ${SP.l}px` }}>
                        <div style={{ position: "sticky", left: 12, maxWidth: "min(1100px, calc(100vw - 72px))" }}>
                          <Detail k={k} clientShort={clientShort} />
                        </div>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </ScrollTable>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.l, alignItems: "center", justifyContent: "space-between" }}>
        <KindLegend kinds={["client", "competitor", "marketplace", "publisher", "other"]} clientLabel={clientShort} />
        <span style={SMALL}>— = not on page one. Momentum: last 8 complete weeks vs the 8 before (Google Trends).</span>
      </div>
    </section>
  );
}
