"use client";

/**
 * Ads: Meta & Google (Discover). One template: the answer, the scorecard, up
 * to 3 actions, the evidence each action rests on, then everything else in
 * one closed "More detail" (Meta and Google, each with its own tab). The view
 * (d.screens.ads) decides the answer, KPIs, actions, evidence order and the
 * More detail list; this file decides how each evidence id is drawn. The
 * client brand is `d.client` (or the `me` row of `d.comp`), never a name.
 */
import { useCallback, useMemo, useState } from "react";
import { SCREEN_TITLES, type Dashboard, type GadCreativeView, type Item, type Leg, type Seg } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import { FormatMix, HookAnalysis, LaunchTimeline, Longevity, PlatformMatrix } from "../google-ads/charts";
import { Gallery, GadModal, SearchCopy } from "../google-ads/creatives";
import AdIntel, { IconTitle, PickRule } from "./ads/AdIntel";
import { AdsEvidence } from "./ads/AdsEvidence";
import { AuditScreen } from "../audit/AuditScreen";
import { dedupeItems, groupIndex } from "../audit/dedupe";
import { EvidenceList } from "../kit/Evidence";
import { EmptyScreen } from "../kit/EmptyScreen";
import type { ScreenProps } from "../types";
import {
  Card,
  Chips,
  GRID4,
  GRID4_CLASS,
  H2,
  H3,
  INK,
  LABEL,
  Legend,
  MUTED,
  NUM,
  R,
  SECTION,
  SERIES,
  SP,
  ScrollTable,
  SegTabs,
  StackBar,
  T,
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
const NOTE = { ...T.meta, color: MUTED } as const;
const COL = { display: "flex", flexDirection: "column", gap: SP.xxl } as const;
const FILTER_LABEL = { ...LABEL, color: INK, width: 64, flex: "none" } as const;

/** Below this many sampled ads a brand's mix is drawn faded and tagged "small sample". */
const SMALL_SAMPLE = 5;

/**
 * Categorical palettes per chart dimension, so one hue never means two
 * things side by side. Client colours and Schbang orange are never used.
 * The last entry is a light grey for "no link" style remainders.
 */
const FORMAT_PALETTE = [SERIES[0], SERIES[1], SERIES[2], SERIES[3]];
export const DEST_PALETTE = [SERIES[5], "#4A4A4A", SERIES[4], "#D9D9D9"];

/** Colour per legend key, in legend order. */
export function paletteFor(leg: Leg[], palette: readonly string[], seed?: Map<string, string>): Map<string, string> {
  const m = new Map<string, string>();
  const used = new Set<string>();
  for (const l of leg) {
    const c = seed?.get(l.k);
    if (c && !used.has(c)) {
      m.set(l.k, c);
      used.add(c);
    }
  }
  const free = palette.filter((c) => !used.has(c));
  for (const l of leg) if (!m.has(l.k)) m.set(l.k, free.shift() ?? "#BDBDBD");
  return m;
}

export const recolourLeg = (leg: Leg[], m: Map<string, string>): Leg[] => leg.map((l) => ({ ...l, c: `background: ${m.get(l.k) ?? "#BDBDBD"}` }));
export const recolourSegs = (segs: Seg[], m: Map<string, string>): Seg[] => segs.map((z) => ({ ...z, c: m.has(z.k) ? `background: ${m.get(z.k)}` : z.c }));

/** "1 ads sampled" -> "1 ad sampled". */
export function sampleLabel(n: string): string {
  return /^1\s+ads\b/.test(n.trim()) ? n.trim().replace(/^1\s+ads\b/, "1 ad") : n;
}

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

/** More detail, Meta: how each brand advertises, what each runs, every ad (with the pick rule) and where the click lands. */
function MetaMore({ d, open, brand, setBrand }: { d: Dashboard; open: ScreenProps["open"]; brand: string; setBrand: (b: string) => void }) {
  const al = dedupeItems(metaAdList(d.items, brand), d.creativeGroups);
  const foot = d.comp.some((c) => c.meta.trim().endsWith("*")) ? metaFootnote(d) : "";
  const fmtMap = paletteFor(d.legF, FORMAT_PALETTE);
  const destMap = paletteFor(d.legD, DEST_PALETTE);
  return (
    <div style={COL}>
      <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
        <H2 title={<IconTitle icon="chart">How each brand advertises on Meta</IconTitle>} sub="Ad formats, where the click lands, and how long ads keep running. These are the ads we could read on each brand's own page, so counts are smaller than the active-ad totals in the headline, which for some rivals come from Meta's keyword search and include retailer ads that name the brand." />
        <ScrollTable label="Meta ads by brand" minWidth={900}>
          <div role="table" aria-label="Meta ads by brand" style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
            <div role="row" style={{ display: "grid", gridTemplateColumns: COLS, gap: SP.l, ...T.meta, color: MUTED, padding: `0 ${SP.m}px`, alignItems: "end" }}>
              <span role="columnheader" data-sticky="">
                Brand
              </span>
              <span role="columnheader" style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
                Format mix
                <Legend items={recolourLeg(d.legF, fmtMap)} />
              </span>
              <span role="columnheader" style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
                Click destination
                <Legend items={recolourLeg(d.legD, destMap)} />
              </span>
              {["Main CTA", "Median ad age", "New (≤30d)", "90d+"].map((h) => (
                <span key={h} role="columnheader">
                  {h}
                </span>
              ))}
            </div>
            {d.metaRows.map((r) => {
              const n = parseInt(r.n, 10) || 0;
              const small = n > 0 && n < SMALL_SAMPLE;
              const rowBg = String(css(r.row).background ?? "#FFFFFF");
              return (
                <div
                  key={r.short}
                  role="row"
                  style={sx(
                    { display: "grid", gridTemplateColumns: COLS, gap: SP.l, alignItems: "center", padding: SP.m, borderRadius: R.m, ...T.small },
                    r.row,
                    { ["--si-sticky-bg" as string]: rowBg },
                  )}
                >
                  <span role="cell" data-sticky="" style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.logo} alt="" width={28} height={28} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <b>{r.short}</b>
                      <span style={{ ...T.meta, color: MUTED, ...NUM }}>{sampleLabel(r.n)}</span>
                      {small ? (
                        <span
                          style={{ alignSelf: "flex-start", marginTop: SP.xs, padding: "0 8px", borderRadius: R.pill, background: "#F2F2F2", color: MUTED, ...T.meta, fontWeight: 600 }}
                        >
                          small sample
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span role="cell" style={{ display: "flex", opacity: small ? 0.4 : 1 }}>
                    <StackBar segs={recolourSegs(r.fmt, fmtMap)} />
                  </span>
                  <span role="cell" style={{ display: "flex", opacity: small ? 0.4 : 1 }}>
                    <StackBar segs={recolourSegs(r.dest, destMap)} />
                  </span>
                  <b role="cell">{r.cta}</b>
                  <b role="cell" style={NUM}>
                    {r.age}
                  </b>
                  <b role="cell" style={NUM}>
                    {r.fresh}
                  </b>
                  <b role="cell" style={NUM}>
                    {r.old}
                  </b>
                </div>
              );
            })}
          </div>
        </ScrollTable>
        <span style={NOTE}>
          Catalogue and dynamic ads are product-feed ads built automatically. A brand with many new ads and few old ones is testing or starting a push.
        </span>
      </Card>
      {foot ? <span style={NOTE}>{foot}</span> : null}
      <AdIntel ch={d.adIntel?.meta} />
      <section style={SECTION} id="ads-every-meta">
        <H2 title={<IconTitle icon="win">Every Meta ad, longest running first</IconTitle>} sub="Pick a brand to see its ads. Your own longest-running ads are your proven ones." />
        <PickRule text={d.adIntel?.meta.pickRule ?? "Sorted by days live, longest first. Proven = live 90 days or more."} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center" }}>
          <span style={FILTER_LABEL}>Brand</span>
          <Chips label="Filter ads by brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        </div>
        <span style={{ ...T.small, color: MUTED }} aria-live="polite">
          {(() => {
            const ib = d.adIntel?.meta.brands ?? [];
            const read = brand === "all" ? ib.reduce((a, b) => a + b.n, 0) : (ib.find((b) => b.brand === brand)?.n ?? 0);
            const shown = `${al.length} ${al.length === 1 ? "ad" : "ads"} shown, longest running first`;
            return read > al.length
              ? `${shown}. Only ads whose creative we saved are shown here: ${al.length} of ${read} active ads read. The rest, mostly catalogue templates, are counted in the tables above.`
              : shown;
          })()}
        </span>
        <div style={GRID4} className={GRID4_CLASS}>
          {al.map((it) => (
            <CreativeCard key={it.id} item={it} open={open} media="aspect-ratio: 1 / 1" />
          ))}
        </div>
      </section>
      {d.metaRows.length ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <H2 title={<IconTitle icon="web">Where Meta ads send people</IconTitle>} sub="Share of sampled ads by click destination, vs competitors" />
          <Legend items={recolourLeg(d.legD, destMap)} />
          {d.metaRows.map((r) => (
            <div key={r.short} style={{ display: "flex", alignItems: "center", gap: SP.m, ...T.small }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.logo} alt="" width={28} height={28} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
              <span style={{ width: 112, flex: "none", fontWeight: 600 }}>{r.short}</span>
              <StackBar segs={recolourSegs(r.dest, destMap)} h={16} />
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}

/** More detail, Google: platforms, formats and age, launches, hooks, what each brand runs, every creative. */
function GoogleMore({ d, open }: { d: Dashboard; open: ScreenProps["open"] }) {
  const v = d.gads;
  const [sel, setSel] = useState<GadCreativeView | null>(null);
  const close = useCallback(() => setSel(null), []);
  const idx = useMemo(() => groupIndex(d.creativeGroups?.filter((g) => g.src === "google")), [d.creativeGroups]);
  const groupOf = useCallback((id: string) => idx.get(id)?.key, [idx]);
  if (!v || v.empty) return <GoogleTab d={d} open={open} />;
  return (
    <div style={COL}>
      <PlatformMatrix v={v} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(440px, 100%), 1fr))", gap: SP.l }}>
        <FormatMix v={v} />
        <Longevity v={v} />
      </div>
      <LaunchTimeline v={v} />
      <HookAnalysis v={v} />
      <AdIntel ch={d.adIntel?.google} matrix={false} />
      {d.adIntel?.google.pickRule ? <PickRule text={d.adIntel.google.pickRule} /> : null}
      <SearchCopy v={v} onOpen={setSel} />
      <Gallery v={v} onOpen={setSel} groupOf={idx.size ? groupOf : undefined} />
      <aside aria-label="About this data" style={{ display: "flex", flexDirection: "column", gap: SP.xs, padding: `${SP.m}px ${SP.l}px`, borderRadius: R.m, background: "#EDEBE6" }}>
        <span style={{ ...T.meta, fontWeight: 700 }}>About this data</span>
        {v.notes.map((n, i) => (
          <span key={i} style={{ ...T.meta, color: MUTED }}>
            {n}
          </span>
        ))}
        <span style={{ ...T.meta, color: MUTED }}>
          {v.method.alwaysOn} {v.method.burst} {v.method.themes}
        </span>
        <span style={{ ...T.meta, color: MUTED }}>Source: {v.source}</span>
      </aside>
      <GadModal c={sel} onClose={close} />
    </div>
  );
}

function GoogleTab({ d, open }: { d: Dashboard; open: ScreenProps["open"] }) {
  const theme = useTheme();
  const gList = d.items.filter((i) => i.src === "google");
  const client = clientBrand(d);
  const clientShort = d.client?.short ?? client;
  const foot = googleFootnote(d);
  const gMap = paletteFor(d.legG, [SERIES[0], SERIES[1], SERIES[2], SERIES[3], SERIES[4], SERIES[5]], paletteFor(d.legF, FORMAT_PALETTE));
  return (
    <div style={COL}>
      <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <H2 title="Google Ads, India" sub="From the Google Ads Transparency Center, by advertiser domain" />
        {d.gstat.map((g) => {
          const me = g.brand === client;
          return (
            <div
              key={g.brand}
              style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m, padding: `${SP.m}px 0`, borderTop: "1px solid #F0F0F0" }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.logo} alt="" width={32} height={32} style={{ width: 32, height: 32, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
              <b style={{ width: 120, ...T.body, fontWeight: me ? 700 : 600 }}>{g.short}</b>
              <span style={{ flex: "1 1 200px", height: 14, background: "#F2F2F2", borderRadius: 7 }}>
                <span style={{ display: "block", height: 14, borderRadius: 7, background: me ? theme.primary : "#BDBDBD", width: g.w }} />
              </span>
              <b style={{ width: 64, ...T.body, fontWeight: 700, textAlign: "right", ...NUM }}>{g.n}</b>
              <span style={{ width: 210, ...T.meta, color: MUTED, ...NUM }}>{g.mix.replace(/ · /g, ", ")}</span>
              <span style={{ width: 144, ...T.meta, ...NUM }}>
                <b>{g.days}</b> median life
              </span>
            </div>
          );
        })}
        {foot ? <span style={NOTE}>{foot}</span> : null}
      </Card>
      <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <H2 title="Google ad format mix" sub="Text search ads vs image and video (display and YouTube)" />
        <Legend items={recolourLeg(d.legG, gMap)} />
        {d.gmix.map((r) => (
          <div key={r.short} style={{ display: "flex", alignItems: "center", gap: SP.m, ...T.small }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.logo} alt="" width={28} height={28} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
            <b style={{ width: 110, flex: "none" }}>{r.short}</b>
            <StackBar segs={recolourSegs(r.seg, gMap)} h={16} />
            <b style={{ width: 40, textAlign: "right", ...NUM }}>{r.n}</b>
          </div>
        ))}
      </Card>
      {d.ghead.length ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <H3>What {clientShort} says on Google</H3>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s }}>
            {d.ghead.map((t, i) => (
              <span key={i} style={{ padding: "8px 16px", borderRadius: R.pill, background: INK, color: "#FFFFFF", ...T.body, fontWeight: 600 }}>
                “{t}”
              </span>
            ))}
          </div>
        </Card>
      ) : null}
      <div style={GRID4} className={GRID4_CLASS}>
        {dedupeItems(gList, d.creativeGroups).map((it) => (
          <CreativeCard key={it.id} item={it} open={open} media={css("aspect-ratio: 1 / 1")} />
        ))}
      </div>
    </div>
  );
}

export default function AdsScreen({ d, open, initial }: ScreenProps) {
  const [tab, setTab] = useState<AdTab>("meta");
  const [brand, setBrand] = useState<string>(initial?.brand ?? clientBrand(d));
  // Arriving with a brand to show (an older deep link): Full data opens on that brand's ads.
  const [full, setFull] = useState(Boolean(initial?.brand));
  const v = d.screens?.ads;
  if (!v || v.empty) return <EmptyScreen stage="discover" title={SCREEN_TITLES.ads} />;
  const names = [...v.more, ...v.evidence.map((e) => e.claim.replace(/[.:].*$/, ""))];
  return (
    <AuditScreen
      d={d}
      v={v}
      fullOpen={full}
      onFullToggle={setFull}
      fullItems={names}
      full={
        <>
          <ul className="v3-toc v3-label">
            {names.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
          <EvidenceList>
            {v.evidence.map((e) => (
              <AdsEvidence key={e.id} e={e} d={d} open={open} />
            ))}
            <div id="ads-more">
              <SegTabs label="Ad platform" idPrefix="ads" options={TABS} value={tab} onChange={setTab} />
              <div role="tabpanel" id="ads-panel" aria-labelledby={`ads-${tab}`}>
                {tab === "meta" ? <MetaMore d={d} open={open} brand={brand} setBrand={setBrand} /> : <GoogleMore d={d} open={open} />}
              </div>
            </div>
          </EvidenceList>
        </>
      }
    />
  );
}
