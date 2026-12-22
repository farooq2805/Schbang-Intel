"use client";

/**
 * Website audit on the Web screen, from `d.site` (SiteView): verdict hero,
 * head-to-head scorecard (what rivals do better / what you do better),
 * ranked prescriptive fixes, screenshot wall, Lighthouse + Core Web Vitals,
 * technical SEO and schema matrices. Expert-review dimensions are labelled
 * as estimates everywhere they appear.
 */
import { useState } from "react";
import type { Fix, SiteH2H, SiteView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { ActionCard } from "../kit";
import {
  BAD,
  BORDER,
  BrandLogo,
  Button,
  CARD,
  DarkPanel,
  GOOD,
  GRID_GAP,
  HERO,
  HERO_CLASS,
  INK,
  MUTED,
  NUM,
  SECTION,
  SP,
  SectionHead,
  StatGrid,
  StatTile,
  T,
  sx,
  useTheme,
} from "../ui";
import { SectionIcon, type SectionIconName } from "../icons";
import AuditTabs from "./AuditTabs";
import { SchemaGrid, TechMatrix } from "./Matrices";
import ShotWall from "./ShotWall";
import SpeedPanel from "./SpeedPanel";
import { SourceBadge, StatusPill } from "./parts";

export interface SiteAuditProps {
  d: ScreenProps["d"];
  open?: ScreenProps["open"];
}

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

function FixCard({ f, i }: { f: Fix; i: number }) {
  return (
    <ActionCard
      n={i + 1}
      title={f.title}
      why={f.evidence}
      proof={f.proof}
      do={f.do}
      outcome={f.outcome}
      impact={f.impact}
      effort={f.effort}
      badge={<SourceBadge source={f.source} label={f.source === "estimate" ? "Expert estimate" : "Measured"} />}
    />
  );
}

function Fixes({ fixes, more }: { fixes: Fix[]; more: boolean }) {
  const [all, setAll] = useState(false);
  if (!fixes.length) return null;
  const shown = all ? fixes : fixes.slice(0, 6);
  return (
    <section style={SECTION}>
      <SectionHead
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
            <SectionIcon name="layers" size={24} />
            {more ? "More page experience fixes" : "Page experience fixes"}
          </span>
        }
        sub={`From the screenshot review above: site search, product listing and first screen. Ranked by impact, then effort.${more ? " The first ones are in Moves at the end of this tab." : ""} Schbang judgement, labelled as such.`}
      >
        {fixes.length > 6 ? (
          <Button light onClick={() => setAll(!all)} ariaExpanded={all}>
            {all ? "Show top 6" : `Show all ${fixes.length}`}
          </Button>
        ) : null}
      </SectionHead>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))", gap: SP.m }}>
        {shown.map((f, i) => (
          <FixCard key={`${f.title}-${i}`} f={f} i={i} />
        ))}
      </div>
    </section>
  );
}

function Hero({ site }: { site: SiteView }) {
  return (
    <DarkPanel>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.m, maxWidth: 760 }}>
        <p className={HERO_CLASS} style={HERO}>
          {site.headline.title}
        </p>
        {site.headline.body ? <p style={{ margin: 0, fontSize: 16, lineHeight: "24px", color: "#D4D4D4" }}>{site.headline.body}</p> : null}
      </div>
      <StatGrid min={170}>
        {site.stats.map((s) => (
          <StatTile key={s.l} label={s.l} value={s.v} sub={s.s} tone={s.tone} dark />
        ))}
      </StatGrid>
    </DarkPanel>
  );
}

/** The site's KPI tiles, for the tab's verdict panel (so the tab has one dark answer, not two). */
export function SiteStats({ site }: { site: SiteView }) {
  if (!site.stats.length) return null;
  return (
    <StatGrid min={170} className="si-tiles">
      {site.stats.map((s) => (
        <StatTile key={s.l} label={s.l} value={s.v} sub={s.s} tone={s.tone} dark />
      ))}
    </StatGrid>
  );
}

export default function SiteAudit({ d }: SiteAuditProps) {
  const site = d.site;
  if (!site || site.empty !== false) return null;
  const v = d.tabs?.web;
  // With a tab verdict the stats sit in it (Web.tsx) and the site headline becomes a plain section heading.
  const merged = !!v;
  const inMoves = new Set((v?.moves ?? []).map((m) => m.title));
  // Speed, technical, on-page and schema fixes live in the four-part audit; this list keeps the screenshot-review ones.
  const hasDeep = site.deep && !site.deep.empty;
  const ux = site.fixes.filter((f) => !hasDeep || f.area === "ux");
  const fixes = ux.filter((f) => !inMoves.has(f.title));
  const sameHead = merged && v?.headline.trim() === site.headline.title.trim();
  return (
    <>
      {merged ? (
        sameHead ? null : <SectionHead title={site.headline.title} sub={site.headline.body || undefined} />
      ) : (
        <Hero site={site} />
      )}
      {site.h2h.length ? (
        <section style={SECTION}>
          <SectionHead
            title={
              <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
                <SectionIcon name="leader" size={24} />
                Head to head: who does it better
              </span>
            }
            sub="Score 0-100 per dimension. Measured = from Google and page code; expert estimate = judged from the screenshots below. On Technical SEO and Schema your score counts only the checks both you and the leading rival could be read on, as in the audit tabs."
          />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(330px, 100%), 1fr))", gap: GRID_GAP }}>
            {site.h2h.map((h) => (
              <H2HCard key={h.k} h={h} />
            ))}
          </div>
        </section>
      ) : null}
      {hasDeep ? <AuditTabs deep={site.deep} /> : null}
      <ShotWall site={site} />
      <Fixes fixes={fixes} more={fixes.length < ux.length} />
      <SpeedPanel site={site} />
      {hasDeep ? null : (
        <>
          <TechMatrix m={site.checks} />
          <SchemaGrid m={site.schema} />
        </>
      )}
      {site.notes.length || site.source ? (
        <section style={{ display: "flex", flexDirection: "column", gap: SP.xs, ...T.meta, color: MUTED }}>
          {site.notes.map((n, i) => (
            <span key={i}>{n}</span>
          ))}
          <span>
            {site.method.scores} {site.method.checks} {site.method.estimate}
          </span>
          {site.source ? <span>Source: {site.source}.</span> : null}
        </section>
      ) : null}
    </>
  );
}
