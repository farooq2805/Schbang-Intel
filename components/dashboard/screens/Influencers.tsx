"use client";

/**
 * Influencers screen (Discover stage), on the one screen template: the
 * answer, the scorecard, what to do (up to 3 actions), the evidence each
 * action rests on (creator type by brand, creators shared with a rival,
 * good-fit creators, niches to tap), then everything else closed in More
 * detail. View model: d.screens.infl (lib/insights/screens.ts); blocks read
 * d.inflRows, d.shared, d.goodFit, d.niches, d.creators, d.recruit.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import type { CreatorView, Dashboard, EvidenceView, InflRow, Leg, Seg } from "@/lib/model/dashboard";
import { SCREEN_TITLES } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import GoodFit from "../GoodFit";
import { EmptyScreen } from "../kit/EmptyScreen";
import { Evidence, EvidenceList } from "../kit/Evidence";
import { AuditScreen } from "../audit/AuditScreen";
import type { SectionIconName } from "../icons";
import { IconExternal } from "../goodfit/parts";
import { NicheRest, NicheTop } from "./infl/CreatorNiches";
import { CategoriesEvidence, GoodFitPreview, SharedEvidence, categoryColours } from "./infl/InflEvidence";
import { Avatar, BrandLogo, Button, Chips, INK, InsightGrid, Legend, NUM, Pill, ScrollTable, StackBar, TD as TD0, TH as TH0, brandChipOptions, css } from "../ui";

const TH: CSSProperties = { ...TH0, verticalAlign: "bottom" };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = TD0;
const TDR: CSSProperties = { ...TD, textAlign: "right", ...NUM };

/** Creator size is ordinal: one ink ramp, light to dark. Brand hues stay reserved for brands. */
const SIZE_RAMP = ["#3E4A56", "#7C8794", "#B4BCC4", "#DADFE3"];
function recolour(leg: Leg[], ramp: readonly string[]): Map<string, string> {
  return new Map(leg.map((l, i) => [l.k, ramp[i] ?? "#BDBDBD"]));
}
const legWith = (leg: Leg[], m: Map<string, string>): Leg[] => leg.map((l) => ({ ...l, c: `background: ${m.get(l.k) ?? "#BDBDBD"}` }));
const segsWith = (segs: Seg[], m: Map<string, string>): Seg[] => segs.map((z) => ({ ...z, c: m.has(z.k) ? `background: ${m.get(z.k)}` : z.c }));

/** Plain-word definitions for the table terms. */
const DEF = {
  ratio: "Plays on the post divided by the creator’s followers: above 1x means the post reached beyond their own base",
  vsBrand: "Plays from tagged posts as a share of the brand’s own follower count",
  medCreator: "Median follower count of the creators who tagged the brand",
  medReel: "Median plays of the reels that tagged the brand",
};

export type CreatorSort = "plays" | "fol" | "ratio";
export const CREATOR_LIMIT = 15;

/** Creators filtered by tagged brand ("all" = every brand) and sorted (prototype crAll). */
export function filterCreators(creators: CreatorView[], brand: string, sort: CreatorSort): CreatorView[] {
  return creators
    .filter((c) => brand === "all" || c.brandList.includes(brand))
    .slice()
    .sort((a, b) => (sort === "fol" ? b.folN - a.folN : sort === "ratio" ? b.ratioN - a.ratioN : b.playsN - a.playsN));
}

const NUM_WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export function numWord(n: number): string {
  return NUM_WORDS[n] ?? String(n);
}

/**
 * One line on who discloses paid creator posts, derived from inflRows.
 * Prototype copy for the demo: "All RiteBite. Yoga Bar: none".
 */
export function paidSubline(rows: InflRow[], total: number, clientBrand: string, clientShort: string): string {
  if (!total) return "None disclosed by any brand";
  const client = rows.find((r) => r.brand === clientBrand);
  const others = rows.filter((r) => r.brand !== clientBrand && r.paid > 0);
  const clientPart = `${clientShort}: ${client && client.paid > 0 ? client.paid : "none"}`;
  if (others.length === 1 && others[0].paid === total) return `All ${others[0].short}. ${clientPart}`;
  if (!others.length) return `All ${clientShort}.`;
  return `${others.map((r) => `${r.short} ${r.paid}`).join(", ")}. ${clientPart}`;
}

function clientRef(d: Dashboard) {
  const me = d.comp.find((c) => c.me);
  return { brand: me?.brand ?? d.client.name, short: me?.short ?? d.client.short };
}

function Abbr({ children, def }: { children: string; def: string }) {
  return (
    <span title={def} style={{ textDecoration: "underline dotted", textUnderlineOffset: 3, cursor: "help" }}>
      {children}
    </span>
  );
}

const PROFILE: CSSProperties = {
  flex: "none",
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  minHeight: 44,
  padding: "0 var(--sp-3)",
  borderRadius: "var(--radius-chip)",
  border: "1px solid var(--border-strong)",
  background: "#FFFFFF",
  color: INK,
  textDecoration: "none",
  fontWeight: 600,
};

/** A topic inside More detail: a title and its block (topic titles are allowed there). */
function Topic({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="si-section" style={{ gap: "var(--sp-3)" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <h3 className="si-t-title" style={{ margin: 0 }}>
          {title}
        </h3>
        {sub ? <span className="si-t-meta si-muted">{sub}</span> : null}
      </div>
      {children}
    </section>
  );
}

/** Every creator, filterable by tagged brand and sortable. */
function EveryCreator({ d, initialBrand }: { d: Dashboard; initialBrand: string }) {
  const [brand, setBrand] = useState(initialBrand);
  const [sort, setSort] = useState<CreatorSort>("plays");
  const [showAll, setShowAll] = useState(false);
  const all = useMemo(() => filterCreators(d.creators, brand, sort), [d.creators, brand, sort]);
  const list = showAll ? all : all.slice(0, CREATOR_LIMIT);
  const showDeal = new Set(list.map((c) => c.paid)).size > 1;
  const catColors = categoryColours(d.legCat);
  return (
    <Topic title="Every creator, with filters" sub={`Showing ${list.length} of ${all.length} creators. Click a name to open their profile.`}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-2)", alignItems: "center" }}>
        <Chips label="Tagged brand" options={brandChipOptions(d.brands, { all: true })} value={brand} onChange={setBrand} />
        <span style={{ flex: "1 1 auto" }} />
        <Chips<CreatorSort>
          label="Sort creators"
          variant="sort"
          options={[
            { key: "plays", label: "Most plays" },
            { key: "fol", label: "Biggest" },
            { key: "ratio", label: "Reach beyond base" },
          ]}
          value={sort}
          onChange={setSort}
        />
      </div>
      <ScrollTable label="Every creator" minWidth={showDeal ? 960 : 880}>
        <table className="si-t-body" style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th style={TH}>Creator</th>
              <th style={TH}>Tagged</th>
              <th style={TH}>Type</th>
              <th style={THR}>Followers</th>
              <th style={THR}>Plays</th>
              <th style={THR}>
                <Abbr def={DEF.ratio}>Plays ÷ followers</Abbr>
              </th>
              {showDeal ? <th style={TH}>Deal</th> : null}
              <th style={TH}>Their post</th>
            </tr>
          </thead>
          <tbody>
            {list.map((c) => (
              <tr key={c.u}>
                <td style={TD}>
                  <a href={c.link} target="_blank" rel="noopener noreferrer" className="si-link si-tap-inline" style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-3)", color: INK, textDecoration: "none" }}>
                    <Avatar ini={c.ini} av={c.av} src={c.pic} size={32} />
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <span className="si-t-body" style={{ fontWeight: 600 }}>
                        {c.u}
                      </span>
                      <span className="si-t-meta si-muted">{c.tier}</span>
                    </span>
                  </a>
                </td>
                <td style={TD}>{c.brands}</td>
                <td style={{ ...TD, whiteSpace: "nowrap" }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-2)" }}>
                    <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: catColors.get(c.cat) ?? "#BDBDBD" }} />
                    {c.cat}
                  </span>
                </td>
                <td style={TDR}>{c.fol}</td>
                <td style={{ ...TDR, fontWeight: 600 }}>{c.plays}</td>
                <td style={TDR}>{c.ratio}</td>
                {showDeal ? (
                  <td style={TD}>
                    <Pill style={c.paidStyle}>{c.paid}</Pill>
                  </td>
                ) : null}
                <td style={{ ...TD, maxWidth: 260 }}>
                  <a
                    href={c.post}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={c.cap}
                    className="si-tap-inline si-t-meta"
                    style={{ display: "block", color: "#333333", textDecoration: "underline", textUnderlineOffset: 3, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                  >
                    {c.cap}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      {all.length > CREATOR_LIMIT ? (
        <Button light onClick={() => setShowAll((v) => !v)} ariaExpanded={showAll} style={{ alignSelf: "flex-start" }}>
          {showAll ? "Show fewer" : `Show all ${all.length}`}
        </Button>
      ) : null}
      <span className="si-t-meta si-muted">
        Creator type is read from each creator’s bio and caption. Initials stand in where no profile photo was captured.
        {!showDeal && list.length ? ` Every creator shown is ${list[0].paid.toLowerCase()}, so the deal column is hidden.` : ""}
      </span>
    </Topic>
  );
}

/** Every brand's creator numbers: the full per-brand table. */
function BrandTable({ d, perBrand }: { d: Dashboard; perBrand: number }) {
  const catColors = categoryColours(d.legCat);
  const sizeColors = recolour(d.legTier, SIZE_RAMP);
  return (
    <Topic title="Every brand's creator numbers" sub={perBrand ? `Latest ~${perBrand} tagged posts per brand` : undefined}>
      <ScrollTable label="Creators by brand" minWidth={980}>
        <table className="si-t-body" style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%" }}>
          <thead>
            <tr style={{ textAlign: "left" }}>
              <th style={TH}>Brand</th>
              <th style={THR}>Creators</th>
              <th style={THR}>Last 20 tags in</th>
              <th style={THR}>Plays from tags</th>
              <th style={THR}>
                <Abbr def={DEF.medReel}>Median reel</Abbr>
              </th>
              <th style={THR}>
                <Abbr def={DEF.medCreator}>Median creator</Abbr>
              </th>
              <th style={THR}>
                <Abbr def={DEF.vsBrand}>vs brand followers</Abbr>
              </th>
              <th style={TH}>Creator type</th>
              <th style={TH}>Creator size</th>
              <th style={TH}>Paid</th>
            </tr>
          </thead>
          <tbody>
            {d.inflRows.map((k) => (
              <tr key={k.brand} style={css(k.row)}>
                <td style={TD}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--sp-3)" }}>
                    <BrandLogo src={k.logo} size={24} />
                    <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{k.short}</span>
                  </span>
                </td>
                <td style={TDR}>{k.creators}</td>
                <td style={{ ...TDR, whiteSpace: "nowrap" }}>{k.speed}</td>
                <td style={{ ...TDR, fontWeight: 600 }}>{k.plays}</td>
                <td style={TDR}>{k.med}</td>
                <td style={TDR}>{k.medF}</td>
                <td style={TDR}>{k.reach}</td>
                <td style={{ ...TD, minWidth: 120 }}>
                  <span style={{ display: "flex" }}>
                    <StackBar segs={segsWith(k.cats, catColors)} h={12} />
                  </span>
                </td>
                <td style={{ ...TD, minWidth: 110 }}>
                  <span style={{ display: "flex" }}>
                    <StackBar segs={segsWith(k.tiers, sizeColors)} h={12} />
                  </span>
                </td>
                <td className="si-t-meta" style={{ ...TD, whiteSpace: "nowrap" }}>
                  {k.paidLabel}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--sp-2) var(--sp-5)" }}>
        <div style={{ display: "flex", gap: "var(--sp-3)", alignItems: "center" }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            Type
          </span>
          <Legend items={legWith(d.legCat, catColors)} />
        </div>
        <div style={{ display: "flex", gap: "var(--sp-3)", alignItems: "center" }}>
          <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
            Size
          </span>
          <Legend items={legWith(d.legTier, sizeColors)} />
        </div>
      </div>
    </Topic>
  );
}

/** Creators who post for a rival, not for you, and reach beyond their followers. */
function Recruit({ d }: { d: Dashboard }) {
  if (!d.recruit.length) return null;
  return (
    <Topic title="Creators who post for a rival, not you" sub="They reach well beyond their own followers">
      <ul className="si-g12" style={{ listStyle: "none", margin: 0, padding: 0, gap: "var(--gap-cards)" }}>
        {d.recruit.map((c) => (
          <li key={c.u} className="si-span-6" style={{ display: "flex", gap: "var(--sp-3)", alignItems: "flex-start", padding: "var(--sp-3)", borderRadius: "var(--radius-inner)", background: "var(--bg)", minWidth: 0 }}>
            <Avatar ini={c.ini} av={c.av} src={c.pic} />
            <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 }}>
              <b className="si-t-body">{c.u}</b>
              <span className="si-t-meta si-muted si-num">
                {c.fol} followers, {c.cat.toLowerCase()}, {c.plays} plays, {c.ratio} followers
              </span>
              <span className="si-t-meta">{c.why}</span>
            </div>
            <a href={c.link} target="_blank" rel="noopener noreferrer" className="si-chip si-tap si-t-meta" aria-label={`${c.u} on Instagram (new tab)`} style={PROFILE}>
              Profile <IconExternal size={14} />
            </a>
          </li>
        ))}
      </ul>
    </Topic>
  );
}

/** The closed rest of the screen. Mounted only when More detail opens. */
function InflMore({ d, initialBrand, perBrand }: { d: Dashboard; initialBrand: string; perBrand: number }) {
  return (
    <>
      <EveryCreator d={d} initialBrand={initialBrand} />
      <BrandTable d={d} perBrand={perBrand} />
      <Recruit d={d} />
      {!d.goodFit.empty ? (
        <Topic title="Every good-fit creator, with filters and a shortlist" sub={d.goodFit.source}>
          <GoodFit d={d} bare />
        </Topic>
      ) : null}
      {d.niches && !d.niches.empty && d.niches.niches.length > 3 ? (
        <Topic title="The other niches and how they are scored">
          <NicheRest v={d.niches} />
        </Topic>
      ) : null}
      {d.inflIns.length ? (
        <Topic title="What the creator data says" sub="Read across every tagged post and each creator’s profile">
          <InsightGrid items={d.inflIns} />
        </Topic>
      ) : null}
    </>
  );
}

const ICON: Record<string, SectionIconName> = {
  "infl.categories": "creators",
  "infl.shared": "layers",
  "infl.goodfit": "discover",
  "infl.niches": "target",
};

export default function InfluencersScreen({ d, initial }: ScreenProps) {
  const [full, setFull] = useState(false);
  const v = d.screens?.infl;
  if (!v || v.empty) return <EmptyScreen stage="discover" title={SCREEN_TITLES.infl} />;
  const cl = clientRef(d);
  const perBrand = d.inflRows.length ? Math.round(d.inflStats.posts / d.inflRows.length) : 0;
  const initialBrand = initial?.brand && d.brands.some((b) => b.b === initial.brand) ? initial.brand : "all";

  const body = (e: EvidenceView): ReactNode => {
    if (e.id === "infl.categories" && d.inflRows.length) return <CategoriesEvidence rows={d.inflRows} leg={d.legCat} clientBrand={cl.brand} />;
    if (e.id === "infl.shared" && d.shared.length) return <SharedEvidence shared={d.shared} />;
    if (e.id === "infl.goodfit" && !d.goodFit.empty) return <GoodFitPreview prospects={d.goodFit.prospects} />;
    if (e.id === "infl.niches") return <NicheTop v={d.niches} client={cl.short} />;
    return null;
  };
  const blocks = v.evidence.map((e) => ({ e, b: body(e) })).filter((x) => x.b);
  const names = [...v.more, ...blocks.map((x) => x.e.claim.replace(/[.:].*$/, ""))];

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
            {blocks.map(({ e, b }) => (
              <Evidence key={e.id} ev={e} icon={ICON[e.id] ?? "creators"}>
                {b}
              </Evidence>
            ))}
            <InflMore d={d} initialBrand={initialBrand} perBrand={perBrand} />
          </EvidenceList>
        </>
      }
    />
  );
}
