"use client";

/**
 * Website (Consider stage), on the screen template: the answer, the
 * scorecard, what to do (up to 3 actions), the evidence each action rests on,
 * then everything else closed in More detail. d.screens.web
 * (lib/insights/screens.ts) decides the answer, KPIs, actions, claim titles,
 * their order and the More detail list; this file only picks what draws each
 * block. Company financials are deliberately not shown. Where Meta ads send
 * people lives on the Ads screen.
 */
import { IconTile } from "../icons";
import type { ReactNode } from "react";
import type { EvidenceView, StatTile as StatTileView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { KpiRow } from "../kit/KpiRow";
import { MoreDetail } from "../kit/MoreDetail";
import { ScreenFrame } from "../kit/ScreenFrame";
import { WhatToDo } from "../kit/ActionCard";
import { MoreParts } from "../seo/MorePart";
import type { SectionIconName } from "../icons";
import { BAD, BG, GOOD, MUTED, R, SECTION, SP, StatGrid, StatTile, T } from "../ui";
import AuditTabs from "../site/AuditTabs";
import { SchemaGrid, TechMatrix } from "../site/Matrices";
import ShotWall from "../site/ShotWall";
import { H2HCards, SiteNotes } from "../site/SiteAudit";
import SpeedPanel from "../site/SpeedPanel";
import { FixTable, H2HTable, SchemaEvidence, WebEvidenceStyles } from "../site/WebEvidence";

/** Sub-line colours of the light stat tiles (status pair from the shared colour grammar). */
function tileSubColor(tone: StatTileView["tone"]): string | undefined {
  if (tone === "good") return GOOD;
  if (tone === "bad") return BAD;
  if (tone === "neutral") return MUTED;
  return undefined; // accent: StatTile's own tone colour
}

function Tiles({ tiles }: { tiles: StatTileView[] }) {
  if (!tiles.length) return null;
  return (
    <StatGrid min={200} className="si-tiles">
      {tiles.map((t, i) => (
        <StatTile key={`${t.l}-${i}`} label={t.l} value={t.v} sub={t.s} tone={t.tone} subColor={tileSubColor(t.tone)} />
      ))}
    </StatGrid>
  );
}

const ICON: Record<string, SectionIconName> = {
  "web.schema": "schema",
  "web.first-screen": "attention",
  "web.h2h": "leader",
};

export default function WebScreen({ d }: ScreenProps) {
  const v = d.screens?.web;
  if (!v || v.empty) return <EmptyScreen stage="consider" title="Website" />;
  const site = d.site && d.site.empty === false ? d.site : null;
  const web = d.web ?? { catalog: [], site: [], martech: [], domain: "" };
  const domain = web.domain || "the website";
  const deep = !!site?.deep && !site.deep.empty && site.deep.areas.length > 0;

  const body = (e: EvidenceView): ReactNode => {
    if (!site) return null;
    switch (e.id) {
      case "web.schema":
        return <SchemaEvidence m={site.schema} />;
      case "web.first-screen":
        return site.shots.length ? <ShotWall site={site} bare /> : null;
      case "web.h2h":
        return <H2HTable rows={site.h2h} />;
      default:
        return null;
    }
  };

  // The fixes already on the screen as actions are not repeated in the table.
  const onScreen = new Set(v.actions.map((a) => a.title));
  const otherFixes = site ? site.fixes.filter((f) => !onScreen.has(f.title)) : [];

  // More detail: each name screens.ts lists, with the part that renders it; a name with no part is left out.
  const parts: Record<string, ReactNode> = {
    "Head to head, front by front": site?.h2h.length ? <H2HCards rows={site.h2h} /> : null,
    // Shown in full on the screen (below What to do), not folded here.
    "The other website fixes": null,
    "SEO audit in four parts: schema, technical, on-page, off-page": deep && site ? <AuditTabs deep={site.deep} /> : null,
    "Technical SEO checks":
      !deep && site && (site.checks.rows.length || site.schema.rows.length) ? (
        <>
          <TechMatrix m={site.checks} />
          <SchemaGrid m={site.schema} />
        </>
      ) : null,
    "Loading speed and Core Web Vitals": site?.scorecards.length ? <SpeedPanel site={site} /> : null,
    Catalogue: web.catalog.length ? (
      <section style={SECTION} aria-label="Catalogue">
        <Tiles tiles={web.catalog} />
        {web.domain ? <span style={{ ...T.meta, color: MUTED }}>Source: {web.domain}, {d.client.asOfLabel}.</span> : null}
        {!site && web.site.length ? <Tiles tiles={web.site} /> : null}
      </section>
    ) : null,
    "Tools detected on the site": web.martech.length ? (
      <section style={SECTION} aria-label={`Tools detected on ${domain}`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, calc(50% - 8px)), 1fr))", gap: SP.m }}>
          {web.martech.map((m) => (
            <div key={m.name} style={{ background: BG, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
              <span style={T.title}>{m.name}</span>
              <span style={{ ...T.meta, color: MUTED }}>{m.role}</span>
            </div>
          ))}
        </div>
      </section>
    ) : null,
    "How the scores are made": site ? <SiteNotes site={site} /> : null,
  };
  const more = v.more.filter((n) => parts[n]);

  return (
    <ScreenFrame stage={v.stage} title={v.title} answer={v.answer} source={v.source}>
      <WebEvidenceStyles />
      <KpiRow kpis={v.kpis} clientShort={d.client?.short || d.client?.name || ""} />
      <WhatToDo actions={v.actions} />
      {otherFixes.length ? (
        <section id="web-backlog" aria-labelledby="web-backlog-head" className="si-k-card si-section" style={{ gap: "var(--sp-4)" }}>
          <div className="si-section-head" style={{ alignItems: "flex-start", flexWrap: "wrap" }}>
            <IconTile name="move" size={28} />
            <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 220px", minWidth: 0 }}>
              <h2 id="web-backlog-head" className="si-t-title">
                After these 3: {otherFixes.length} more website fixes
              </h2>
              <span className="si-t-meta si-muted">The full backlog from the audit below, so nothing found is left unused.</span>
            </div>
          </div>
          <FixTable fixes={otherFixes} />
        </section>
      ) : null}
      <EvidenceList>
        {v.evidence.map((e) => {
          const node = body(e);
          return node ? (
            <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "web"}>
              {node}
            </Evidence>
          ) : null;
        })}
        <MoreDetail items={more} id="web-more">
          <MoreParts names={more} parts={parts} />
        </MoreDetail>
      </EvidenceList>
    </ScreenFrame>
  );
}
