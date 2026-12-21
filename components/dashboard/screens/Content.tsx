"use client";

/**
 * Social content screen (prototype CONTENT section of gen/app.py): brand /
 * format / sort chips, per-brand stat tiles (or the cross-brand reel-plays
 * bars when "All brands" is picked), the content insights, themes, comment
 * pulse, posting days, and the filtered grid of every Instagram post.
 */
import { useState, type ReactNode } from "react";
import type { Dashboard, Item, SocialBlock } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import type { ScreenProps } from "../types";
import {
  BG,
  CARD,
  Chips,
  GRID4,
  H2,
  InsightGrid,
  MUTED,
  SectionHead,
  brandChipOptions,
  css,
  sx,
  useTheme,
  type ChipOption,
} from "../ui";
import { clientBrand } from "./Overview";

export type ContentType = "all" | "reel" | "carousel" | "image";
export type ContentSort = "top" | "plays" | "new";

export const TYPE_OPTIONS: ChipOption<ContentType>[] = [
  { key: "all", label: "All" },
  { key: "reel", label: "Reels" },
  { key: "carousel", label: "Carousels" },
  { key: "image", label: "Images" },
];

export const SORT_OPTIONS: ChipOption<ContentSort>[] = [
  { key: "top", label: "Top engagement" },
  { key: "plays", label: "Most played" },
  { key: "new", label: "Latest" },
];

/** Prototype contentList: Instagram posts filtered by brand and format, then sorted. */
export function contentList(items: Item[], brand: string, type: ContentType, sort: ContentSort): Item[] {
  const cl = items.filter(
    (i) => i.src === "ig" && (brand === "all" || i.brand === brand) && (type === "all" || i.kindKey === type),
  );
  return cl.sort((a, b) =>
    sort === "top"
      ? b.eng - a.eng
      : sort === "plays"
        ? (b.plays ?? 0) - (a.plays ?? 0)
        : b.date < a.date
          ? -1
          : b.date > a.date
            ? 1
            : 0,
  );
}

/** Which brand's social block to show: the picked brand, or the client for "All brands". */
export function socialBrand(d: Pick<Dashboard, "brands" | "comp"> & { client?: { name?: string } }, brand: string): string {
  return brand === "all" ? clientBrand(d) : brand;
}

function Panel({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12, minWidth: 0 })}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <b style={{ fontSize: 16 }}>{title}</b>
        {sub ? <span style={{ fontSize: 12, color: MUTED }}>{sub}</span> : null}
      </div>
      {children}
    </div>
  );
}

const EMPTY_SOC: SocialBlock = { stats: [], themes: [], pulse: [], pulseN: "", week: [], timing: "", sample: "" };

export default function ContentScreen({ d, open, initial }: ScreenProps) {
  const theme = useTheme();
  const client = clientBrand(d);
  const known = (b: string | undefined) => (b && (b === "all" || d.brands.some((x) => x.b === b)) ? b : undefined);
  const [brand, setBrand] = useState<string>(known(initial?.brand) ?? client);
  const [type, setType] = useState<ContentType>("all");
  const [sort, setSort] = useState<ContentSort>("top");

  const isAll = brand === "all";
  const socB = socialBrand(d, brand);
  const soc = d.social[socB] ?? EMPTY_SOC;
  const socName = d.comp.find((c) => c.brand === socB)?.short ?? d.brands.find((b) => b.b === socB)?.short ?? socB;
  const list = contentList(d.items, brand, type, sort);
  const nBrands = d.brands.length;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div style={sx(CARD, { padding: 16, display: "flex", flexDirection: "column", gap: 12 })}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b style={{ fontSize: 13, width: 64 }}>Brand</b>
          <Chips label="Brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
          <b style={{ fontSize: 13, width: 64 }}>Format</b>
          <Chips label="Format" options={TYPE_OPTIONS} value={type} onChange={setType} />
          <span style={{ flex: "1 1 auto" }} />
          <Chips label="Sort" variant="sort" options={SORT_OPTIONS} value={sort} onChange={setSort} />
        </div>
      </div>

      {!isAll && soc.stats.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          {soc.stats.map((s, i) => (
            <div key={i} style={sx(CARD, { padding: 16, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 })}>
              <span style={{ fontSize: 12, color: MUTED }}>{s.l}</span>
              <b style={{ fontSize: 26, lineHeight: "32px", letterSpacing: "-0.02em" }}>{s.v}</b>
              <span style={{ fontSize: 12, color: MUTED }}>{s.s}</span>
            </div>
          ))}
        </div>
      ) : null}

      {isAll && d.brandBars.length ? (
        <div style={sx(CARD, { padding: 20, display: "flex", flexDirection: "column", gap: 12 })}>
          <H2
            title="Median reel plays, by brand"
            sub="How far each brand’s Reels travel. Engagement rate on the right."
          />
          {d.brandBars.map((g) => (
            <div key={g.short} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 13 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.logo} alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover", flex: "none" }} />
              <b style={{ width: 110 }}>{g.short}</b>
              <span style={{ flex: "1 1 auto", height: 18, background: "#F2F2F2", borderRadius: 6 }}>
                <span
                  style={sx(
                    { display: "block", height: 18, borderRadius: 6, width: g.w },
                    g.fill.includes(":") ? css(g.fill) : { background: g.fill },
                  )}
                />
              </span>
              <b style={{ width: 70, textAlign: "right" }}>{g.v}</b>
              <span style={{ width: 60, textAlign: "right", color: MUTED }}>{g.er}</span>
            </div>
          ))}
        </div>
      ) : null}

      {d.socialIns.length ? (
        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <H2
            title="What the content data says"
            sub={`Read across the latest posts, plays and comments of all ${nBrands} brands`}
          />
          <InsightGrid items={d.socialIns} />
        </section>
      ) : null}

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        <Panel title={`What content works for ${socName}`} sub={`Average plays per theme${soc.sample ? ` · ${soc.sample}` : ""}`}>
          {soc.themes.map((t, i) => (
            <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", gap: 8, fontSize: 13 }}>
                <b style={{ flex: "1 1 auto" }}>{t.t}</b>
                <span style={{ color: MUTED }}>{t.n}</span>
                <b>{t.v}</b>
              </div>
              <span style={{ display: "block", height: 10, background: "#F2F2F2", borderRadius: 5 }}>
                <span style={{ display: "block", height: 10, borderRadius: 5, background: theme.accent, width: t.w }} />
              </span>
            </div>
          ))}
        </Panel>

        <Panel title="Comment pulse" sub={soc.pulseN ? `${soc.pulseN}, sorted by what people are saying` : undefined}>
          <span style={{ display: "flex", height: 22, borderRadius: 8, overflow: "hidden", background: "#F2F2F2" }}>
            {soc.pulse.map((z, i) => (
              <span key={i} title={`${z.k} ${z.p}`} style={sx({ display: "block", height: 22, width: z.w }, z.c)} />
            ))}
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 8 }}>
            {soc.pulse.map((z, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, background: BG, borderRadius: 12, padding: 10 }}>
                <span style={sx({ width: 10, height: 10, borderRadius: 3, flex: "none" }, z.c)} />
                <span style={{ flex: "1 1 auto", fontSize: 13 }}>{z.k}</span>
                <b style={{ fontSize: 15 }}>{z.p}</b>
              </div>
            ))}
          </div>
          <span style={{ fontSize: 12, color: MUTED }}>Questions are buying signals: answer them in captions and stories.</span>
        </Panel>

        <Panel title={`When ${socName} posts`} sub="Posts by day of week, IST">
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 8, alignItems: "end", height: 96 }}
          >
            {soc.week.map((w) => (
              <div key={w.d} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <b style={{ fontSize: 12 }}>{w.n}</b>
                <span style={sx({ width: "100%", borderRadius: 6, height: w.h }, w.c)} />
              </div>
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              gap: 8,
              fontSize: 11,
              color: MUTED,
              textAlign: "center",
            }}
          >
            {soc.week.map((w) => (
              <span key={w.d}>{w.d}</span>
            ))}
          </div>
          {soc.timing ? <span style={{ fontSize: 13 }}>{soc.timing}</span> : null}
        </Panel>
      </section>

      <SectionHead title="Every post" sub="Click any post for plays, comments and a link to watch it on Instagram">
        <span style={{ fontSize: 13, color: MUTED }}>{list.length} creatives · click any to open</span>
      </SectionHead>
      <div style={GRID4}>
        {list.map((it) => (
          <CreativeCard key={it.id} item={it} open={open} />
        ))}
      </div>
    </div>
  );
}
