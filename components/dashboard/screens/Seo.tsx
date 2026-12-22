"use client";

/**
 * SEO & search screen: Google page-one rankings, People also ask, related
 * searches and Google Trends for the client's category keywords
 * (Dashboard.seo, built by lib/insights/seo.ts). A thin renderer: every
 * number and sentence comes from the view model.
 */
import { useState } from "react";
import type { SeoView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { BG, Card, DarkPanel, H2, H3, HERO, HERO_CLASS, InsightGrid, MUTED, R, SCREEN, SCREEN_CLASS, SECTION, SP, StatGrid, StatTile, T } from "../ui";
import KeywordMatrix from "../seo/KeywordMatrix";
import KeywordVolume from "../keywords/KeywordVolume";
import { BrandInterestPanel, BreakoutPanel, StatesPanel } from "../seo/TrendPanels";
import { LinkButton, PANEL, SMALL, TWO_COL } from "../seo/parts";
import { BreakIn, IconHead, Leaderboard, SitesPanel, WhoRanks } from "../seo/WhoRanks";
import { SectionIcon } from "../icons";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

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

export default function SeoScreen({ d, go }: ScreenProps) {
  const s = d.seo;
  const clientShort = d.client?.short || d.client?.name || "";

  if (!s || s.empty) {
    return (
      <div style={SCREEN} className={SCREEN_CLASS}>
        <H2 title="SEO & search" sub="Google page-one rankings and Google Trends for the category" />
        <Card>
          <span style={{ ...T.body, color: MUTED }}>
            No search data yet. Add category keywords to this client in admin and run a refresh: the screen fills with page-one rankings, People also ask
            questions and Google Trends for each keyword.
          </span>
        </Card>
        <KeywordVolume d={d} go={go} />
      </div>
    );
  }

  return (
    <div style={SCREEN} className={SCREEN_CLASS}>
      {(() => {
        const stats = s.stats.length ? (
          <StatGrid>
            {s.stats.map((t, i) => (
              <StatTile key={i} dark label={t.l} value={t.v} sub={t.s} tone={t.tone} />
            ))}
          </StatGrid>
        ) : null;
        const when = `Google ${s.keywords.length ? "page one" : "Trends"}, ${s.asOfLabel}`;
        // One dark answer per tab: with a tab verdict the stats join it and the page-one headline becomes a section heading.
        return d.tabs?.seo ? (
          <>
            <TabVerdict d={d} tab="seo">
              {stats}
            </TabVerdict>
            <H2 title={s.headline.title} sub={[s.headline.body, when].filter(Boolean).join(" ")} />
          </>
        ) : (
          <DarkPanel>
            <div style={{ display: "flex", flexDirection: "column", gap: SP.m, maxWidth: 680 }}>
              <p className={HERO_CLASS} style={{ ...HERO, textWrap: "balance" }}>
                {s.headline.title}
              </p>
              {s.headline.body ? <p style={{ margin: 0, fontSize: 16, lineHeight: "24px", color: "#D4D4D4", maxWidth: "60ch" }}>{s.headline.body}</p> : null}
              <span style={{ ...T.meta, color: "#A3A3A3" }}>{when}</span>
            </div>
            {stats}
          </DarkPanel>
        );
      })()}

      <KeywordVolume d={d} go={go} />

      {s.insights.length ? <InsightGrid items={s.insights} /> : null}

      {s.ranking.queries.length ? <WhoRanks rk={s.ranking} keywords={s.keywords} clientShort={clientShort} /> : null}

      {s.ranking.queries.length ? (
        <>
          <Leaderboard rk={s.ranking} />
          <SitesPanel rk={s.ranking} />
        </>
      ) : null}

      {s.keywords.length ? <KeywordMatrix s={s} clientShort={clientShort} /> : null}

      {s.ranking.clusters.length ? <BreakIn rk={s.ranking} /> : null}

      {s.breakouts.length || s.trends.length ? (
        <div style={TWO_COL}>
          {s.breakouts.length ? <BreakoutPanel rows={s.breakouts} clientShort={clientShort} /> : null}
          {s.trends.length ? <StatesPanel trends={s.trends} /> : null}
        </div>
      ) : null}

      {s.brandInterest ? <BrandInterestPanel bi={s.brandInterest} /> : null}

      {s.paa.length ? <ContentIdeas paa={s.paa} /> : null}

      <section style={SECTION} aria-label="How these numbers are made">
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.s, background: "transparent" }}>
          <H3 style={{ display: "flex", alignItems: "center", gap: SP.s }}>
            <SectionIcon name="info" size={20} />
            How to read this screen
          </H3>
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
            <b>Source.</b> {s.sources} Rankings are one snapshot, not an average, and can differ by location and device. Google does not give search volumes here.
          </span>
        </Card>
      </section>
      <TabMoves d={d} tab="seo" />
    </div>
  );
}
