"use client";

/**
 * Ads screen: Meta ads and Google ads tabs (prototype adsS in gen/app.py and
 * its client logic: adTabs, adBrandChips, adList, gList). Everything shown is
 * read from the Dashboard view model; the client brand is `d.client` (or the
 * `me` row of `d.comp`), never a hard-coded name.
 */
import { useState } from "react";
import type { Dashboard, Item } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import {
  CARD,
  Chips,
  GRID4,
  H2,
  INK,
  InsightGrid,
  Legend,
  MUTED,
  StackBar,
  StatTile,
  brandChipOptions,
  css,
  sx,
  useTheme,
} from "../ui";

type AdTab = "meta" | "google";

const TABS: { key: AdTab; label: string }[] = [
  { key: "meta", label: "Meta ads" },
  { key: "google", label: "Google ads" },
];

const COLS = "170px minmax(0, 1fr) minmax(0, 1fr) 100px 100px 90px 80px";
const NOTE = { fontSize: 12, color: MUTED } as const;
const COL20 = { display: "flex", flexDirection: "column", gap: 20 } as const;

/** Name of the audited brand (Item.brand / BrandRef.b). */
export function clientBrand(d: Pick<Dashboard, "comp" | "brands"> & { client?: { name: string } }): string {
  return d.comp.find((c) => c.me)?.brand ?? d.client?.name ?? d.brands[0]?.b ?? "";
}

/** Join names as "A", "A and B", "A, B and C". */
export function joinAnd(xs: string[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;
}

/** Meta ads for a brand filter, longest-running first (prototype `al`). */
export function metaAdList(items: Item[], brand: string): Item[] {
  return items
    .filter((i) => i.src === "meta" && (brand === "all" || i.brand === brand))
    .slice()
    .sort((a, b) => (b.days || 0) - (a.days || 0));
}

export interface MetaStats {
  live: string; // ads live on Meta (comp.meta)
  feedPct: string; // catalogue + dynamic share, "82%"
  feedSub: string; // "18 of 22 sampled ads"
  grams: string; // "6 of 12"
  gramsSub: string; // "25g · 26g · 28g · 31g"
  longest: string; // "325 days"
  longestSub: string; // the ad's title
}

const GRAMS = /(\d+(?:\.\d+)?)\s?g\b/gi;

/** The four Meta stat tiles, derived from comp / metaRows / items for the client. */
export function metaStats(d: Pick<Dashboard, "comp" | "brands" | "metaRows" | "items"> & { client?: { name: string } }): MetaStats {
  const brand = clientBrand(d);
  const me = d.comp.find((c) => c.brand === brand);
  const row = d.metaRows.find((r) => r.me) ?? d.metaRows.find((r) => r.short === me?.short);
  const sampled = row ? parseInt(row.n, 10) || 0 : 0;
  const feedP = (row?.fmt ?? [])
    .filter((s) => /catalog|dynamic/i.test(s.k))
    .reduce((a, s) => a + (parseFloat(s.p) || 0), 0);
  const feedN = Math.round((feedP / 100) * sampled);
  const ads = d.items.filter((i) => i.src === "meta" && i.brand === brand);
  const gramSet = new Set<number>();
  let withGrams = 0;
  for (const a of ads) {
    const found = [...`${a.title}\n${a.text}`.matchAll(GRAMS)].map((m) => parseFloat(m[1]));
    if (found.length) {
      withGrams++;
      found.forEach((g) => gramSet.add(g));
    }
  }
  const longest = ads.slice().sort((a, b) => (b.days || 0) - (a.days || 0))[0];
  return {
    live: me?.meta ?? "–",
    feedPct: row ? `${Math.round(feedP)}%` : "–",
    feedSub: row ? `${feedN} of ${sampled} sampled ads` : "",
    grams: ads.length ? `${withGrams} of ${ads.length}` : "–",
    gramsSub: [...gramSet].sort((a, b) => a - b).map((g) => `${g}g`).join(" · "),
    longest: longest?.days != null ? `${longest.days} days` : "–",
    longestSub: longest ? `“${longest.title}”` : "",
  };
}

/** Footnote for Meta counts marked "*" (ads that name the brand, retailer ads included). */
export function metaFootnote(d: Pick<Dashboard, "comp">): string {
  const starred = d.comp.filter((c) => c.meta.trim().endsWith("*")).map((c) => c.short);
  if (!starred.length) return "";
  return `*${joinAnd(starred)} ${starred.length > 1 ? "counts are" : "count is"} ads that name the brand, including retailer ads.`;
}

/** Footnote for the Google table: capped pulls ("+") and brands with no ads. */
export function googleFootnote(d: Pick<Dashboard, "gstat">): string {
  const parts: string[] = [];
  if (d.gstat.some((g) => g.n.trim().endsWith("+"))) parts.push("A “+” means the pull stopped at its limit, so the real count is higher.");
  const none = d.gstat.filter((g) => (parseInt(g.n, 10) || 0) === 0).map((g) => g.short);
  if (none.length) parts.push(`${joinAnd(none)} ${none.length > 1 ? "show" : "shows"} no ads on ${none.length > 1 ? "their" : "its"} main domain${none.length > 1 ? "s" : ""}.`);
  return parts.join(" ");
}

function MetaTab({ d, open, brand, setBrand }: { d: Dashboard; open: ScreenProps["open"]; brand: string; setBrand: (b: string) => void }) {
  const st = metaStats(d);
  const al = metaAdList(d.items, brand);
  const clientShort = d.client?.short ?? clientBrand(d);
  const foot = metaFootnote(d);
  return (
    <div style={COL20}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        <StatTile label={`${clientShort} ads live on Meta`} value={st.live} sub="India, all placements" />
        <StatTile label="Catalogue + dynamic ads" value={st.feedPct} sub={st.feedSub} />
        <StatTile label="Ads that lead with protein grams" value={st.grams} sub={st.gramsSub} />
        <StatTile label="Longest-running ad" value={st.longest} sub={st.longestSub} subColor="#006C10" />
      </div>
      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <H2 title="What the ad data says" sub="From every active ad we could read in the Meta Ad Library" />
        <InsightGrid items={d.adsIns} />
      </section>
      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 14 })}>
        <H2 title="How each brand advertises on Meta" sub="Ad formats, where the click lands, and how long ads keep running" />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <b style={{ fontSize: 12 }}>Format</b>
            <Legend items={d.legF} />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <b style={{ fontSize: 12 }}>Where the click goes</b>
            <Legend items={d.legD} />
          </div>
        </div>
        <div style={{ overflowX: "auto" }}>
          <div style={{ minWidth: 900, display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "grid", gridTemplateColumns: COLS, gap: 14, fontSize: 11, color: MUTED, padding: "0 10px" }}>
              {["Brand", "Format mix", "Click destination", "Main CTA", "Median ad age", "New (≤30d)", "90d+"].map((h) => (
                <span key={h}>
                  {h}
                </span>
              ))}
            </div>
            {d.metaRows.map((r) => (
              <div
               
                key={r.short}
                style={sx(
                  { display: "grid", gridTemplateColumns: COLS, gap: 14, alignItems: "center", padding: 10, borderRadius: 12, fontSize: 13 },
                  r.row,
                )}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={r.logo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <b>{r.short}</b>
                    <span style={{ fontSize: 11, color: MUTED }}>{r.n}</span>
                  </span>
                </span>
                <StackBar segs={r.fmt} />
                <StackBar segs={r.dest} />
                <b>{r.cta}</b>
                <b>{r.age}</b>
                <b>{r.fresh}</b>
                <b>{r.old}</b>
              </div>
            ))}
          </div>
        </div>
        <span style={NOTE}>
          Catalogue and dynamic ads are product-feed ads built automatically. A brand with many new ads and few old ones is testing or starting a push.
        </span>
      </div>
      <div style={sx(CARD, { padding: 16, display: "flex", flexDirection: "column", gap: 12 })}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b style={{ fontSize: 13, width: 64 }}>Brand</b>
          <Chips label="Filter ads by brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        </div>
      </div>
      <span style={{ fontSize: 13, color: MUTED }} aria-live="polite">
        {al.length} ads shown · sorted by how long they have been running
      </span>
      <div style={GRID4}>
        {al.map((it) => (
          <CreativeCard key={it.id} item={it} open={open} media="aspect-ratio: 1 / 1" />
        ))}
      </div>
      {foot ? <span style={NOTE}>{foot}</span> : null}
    </div>
  );
}

function GoogleTab({ d, open }: { d: Dashboard; open: ScreenProps["open"] }) {
  const theme = useTheme();
  const gList = d.items.filter((i) => i.src === "google");
  const clientShort = d.client?.short ?? clientBrand(d);
  const foot = googleFootnote(d);
  return (
    <div style={COL20}>
      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
        <H2 title="Google Ads, India" sub="From the Google Ads Transparency Center, by advertiser domain" />
        {d.gstat.map((g) => (
          <div
            key={g.brand}
            style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12, padding: "10px 0", borderTop: "1px solid #F0F0F0" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.logo} alt="" style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover" }} />
            <b style={{ width: 120, fontSize: 14 }}>{g.short}</b>
            <span style={{ flex: "1 1 200px", height: 14, background: "#F2F2F2", borderRadius: 6 }}>
              <span style={{ display: "block", height: 14, borderRadius: 6, background: theme.accent, width: g.w }} />
            </span>
            <b style={{ width: 64, fontSize: 15, textAlign: "right" }}>{g.n}</b>
            <span style={{ width: 210, fontSize: 12, color: MUTED }}>{g.mix}</span>
            <span style={{ width: 110, fontSize: 12 }}>
              <b>{g.days}</b> median life
            </span>
          </div>
        ))}
        {foot ? <span style={NOTE}>{foot}</span> : null}
      </div>
      <InsightGrid items={d.gIns} />
      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
        <H2 title="Google ad format mix" sub="Text search ads vs image and video (display and YouTube)" />
        <Legend items={d.legG} />
        {d.gmix.map((r) => (
          <div key={r.short} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.logo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
            <b style={{ width: 110 }}>{r.short}</b>
            <StackBar segs={r.seg} h={18} />
            <b style={{ width: 40, textAlign: "right" }}>{r.n}</b>
          </div>
        ))}
      </div>
      {d.ghead.length ? (
        <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
          <b style={{ fontSize: 15 }}>What {clientShort} says on Google</b>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {d.ghead.map((t, i) => (
              <span
                key={i}
                style={{ padding: "10px 14px", borderRadius: 999, background: INK, color: "#FFFFFF", fontSize: 14, fontWeight: 600 }}
              >
                “{t}”
              </span>
            ))}
          </div>
        </div>
      ) : null}
      <div style={GRID4}>
        {gList.map((it) => (
          <CreativeCard key={it.id} item={it} open={open} media={css("aspect-ratio: 1 / 1")} />
        ))}
      </div>
    </div>
  );
}

export default function AdsScreen({ d, open, initial }: ScreenProps) {
  const [tab, setTab] = useState<AdTab>("meta");
  const [brand, setBrand] = useState<string>(initial?.brand ?? clientBrand(d));
  return (
    <div style={COL20}>
      <Chips label="Ad platform" options={TABS} value={tab} onChange={setTab} />
      {tab === "meta" ? <MetaTab d={d} open={open} brand={brand} setBrand={setBrand} /> : <GoogleTab d={d} open={open} />}
    </div>
  );
}
