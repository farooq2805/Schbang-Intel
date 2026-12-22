"use client";

/**
 * Google Ads section of the Ads screen (Google tab): platform split (Search /
 * YouTube / Shopping), formats, longevity, launches, offers & hooks, gaps,
 * prescriptive actions, SERP-style search ad copy and a creative gallery with
 * a detail dialog, from `d.gads` (GoogleAdsView).
 * `legacy` is the older Google tab content (d.gstat / d.gmix / d.ghead): shown
 * only when the new view is empty (no googleAdCreatives rows).
 */
import { useCallback, useState, type ReactNode } from "react";
import type { GadCreativeView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { DarkPanel, HERO, HERO_CLASS, InsightGrid, MUTED, SP, StatGrid, StatTile, T } from "../ui";
import { Actions, FormatMix, Gaps, HookAnalysis, LaunchTimeline, Longevity, PlatformMatrix } from "./charts";
import { Gallery, GadModal, SearchCopy } from "./creatives";
import AdIntel, { PickRule } from "../screens/ads/AdIntel";

export interface GoogleAdsSectionProps {
  d: ScreenProps["d"];
  open: ScreenProps["open"];
  legacy?: ReactNode;
}

export default function GoogleAdsSection({ d, legacy }: GoogleAdsSectionProps) {
  const v = d.gads;
  const [sel, setSel] = useState<GadCreativeView | null>(null);
  const close = useCallback(() => setSel(null), []);
  if (!v || v.empty) return <>{legacy}</>;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.xxl }}>
      <DarkPanel>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.m, maxWidth: 760 }}>
          <p className={HERO_CLASS} style={HERO}>
            {v.headline.title}
          </p>
          <p style={{ margin: 0, ...T.body, color: "#D4D4D4", maxWidth: "64ch" }}>{v.headline.body}</p>
        </div>
        <StatGrid min={150}>
          {v.stats.map((s) => (
            <StatTile key={s.l} dark label={s.l} value={s.v} sub={s.s} tone={s.tone} />
          ))}
        </StatGrid>
      </DarkPanel>

      <InsightGrid items={v.insights} />

      <PlatformMatrix v={v} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(440px, 100%), 1fr))", gap: 16 }}>
        <FormatMix v={v} />
        <Longevity v={v} />
      </div>

      <LaunchTimeline v={v} />

      <Gaps v={v} />

      {/* One moves list per tab: the Ads tab's Moves section carries these when it has any. */}
      {d.tabs?.ads?.moves?.length ? null : <Actions items={v.actions} />}

      <HookAnalysis v={v} />

      <AdIntel ch={d.adIntel?.google} matrix={false} />

      {d.adIntel?.google.pickRule ? <PickRule text={d.adIntel.google.pickRule} /> : null}

      <SearchCopy v={v} onOpen={setSel} />

      <Gallery v={v} onOpen={setSel} />

      <aside aria-label="About this data" style={{ display: "flex", flexDirection: "column", gap: SP.xs, padding: `${SP.m}px ${SP.l}px`, borderRadius: 14, background: "#EDEBE6" }}>
        <span style={{ ...T.meta, fontWeight: 700 }}>About this data</span>
        {v.notes.map((n, i) => (
          <span key={i} style={{ ...T.meta, color: MUTED }}>
            · {n}
          </span>
        ))}
        <span style={{ ...T.meta, color: MUTED }}>
          · {v.method.alwaysOn} {v.method.burst} {v.method.themes}
        </span>
        <span style={{ ...T.meta, color: MUTED }}>Source: {v.source}</span>
      </aside>

      <GadModal c={sel} onClose={close} />
    </div>
  );
}
