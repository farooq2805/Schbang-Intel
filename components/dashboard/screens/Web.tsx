"use client";

/**
 * Website (Consider stage), as an audit section (docs/redesign/v3-premium-spec.md 6.6): what we audited, the
 * verdict, the scoreline, what we found (with the page shots), what we recommend, and one proof visual: your first
 * screen on mobile next to a rival's that passes. No outlier strip (one site per brand). Full data, closed, holds
 * the web team's fix list, the head-to-head, the four-part audit, speed, catalogue and tools. Company financials
 * are deliberately not shown.
 */
import { useState, type ReactNode } from "react";
import type { EvidenceView, Exemplar, StatTile as StatTileView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { AuditScreen } from "../audit/AuditScreen";
import { Part } from "../kit/AuditFrame";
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

/** Plain words for the head-to-head's areas ("fronts" stays off the surface). */
const plain = (s: string) =>
  s
    .replace(/\bfront by front\b/g, "area by area")
    .replace(/\bfronts\b/g, "areas")
    .replace(/\bfront\b/g, "area")
    .replace(/,? like for like\b/g, "")
    .replace(/\bon schema\b/g, "on product details Google can read")
    .replace(/\bschema score\b/gi, "product details score");

/** The one proof visual: your first screen on mobile next to a rival's that passes, at a size you can read. */
function FirstScreens({ shots }: { shots: Exemplar[] }) {
  const [mine, theirs] = [shots.find((s) => s.me), shots.find((s) => !s.me)];
  if (!mine?.img || !theirs?.img) return null;
  return (
    <Part id="web-proof" title={`Your first screen on mobile, next to ${theirs.brand}'s`}>
      <ul className="v3-side">
        {[mine, theirs].map((e) => (
          <li key={e.id} data-me={e.me ? "true" : undefined}>
            <a href={e.link ?? undefined} target="_blank" rel="noopener noreferrer" data-exemplar-id={e.id}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={e.img!} alt={`${e.brand}: ${e.title}, first screen`} loading="lazy" decoding="async" width={240} height={480} />
            </a>
            <span className="v3-label" style={{ color: "var(--ink)" }}>
              <span className="v3-strong">{e.me ? "Yours" : e.brand}</span> · {e.num}
            </span>
          </li>
        ))}
      </ul>
    </Part>
  );
}

/** The web team's list, with a button that copies it as plain text. */
function WebTeamList({ fixes }: { fixes: NonNullable<ScreenProps["d"]["site"]>["fixes"] }) {
  const [done, setDone] = useState(false);
  const text = fixes.map((f, i) => `${i + 1}. ${f.title}: ${f.do}`).join("\n");
  return (
    <section style={SECTION} aria-label="For your web team">
      <button
        type="button"
        className="v3-link"
        onClick={() => {
          void navigator.clipboard?.writeText(text).then(() => setDone(true));
        }}
      >
        {done ? "Copied" : "Copy as list"}
      </button>
      <FixTable fixes={fixes} />
    </section>
  );
}

export default function WebScreen({ d }: ScreenProps) {
  const [full, setFull] = useState(false);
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

  // The fixes already recommended on the screen are not repeated in the web team's list.
  const onScreen = new Set((v.recommendations ?? v.actions).map((a) => a.title));
  const otherFixes = site ? site.fixes.filter((f) => !onScreen.has(f.title)) : [];
  const teamName = otherFixes.length ? `For your web team: ${otherFixes.length} more fixes` : "";

  // Full data: each name screens.ts lists, with the part that renders it; a name with no part is left out.
  const parts: Record<string, ReactNode> = {
    ...(teamName ? { [teamName]: <WebTeamList fixes={otherFixes} /> } : {}),
    "Head to head, front by front": site?.h2h.length ? <H2HCards rows={site.h2h} /> : null,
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
  const more = [...(teamName ? [teamName] : []), ...v.more.filter((n) => parts[n])];
  const blocks = v.evidence.map((e) => ({ e: { ...e, claim: plain(e.claim) }, b: body(e) })).filter((x) => x.b);
  const names = [...more.slice(0, 1), ...blocks.map((x) => x.e.claim.replace(/[.:;].*$/, "")), ...more.slice(1)].map(plain);
  const shots = (v.findings ?? []).find((f) => f.exemplars.some((e) => e.kind === "site-shot") && f.exemplars.length > 1)?.exemplars ?? [];
  const pair = [shots.find((e) => e.me), shots.find((e) => !e.me)];
  const proofPair = pair[0]?.img && pair[1]?.img ? (pair as Exemplar[]) : null;

  return (
    <>
      <WebEvidenceStyles />
      <AuditScreen
        d={d}
        v={v}
        fullOpen={full}
        onFullToggle={setFull}
        fullItems={names}
        proof={<FirstScreens shots={shots} />}
        proofShows={proofPair ? { ids: proofPair.map((e) => e.id), anchor: "web-proof", label: `See yours next to ${proofPair[1].brand}'s, below` } : undefined}
        full={
          <>
            <ul className="v3-toc v3-label">
              {names.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <EvidenceList>
              {blocks.map(({ e, b }) => (
                <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "web"}>
                  {b}
                </Evidence>
              ))}
              <MoreParts names={more} parts={parts} labels={plain} />
            </EvidenceList>
          </>
        }
      />
    </>
  );
}
