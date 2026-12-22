"use client";

/**
 * E-com & quick commerce screen: the digital shelf (d.shelf). Physical
 * availability online (Ehrenberg-Bass): who holds the first search results on
 * the quick-commerce apps and marketplaces, at what price per 100 g, with how
 * much social proof, and what Schbang would do about it. Read from ShelfView
 * only; the client is the `me` series.
 */
import type { ShelfView } from "@/lib/model/dashboard";
import { MoveCard, askHref } from "../kit";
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
  StockFlags,
} from "../shelf/charts";
import type { ScreenProps } from "../types";
import {
  Card,
  InsightGrid,
  LABEL,
  MUTED,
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
  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <style>{SHELF_CSS}</style>
      <Hero s={s} d={d} />

      <section style={SECTION} aria-labelledby="sh-share">
        <SectionHead title={<span id="sh-share">Share of shelf</span>} sub={`Who fills the top ${s.topN} results when a shopper searches the category`} />
        <ShareOfShelf s={s} />
      </section>

      <section style={SECTION} aria-labelledby="sh-first3">
        <SectionHead title={<span id="sh-first3">Who owns the top 3 slots</span>} sub="The results a shopper sees without scrolling, per app and search" />
        <FirstThree rows={s.first3} platforms={s.platforms} />
      </section>

      <section style={SECTION} aria-labelledby="sh-mx">
        <SectionHead title={<span id="sh-mx">Presence by platform</span>} sub="Best rank and listings per brand, all searches. Not seen means not in the results captured, not that the brand is absent from the app." />
        <PresenceMatrix rows={s.coverage} platforms={s.platforms} />
      </section>

      <div className="si-sh-two">
        <section style={SECTION} aria-labelledby="sh-split">
          <SectionHead title={<span id="sh-split">Quick commerce vs e-commerce</span>} sub="10-minute apps against next-day marketplaces" />
          <ChannelSplit rows={s.split} />
        </section>
        <section style={SECTION} aria-labelledby="sh-rivals">
          <SectionHead title={<span id="sh-rivals">The shelf rivals you don&apos;t track</span>} sub="Category incumbents holding the slots" />
          <ShelfRivals s={s} />
        </section>
      </div>

      <section style={SECTION} aria-labelledby="sh-price">
        <SectionHead title={<span id="sh-price">Price per 100 g and discount depth</span>} sub="What a shopper pays for the same grams, and how much is discount" />
        <PriceDots rows={s.price} />
      </section>

      <section style={SECTION} aria-labelledby="sh-proof">
        <SectionHead title={<span id="sh-proof">Social proof</span>} sub="Ratings count is what a shopper reads next to rank" />
        <div className="si-sh-two">
          <SocialProof s={s} />
          <RatingTotals s={s} />
        </div>
      </section>

      <section style={SECTION} aria-labelledby="sh-stock">
        <SectionHead title={<span id="sh-stock">Availability</span>} sub="A ranked listing nobody can buy sends the order to the next slot" />
        <StockFlags rows={s.stock} />
      </section>

      {s.insights.length ? (
        <section style={SECTION} aria-labelledby="sh-ins">
          <SectionHead title={<span id="sh-ins">What the shelf says</span>} />
          <InsightGrid items={s.insights} />
        </section>
      ) : null}

      {s.moves.length ? (
        <section id="sh-moves-wrap" style={{ ...SECTION, scrollMarginTop: 80 }} aria-labelledby="sh-moves">
          <SectionHead title={<span id="sh-moves">Moves</span>} sub="The gap, the step, the number it should move. Impact and effort are Schbang's judgement; each brief opens an email to your Schbang team with the move filled in." />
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
                nextStep={m.nextStep}
                ask={askHref(d.client?.name ?? "", m)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <Card pad={16} style={{ display: "flex", flexDirection: "column", gap: SP.xs, background: "#FAFAF8" }}>
        <span style={LABEL}>How to read this</span>
        <ul style={{ margin: 0, paddingLeft: 18, ...T.meta, color: MUTED, display: "flex", flexDirection: "column", gap: 2 }}>
          {s.notes.map((n, i) => (
            <li key={i}>{n}</li>
          ))}
        </ul>
        {s.source ? <span style={{ ...T.meta, color: MUTED }}>Source: {s.source}</span> : null}
      </Card>
    </div>
  );
}

function Hero({ s, d }: { s: ShelfView; d: ScreenProps["d"] }) {
  const tv = d.tabs?.shelf;
  const apps = s.platforms.map((p) => p.label);
  return (
    <VerdictPanel
      headline={tv?.headline || s.headline.title}
      sub={tv ? tv.sub : s.headline.body}
      tone={tv?.tone}
      meta={[s.capturedLabel, apps.length ? `Apps checked: ${apps.join(", ")}.` : ""].filter(Boolean).join(". ").replace(/\.\./g, ".")}
      moves={s.moves.length}
      movesHref="#sh-moves"
    >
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
