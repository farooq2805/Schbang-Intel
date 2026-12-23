"use client";

/**
 * Website audit parts for the Website screen's More detail, from `d.site`
 * (SiteView): the head-to-head cards (what rivals do better / what you do
 * better) and the notes on how the scores are made. The actions and the
 * fix table live on the screen itself. Expert-review dimensions are
 * labelled as estimates everywhere they appear.
 */
import { useState } from "react";
import type { SiteH2H, SiteView } from "@/lib/model/dashboard";
import { BAD, BORDER, BrandLogo, CARD, GOOD, GRID_GAP, INK, MUTED, NUM, SECTION, SP, T, sx, useTheme } from "../ui";
import { SectionIcon, type SectionIconName } from "../icons";
import { SourceBadge, StatusPill } from "./parts";

const DIM_ICON: Record<SiteH2H["k"], SectionIconName> = { speed: "speed", search: "search", plp: "product", ux: "layers", tech: "technical", schema: "schema" };

const VERDICT: Record<SiteH2H["verdict"], { t: string; tone: "good" | "warn" | "bad" | "neutral" }> = {
  ahead: { t: "You lead", tone: "good" },
  level: { t: "Level", tone: "warn" },
  behind: { t: "You trail", tone: "bad" },
  na: { t: "n/a", tone: "neutral" },
};

function H2HCard({ h }: { h: SiteH2H }) {
  const theme = useTheme();
  const [more, setMore] = useState(false);
  const v = VERDICT[h.verdict];
  const they = more ? h.theyBetter : h.theyBetter.slice(0, 2);
  const we = more ? h.weBetter : h.weBetter.slice(0, 2);
  const hidden = h.theyBetter.length + h.weBetter.length - they.length - we.length;
  const best = Math.max(...h.rows.map((r) => r.score ?? -1));
  return (
    <article style={sx(CARD, { padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 })}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
        <SectionIcon name={DIM_ICON[h.k]} size={20} />
        <h3 style={{ ...T.title, margin: 0 }}>{h.label}</h3>
        <StatusPill tone={v.tone}>{v.t}</StatusPill>
        <span style={{ flex: 1 }} />
        <SourceBadge source={h.source} label={h.source === "estimate" ? "Expert estimate" : "Measured"} />
      </div>
      {h.measures ? <span style={{ ...T.meta, color: MUTED }}>Score: {h.measures}.</span> : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {h.rows.map((r) => (
          <div key={r.brand} style={{ display: "grid", gridTemplateColumns: "20px minmax(64px, 96px) 1fr 52px", alignItems: "center", gap: SP.s }}>
            <BrandLogo src={r.logo} size={20} />
            <span
              style={{
                ...T.meta,
                fontWeight: r.me ? 700 : 500,
                color: r.me ? INK : MUTED,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {r.short}
            </span>
            <span style={{ height: 10, borderRadius: 5, background: "#F2F2F2", overflow: "hidden", display: "block" }}>
              {r.score !== null ? (
                <span
                  style={{
                    display: "block",
                    height: 10,
                    width: r.w,
                    borderRadius: 5,
                    background: r.me ? theme.primary : r.score === best ? "#4A4A4A" : "#BDBDBD",
                    boxShadow: r.me ? `inset 0 0 0 1px ${INK}` : undefined,
                  }}
                />
              ) : null}
            </span>
            <span style={{ ...T.meta, ...NUM, fontWeight: 700, textAlign: "right", color: r.score === null ? MUTED : INK }}>{r.label}</span>
          </div>
        ))}
      </div>
      {they.length || we.length ? (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
            gap: SP.s,
            borderTop: `1px solid ${BORDER}`,
            paddingTop: SP.m,
          }}
        >
          {they.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
              <span style={{ ...T.meta, fontWeight: 700, color: BAD }}>They do better</span>
              {they.map((x, i) => (
                <span key={i} style={{ ...T.meta, color: "#3A3A3A" }}>
                  <b style={{ color: INK }}>{x.short}</b> {x.t}
                </span>
              ))}
            </div>
          ) : null}
          {we.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
              <span style={{ ...T.meta, fontWeight: 700, color: GOOD }}>You do better</span>
              {we.map((x, i) => (
                <span key={i} style={{ ...T.meta, color: "#3A3A3A" }}>
                  {x.t}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {hidden > 0 || more ? (
        <button
          type="button"
          onClick={() => setMore(!more)}
          aria-expanded={more}
          className="si-tap"
          style={{
            alignSelf: "flex-start",
            background: "none",
            border: "none",
            padding: "6px 0",
            marginTop: -6,
            cursor: "pointer",
            ...T.meta,
            fontWeight: 600,
            color: INK,
            textDecoration: "underline",
            fontFamily: "inherit",
          }}
        >
          {more ? "Show less" : `${hidden} more`}
        </button>
      ) : null}
    </article>
  );
}

/** "Head to head, front by front" (Website More detail): every brand's score per front, and what each side does better. */
export function H2HCards({ rows }: { rows: SiteH2H[] }) {
  if (!rows.length) return null;
  return (
    <section style={SECTION} aria-label="Head to head, front by front">
      <span style={{ ...T.meta, color: MUTED }}>
        Score 0-100 per front. Measured = from Google and page code; expert estimate = judged from the screenshots. On Technical SEO and Schema your score counts only the checks both you and the leading rival could be read on.
      </span>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(330px, 100%), 1fr))", gap: GRID_GAP }}>
        {rows.map((h) => (
          <H2HCard key={h.k} h={h} />
        ))}
      </div>
    </section>
  );
}

/** How the scores are made, and the audit's own notes. */
export function SiteNotes({ site }: { site: SiteView }) {
  if (!site.notes.length && !site.source) return null;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: SP.xs, ...T.meta, color: MUTED }} aria-label="How the scores are made">
      {site.notes.map((n, i) => (
        <span key={i}>{n}</span>
      ))}
      <span>
        {site.method.scores} {site.method.checks} {site.method.estimate}
      </span>
      {site.source ? <span>Source: {site.source}.</span> : null}
    </section>
  );
}
