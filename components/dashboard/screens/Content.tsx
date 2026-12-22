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
import WeeklyInstagram from "../week/WeeklyInstagram";
import { RedditPulse } from "../reddit/RedditPulse";
import type { ScreenProps } from "../types";
import { IconTile } from "../icons";
import {
  BAD,
  BG,
  Card,
  Chips,
  GOOD,
  GRID4,
  GRID4_CLASS,
  GRID_GAP,
  H2,
  H3,
  INK,
  InsightGrid,
  LABEL,
  MUTED,
  NUM,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SERIES,
  SP,
  SectionHead,
  StatTile,
  T,
  brandChipOptions,
  css,
  sx,
  useTheme,
  type ChipOption,
  type Theme,
} from "../ui";
import { clientBrand } from "./Overview";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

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
    <Card style={{ display: "flex", flexDirection: "column", gap: SP.m, minWidth: 0 }}>
      <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
        <H3>{title}</H3>
        {sub ? <span style={{ ...T.meta, color: MUTED }}>{sub}</span> : null}
      </div>
      {children}
    </Card>
  );
}

/** Theme rows measured in interactions rather than plays (image posts have no play count). */
export function isInteractionRow(v: string): boolean {
  return /interaction/i.test(v);
}

/** Map the insight engine's literal status hues onto the shared tokens (good, bad, neutral series). */
function tokenise(fragment: string): string {
  return fragment
    .replace(/#0AAC23|#006C10|#43EF18/gi, GOOD)
    .replace(/#DC3C3D|#C2003F/gi, BAD)
    .replace(/#257DE0/gi, SERIES[0]);
}

/** Client colours only mark the client: on a competitor's chart they turn ink. */
function neutralise(fragment: string, theme: Theme, isClient: boolean): string {
  if (isClient) return fragment;
  const re = new RegExp(`${theme.primary}|${theme.accent}`, "gi");
  return fragment.replace(re, INK);
}

const HATCH = "repeating-linear-gradient(45deg, #E5E5E5 0 4px, #F2F2F2 4px 8px)";
const FILTER_LABEL = { ...LABEL, color: INK, width: 64, flex: "none" } as const;

const EMPTY_SOC: SocialBlock = { stats: [], themes: [], pulse: [], pulseN: "", week: [], timing: "", sample: "" };

export default function ContentScreen({ d, go, open, initial }: ScreenProps) {
  const theme = useTheme();
  const client = clientBrand(d);
  const known = (b: string | undefined) => (b && (b === "all" || d.brands.some((x) => x.b === b)) ? b : undefined);
  const [brand, setBrand] = useState<string>(known(initial?.brand) ?? client);
  const [type, setType] = useState<ContentType>("all");
  const [sort, setSort] = useState<ContentSort>("top");

  const isAll = brand === "all";
  const socB = socialBrand(d, brand);
  const isClient = socB === client;
  const soc = d.social[socB] ?? EMPTY_SOC;
  const socName = d.comp.find((c) => c.brand === socB)?.short ?? d.brands.find((b) => b.b === socB)?.short ?? socB;
  const list = contentList(d.items, brand, type, sort);
  const nBrands = d.brands.length;
  const hasInteractionRows = soc.themes.some((t) => isInteractionRow(t.v));
  const erDef = soc.stats.find((s) => /engagement/i.test(s.l))?.s;

  return (
    <div style={SCREEN} className={SCREEN_CLASS}>
      <TabVerdict d={d} tab="content" />
      <WeeklyInstagram d={d} go={go} open={open} />
      <RedditPulse d={d} />

      <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center" }}>
          <span style={FILTER_LABEL}>Brand</span>
          <Chips label="Brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center" }}>
          <span style={FILTER_LABEL}>Format</span>
          <Chips label="Format" options={TYPE_OPTIONS} value={type} onChange={setType} />
          <span style={{ flex: "1 1 auto" }} />
          <Chips label="Sort" variant="sort" options={SORT_OPTIONS} value={sort} onChange={setSort} />
        </div>
      </Card>

      {!isAll && soc.stats.length ? (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(160px, 100%), 1fr))", gap: GRID_GAP }}>
          {soc.stats.map((s, i) => (
            <StatTile key={i} label={/engagement/i.test(s.l) && erDef ? <span title={erDef}>{s.l}</span> : s.l} value={s.v} sub={s.s} />
          ))}
        </div>
      ) : null}

      {isAll && d.brandBars.length ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <H2
            title="Median reel plays, by brand"
            sub="How far each brand’s Reels travel. Engagement rate on the right."
          />
          {d.brandBars.map((g) => (
            <div
              key={g.short}
              style={{
                display: "grid",
                gridTemplateColumns: "28px minmax(64px, 110px) minmax(40px, 1fr) minmax(48px, auto) minmax(44px, auto)",
                alignItems: "center",
                gap: SP.m,
                ...T.small,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.logo} alt="" width={28} height={28} style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
              <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.short}</b>
              <span style={{ height: 16, background: "#F2F2F2", borderRadius: 8 }}>
                <span
                  style={sx(
                    { display: "block", height: 16, borderRadius: 8, width: g.w },
                    g.fill.includes(":") ? css(g.fill) : { background: g.fill },
                  )}
                />
              </span>
              <b style={{ textAlign: "right", ...NUM }}>{g.v}</b>
              <span style={{ textAlign: "right", color: MUTED, ...NUM }}>{g.er}</span>
            </div>
          ))}
        </Card>
      ) : null}

      {d.socialIns.length ? (
        <section style={SECTION}>
          <H2
            title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="idea" size={28} /><span>What the content data says</span></span>}
            sub={`Read across the latest posts, plays and comments of all ${nBrands} brands`}
          />
          <InsightGrid items={d.socialIns} />
        </section>
      ) : null}

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: GRID_GAP }}>
        <Panel title={`What content works for ${socName}`} sub={`Average plays per theme${soc.sample ? `, ${soc.sample.charAt(0).toLowerCase()}${soc.sample.slice(1)}` : ""}`}>
          {soc.themes.map((t, i) => {
            const inter = isInteractionRow(t.v);
            return (
              <div key={i} style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <div style={{ display: "flex", gap: SP.s, ...T.small }}>
                  <b style={{ flex: "1 1 auto" }}>{t.t}</b>
                  <span style={{ color: MUTED, ...NUM }}>{t.n}</span>
                  <b style={NUM}>{t.v}</b>
                </div>
                {inter ? (
                  <span
                    title="Measured in interactions, not plays: not on the plays scale"
                    style={{ display: "block", height: 10, borderRadius: 5, background: HATCH, width: t.w }}
                  />
                ) : (
                  <span style={{ display: "block", height: 10, background: "#F2F2F2", borderRadius: 5 }}>
                    <span style={{ display: "block", height: 10, borderRadius: 5, background: isClient ? theme.primary : INK, width: t.w }} />
                  </span>
                )}
              </div>
            );
          })}
          {hasInteractionRows ? (
            <span style={{ ...T.meta, color: MUTED }}>Image posts are measured in interactions, not plays; their bars are not to scale.</span>
          ) : null}
        </Panel>

        <Panel title="Comment pulse" sub={soc.pulseN ? `${soc.pulseN}, sorted by what people are saying` : undefined}>
          <span style={{ display: "flex", height: 24, borderRadius: R.s, overflow: "hidden", background: "#F2F2F2" }}>
            {soc.pulse.map((z, i) => (
              <span key={i} title={`${z.k} ${z.p}`} style={sx({ display: "block", height: 24, width: z.w }, tokenise(z.c))} />
            ))}
          </span>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: SP.s }}>
            {soc.pulse.map((z, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: SP.s, background: BG, borderRadius: R.m, padding: SP.m }}>
                <span aria-hidden="true" style={sx({ width: 10, height: 10, borderRadius: 3, flex: "none" }, tokenise(z.c))} />
                <span style={{ flex: "1 1 auto", ...T.small }}>{z.k}</span>
                <b style={{ ...T.body, fontWeight: 700, ...NUM }}>{z.p}</b>
              </div>
            ))}
          </div>
          <span style={{ ...T.meta, color: MUTED }}>Questions are buying signals: answer them in captions and stories.</span>
        </Panel>

        <Panel title={`When ${socName} posts`} sub="Posts by day of week, IST">
          <div
            style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: SP.s, alignItems: "end", height: 96 }}
          >
            {soc.week.map((w) => (
              <div key={w.d} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: SP.xs }}>
                <b style={{ ...T.meta, fontWeight: 700, ...NUM }}>{w.n}</b>
                <span style={sx({ width: "100%", borderRadius: 6, height: w.h }, neutralise(w.c, theme, isClient))} />
              </div>
            ))}
          </div>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              gap: SP.s,
              ...T.meta,
              color: MUTED,
              textAlign: "center",
            }}
          >
            {soc.week.map((w) => (
              <span key={w.d}>{w.d}</span>
            ))}
          </div>
          {soc.timing ? <span style={T.small}>{soc.timing}</span> : null}
        </Panel>
      </section>

      <section style={SECTION}>
        <SectionHead title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="content" size={28} /><span>Every post</span></span>} sub="Click any post for plays, comments and a link to watch it on Instagram">
          <span style={{ ...T.small, color: MUTED }} aria-live="polite">
            {list.length} creatives, click any to open
          </span>
        </SectionHead>
        <div style={GRID4} className={GRID4_CLASS}>
          {list.map((it) => (
            <CreativeCard key={it.id} item={it} open={open} />
          ))}
        </div>
      </section>
      <TabMoves d={d} tab="content" />
    </div>
  );
}
