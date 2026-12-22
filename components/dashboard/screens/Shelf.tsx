"use client";

/**
 * E-com & quick commerce screen: the digital shelf (d.shelf). Physical
 * availability online (Ehrenberg-Bass): who holds the first search results on
 * the quick-commerce apps and marketplaces, at what price per 100 g, with how
 * much social proof, and what Schbang would do about it. Read from ShelfView
 * only; the client is the `me` series.
 */
import type { ReactNode } from "react";
import type { ShelfView } from "@/lib/model/dashboard";
import { MoveCard } from "../kit";
import { PlatformLogo, SectionIcon, type SectionIconName } from "../icons";
import { CARDS_CSS, SeeFirst, StockGallery, VersusBoard } from "../shelf/cards";
import { VerdictPanel } from "../verdict/TabVerdict";
import {
  ChannelSplit,
  FirstThree,
  PresenceMatrix,
  PriceDots,
  RatingTotals,
  SHELF_CSS,
  ShareOfShelf,
  ShelfRivals,
  SocialProof,
} from "../shelf/charts";
import type { ScreenProps } from "../types";
import {
  Card,
  InsightGrid,
  LABEL,
  MUTED_ON_DARK,
  MUTED,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  SectionHead,
  StatTile,
  T,
} from "../ui";

export default function ShelfScreen({ d }: ScreenProps) {
  const s = d.shelf;
  if (!s || s.empty) {
    return (
      <div className={SCREEN_CLASS} style={SCREEN}>
        <Card style={{ ...T.body, color: MUTED }}>
          The e-commerce and quick-commerce shelf for this client is being captured by your Schbang team.
        </Card>
      </div>
    );
  }
  const seeFirst = s.seeFirst ?? [];
  const versus = s.versus ?? [];
  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <style>{SHELF_CSS + CARDS_CSS}</style>
      <Hero s={s} d={d} />

      {seeFirst.length ? (
        <section style={SECTION} aria-labelledby="sh-see">
          <SectionHead
            title={<Title id="sh-see" icon="attention">What shoppers see first</Title>}
            sub={`The top 3 products when a shopper searches each app from ${s.capturedLabel.split(":")[0]}`}
          />
          <SeeFirst rows={seeFirst} topN={s.topN} />
        </section>
      ) : null}

      {versus.length ? (
        <section style={SECTION} aria-labelledby="sh-vs">
          <SectionHead
            title={<Title id="sh-vs" icon="target">Your listing vs the #1 listing</Title>}
            sub="Your best-ranked product on each app against the product that holds #1. Where you hold #1, against the listing chasing you."
          />
          <VersusBoard rows={versus} queries={s.queries} topN={s.topN} />
        </section>
      ) : null}

      <section style={SECTION} aria-labelledby="sh-share">
        <SectionHead title={<Title id="sh-share" icon="chart">Share of shelf</Title>} sub={`Who fills the top ${s.topN} results when a shopper searches the category`} />
        <ShareOfShelf s={s} />
      </section>

      <section style={SECTION} aria-labelledby="sh-first3">
        <SectionHead title={<Title id="sh-first3" icon="rank">Who owns the top 3 slots</Title>} sub="All three searches at a glance, per app" />
        <FirstThree rows={s.first3} platforms={s.platforms} />
      </section>

      <section style={SECTION} aria-labelledby="sh-mx">
        <SectionHead title={<Title id="sh-mx" icon="store">Presence by platform</Title>} sub="Best rank and listings per brand, all searches. Not seen means not in the results captured, not that the brand is absent from the app." />
        <PresenceMatrix rows={s.coverage} platforms={s.platforms} />
      </section>

      <div className="si-sh-two">
        <section style={SECTION} aria-labelledby="sh-split">
          <SectionHead title={<Title id="sh-split" icon="delivery">Quick commerce vs e-commerce</Title>} sub="10-minute apps against next-day marketplaces" />
          <ChannelSplit rows={s.split} />
        </section>
        <section style={SECTION} aria-labelledby="sh-rivals">
          <SectionHead title={<Title id="sh-rivals" icon="attack">The shelf rivals you don&apos;t track</Title>} sub="Category incumbents holding the slots" />
          <ShelfRivals s={s} />
        </section>
      </div>

      <section style={SECTION} aria-labelledby="sh-price">
        <SectionHead title={<Title id="sh-price" icon="price">Price per 100 g and discount depth</Title>} sub="What a shopper pays for the same grams, and how much is discount" />
        <PriceDots rows={s.price} />
      </section>

      <section style={SECTION} aria-labelledby="sh-proof">
        <SectionHead title={<Title id="sh-proof" icon="rating">Social proof</Title>} sub="Ratings count is what a shopper reads next to rank" />
        <div className="si-sh-two">
          <SocialProof s={s} />
          <RatingTotals s={s} />
        </div>
      </section>

      <section style={SECTION} aria-labelledby="sh-stock">
        <SectionHead title={<Title id="sh-stock" icon="alert">Ranked but out of stock</Title>} sub="A ranked listing nobody can buy sends the order to the next slot" />
        <StockGallery rows={s.stock} />
      </section>

      {s.insights.length ? (
        <section style={SECTION} aria-labelledby="sh-ins">
          <SectionHead title={<Title id="sh-ins" icon="idea">What the shelf says</Title>} />
          <InsightGrid items={s.insights} />
        </section>
      ) : null}

      {s.moves.length ? (
        <section id="sh-moves-wrap" style={{ ...SECTION, scrollMarginTop: 80 }} aria-labelledby="sh-moves">
          <SectionHead title={<Title id="sh-moves" icon="move">Moves</Title>} sub="The gap, the step, the number it should move. Impact and effort are Schbang's judgement." />
          <div className="si-sh-moves">
            {s.moves.map((m, i) => (
              <MoveCard
                key={m.id}
                n={i + 1}
                title={m.title}
                team={[m.team, ...(m.alsoTeams ?? [])].join(" + ")}
                time={m.timeToImpact}
                proof={m.proof}
                gap={m.gap}
                do={m.do}
                outcome={m.outcome}
                impact={m.impact}
                effort={m.effort}
                impactBasis={m.impactBasis}
              />
            ))}
          </div>
        </section>
      ) : null}

      <Card pad={16} style={{ display: "flex", flexDirection: "column", gap: SP.xs, background: "#FAFAF8" }}>
        <span style={{ ...LABEL, display: "flex", alignItems: "center", gap: 6 }}>
          <SectionIcon name="info" size={14} />
          How to read this
        </span>
        <ul style={{ margin: 0, paddingLeft: 18, ...T.meta, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
          {s.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
          <li>Product photos are copies saved at capture from each listing, shown at small size for reference.</li>
        </ul>
        {s.source ? <span style={{ ...T.meta, color: MUTED }}>Source: {s.source}</span> : null}
      </Card>
    </div>
  );
}

function Title({ id, icon, children }: { id: string; icon: SectionIconName; children: ReactNode }) {
  return (
    <span id={id} style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
      <SectionIcon name={icon} size={20} />
      {children}
    </span>
  );
}

function Hero({ s, d }: { s: ShelfView; d: ScreenProps["d"] }) {
  const tv = d.tabs?.shelf;
  return (
    <VerdictPanel
      headline={tv?.headline || s.headline.title}
      sub={tv ? tv.sub : s.headline.body}
      tone={tv?.tone}
      meta={s.capturedLabel}
      moves={s.moves.length}
      movesHref="#sh-moves"
    >
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.s}px ${SP.m}px` }}>
        <span style={{ ...T.meta, color: MUTED_ON_DARK }}>Apps checked</span>
        {s.platforms.map((p) => (
          <span key={p.k} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px 4px 4px", borderRadius: R.pill, background: "rgba(255,255,255,0.08)", color: "#FFFFFF", ...T.meta, fontWeight: 600 }}>
            <PlatformLogo id={p.k} size={20} title="" />
            {p.label}
            <span style={{ color: MUTED_ON_DARK, fontWeight: 500 }}>{p.channel === "quick" ? "quick" : "e-com"}</span>
          </span>
        ))}
      </div>
      {s.tiles.length ? (
        <div className="si-tiles" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, calc(50% - 8px)), 1fr))", gap: SP.m }}>
          {s.tiles.map((t) => (
            <StatTile key={t.label} dark label={t.label} value={t.value} sub={t.sub} tone={t.tone === "neutral" ? undefined : t.tone} />
          ))}
        </div>
      ) : null}
    </VerdictPanel>
  );
}
