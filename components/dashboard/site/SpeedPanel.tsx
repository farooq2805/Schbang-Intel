"use client";

/**
 * Speed: Lighthouse score rings per brand (mobile / desktop), Core Web Vitals
 * on Google's zones across brands (lab or real users), and each brand's
 * biggest PageSpeed opportunities.
 */
import { SectionIcon } from "../icons";
import { useState, type ReactNode } from "react";
import type { CwvMetric, SiteScorecard, SiteView } from "@/lib/model/dashboard";
import { BORDER, BrandLogo, CARD, GRID_GAP, INK, MUTED, NUM, PANEL_PAD, R, SP, SegTabs, SectionHead, T, sx, useTheme } from "../ui";
import { BAND, BAND_LABEL, BAND_TEXT, Ring, StatusPill, ZoneTrack } from "./parts";

const ZONES: Record<string, { good: number; poor: number; max: number; why: string }> = {
  lcp: {
    good: 2500,
    poor: 4000,
    max: 6000,
    why: "Largest Contentful Paint: when the main image or headline shows",
  },
  tbt: {
    good: 200,
    poor: 600,
    max: 900,
    why: "Total Blocking Time: how long scripts freeze the page while loading",
  },
  inp: {
    good: 200,
    poor: 500,
    max: 750,
    why: "Interaction to Next Paint: delay after a tap",
  },
  cls: {
    good: 0.1,
    poor: 0.25,
    max: 0.375,
    why: "Cumulative Layout Shift: how much the page jumps",
  },
  fcp: {
    good: 1800,
    poor: 3000,
    max: 4500,
    why: "First Contentful Paint: when anything first shows",
  },
  ttfb: {
    good: 800,
    poor: 1800,
    max: 2700,
    why: "Time to First Byte: server response",
  },
};
const LAB_KEYS: CwvMetric["k"][] = ["lcp", "tbt", "cls", "fcp"];
const FIELD_KEYS: CwvMetric["k"][] = ["lcp", "inp", "cls", "fcp"];

function fieldTone(o: string | null): "good" | "warn" | "bad" | "neutral" {
  if (o === "FAST") return "good";
  if (o === "AVERAGE") return "warn";
  if (o === "SLOW") return "bad";
  return "neutral";
}
const FIELD_WORD: Record<string, string> = {
  FAST: "Fast",
  AVERAGE: "Average",
  SLOW: "Slow",
};

function BrandSpeed({ c, dev }: { c: SiteScorecard; dev: "mobile" | "desktop" }) {
  const theme = useTheme();
  const s = dev === "mobile" ? c.mobile : c.desktop;
  return (
    <div
      style={sx(CARD, {
        borderRadius: R.m,
        padding: SP.l,
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: `${SP.m}px ${SP.xl}px`,
        minWidth: 0,
        border: c.me ? `2px solid ${INK}` : `1px solid ${BORDER}`,
      })}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: SP.s,
          minWidth: 0,
          flex: "1 1 180px",
          maxWidth: 240,
        }}
      >
        <BrandLogo src={c.logo} size={28} />
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span
            style={{
              ...T.small,
              fontWeight: 700,
              display: "flex",
              gap: SP.s,
              alignItems: "center",
            }}
          >
            {c.short}
            {c.me ? (
              <span
                style={{
                  ...T.meta,
                  fontWeight: 700,
                  padding: "0 8px",
                  borderRadius: R.pill,
                  background: theme.primary,
                  color: INK,
                }}
              >
                You
              </span>
            ) : null}
          </span>
          <span
            style={{
              ...T.meta,
              color: MUTED,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {c.domain}, home page
          </span>
        </span>
      </div>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: SP.m,
          flex: "0 1 auto",
        }}
      >
        <Ring v={s.perf} label="Speed" />
        <Ring v={s.a11y} label="Access." />
        <Ring v={s.bp} label="Best pr." />
        <Ring v={s.seo} label="SEO" />
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: SP.s,
          flex: "1 1 280px",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: SP.s,
            flexWrap: "wrap",
          }}
        >
          <span style={{ ...T.meta, color: MUTED }}>Real users</span>
          {c.fieldOverall ? (
            <StatusPill tone={fieldTone(c.fieldOverall)}>{FIELD_WORD[c.fieldOverall] ?? c.fieldOverall}</StatusPill>
          ) : (
            <StatusPill tone="neutral">No data</StatusPill>
          )}
          <span style={{ display: "inline-flex", gap: 4 }}>
            {c.field
              .filter((m) => m.k === "lcp" || m.k === "inp" || m.k === "cls")
              .map((m) => (
                <span
                  key={m.k}
                  title={`${m.label} ${m.v} (real users, p75)`}
                  style={{
                    ...T.meta,
                    ...NUM,
                    fontWeight: 600,
                    color: BAND_TEXT[m.state],
                  }}
                >
                  {m.label} {m.v}
                </span>
              ))
              .reduce<ReactNode[]>(
                (a, x, i) =>
                  i
                    ? [
                        ...a,
                        <span key={`s${i}`} style={{ color: MUTED }}>
                          ·
                        </span>,
                        x,
                      ]
                    : [x],
                [],
              )}
          </span>
        </div>
        {dev === "mobile" && c.topOpportunities.length ? (
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={{ ...T.meta, color: MUTED }}>Biggest savings (Google estimate)</span>
            {c.topOpportunities.slice(0, 2).map((o) => (
              <span key={o.t} style={{ display: "flex", gap: SP.s, ...T.meta }}>
                <span style={{ flex: 1, minWidth: 0 }}>{o.t}</span>
                <span style={{ ...NUM, fontWeight: 700, whiteSpace: "nowrap" }}>{o.savings}</span>
              </span>
            ))}
          </div>
        ) : null}
        {c.note && (dev === "desktop" ? s.perf === null : /older domain/.test(c.note)) ? (
          <span style={{ ...T.meta, color: MUTED }}>{c.note}</span>
        ) : null}
      </div>
    </div>
  );
}

export default function SpeedPanel({ site }: { site: SiteView }) {
  const [dev, setDev] = useState<"mobile" | "desktop">("mobile");
  const [mode, setMode] = useState<"lab" | "field">("lab");
  const cards = site.scorecards;
  if (!cards.length) return null;
  const keys = mode === "lab" ? LAB_KEYS : FIELD_KEYS;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: GRID_GAP }}>
      <SectionHead title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="speed" size={24} />Loading speed</span>} sub="Google Lighthouse scores, home page. 90+ good, 50-89 needs work, under 50 poor.">
        <SegTabs
          label="Device"
          value={dev}
          onChange={setDev}
          options={[
            { key: "mobile", label: "Mobile" },
            { key: "desktop", label: "Desktop" },
          ]}
        />
      </SectionHead>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        {cards.map((c) => (
          <BrandSpeed key={c.brand} c={c} dev={dev} />
        ))}
      </div>
      <div
        style={sx(CARD, {
          padding: PANEL_PAD,
          display: "flex",
          flexDirection: "column",
          gap: SP.l,
          minWidth: 0,
        })}
      >
        <SectionHead
          title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="time" size={24} />Core Web Vitals, mobile home</span>}
          sub={mode === "lab" ? "Lab test: simulated mid-range phone on 4G" : "Real users, 75th percentile, last 28 days (Chrome UX Report)"}
        >
          <SegTabs
            label="Data"
            value={mode}
            onChange={setMode}
            options={[
              { key: "lab", label: "Lab test" },
              { key: "field", label: "Real users" },
            ]}
          />
        </SectionHead>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: SP.l,
            ...T.meta,
            color: MUTED,
          }}
        >
          {(["good", "ni", "poor"] as const).map((b) => (
            <span
              key={b}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: SP.s,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 16,
                  height: 8,
                  borderRadius: 4,
                  background: `${BAND[b]}66`,
                }}
              />
              {BAND_LABEL[b]}
            </span>
          ))}
          <span>Ringed logo = you</span>
        </div>
        {keys.map((k) => {
          const z = ZONES[k];
          const rows = cards
            .map((c) => ({
              c,
              m: (mode === "lab" ? c.lab : c.field).find((x) => x.k === k),
            }))
            .filter((x): x is { c: SiteScorecard; m: CwvMetric } => !!x.m && x.m.n !== null);
          const label = rows[0]?.m.label ?? k.toUpperCase();
          const missing = cards.filter((c) => !rows.some((r) => r.c.brand === c.brand));
          return (
            <div
              key={k}
              style={{
                display: "grid",
                gridTemplateColumns: "minmax(0, 1fr)",
                gap: SP.xs,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: SP.s,
                  flexWrap: "wrap",
                }}
              >
                <span style={{ ...T.small, fontWeight: 700 }}>{label}</span>
                <span style={{ ...T.meta, color: MUTED }}>{z.why}</span>
              </div>
              {rows.length ? (
                <ZoneTrack
                  good={z.good}
                  poor={z.poor}
                  max={z.max}
                  marks={rows.map((r) => ({
                    key: r.c.brand,
                    v: r.m.n!,
                    label: `${r.c.short}: ${r.m.v}`,
                    me: r.c.me,
                    color: r.c.color,
                    logo: r.c.logo,
                  }))}
                />
              ) : null}
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px" }}>
                {rows.map((r) => (
                  <span
                    key={r.c.brand}
                    style={{
                      ...T.meta,
                      ...NUM,
                      display: "inline-flex",
                      gap: 4,
                      fontWeight: r.c.me ? 700 : 500,
                    }}
                  >
                    <span style={{ color: r.c.me ? INK : MUTED }}>{r.c.short}</span>
                    <span style={{ color: BAND_TEXT[r.m.state], fontWeight: 700 }}>{r.m.v}</span>
                  </span>
                ))}
                {missing.length ? <span style={{ ...T.meta, color: MUTED }}>No data: {missing.map((m) => m.short).join(", ")}</span> : null}
              </div>
            </div>
          );
        })}
        <span style={{ ...T.meta, color: MUTED }}>{site.method.cwv}</span>
      </div>
    </section>
  );
}
