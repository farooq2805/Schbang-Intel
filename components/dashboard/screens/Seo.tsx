"use client";

/**
 * SEO & search (Search stage), as an audit section (docs/redesign/v3-premium-spec.md 6.4): what we audited, the
 * verdict, the scoreline, what we found, the outliers and what we recommend, from d.screens.seo
 * (lib/insights/audit.ts). The earlier evidence blocks and every detail panel sit in Full data, closed.
 */
import { useState, type ReactNode } from "react";
import type { EvidenceView, SeoView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { AuditScreen } from "../audit/AuditScreen";
import { Part } from "../kit/AuditFrame";
import { MoreParts } from "../seo/MorePart";
import type { SectionIconName } from "../icons";
import { BG, MUTED, R, SP, T } from "../ui";
import KeywordMatrix from "../seo/KeywordMatrix";
import KeywordVolume, { KeywordNotes } from "../keywords/KeywordVolume";
import { BrandInterestPanel, BreakoutPanel, StatesPanel } from "../seo/TrendPanels";
import { LinkButton, PANEL, SMALL } from "../seo/parts";
import { BreakIn, IconHead, Leaderboard, SitesPanel, WhoRanks } from "../seo/WhoRanks";
import { DefendFacts, KeywordTiers, MissedSearches, OpenSearches, SearchShare, SeoEvidenceStyles } from "../seo/SeoEvidence";

function ContentIdeas({ paa }: { paa: SeoView["paa"] }) {
  const [more, setMore] = useState(false);
  const shown = more ? paa : paa.slice(0, 12);
  return (
    <section style={PANEL} aria-label="Content ideas from People also ask">
      <IconHead
        icon="help"
        title="Content ideas: questions Google shows"
        sub={`${paa.length} distinct “People also ask” questions across the keywords. Each is a page, FAQ block or reel that can answer it.`}
      />
      <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(300px, 100%), 1fr))", gap: SP.m }}>
        {shown.map((p, i) => (
          <li key={i} style={{ background: BG, borderRadius: R.m, padding: `${SP.m}px ${SP.l}px`, display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={{ ...T.body, fontWeight: 600 }}>{p.q}</span>
            <span style={SMALL}>from “{p.keyword}”</span>
          </li>
        ))}
      </ul>
      {paa.length > 12 ? (
        <LinkButton onClick={() => setMore(!more)} expanded={more}>
          {more ? "Show fewer" : `Show all ${paa.length} questions`}
        </LinkButton>
      ) : null}
    </section>
  );
}

/** How the numbers are made: the page-one method and the Keyword Planner notes, in one place. */
function Method({ d }: { d: ScreenProps["d"] }) {
  const s = d.seo && !d.seo.empty ? d.seo : null;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: SP.s }} aria-label="How these numbers are made">
      {s ? (
        <>
          <span style={{ ...T.small, color: "#4A4A4A", maxWidth: "80ch" }}>
            <b>Opportunity.</b> {s.method.opportunity}
          </span>
          <span style={{ ...T.small, color: "#4A4A4A", maxWidth: "80ch" }}>
            <b>Momentum.</b> {s.method.momentum}
          </span>
          <span style={{ ...T.small, color: "#4A4A4A", maxWidth: "80ch" }}>
            <b>Who owns a result.</b> {s.method.kinds}
          </span>
          <span style={{ ...T.small, color: "#4A4A4A", maxWidth: "80ch" }}>
            <b>Site and page types, and why a result may rank.</b> {s.ranking.method} The signals are what we can see on each result, not Google&apos;s stated reasons.
          </span>
          <span style={{ ...T.small, color: MUTED, maxWidth: "80ch" }}>
            <b>Source.</b> {s.sources} Rankings are one snapshot, not an average, and can differ by location and device.
          </span>
        </>
      ) : null}
      {d.kwTiers && !d.kwTiers.empty ? (
        <span style={{ ...T.small, color: "#4A4A4A", maxWidth: "80ch" }}>
          <b>Keyword tiers.</b> {d.kwTiers.method}
        </span>
      ) : null}
      <KeywordNotes kw={d.kw} />
    </section>
  );
}

const ICON: Record<string, SectionIconName> = {
  "seo.tiers": "search",
  "seo.missed": "search",
  "seo.trend": "chart",
  "seo.open": "discover",
  "seo.defend": "defend",
};

export default function SeoScreen({ d, go }: ScreenProps) {
  const [full, setFull] = useState(false);
  const v = d.screens?.seo;
  if (!v || v.empty) return <EmptyScreen stage="search" title="SEO & search" />;
  const s = d.seo && !d.seo.empty ? d.seo : null;
  const clientShort = d.client?.short || d.client?.name || "";
  const b = d.board;

  const body = (e: EvidenceView): ReactNode => {
    switch (e.id) {
      case "seo.tiers":
        return d.kwTiers && !d.kwTiers.empty ? <KeywordTiers kt={d.kwTiers} /> : null;
      case "seo.missed":
        return <MissedSearches dc={b.demandCapture} />;
      case "seo.trend":
        return <SearchShare ms={b.marketShare} />;
      case "seo.open":
        return b.whiteSpace ? <OpenSearches keywords={b.whiteSpace.keywords} /> : null;
      case "seo.defend":
        return <DefendFacts facts={(b.strengths ?? []).filter((f) => f.screen === "seo")} />;
      default:
        return null;
    }
  };

  // Full data: the evidence blocks, then each detail panel screens.ts lists; a name with no part is left out.
  const parts: Record<string, ReactNode> = {
    "Search demand, keyword by keyword": d.kw && !d.kw.empty ? <KeywordVolume d={d} go={go} /> : null,
    "Who ranks for your category, and why": s?.ranking.queries.length ? <WhoRanks rk={s.ranking} keywords={s.keywords} clientShort={clientShort} /> : null,
    "How the tracked brands rank": s?.ranking.leaders.length ? <Leaderboard rk={s.ranking} /> : null,
    "Sites that hold page one": s?.ranking.sites.length ? <SitesPanel rk={s.ranking} /> : null,
    "Where each brand shows up": s?.keywords.length ? <KeywordMatrix s={s} clientShort={clientShort} /> : null,
    "How to break in": s?.ranking.clusters.length ? <BreakIn rk={s.ranking} /> : null,
    "Breakout and rising searches": s?.breakouts.length ? <BreakoutPanel rows={s.breakouts} clientShort={clientShort} /> : null,
    "Where search is hottest": s?.trends.length ? <StatesPanel trends={s.trends} /> : null,
    "Brand search interest": s?.brandInterest ? <BrandInterestPanel bi={s.brandInterest} /> : null,
    "Content ideas": s?.paa.length ? <ContentIdeas paa={s.paa} /> : null,
    "How these numbers are made": <Method d={d} />,
  };
  const blocks = v.evidence.map((e) => ({ e, b: body(e) })).filter((x) => x.b);
  const more = v.more.filter((n) => parts[n]);
  const names = [...blocks.map((x) => x.e.claim.replace(/[.:;].*$/, "")), ...more];

  return (
    <>
      <SeoEvidenceStyles />
      <AuditScreen
        d={d}
        v={v}
        fullOpen={full}
        onFullToggle={setFull}
        fullItems={names}
        proof={
          b.marketShare.shareOfSearch.cells.length ? (
            <Part id="seo-proof" title="Searches for each brand's name, 12-month average">
              <SearchShare ms={b.marketShare} averageOnly />
            </Part>
          ) : null
        }
        full={
          <>
            <ul className="v3-toc v3-label">
              {names.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
            <EvidenceList>
              {blocks.map(({ e, b: node }) => (
                <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "chart"}>
                  {node}
                </Evidence>
              ))}
              <MoreParts names={more} parts={parts} />
            </EvidenceList>
          </>
        }
      />
    </>
  );
}
