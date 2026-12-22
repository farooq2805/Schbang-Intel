"use client";

/**
 * Influencers screen (prototype inflS + inflChips / crSortChips / crList):
 * hero stats, insights, per-brand creator table, recruit + shared lists and
 * the filterable "Every creator" table.
 */
import { useMemo, useState, type CSSProperties } from "react";
import type { CreatorView, Dashboard, InflRow } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import GoodFit, { GOOD_FIT_ID } from "../GoodFit";
import { IconExternal } from "../goodfit/parts";
import {
  Avatar,
  BG,
  BORDER_STRONG,
  BrandLogo,
  Button,
  CARD,
  Chips,
  DarkPanel,
  H2,
  H3,
  HERO,
  HERO_CLASS,
  INK,
  InsightGrid,
  LABEL,
  Legend,
  MUTED,
  MUTED_ON_DARK,
  NUM,
  ORANGE,
  PANEL_PAD,
  Pill,
  R,
  SCREEN,
  SCREEN_CLASS,
  SECTION,
  SP,
  ScrollTable,
  StackBar,
  StatTile,
  T,
  TD as TD0,
  TH as TH0,
  brandChipOptions,
  css,
  sx,
  toneColor,
} from "../ui";
import { TabMoves, TabVerdict } from "../verdict/TabVerdict";

const TH: CSSProperties = { ...TH0, verticalAlign: "bottom" };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = TD0;
const TDR: CSSProperties = { ...TD, textAlign: "right", ...NUM };

/** Plain-word definitions for the table terms (from the screen's own subtitles). */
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
 * Sub line of the "Paid creator posts" tile, derived from inflRows.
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

const PROFILE_LINK: CSSProperties = {
  flex: "none",
  display: "inline-flex",
  alignItems: "center",
  gap: SP.xs,
  minHeight: 36,
  padding: "0 12px",
  borderRadius: R.pill,
  ...T.meta,
  fontWeight: 600,
  textDecoration: "none",
};

function Abbr({ children, def }: { children: string; def: string }) {
  return (
    <span title={def} style={{ textDecoration: "underline dotted", textUnderlineOffset: 3, cursor: "help" }}>
      {children}
    </span>
  );
}

export default function InfluencersScreen({ d, initial }: ScreenProps) {
  const cl = clientRef(d);
  const st = d.inflStats;
  const rivals = d.comp.filter((c) => !c.me).length;
  const [brand, setBrand] = useState<string>(() =>
    initial?.brand && d.brands.some((b) => b.b === initial.brand) ? initial.brand : "all",
  );
  const [sort, setSort] = useState<CreatorSort>("plays");
  const all = useMemo(() => filterCreators(d.creators, brand, sort), [d.creators, brand, sort]);
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? all : all.slice(0, CREATOR_LIMIT);
  const showDeal = new Set(list.map((c) => c.paid)).size > 1;
  const perBrand = d.inflRows.length ? Math.round(st.posts / d.inflRows.length) : 0;
  const goodFitN = d.goodFit?.prospects.filter((p) => !p.alsoSeen).length ?? 0;

  return (
    <div className={SCREEN_CLASS} style={SCREEN}>
      <TabVerdict d={d} tab="infl" />
      <DarkPanel>
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s, maxWidth: 680 }}>
          <span style={{ ...LABEL, color: MUTED_ON_DARK }}>Influencer tracker</span>
          <h2 className={HERO_CLASS} style={HERO}>
            Lots of creators tag {cl.short}. Few of them are heard.
          </h2>
          <p style={{ margin: 0, ...T.body, color: "#D4D4D4" }}>
            The latest {st.posts} Instagram posts that tagged {cl.short} or one of {numWord(rivals)} competitors, and the {st.creators} creators
            behind them.
          </p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(170px, 100%), 1fr))", gap: SP.m }}>
          <StatTile dark label="Creators tracked" value={st.creators} sub={`${st.nano} are nano (under 10K)`} subColor={MUTED_ON_DARK} />
          <StatTile
            dark
            label={`${cl.short} tagged-post plays`}
            value={st.clientPlays}
            sub={st.leader && st.leader !== cl.short ? `${st.leader} gets ${st.leaderX} more` : `Most plays of all ${rivals + 1} brands`}
            subColor={toneColor(st.leader && st.leader !== cl.short ? "bad" : "good", true)}
          />
          <StatTile dark label={`Last 20 ${cl.short} tags came in`} value={st.clientSpeed} sub="People already talk about you" subColor={toneColor("good", true)} />
          <StatTile dark label="Paid creator posts" value={st.paid} sub={paidSubline(d.inflRows, st.paid, cl.brand, cl.short)} subColor="#D4D4D4" />
        </div>
        {goodFitN ? (
          <a
            href={`#${GOOD_FIT_ID}`}
            className="si-cta si-tap"
            style={{
              alignSelf: "flex-start",
              display: "inline-flex",
              alignItems: "center",
              gap: SP.s,
              minHeight: 40,
              padding: "8px 16px",
              borderRadius: R.pill,
              background: ORANGE,
              color: INK,
              ...T.small,
              fontWeight: 600,
              textDecoration: "none",
            }}
          >
            {goodFitN} good-fit creators you have not worked with yet
            <span aria-hidden="true" style={{ display: "inline-flex" }}>
              <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </span>
          </a>
        ) : null}
      </DarkPanel>

      <section style={SECTION}>
        <H2 title="What the creator data says" sub="Read across every tagged post and each creator’s profile" />
        <InsightGrid items={d.inflIns} />
      </section>

      <section style={SECTION}>
        <H2 title="Who talks about each brand" sub={`Latest ~${perBrand} tagged posts per brand`} />
        <div style={sx(CARD, { padding: SP.s, overflow: "hidden" })}>
          <ScrollTable label="Creators by brand" minWidth={980}>
            <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", ...T.body }}>
              <thead>
                <tr style={{ textAlign: "left", color: MUTED }}>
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
                      <span style={{ display: "inline-flex", alignItems: "center", gap: SP.m }}>
                        <BrandLogo src={k.logo} size={28} />
                        <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{k.short}</span>
                      </span>
                    </td>
                    <td style={TDR}>{k.creators}</td>
                    <td style={{ ...TDR, whiteSpace: "nowrap" }}>{k.speed}</td>
                    <td style={{ ...TDR, fontWeight: 700 }}>{k.plays}</td>
                    <td style={TDR}>{k.med}</td>
                    <td style={TDR}>{k.medF}</td>
                    <td style={TDR}>{k.reach}</td>
                    <td style={{ ...TD, minWidth: 120 }}>
                      <span style={{ display: "flex" }}>
                        <StackBar segs={k.cats} h={12} />
                      </span>
                    </td>
                    <td style={{ ...TD, minWidth: 110 }}>
                      <span style={{ display: "flex" }}>
                        <StackBar segs={k.tiers} h={12} />
                      </span>
                    </td>
                    <td style={{ ...TD, ...T.meta, whiteSpace: "nowrap" }}>{k.paidLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 32px" }}>
          <div style={{ display: "flex", gap: SP.m, alignItems: "center" }}>
            <span style={LABEL}>Type</span>
            <Legend items={d.legCat} />
          </div>
          <div style={{ display: "flex", gap: SP.m, alignItems: "center" }}>
            <span style={LABEL}>Size</span>
            <Legend items={d.legTier} />
          </div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(340px, 100%), 1fr))", gap: SP.l, alignItems: "start" }}>
        <section style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l })}>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <H3>Recruit for {cl.short}</H3>
            <span style={{ ...T.small, color: MUTED }}>Creators who post for a competitor, not for you, and reach well beyond their followers</span>
          </div>
          {d.recruit.map((c) => (
            <div key={c.u} style={{ display: "flex", gap: SP.m, alignItems: "flex-start", paddingTop: SP.m, borderTop: "1px solid #F0F0F0" }}>
              <Avatar ini={c.ini} av={c.av} />
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, flex: "1 1 auto", minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 8px", alignItems: "baseline" }}>
                  <span style={{ ...T.body, fontWeight: 600 }}>{c.u}</span>
                  <span style={{ ...T.meta, color: MUTED }}>
                    {c.fol} followers, {c.cat}
                  </span>
                </div>
                <span style={{ ...T.small, color: "#333333" }}>{c.why}</span>
                <div style={{ display: "flex", gap: SP.s, flexWrap: "wrap", paddingTop: SP.xs }}>
                  <Pill style={{ background: BG, color: INK, ...NUM }}>{c.plays} plays</Pill>
                  <Pill style={{ background: BG, color: INK, ...NUM }}>
                    <span title={DEF.ratio}>{c.ratio} followers</span>
                  </Pill>
                </div>
              </div>
              <a
                href={c.link}
                target="_blank"
                rel="noopener noreferrer"
                className="si-chip si-tap"
                aria-label={`${c.u} on Instagram (new tab)`}
                style={{ ...PROFILE_LINK, border: `1px solid ${BORDER_STRONG}`, color: INK, background: "#FFFFFF" }}
              >
                Profile <IconExternal size={14} />
              </a>
            </div>
          ))}
        </section>
        <section
          className="si-panel"
          style={{ background: INK, color: "#FFFFFF", borderRadius: R.l, padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <H3>Creators who tag more than one brand</H3>
            <span style={{ ...T.small, color: MUTED_ON_DARK }}>Loyalty is up for grabs: lock in the ones who already post about you</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
            {d.shared.map((c) => (
              <div key={c.u} style={{ display: "flex", gap: SP.m, alignItems: "center", background: "#1A1A1A", borderRadius: R.m, padding: SP.m }}>
                <Avatar ini={c.ini} av={c.av} />
                <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, flex: "1 1 auto", minWidth: 0 }}>
                  <span style={{ ...T.body, fontWeight: 600 }}>{c.u}</span>
                  <span style={{ ...T.meta, color: MUTED_ON_DARK, ...NUM }}>
                    {c.fol} followers, {c.plays} plays
                  </span>
                  <span style={{ ...T.meta, fontWeight: 600, color: "#FFFFFF" }}>Tags {c.brands}</span>
                </div>
                <a
                  href={c.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="si-tap"
                  aria-label={`${c.u} on Instagram (new tab)`}
                  style={{ ...PROFILE_LINK, background: "#FFFFFF", color: INK }}
                >
                  Profile <IconExternal size={14} />
                </a>
              </div>
            ))}
          </div>
          <div style={{ border: "1px solid #333333", borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={{ ...LABEL, color: toneColor("good", true) }}>Schbang move</span>
            <span style={T.small}>
              Seed 20 recipe creators (1K–30K followers) with a monthly product box and one brief: a 30-second recipe using {cl.short}. Track plays
              here every week.
            </span>
          </div>
        </section>
      </div>

      <section style={SECTION}>
        <H2 title="Every creator" sub={`Showing ${list.length} of ${all.length} creators. Click a name to open their profile.`} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center" }}>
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
        <div style={sx(CARD, { padding: SP.s, overflow: "hidden" })}>
          <ScrollTable label="Every creator" minWidth={showDeal ? 960 : 880}>
            <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", ...T.body }}>
              <thead>
                <tr style={{ textAlign: "left", color: MUTED }}>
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
                      <a
                        href={c.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="si-link si-tap-inline"
                        style={{ display: "inline-flex", alignItems: "center", gap: SP.m, color: INK, textDecoration: "none" }}
                      >
                        <Avatar ini={c.ini} av={c.av} size={32} />
                        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                          <span style={{ ...T.small, fontWeight: 600 }}>{c.u}</span>
                          <span style={{ ...T.meta, color: MUTED }}>{c.tier}</span>
                        </span>
                      </a>
                    </td>
                    <td style={{ ...TD, ...T.small }}>{c.brands}</td>
                    <td style={{ ...TD, ...T.small, whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s }}>
                        <span aria-hidden="true" style={sx({ width: 8, height: 8, borderRadius: "50%" }, c.catDot)} />
                        {c.cat}
                      </span>
                    </td>
                    <td style={TDR}>{c.fol}</td>
                    <td style={{ ...TDR, fontWeight: 700 }}>{c.plays}</td>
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
                        className="si-tap-inline"
                        style={{
                          display: "block",
                          ...T.meta,
                          fontWeight: 400,
                          color: "#333333",
                          textDecoration: "underline",
                          textUnderlineOffset: 3,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        {c.cap}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
        {all.length > CREATOR_LIMIT ? (
          <Button light onClick={() => setShowAll((v) => !v)} ariaExpanded={showAll} style={{ alignSelf: "flex-start" }}>
            {showAll ? "Show fewer" : `Show all ${all.length}`}
          </Button>
        ) : null}
        <span style={{ ...T.meta, color: MUTED }}>
          Creator type is read from each creator’s bio and caption. Profile photos are not stored; initials stand in.
          {!showDeal && list.length ? ` Every creator shown is ${list[0].paid.toLowerCase()}, so the deal column is hidden.` : ""}
        </span>
      </section>

      <GoodFit d={d} />
      <TabMoves d={d} tab="infl" />
    </div>
  );
}
