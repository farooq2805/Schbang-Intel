"use client";

/**
 * E-com & quick commerce screen: the digital shelf (d.shelf). Physical
 * availability online (Ehrenberg-Bass): who holds the first search results on
 * the quick-commerce apps and marketplaces, at what price per 100 g, with how
 * much social proof, and what Schbang would do about it. Read from ShelfView
 * only; the client is the `me` series.
 */
import type { Move, ShelfView } from "@/lib/model/dashboard";
import { askHref } from "../board/Board";
import { ActionCard } from "../kit";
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
  DarkPanel,
  HERO,
  HERO_CLASS,
  INK,
  InsightGrid,
  LABEL,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  ORANGE,
  Pill,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  SectionHead,
  StatTile,
  T,
  useTheme,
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
      <Hero s={s} />

      <section style={SECTION} aria-labelledby="sh-share">
        <SectionHead title={<span id="sh-share">Share of shelf</span>} sub={`Who fills the top ${s.topN} results when a shopper searches the category`} />
        <ShareOfShelf s={s} />
      </section>

      <section style={SECTION} aria-labelledby="sh-first3">
        <SectionHead title={<span id="sh-first3">Who owns the first 3 slots</span>} sub="The results a shopper sees without scrolling, per app and search" />
        <FirstThree rows={s.first3} platforms={s.platforms} />
      </section>

      <section style={SECTION} aria-labelledby="sh-mx">
        <SectionHead title={<span id="sh-mx">Presence by platform</span>} sub="Best rank and listings per brand, all searches" />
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
        <section style={SECTION} aria-labelledby="sh-moves">
          <SectionHead title={<span id="sh-moves">Moves for the shelf</span>} sub="What Schbang's quick-commerce and marketplace team would do next" />
          <div className="si-sh-moves">
            {s.moves.map((m, i) => (
              <MoveCard key={m.id} m={m} n={i + 1} client={d.client?.name ?? ""} />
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

function Hero({ s }: { s: ShelfView }) {
  const theme = useTheme();
  return (
    <DarkPanel>
      <div className="si-sh-hero">
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
          <span style={{ alignSelf: "flex-start", padding: "4px 12px", borderRadius: R.pill, background: theme.primary, color: INK, ...T.meta, fontWeight: 700 }}>
            Digital shelf · physical availability online
          </span>
          <h1 className={HERO_CLASS} style={{ ...HERO, textWrap: "balance" }}>
            {s.headline.title}
          </h1>
          <p style={{ margin: 0, ...T.body, color: "#D4D4D4", maxWidth: "56ch" }}>{s.headline.body}</p>
          <span style={{ ...T.meta, color: MUTED_ON_DARK }}>{s.capturedLabel}</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            {s.platforms.map((p) => (
              <span key={p.k} style={{ ...T.meta, fontWeight: 600, padding: "2px 10px", borderRadius: R.pill, border: "1px solid #3A3A3A", color: "#E5E5E5" }}>
                {p.label}
              </span>
            ))}
          </div>
        </div>
        <div className="si-sh-tiles">
          {s.tiles.map((t) => (
            <StatTile key={t.label} dark label={t.label} value={t.value} sub={t.sub} tone={t.tone === "neutral" ? undefined : t.tone} />
          ))}
        </div>
      </div>
    </DarkPanel>
  );
}

function MoveCard({ m, n, client }: { m: Move; n: number; client: string }) {
  return (
    <ActionCard
      n={n}
      title={m.title}
      impact={m.impact}
      effort={m.effort}
      badge={
        <span style={{ display: "inline-flex", gap: SP.s, flexWrap: "wrap" }}>
          <Pill style={{ background: "#E1F4EE", color: "#0B5A4A" }}>{m.team}</Pill>
          <Pill style={{ background: "#F2F2F2", color: INK }}>{m.timeToImpact}</Pill>
        </span>
      }
      why={
        <span style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span>{m.gap}</span>
          <span style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: SP.s }}>
            <span style={{ padding: `${SP.s}px ${SP.m}px`, borderRadius: R.s, background: "#F6F5F2", display: "flex", flexDirection: "column" }}>
              <span style={{ ...T.meta, color: MUTED }}>{m.proof.leader}</span>
              <b style={{ ...T.title, ...NUM, color: INK }}>{m.proof.them}</b>
            </span>
            <span style={{ padding: `${SP.s}px ${SP.m}px`, borderRadius: R.s, background: "#FFFBD6", display: "flex", flexDirection: "column" }}>
              <span style={{ ...T.meta, color: MUTED }}>You</span>
              <b style={{ ...T.title, ...NUM, color: INK }}>{m.proof.us}</b>
            </span>
          </span>
          <span style={{ ...T.meta, color: MUTED }}>{m.proof.label}</span>
        </span>
      }
      do={m.do}
      outcome={m.outcome}
      footer={
        <a
          href={askHref(client, m)}
          className="si-cta"
          style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: 44, padding: "0 16px", borderRadius: R.pill, background: ORANGE, color: INK, ...T.small, fontWeight: 600, textDecoration: "none" }}
        >
          Ask Schbang to run this
        </a>
      }
    />
  );
}
