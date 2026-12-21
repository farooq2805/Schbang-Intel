"use client";

/**
 * Influencers screen (prototype inflS + inflChips / crSortChips / crList):
 * hero stats, insights, per-brand creator table, recruit + shared lists and
 * the filterable "Every creator" table.
 */
import { useMemo, useState, type CSSProperties } from "react";
import type { CreatorView, Dashboard, InflRow } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import {
  Avatar,
  BrandLogo,
  CARD,
  Chips,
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

const TH: CSSProperties = { padding: 12, fontWeight: 600 };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = { padding: 12, borderTop: "1px solid #F0F0F0" };
const TDR: CSSProperties = { ...TD, textAlign: "right" };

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
  minHeight: 36,
  padding: "0 12px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 700,
  textDecoration: "none",
};

export default function InfluencersScreen({ d, initial }: ScreenProps) {
  const theme = useTheme();
  const cl = clientRef(d);
  const st = d.inflStats;
  const rivals = d.comp.filter((c) => !c.me).length;
  const [brand, setBrand] = useState<string>(() =>
    initial?.brand && d.brands.some((b) => b.b === initial.brand) ? initial.brand : "all",
  );
  const [sort, setSort] = useState<CreatorSort>("plays");
  const all = useMemo(() => filterCreators(d.creators, brand, sort), [d.creators, brand, sort]);
  const list = all.slice(0, CREATOR_LIMIT);
  const perBrand = d.inflRows.length ? Math.round(st.posts / d.inflRows.length) : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div
        style={{
          background: INK,
          color: "#FFFFFF",
          borderRadius: 28,
          padding: 26,
          display: "flex",
          flexDirection: "column",
          gap: 18,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <span
          aria-hidden="true"
          style={{ position: "absolute", right: -90, top: -110, width: 260, height: 260, borderRadius: "50%", background: theme.accent, opacity: 0.9 }}
        />
        <div style={{ display: "flex", flexDirection: "column", gap: 6, maxWidth: 640, position: "relative" }}>
          <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", color: theme.primary }}>INFLUENCER TRACKER</span>
          <b style={{ fontSize: 26, lineHeight: "32px", letterSpacing: "-0.02em" }}>
            Lots of creators tag {cl.short}. Few of them are heard.
          </b>
          <span style={{ fontSize: 14, lineHeight: "21px", color: "#D4D4D4" }}>
            The latest {st.posts} Instagram posts that tagged {cl.short} or one of {numWord(rivals)} competitors, and the {st.creators}{" "}
            creators behind them.
          </span>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, position: "relative" }}>
          <StatTile dark label="Creators tracked" value={st.creators} sub={`${st.nano} are nano (under 10K)`} subColor="#A3A3A3" />
          <StatTile
            dark
            label={`${cl.short} tagged-post plays`}
            value={st.clientPlays}
            sub={st.leader && st.leader !== cl.short ? `${st.leader} gets ${st.leaderX} more` : `Most plays of all ${rivals + 1} brands`}
            subColor="#FF8FB4"
          />
          <StatTile dark label={`Last 20 ${cl.short} tags came in`} value={st.clientSpeed} sub="People already talk about you" subColor="#7CE08A" />
          <StatTile dark label="Paid creator posts" value={st.paid} sub={paidSubline(d.inflRows, st.paid, cl.brand, cl.short)} subColor={theme.primary} />
        </div>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <H2 title="What the creator data says" sub="Read across every tagged post and each creator’s profile" />
        <InsightGrid items={d.inflIns} />
      </section>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <H2 title="Who talks about each brand" sub={`Latest ~${perBrand} tagged posts per brand`} />
        <div style={sx(CARD, { padding: "8px 8px 4px", overflowX: "auto" })}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", minWidth: 1040, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", color: MUTED, fontSize: 12 }}>
                <th style={TH}>Brand</th>
                <th style={THR}>Creators</th>
                <th style={THR}>Last 20 tags in</th>
                <th style={THR}>Plays from tags</th>
                <th style={THR}>Median reel</th>
                <th style={THR}>Median creator</th>
                <th style={THR}>vs brand followers</th>
                <th style={TH}>Creator type</th>
                <th style={TH}>Creator size</th>
                <th style={TH}>Paid</th>
              </tr>
            </thead>
            <tbody>
              {d.inflRows.map((k) => (
                <tr key={k.brand} style={css(k.row)}>
                  <td style={TD}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                      <BrandLogo src={k.logo} size={30} />
                      <b style={{ whiteSpace: "nowrap" }}>{k.short}</b>
                    </span>
                  </td>
                  <td style={{ ...TDR, fontVariantNumeric: "tabular-nums" }}>{k.creators}</td>
                  <td style={{ ...TDR, whiteSpace: "nowrap" }}>{k.speed}</td>
                  <td style={TDR}>
                    <b>{k.plays}</b>
                  </td>
                  <td style={TDR}>{k.med}</td>
                  <td style={TDR}>{k.medF}</td>
                  <td style={TDR}>{k.reach}</td>
                  <td style={{ ...TD, minWidth: 150 }}>
                    <span style={{ display: "flex" }}>
                      <StackBar segs={k.cats} h={12} />
                    </span>
                  </td>
                  <td style={{ ...TD, minWidth: 130 }}>
                    <span style={{ display: "flex" }}>
                      <StackBar segs={k.tiers} h={12} />
                    </span>
                  </td>
                  <td style={{ ...TD, fontSize: 12, whiteSpace: "nowrap" }}>{k.paidLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 28px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <b style={{ fontSize: 12 }}>Type</b>
            <Legend items={d.legCat} />
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <b style={{ fontSize: 12 }}>Size</b>
            <Legend items={d.legTier} />
          </div>
        </div>
      </section>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(340px, 1fr))", gap: 16 }}>
        <section style={sx(CARD, { padding: 22, display: "flex", flexDirection: "column", gap: 14 })}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <b style={{ fontSize: 18 }}>Recruit for {cl.short}</b>
            <span style={{ fontSize: 13, color: MUTED }}>Creators who post for a competitor, not for you, and reach well beyond their followers</span>
          </div>
          {d.recruit.map((c) => (
            <div key={c.u} style={{ display: "flex", gap: 12, alignItems: "flex-start", paddingTop: 12, borderTop: "1px solid #F0F0F0" }}>
              <Avatar ini={c.ini} av={c.av} />
              <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 auto", minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 10px", alignItems: "baseline" }}>
                  <b style={{ fontSize: 14 }}>{c.u}</b>
                  <span style={{ fontSize: 12, color: MUTED }}>
                    {c.fol} followers · {c.cat}
                  </span>
                </div>
                <span style={{ fontSize: 13, lineHeight: "19px", color: "#333333" }}>{c.why}</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 2 }}>
                  <span style={{ padding: "3px 10px", borderRadius: 999, background: "#F6F5F2", fontSize: 12, fontWeight: 700 }}>{c.plays} plays</span>
                  <span style={{ padding: "3px 10px", borderRadius: 999, background: theme.primary, fontSize: 12, fontWeight: 700 }}>
                    {c.ratio} followers
                  </span>
                </div>
              </div>
              <a href={c.link} target="_blank" rel="noopener" style={{ ...PROFILE_LINK, border: "1px solid #DADADA", color: INK }}>
                Profile ↗
              </a>
            </div>
          ))}
        </section>
        <section style={{ background: INK, color: "#FFFFFF", borderRadius: 24, padding: 22, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <b style={{ fontSize: 18 }}>Creators who tag more than one brand</b>
            <span style={{ fontSize: 13, color: "#A3A3A3" }}>Loyalty is up for grabs: lock in the ones who already post about you</span>
          </div>
          {d.shared.map((c) => (
            <div key={c.u} style={{ display: "flex", gap: 12, alignItems: "center", background: "#1A1A1A", borderRadius: 16, padding: 12 }}>
              <Avatar ini={c.ini} av={c.av} />
              <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: "1 1 auto", minWidth: 0 }}>
                <b style={{ fontSize: 14 }}>{c.u}</b>
                <span style={{ fontSize: 12, color: "#A3A3A3" }}>
                  {c.fol} followers · {c.plays} plays
                </span>
                <span style={{ fontSize: 12, fontWeight: 700, color: theme.primary }}>Tags {c.brands}</span>
              </div>
              <a href={c.link} target="_blank" rel="noopener" style={{ ...PROFILE_LINK, background: "#FFFFFF", color: INK }}>
                Profile ↗
              </a>
            </div>
          ))}
          <div style={{ marginTop: "auto", background: "#262626", borderRadius: 16, padding: 14, display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#7CE08A" }}>SCHBANG MOVE</span>
            <span style={{ fontSize: 13, lineHeight: "19px" }}>
              Seed 20 recipe creators (1K–30K followers) with a monthly product box and one brief: a 30-second recipe using {cl.short}. Track
              plays here every week.
            </span>
          </div>
        </section>
      </div>

      <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <H2 title="Every creator" sub={`Showing ${list.length} of ${all.length} creators · click a name to open their profile`} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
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
        <div style={sx(CARD, { padding: "8px 8px 4px", overflowX: "auto" })}>
          <table style={{ borderCollapse: "separate", borderSpacing: 0, width: "100%", minWidth: 960, fontSize: 14 }}>
            <thead>
              <tr style={{ textAlign: "left", color: MUTED, fontSize: 12 }}>
                <th style={TH}>Creator</th>
                <th style={TH}>Tagged</th>
                <th style={TH}>Type</th>
                <th style={THR}>Followers</th>
                <th style={THR}>Plays</th>
                <th style={THR}>Plays ÷ followers</th>
                <th style={TH}>Deal</th>
                <th style={TH}>Their post</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => (
                <tr key={c.u}>
                  <td style={TD}>
                    <a href={c.link} target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 10, color: INK, textDecoration: "none" }}>
                      <Avatar ini={c.ini} av={c.av} size={32} />
                      <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                        <b style={{ fontSize: 13 }}>{c.u}</b>
                        <span style={{ fontSize: 11, color: MUTED }}>{c.tier}</span>
                      </span>
                    </a>
                  </td>
                  <td style={{ ...TD, fontSize: 13 }}>{c.brands}</td>
                  <td style={{ ...TD, fontSize: 13, whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <span style={sx({ width: 8, height: 8, borderRadius: "50%" }, c.catDot)} />
                      {c.cat}
                    </span>
                  </td>
                  <td style={{ ...TDR, fontVariantNumeric: "tabular-nums" }}>{c.fol}</td>
                  <td style={TDR}>
                    <b>{c.plays}</b>
                  </td>
                  <td style={TDR}>{c.ratio}</td>
                  <td style={TD}>
                    <span style={sx({ padding: "3px 10px", borderRadius: 999, fontSize: 11, fontWeight: 700 }, c.paidStyle)}>{c.paid}</span>
                  </td>
                  <td style={{ ...TD, maxWidth: 260 }}>
                    <a
                      href={c.post}
                      target="_blank"
                      rel="noopener"
                      title={c.cap}
                      style={{ display: "block", fontSize: 12, color: "#333333", textDecoration: "underline", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                    >
                      {c.cap}
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <span style={{ fontSize: 12, color: MUTED }}>
          Creator type is read from each creator’s bio and caption. Profile photos are not stored; initials stand in.
        </span>
      </section>
    </div>
  );
}
