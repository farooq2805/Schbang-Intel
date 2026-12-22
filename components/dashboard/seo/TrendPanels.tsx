"use client";

/**
 * Google Trends panels of the SEO & search screen: Breakout & rising
 * queries, where search is hottest (states per term) and brand search
 * interest (share bar, small multiples, state split). All values are
 * relative interest (0-100), never volumes.
 */
import { useMemo, useState } from "react";
import type { BrandInterestView, TrendQueryView, TrendTermView } from "@/lib/model/dashboard";
import { Bar, BrandLogo, Chips, H3, INK, MUTED, NUM, R, SERIES, SP, T, useTheme } from "../ui";
import { LABEL, LinkButton, Momentum, PANEL, QCHIP, SMALL, Spark } from "./parts";
import { IconHead } from "./WhoRanks";

/** Trend lines for search terms (not brands) use the first categorical series hue. */
const TREND = SERIES[0];

// ---------------------------------------------------------------------------
// Breakout & rising
// ---------------------------------------------------------------------------

type BFilter = "all" | "category" | "brand";

export function filterBreakouts(rows: TrendQueryView[], f: BFilter): TrendQueryView[] {
  if (f === "brand") return rows.filter((r) => r.brandShort);
  if (f === "category") return rows.filter((r) => !r.brandShort);
  return rows;
}

export function BreakoutPanel({ rows, clientShort }: { rows: TrendQueryView[]; clientShort: string }) {
  const theme = useTheme();
  const [f, setF] = useState<BFilter>("all");
  const [more, setMore] = useState(false);
  const list = filterBreakouts(rows, f);
  const shown = more ? list : list.slice(0, 12);
  const nBrand = rows.filter((r) => r.brandShort).length;
  return (
    <section style={PANEL} aria-label="Breakout and rising searches">
      <IconHead icon="up" title="Breakout & rising searches" sub="Queries growing fastest alongside each term over the past 12 months, Google Trends" />
      <Chips<BFilter>
        label="Filter rising searches"
        value={f}
        onChange={(k) => {
          setF(k);
          setMore(false);
        }}
        options={[
          { key: "all", label: `All (${rows.length})` },
          { key: "category", label: `No tracked brand (${rows.length - nBrand})` },
          { key: "brand", label: `Names a tracked brand (${nBrand})` },
        ]}
      />
      {shown.length ? (
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column" }}>
          {shown.map((r) => {
            const mine = r.brandShort === clientShort;
            return (
              <li
                key={`${r.term}|${r.query}`}
                style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: SP.m, alignItems: "center", padding: `${SP.m}px 0`, borderTop: "1px solid #F0F0F0" }}
              >
                <span style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
                  <span style={{ ...T.body, fontWeight: 600, overflowWrap: "anywhere" }}>{r.query}</span>
                  <span style={SMALL}>
                    with “{r.term.includes(",") ? "brand comparison" : r.term}”
                    {r.brandShort ? (
                      <>
                        {", names "}
                        <b style={{ color: mine ? INK : MUTED, background: mine ? theme.primary : "transparent", padding: mine ? "0 4px" : 0, borderRadius: 4 }}>
                          {r.brandShort}
                        </b>
                      </>
                    ) : null}
                  </span>
                </span>
                <span
                  style={{
                    padding: "4px 12px",
                    borderRadius: R.pill,
                    ...T.meta,
                    fontWeight: 700,
                    whiteSpace: "nowrap",
                    ...NUM,
                    // Breakout is a strength of the query, not the client: ink, never the client accent.
                    ...(r.breakout ? { background: INK, color: "#FFFFFF" } : { background: "#F2F2F2", color: INK }),
                  }}
                >
                  {r.label}
                </span>
              </li>
            );
          })}
        </ol>
      ) : (
        <span style={SMALL}>No rising searches in this group.</span>
      )}
      {list.length > 12 ? (
        <LinkButton onClick={() => setMore(!more)} expanded={more}>
          {more ? "Show fewer" : `Show all ${list.length}`}
        </LinkButton>
      ) : null}
      <span style={SMALL}>Breakout = growth above 5,000% over the period, usually from a small base. +N% = growth vs the previous period.</span>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Where search is hottest
// ---------------------------------------------------------------------------

export function StatesPanel({ trends }: { trends: TrendTermView[] }) {
  const withStates = trends.filter((t) => t.states.length);
  const [term, setTerm] = useState(withStates[0]?.term ?? "");
  const t = withStates.find((x) => x.term === term) ?? withStates[0];
  if (!t) return null;
  return (
    <section style={PANEL} aria-label="Where search is hottest">
      <IconHead icon="discover" title="Where search is hottest" sub="Top states by interest for each term (100 = the state with the most interest). Google withholds city detail for these terms." />
      <Chips<string> label="Choose a search term" value={t.term} onChange={setTerm} options={withStates.map((x) => ({ key: x.term, label: x.term }))} />
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto", gap: SP.l, alignItems: "end" }}>
        <span style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <H3>“{t.term}”</H3>
          <span style={SMALL}>
            Average {t.spark.avg}/100 over 12 months, last 8 weeks vs prior 8: <Momentum v={t.spark.momentum} label={t.spark.momentumLabel} />
          </span>
        </span>
        <Spark points={t.spark.points} w={120} h={34} color={TREND} label={`Weekly interest for ${t.term}`} />
      </div>
      <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
        {t.states.map((s, i) => (
          <li key={`${s.code}-${i}`} style={{ display: "grid", gridTemplateColumns: "20px minmax(96px, 150px) minmax(0, 1fr) 32px", gap: SP.m, alignItems: "center", ...T.small }}>
            <span style={{ color: MUTED, ...NUM }}>{i + 1}</span>
            <span style={{ fontWeight: i < 3 ? 600 : 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.region}</span>
            <Bar w={s.w} fill={i < 3 ? INK : "#BDBDBD"} h={10} />
            <b style={{ textAlign: "right", ...NUM }}>{s.v}</b>
          </li>
        ))}
      </ol>
      {t.rising.length || t.top.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Most searched with “{t.term}”</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            {t.top.slice(0, 8).map((q, i) => (
              <span key={i} style={QCHIP}>
                {q.query}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Brand search interest
// ---------------------------------------------------------------------------

export function BrandInterestPanel({ bi }: { bi: BrandInterestView }) {
  const theme = useTheme();
  const [stateSort, setStateSort] = useState<"google" | "client">("google");
  const meI = bi.series.findIndex((s) => s.me);
  const clientShort = bi.series[meI]?.short ?? "";
  const ser = bi.series.map((s, i) => ({ ...s, points: bi.points.map((p) => p.values[i] ?? 0) }));
  const order = [...ser.keys()].sort((a, b) => Number(ser[b].me) - Number(ser[a].me) || ser[b].avg - ser[a].avg);
  const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const my = (iso: string | undefined) => (iso ? `${MON[+iso.slice(5, 7) - 1] ?? ""} ${iso.slice(0, 4)}` : "");
  const first = my(bi.points[0]?.date);
  const last = my(bi.points[bi.points.length - 1]?.date);
  const states = useMemo(() => {
    const s = [...bi.states];
    if (stateSort === "client" && meI >= 0) s.sort((a, b) => (b.values[meI] ?? 0) - (a.values[meI] ?? 0));
    return s.slice(0, 10);
  }, [bi.states, stateSort, meI]);
  const fillFor = (i: number) => (ser[i].me ? theme.primary : ser[i].color);

  return (
    <section style={PANEL} aria-label="Brand search interest">
      <IconHead icon="attention" title="Brand search interest" sub={bi.note} />
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={LABEL}>Share of average interest</span>
        <div role="img" aria-label={ser.map((s) => `${s.short} ${s.share}`).join(", ")} style={{ display: "flex", height: 28, borderRadius: 8, overflow: "hidden", background: "#F2F2F2" }}>
          {ser.map((s, i) => (
            <span
              key={s.term}
              title={`${s.short} ${s.share}`}
              style={{
                width: s.share,
                background: fillFor(i),
                // Ink on the client accent and mid greys (white fails contrast there); white only on the darkest grey.
                color: !s.me && fillFor(i).toUpperCase() === "#4A4A4A" ? "#FFFFFF" : INK,
                ...T.meta,
                fontWeight: 700,
                ...NUM,
                display: "flex",
                alignItems: "center",
                paddingLeft: SP.s,
                overflow: "hidden",
                whiteSpace: "nowrap",
                borderRight: "1px solid #FFFFFF",
              }}
            >
              {parseInt(s.share, 10) >= 9 ? s.share : ""}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.s}px ${SP.l}px`, ...T.meta, color: "#4A4A4A", ...NUM }}>
          {ser.map((s, i) => (
            <span key={s.term} style={{ display: "inline-flex", alignItems: "center", gap: SP.s, fontWeight: s.me ? 700 : 500 }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: fillFor(i) }} />
              {s.short} {s.share}
            </span>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={LABEL}>
          Weekly interest, {first} to {last} (shared 0-100 scale)
        </span>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(150px, 100%), 1fr))", gap: SP.m }}>
          {order.map((i) => {
            const s = ser[i];
            return (
              <div
                key={s.term}
                style={{
                  border: `1px solid ${s.me ? INK : "#ECECEC"}`,
                  borderRadius: R.m,
                  padding: SP.m,
                  display: "flex",
                  flexDirection: "column",
                  gap: SP.s,
                  minWidth: 0,
                  background: s.me ? `color-mix(in srgb, ${theme.primary} 12%, #FFFFFF)` : "#FFFFFF",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, ...T.small, fontWeight: 600, minWidth: 0 }}>
                  {s.logo ? <BrandLogo src={s.logo} size={20} /> : null}
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.short}</span>
                </span>
                <Spark
                  points={s.points}
                  w={150}
                  h={40}
                  color={INK}
                  fill={s.me ? `color-mix(in srgb, ${theme.primary} 45%, transparent)` : "#F2F2F2"}
                  label={`${s.short}: average ${s.avg} of 100, last 8 weeks vs prior 8 ${s.momentumLabel}`}
                />
                <span style={{ display: "flex", justifyContent: "space-between", ...T.meta, color: MUTED, ...NUM }}>
                  <span>avg {s.avg}</span>
                  <Momentum v={s.momentum} label={s.momentumLabel} />
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {states.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center", justifyContent: "space-between" }}>
            <span style={LABEL}>Split of brand searches by state</span>
            <Chips<"google" | "client">
              label="Sort states"
              value={stateSort}
              onChange={setStateSort}
              options={[
                { key: "google", label: "Most searched" },
                { key: "client", label: `${clientShort} share` },
              ]}
            />
          </div>
          <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: SP.s }}>
            {states.map((st) => {
              const tot = st.values.reduce((a, b) => a + b, 0) || 1;
              return (
                <li key={st.code} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 140px) minmax(0, 1fr) 40px", gap: SP.m, alignItems: "center", ...T.small }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{st.region}</span>
                  <span
                    role="img"
                    aria-label={`${st.region}: ${ser.map((s, i) => `${s.short} ${st.values[i] ?? 0}`).join(", ")}`}
                    style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", background: "#F2F2F2" }}
                  >
                    {ser.map((s, i) => (
                      <span key={s.term} title={`${s.short} ${st.values[i] ?? 0}`} style={{ width: `${((st.values[i] ?? 0) / tot) * 100}%`, background: fillFor(i) }} />
                    ))}
                  </span>
                  <b style={{ textAlign: "right", ...NUM, color: INK }} title={`${clientShort} share in ${st.region}`}>
                    {meI >= 0 ? `${Math.round(((st.values[meI] ?? 0) / tot) * 100)}%` : ""}
                  </b>
                </li>
              );
            })}
          </ul>
          <span style={SMALL}>Right-hand figure: {clientShort}&apos;s share of the set&apos;s interest in that state. States where fewer than three brands register are left out.</span>
        </div>
      ) : null}
    </section>
  );
}
