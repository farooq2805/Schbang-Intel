"use client";

/**
 * Website & business screen (prototype webS): finance and homepage tiles
 * (d.web), detected martech, business insights, Meta ad destinations and the
 * Core Web Vitals placeholder.
 */
import type { StatTile as StatTileView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { BrandLogo, CARD, H2, InsightGrid, Legend, MUTED, StackBar, StatTile, sx } from "../ui";

/** Sub-line colours of the prototype's light stat tiles. */
export function tileSubColor(tone: StatTileView["tone"]): string | undefined {
  if (tone === "good") return "#006C10";
  if (tone === "bad") return "#DC3C3D";
  if (tone === "neutral") return MUTED;
  return undefined; // accent: StatTile's own tone colour
}

function Tiles({ tiles }: { tiles: StatTileView[] }) {
  if (!tiles.length) return null;
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
      {tiles.map((t, i) => (
        <StatTile key={`${t.l}-${i}`} label={t.l} value={t.v} sub={t.s} tone={t.tone} subColor={tileSubColor(t.tone)} />
      ))}
    </div>
  );
}

export default function WebScreen({ d }: ScreenProps) {
  const web = d.web ?? { finance: [], site: [], martech: [], domain: "" };
  const domain = web.domain || "the website";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Tiles tiles={web.finance} />
      <Tiles tiles={web.site} />
      {web.martech.length ? (
        <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
          <b style={{ fontSize: 15 }}>Martech stack detected on {domain}</b>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 10 }}>
            {web.martech.map((m) => (
              <div key={m.name} style={{ background: "#F6F5F2", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", gap: 2 }}>
                <b style={{ fontSize: 15 }}>{m.name}</b>
                <span style={{ fontSize: 12, color: MUTED }}>{m.role}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {d.webIns.length ? (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <H2 title="What the business data says" sub="Joining the financials, the website and where ad money sends people" />
          <InsightGrid items={d.webIns} />
        </section>
      ) : null}
      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
        <H2 title="Where Meta ads send people" sub="Share of sampled ads by destination, vs competitors" />
        <Legend items={d.legD} />
        {d.metaRows.map((r) => (
          <div key={r.short} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13 }}>
            <BrandLogo src={r.logo} size={28} style={{ border: "none" }} />
            <b style={{ width: 110 }}>{r.short}</b>
            <StackBar segs={r.dest} h={18} />
          </div>
        ))}
      </div>
      <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 8 })}>
        <b style={{ fontSize: 15 }}>Core Web Vitals and SEO rankings</b>
        <span style={{ fontSize: 14, color: MUTED }}>Adds Google PageSpeed scores and keyword positions once a Google API key is connected.</span>
      </div>
    </div>
  );
}
