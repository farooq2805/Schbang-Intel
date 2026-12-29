"use client";

/**
 * E-com & quick commerce (Buy stage), as an audit section (docs/redesign/v3-premium-spec.md 6.8): what we
 * audited, the verdict, the scoreline, what we found (with the listings themselves), the outliers and what we
 * recommend, from d.screens.shelf (lib/insights/audit.ts). Full data, closed, holds the evidence blocks and every
 * shelf table; the charts read d.shelf. The client is the `me` series.
 */
import { useState, type ReactNode } from "react";
import { SCREEN_TITLES, type EvidenceView, type ShelfView } from "@/lib/model/dashboard";
import type { SectionIconName } from "../icons";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { AuditScreen } from "../audit/AuditScreen";
import { CARDS_CSS, SeeFirst, StockGallery, VersusBoard, VersusTable } from "../shelf/cards";
import { ChannelSplit, FirstThree, PresenceMatrix, PriceDots, RatingTotals, SHELF_CSS, ShareOfShelf, ShelfRivals, SocialProof } from "../shelf/charts";
import type { ScreenProps } from "../types";

/** The tab buttons in ui.tsx are 13 px; on a stage screen they take the body size (4 sizes per screen). */
const SCREEN_CSS = `
.si-scr-shelf .si-seg{font-size:var(--fs-body) !important;line-height:var(--lh-body) !important}
.si-scr-shelf .si-more-sec{display:flex;flex-direction:column;gap:var(--sp-3)}
.si-scr-shelf .si-more-sec + .si-more-sec{padding-top:var(--gap-blocks);border-top:1px solid var(--border)}
.si-scr-shelf .si-more-sec h3{margin:0}
`;

const ICON: Record<string, SectionIconName> = {
  "shelf.stock": "alert",
  "shelf.by-search": "shelf",
  "shelf.ratings": "rating",
  "shelf.price": "price",
};

/** The search the client is strongest on (the price insight is about it). */
function strongQuery(s: ShelfView): string | undefined {
  return [...s.byQuery].sort((a, b) => b.clientShare - a.clientShare)[0]?.k;
}

function body(e: EvidenceView, s: ShelfView): ReactNode {
  switch (e.id) {
    case "shelf.stock":
      return <StockGallery rows={s.stock} />;
    case "shelf.by-search":
      return <ShareOfShelf s={s} initialBy="query" />;
    case "shelf.ratings":
      return s.versus?.length ? <VersusTable rows={s.versus} queries={s.queries} /> : <SocialProof s={s} />;
    case "shelf.price":
      return <PriceDots rows={s.price} initial={strongQuery(s)} />;
    default:
      return null;
  }
}

function MoreSec({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="si-more-sec" aria-label={title}>
      <h3 className="si-t-title">{title}</h3>
      {children}
    </section>
  );
}

export default function ShelfScreen({ d }: ScreenProps) {
  const [full, setFull] = useState(false);
  const v = d.screens?.shelf;
  const s = d.shelf;
  if (!v || v.empty || !s || s.empty) return <EmptyScreen stage="buy" title={SCREEN_TITLES.shelf} />;
  const has = (name: string) => v.more.includes(name);
  const names = [...v.evidence.map((e) => e.claim.replace(/[.:;].*$/, "")), ...v.more];
  return (
    <div className="si-scr-shelf">
      <style>{SHELF_CSS + CARDS_CSS + SCREEN_CSS}</style>
      <AuditScreen
        d={d}
        v={v}
        fullOpen={full}
        onFullToggle={setFull}
        fullItems={names}
        full={
        <EvidenceList>
          <ul className="v3-toc v3-label">
            {names.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          {v.evidence.map((e) => (
            <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "chart"}>
              {body(e, s)}
            </Evidence>
          ))}
          <>
          {has("What shoppers see first") && s.seeFirst?.length ? (
            <MoreSec title="What shoppers see first">
              <SeeFirst rows={s.seeFirst} topN={s.topN} />
            </MoreSec>
          ) : null}
          {has("Who owns the top 3 slots") && s.first3.length ? (
            <MoreSec title="Who owns the top 3 slots">
              <FirstThree rows={s.first3} platforms={s.platforms} />
            </MoreSec>
          ) : null}
          {has("Most-rated listings and ratings by brand") ? (
            <MoreSec title="Most-rated listings and ratings by brand">
              <div className="si-sh-two">
                <SocialProof s={s} />
                <RatingTotals s={s} />
              </div>
            </MoreSec>
          ) : null}
          {has("Your listing vs the #1 listing, every app") && s.versus?.length ? (
            <MoreSec title="Your listing vs the #1 listing, every app">
              <VersusBoard rows={s.versus} queries={s.queries} topN={s.topN} />
            </MoreSec>
          ) : null}
          {has("Presence by platform") ? (
            <MoreSec title="Presence by platform">
              <span className="si-t-meta si-muted">Best rank and listings per brand, all searches. Not seen means not in the results captured, not absent from the app.</span>
              <PresenceMatrix rows={s.coverage} platforms={s.platforms} />
            </MoreSec>
          ) : null}
          {has("Quick commerce vs e-commerce") ? (
            <MoreSec title="Quick commerce vs e-commerce">
              <ChannelSplit rows={s.split} />
            </MoreSec>
          ) : null}
          {has("The shelf rivals you don't track") ? (
            <MoreSec title="The shelf rivals you don't track">
              <ShelfRivals s={s} />
            </MoreSec>
          ) : null}
          {has("How to read the shelf data") ? (
            <MoreSec title="How to read the shelf data">
              <ul className="si-t-meta si-muted" style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
                {s.notes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
                <li>Product photos are copies saved at capture from each listing, shown at small size for reference.</li>
              </ul>
            </MoreSec>
          ) : null}
          </>
        </EvidenceList>
        }
      />
    </div>
  );
}
