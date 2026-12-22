"use client";

/**
 * Website & business screen (prototype webS): catalogue and homepage tiles
 * (d.web; company financials are deliberately not shown), detected martech, business insights, Meta ad destinations and the
 * Core Web Vitals placeholder (shown only while d.site is empty). The site
 * audit (components/dashboard/site/SiteAudit.tsx, d.site) leads the screen;
 * while it is present the homepage tiles (d.web.site: scripts, images, HTML
 * size) are hidden because the audit covers them with competitor context.
 */
import { DEST_PALETTE, paletteFor, recolourLeg, recolourSegs } from "./Ads";
import type { StatTile as StatTileView } from "@/lib/model/dashboard";
import SiteAudit, { SiteStats } from "../site/SiteAudit";
import { SectionIcon } from "../icons";
import type { ScreenProps } from "../types";
import {
  BAD,
  BG,
  BrandLogo,
  Card,
  GOOD,
  H2,
  H3,
  InsightGrid,
  Legend,
  MUTED,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  StackBar,
  StatGrid,
  StatTile,
  T,
} from "../ui";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

/** Sub-line colours of the light stat tiles (status pair from the shared colour grammar). */
export function tileSubColor(tone: StatTileView["tone"]): string | undefined {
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

export default function WebScreen({ d, open }: ScreenProps) {
  const web = d.web ?? { catalog: [], site: [], martech: [], domain: "" };
  const domain = web.domain || "the website";
  const siteReady = d.site?.empty === false;
  const destMap = paletteFor(d.legD, DEST_PALETTE);
  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <TabVerdict d={d} tab="web">{siteReady && d.site && d.tabs?.web ? <SiteStats site={d.site} /> : null}</TabVerdict>
      <SiteAudit d={d} open={open} />
      {web.catalog.length ? (
        <section style={SECTION}>
          {siteReady ? <H2 title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="store" size={24} />Catalogue</span>} sub="Range on the brand's own store" /> : null}
          <Tiles tiles={web.catalog} />
          {web.domain ? (
            <span style={{ ...T.meta, color: MUTED }}>
              Source: {web.domain}, {d.client.asOfLabel}.
            </span>
          ) : null}
        </section>
      ) : null}
      {web.site.length && !siteReady ? (
        <section style={SECTION}>
          <Tiles tiles={web.site} />
          {web.domain ? (
            <span style={{ ...T.meta, color: MUTED }}>
              Source: {web.domain} homepage, data as of {d.client.asOfLabel}
            </span>
          ) : null}
        </section>
      ) : null}
      {web.martech.length ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <H3 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="layers" size={20} />Martech stack detected on {domain}</H3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, calc(50% - 8px)), 1fr))", gap: SP.m }}>
            {web.martech.map((m) => (
              <div key={m.name} style={{ background: BG, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={T.title}>{m.name}</span>
                <span style={{ ...T.meta, color: MUTED }}>{m.role}</span>
              </div>
            ))}
          </div>
        </Card>
      ) : null}
      {d.webIns.length ? (
        <section style={SECTION}>
          <H2 title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="idea" size={24} />What the website data says</span>} sub="Joining the website, its tools and where ad money sends people" />
          <InsightGrid items={d.webIns} />
        </section>
      ) : null}
      <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <H2 title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><SectionIcon name="ads" size={24} />Where Meta ads send people</span>} sub="Share of sampled ads by destination, vs competitors" />
        <Legend items={recolourLeg(d.legD, destMap)} />
        {d.metaRows.map((r) => (
          <div key={r.short} style={{ display: "flex", alignItems: "center", gap: SP.m, ...T.small }}>
            <BrandLogo src={r.logo} size={28} style={{ border: "none" }} />
            <span style={{ width: 112, flex: "none", fontWeight: 600 }}>{r.short}</span>
            <StackBar segs={recolourSegs(r.dest, destMap)} h={16} />
          </div>
        ))}
      </Card>
      {siteReady ? null : (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <H3>Core Web Vitals</H3>
          <span style={{ ...T.body, color: MUTED }}>
            Adds Google PageSpeed scores once a Google API key is connected. Keyword positions are on the SEO &amp; search screen.
          </span>
        </Card>
      )}
      <TabMoves d={d} tab="web" />
    </div>
  );
}
