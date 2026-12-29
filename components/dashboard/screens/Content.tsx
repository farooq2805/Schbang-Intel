"use client";

/**
 * Social content screen (Discover stage), on the one screen template:
 * the answer, the scorecard, what to do (up to 3 actions), the evidence each
 * action rests on (who won the week, formats, stories), then everything else
 * closed in More detail: every post this week brand by brand, median reel
 * plays, themes / comment pulse / posting days, every post with filters, and
 * your top posts vs your median. View model: d.screens.content
 * (lib/insights/screens.ts); blocks read d.week, d.social, d.items.
 */
import { useState, type ReactNode } from "react";
import type { Dashboard, EvidenceView, Item, SocialBlock, WeekPostView } from "@/lib/model/dashboard";
import { SCREEN_TITLES } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import DetailModal from "../DetailModal";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { AuditScreen } from "../audit/AuditScreen";
import { dedupeItems } from "../audit/dedupe";
import type { SectionIconName } from "../icons";
import type { ScreenProps } from "../types";
import { weekPostItem } from "../week/toItem";
import { FormatEvidence, StoriesEvidence, WinnerEvidence } from "../week/WeekEvidence";
import { WeekPostStrips } from "../week/WeeklyInstagram";
import { BAD, BrandLogo, Chips, GOOD, GRID4, GRID4_CLASS, SERIES, brandChipOptions, sx, useTheme, type ChipOption, type Theme } from "../ui";
import { bestCreatives, clientBrand } from "./Overview";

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

/** Client colours only mark the client: on a competitor's chart they turn the rival grey. */
function neutralise(fragment: string, theme: Theme, isClient: boolean): string {
  if (isClient) return fragment;
  const re = new RegExp(`${theme.primary}|${theme.accent}`, "gi");
  return fragment.replace(re, "#3E4A56");
}

const HATCH = "repeating-linear-gradient(45deg, #E5E5E5 0 4px, #F2F2F2 4px 8px)";
const EMPTY_SOC: SocialBlock = { stats: [], themes: [], pulse: [], pulseN: "", week: [], timing: "", sample: "" };

/** Which picture each evidence id shows, and the icon in its head. */
const ICON: Record<string, SectionIconName> = {
  "content.winner": "win",
  "content.formats": "chart",
  "content.stories": "time",
};

/** A topic inside More detail: a title and its block (topic titles are allowed there). */
function Topic({ title, sub, children, aside }: { title: string; sub?: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="si-section" style={{ gap: "var(--sp-3)" }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "var(--sp-2) var(--sp-3)" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 }}>
          <h3 className="si-t-title" style={{ margin: 0 }}>
            {title}
          </h3>
          {sub ? <span className="si-t-meta si-muted">{sub}</span> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A light tile inside More detail (no card inside a card). */
const TILE = { background: "var(--bg)", borderRadius: "var(--radius-inner)", padding: "var(--sp-3)", display: "flex", flexDirection: "column", gap: "var(--sp-3)", minWidth: 0 } as const;

/** Themes, comment pulse and posting days for one brand. */
function BrandSocial({ d, initialBrand }: { d: Dashboard; initialBrand: string }) {
  const theme = useTheme();
  const client = clientBrand(d);
  const [brand, setBrand] = useState(initialBrand);
  const isClient = brand === client;
  const soc = d.social[brand] ?? EMPTY_SOC;
  const name = d.brands.find((b) => b.b === brand)?.short ?? brand;
  const inter = soc.themes.some((t) => isInteractionRow(t.v));
  return (
    <Topic
      title={`What content works for ${name}, comment pulse and posting days`}
      sub={soc.sample ? `Average plays per theme, ${soc.sample.charAt(0).toLowerCase()}${soc.sample.slice(1)}` : undefined}
      aside={<Chips label="Brand" options={brandChipOptions(d.brands)} value={brand} onChange={setBrand} />}
    >
      <div className="si-g12" style={{ gap: "var(--gap-cards)" }}>
        <div className="si-span-4" style={TILE}>
          <b className="si-t-body">Themes</b>
          {soc.themes.map((t, i) => {
            const hatch = isInteractionRow(t.v);
            return (
              <div key={i} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <span className="si-t-meta" style={{ display: "flex", gap: "var(--sp-2)" }}>
                  <b style={{ flex: "1 1 auto" }}>{t.t}</b>
                  <span className="si-muted si-num">{t.n}</span>
                  <b className="si-num">{t.v}</b>
                </span>
                {hatch ? (
                  <span title="Measured in interactions, not plays: not on the plays scale" style={{ display: "block", height: 8, borderRadius: 4, background: HATCH, width: t.w }} />
                ) : (
                  <span style={{ display: "block", height: 8, background: "#FFFFFF", borderRadius: 4 }}>
                    <span style={{ display: "block", height: 8, borderRadius: 4, background: isClient ? "var(--client)" : "var(--rival)", width: t.w }} />
                  </span>
                )}
              </div>
            );
          })}
          {inter ? <span className="si-t-meta si-muted">Image posts are measured in interactions, not plays; their bars are not to scale.</span> : null}
          {!soc.themes.length ? <span className="si-t-body si-muted">Not measured yet</span> : null}
        </div>
        <div className="si-span-4" style={TILE}>
          <b className="si-t-body">Comment pulse{soc.pulseN ? `, ${soc.pulseN}` : ""}</b>
          <span style={{ display: "flex", height: 16, borderRadius: 8, overflow: "hidden", background: "#FFFFFF" }}>
            {soc.pulse.map((z, i) => (
              <span key={i} title={`${z.k} ${z.p}`} style={sx({ display: "block", height: 16, width: z.w }, tokenise(z.c))} />
            ))}
          </span>
          {soc.pulse.map((z, i) => (
            <span key={i} className="si-t-meta" style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)" }}>
              <span aria-hidden="true" style={sx({ width: 8, height: 8, borderRadius: 2, flex: "none" }, tokenise(z.c))} />
              <span style={{ flex: "1 1 auto" }}>{z.k}</span>
              <b className="si-num">{z.p}</b>
            </span>
          ))}
          {!soc.pulse.length ? <span className="si-t-body si-muted">Not measured yet</span> : null}
        </div>
        <div className="si-span-4" style={TILE}>
          <b className="si-t-body">Posts by day of week, IST</b>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: "var(--sp-2)", alignItems: "end", height: 88 }}>
            {soc.week.map((w) => (
              <div key={w.d} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                <b className="si-t-meta si-num">{w.n}</b>
                <span style={sx({ width: "100%", borderRadius: 4, height: w.h }, neutralise(w.c, theme, isClient))} />
              </div>
            ))}
          </div>
          <div className="si-t-meta si-muted" style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: "var(--sp-2)", textAlign: "center" }}>
            {soc.week.map((w) => (
              <span key={w.d}>{w.d}</span>
            ))}
          </div>
          {soc.timing ? <span className="si-t-meta">{soc.timing}</span> : null}
        </div>
      </div>
    </Topic>
  );
}

/** Every Instagram post, filterable by brand and format. */
function EveryPost({ d, open, initialBrand }: { d: Dashboard; open: (i: Item) => void; initialBrand: string }) {
  const [brand, setBrand] = useState(initialBrand);
  const [type, setType] = useState<ContentType>("all");
  const [sort, setSort] = useState<ContentSort>("top");
  const list = contentList(d.items, brand, type, sort);
  return (
    <Topic title="Every post, with filters" sub="Tap any post for plays, comments and a link to watch it on Instagram">
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
        <Chips label="Brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-2)", alignItems: "center" }}>
          <Chips label="Format" options={TYPE_OPTIONS} value={type} onChange={setType} />
          <span style={{ flex: "1 1 auto" }} />
          <Chips label="Sort" variant="sort" options={SORT_OPTIONS} value={sort} onChange={setSort} />
        </div>
        <span className="si-t-meta si-muted" aria-live="polite">
          {list.length} posts
        </span>
      </div>
      <div style={GRID4} className={GRID4_CLASS}>
        {dedupeItems(list, d.creativeGroups).map((it) => (
          <CreativeCard key={it.id} item={it} open={open} />
        ))}
      </div>
    </Topic>
  );
}

/** The closed rest of the screen. Mounted only when More detail opens. */
function ContentMore({ d, open, onPost, initialBrand }: { d: Dashboard; open: (i: Item) => void; onPost: (p: WeekPostView) => void; initialBrand: string }) {
  const client = clientBrand(d);
  const best = dedupeItems(bestCreatives(d.items, client).filter((i) => i.src === "ig"), d.creativeGroups);
  return (
    <>
      {!d.week.empty ? (
        <Topic title="Every post this week, brand by brand" sub={`${d.week.thisWeek.label}, Instagram`}>
          <WeekPostStrips w={d.week} onOpen={onPost} />
        </Topic>
      ) : null}
      {d.brandBars.length ? (
        <Topic title="Median reel plays by brand" sub="How far each brand's reels travel; engagement rate on the right">
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
            {d.brandBars.map((g) => (
              <div
                key={g.short}
                className="si-t-body"
                style={{ display: "grid", gridTemplateColumns: "24px minmax(64px, 120px) minmax(40px, 1fr) minmax(48px, auto) minmax(44px, auto)", alignItems: "center", gap: "var(--sp-3)" }}
              >
                <BrandLogo src={g.logo} size={24} />
                <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{g.short}</b>
                <span style={{ height: 12, background: "var(--rival-track)", borderRadius: 6 }}>
                  <span style={{ display: "block", height: 12, borderRadius: 6, width: g.w, background: g.short === d.client.short ? "var(--client)" : "var(--rival)" }} />
                </span>
                <b className="si-num" style={{ textAlign: "right" }}>
                  {g.v}
                </b>
                <span className="si-muted si-num" style={{ textAlign: "right" }}>
                  {g.er}
                </span>
              </div>
            ))}
          </div>
        </Topic>
      ) : null}
      <BrandSocial d={d} initialBrand={initialBrand === "all" ? client : initialBrand} />
      <EveryPost d={d} open={open} initialBrand={initialBrand} />
      {best.length ? (
        <Topic title="Your top posts vs your median" sub="Your posts with the highest engagement against your own median post">
          <div style={GRID4} className={GRID4_CLASS}>
            {best.map((it) => (
              <CreativeCard key={it.id} item={it} open={open} />
            ))}
          </div>
        </Topic>
      ) : null}
    </>
  );
}

export default function ContentScreen({ d, open, initial }: ScreenProps) {
  const [sel, setSel] = useState<Item | null>(null);
  const [full, setFull] = useState(false);
  const v = d.screens?.content;
  if (!v || v.empty) return <EmptyScreen stage="discover" title={SCREEN_TITLES.content} />;
  const w = d.week;
  const client = clientBrand(d);
  const known = initial?.brand && (initial.brand === "all" || d.brands.some((x) => x.b === initial.brand)) ? initial.brand : client;
  const onPost = (p: WeekPostView) => setSel(weekPostItem(p));

  const body = (e: EvidenceView): ReactNode => {
    if (w.empty) return null;
    if (e.id === "content.winner") return <WinnerEvidence w={w} onOpen={onPost} />;
    if (e.id === "content.formats") return <FormatEvidence w={w} />;
    if (e.id === "content.stories" && !w.stories.empty) return <StoriesEvidence w={w} />;
    return null;
  };
  const blocks = v.evidence.map((e) => ({ e, b: body(e) })).filter((x) => x.b);
  const names = [...v.more, ...blocks.map((x) => x.e.claim.replace(/[.:].*$/, ""))];

  return (
    <>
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
              {blocks.map(({ e, b }) => (
                <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "chart"}>
                  {b}
                </Evidence>
              ))}
              <ContentMore d={d} open={open} onPost={onPost} initialBrand={known} />
            </EvidenceList>
          </>
        }
      />
      <DetailModal
        item={sel}
        items={d.items}
        open={(it) => {
          setSel(null);
          open(it);
        }}
        onClose={() => setSel(null)}
      />
    </>
  );
}
