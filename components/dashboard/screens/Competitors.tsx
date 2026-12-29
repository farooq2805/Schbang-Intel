"use client";

/**
 * Proof & reputation (Consider; the screen key stays "comp"), as an audit section
 * (docs/redesign/v3-premium-spec.md 6.7): what we audited, the verdict, the scoreline, what we found (the thread
 * quotes and the proof ads themselves), what we recommend. Reddit has too few threads for an outlier rule, so the
 * most-upvoted thread is shown inside its finding. Full data, closed, holds the evidence blocks, every brand side
 * by side, the rival profiles, the head to head, the rival's best creatives and every Reddit thread.
 */
import { useMemo, useState, type CSSProperties } from "react";
import { SCREEN_TITLES, type Comp, type Dashboard, type H2HRow, type Item } from "@/lib/model/dashboard";
import CreativeCard from "../CreativeCard";
import { dedupeItems } from "../audit/dedupe";
import type { ScreenProps } from "../types";
import {
  BAD,
  BORDER,
  BrandLogo,
  CARD,
  GOOD,
  GRID4,
  GRID4_CLASS,
  H2,
  H3,
  MUTED,
  NUM,
  PANEL_PAD,
  R,
  SECTION,
  SP,
  ScrollTable,
  T,
  TD as TD0,
  TH as TH0,
  css,
  sx,
  useTheme,
  brandHue,
} from "../ui";
import { metaFootnote } from "./Ads";
import { IconTitle } from "./ads/AdIntel";
import { CompEvidence, Profile } from "./comp/CompEvidence";
import { RedditPulse } from "../reddit/RedditPulse";
import { AuditScreen } from "../audit/AuditScreen";
import { EvidenceList } from "../kit/Evidence";
import { EmptyScreen } from "../kit/EmptyScreen";

const TH: CSSProperties = { ...TH0, verticalAlign: "bottom" };
const THR: CSSProperties = { ...TH, textAlign: "right" };
const TD: CSSProperties = TD0;
const TDR: CSSProperties = { ...TD, textAlign: "right", ...NUM };

/** The view model's lead colours predate the status pair: map them to GOOD / BAD at render. */
export function leadStyle(ls: string): CSSProperties {
  const st = { ...css(ls) };
  const c = String(st.color ?? "").toUpperCase();
  if (c === "#DC3C3D" || c === "#C2003F") st.color = BAD;
  else if (c === "#006C10") st.color = GOOD;
  return st;
}

/** The competitor's creatives for the deep dive: Instagram first, then Meta ads, each by `eng` desc (no Google ads). */
export function competitorCreatives(items: Item[], brand: string): Item[] {
  return items
    .filter((i) => i.brand === brand && i.src !== "google")
    .slice()
    .sort((a, b) => Number(b.src === "ig") - Number(a.src === "ig") || b.eng - a.eng);
}

function HBar({ w, color }: { w: string; color: string }) {
  return (
    <span
      style={{
        flex: "1 1 auto",
        height: 10,
        background: "#F2F2F2",
        borderRadius: 5,
        overflow: "hidden",
      }}
    >
      <span
        style={{
          display: "block",
          height: 10,
          borderRadius: 5,
          background: color,
          width: w,
        }}
      />
    </span>
  );
}

/**
 * Google numbers from the latest Transparency Center pull (`d.gads`), so this screen
 * shows the same counts as Overview and the Ads tab. `d.comp` / `d.h2h` keep the
 * earlier pull (golden values) and are the fallback when there is no gads view.
 */
function latestGoogle(d: Dashboard): Map<string, { n: number; display: string; med: number | null }> {
  const m = new Map<string, { n: number; display: string; med: number | null }>();
  if (d.gads && !d.gads.empty) for (const b of d.gads.brands) m.set(b.brand, { n: b.n, display: b.display, med: b.medDays });
  return m;
}

function withLatestGoogle(rows: H2HRow[], g: ReturnType<typeof latestGoogle>, me: string, meShort: string, rival: string, rivalShort: string): H2HRow[] {
  const a = g.get(me);
  const b = g.get(rival);
  if (!a || !b) return rows;
  const max = Math.max(a.n, b.n);
  const w = (n: number) => (max > 0 ? `${Math.max(2, Math.round((n / max) * 100))}%` : "0%");
  const lead = a.n === b.n ? "Level" : a.n > b.n ? `${meShort} leads` : `${rivalShort} leads`;
  const ls = a.n === b.n ? "color: #6B6B6B" : a.n > b.n ? "color: #006C10" : "color: #DC3C3D";
  return rows.map((r) => (r.l === "Google ads" ? { ...r, yv: a.display, cv: b.display, yw: w(a.n), cw: w(b.n), lead, ls } : r));
}

/** More detail: every brand side by side (the table the client asked to keep). */
function SideBySide({ d }: { d: Dashboard }) {
  const gLatest = latestGoogle(d);
  const foot = d.comp.some((c) => c.meta.trim().endsWith("*")) ? metaFootnote(d) : "";
  return (
      <section style={SECTION}>
        <H2 title={<IconTitle icon="chart">{`All ${d.comp.length} brands side by side`}</IconTitle>} sub="Instagram, ads and AI answers, one row per brand. Your row is highlighted." />
        <div style={sx(CARD, { padding: SP.s, overflow: "hidden" })}>
          <ScrollTable label="Competitor comparison" minWidth={980}>
            <table
              style={{
                borderCollapse: "separate",
                borderSpacing: 0,
                width: "100%",
                ...T.body,
              }}
            >
              <thead>
                <tr style={{ textAlign: "left", color: MUTED }}>
                  <th style={TH}>Brand</th>
                  <th style={TH}>Positioning</th>
                  <th style={THR}>Followers</th>
                  <th style={THR}>Engagement</th>
                  <th style={THR}>Posts / wk</th>
                  <th style={THR}>Reels share</th>
                  <th style={THR}>Meta ads live</th>
                  <th style={THR}>Google ads</th>
                  <th style={THR}>{gLatest.size ? "Google ad life (median)" : "Google ad life"}</th>
                  <th style={THR}>AI answers</th>
                </tr>
              </thead>
              <tbody>
                {d.comp.map((k) => (
                  <tr key={k.brand} style={css(k.row)}>
                    <td style={TD}>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: SP.m,
                        }}
                      >
                        <BrandLogo src={k.logo} size={32} />
                        <span style={{ display: "flex", flexDirection: "column" }}>
                          <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{k.short}</span>
                          <span
                            style={{
                              ...T.meta,
                              color: MUTED,
                              whiteSpace: "nowrap",
                            }}
                          >
                            {k.handle}
                          </span>
                        </span>
                      </span>
                    </td>
                    <td style={{ ...TD, ...T.small, minWidth: 180 }}>{k.pos}</td>
                    <td style={TDR}>{k.followers}</td>
                    <td style={TDR}>{k.er}</td>
                    <td style={TDR}>{k.ppw}</td>
                    <td style={TDR}>{k.reels}</td>
                    <td style={TDR}>{k.meta}</td>
                    <td style={TDR}>{gLatest.get(k.brand)?.display ?? k.google}</td>
                    <td style={TDR}>{gLatest.has(k.brand) ? (gLatest.get(k.brand)!.med == null ? "–" : `${gLatest.get(k.brand)!.med} days`) : k.gdays}</td>
                    <td style={TDR}>{k.ai}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        </div>
        {foot ? <span style={{ ...T.meta, color: MUTED }}>{foot}</span> : null}
        {d.gads && !d.gads.empty ? (
          <span style={{ ...T.meta, color: MUTED }}>
            Google ads = creatives in the latest Google Ads Transparency Center sample, the same pull as Overview and the Ads tab. The sample stops at 30 per platform, so &quot;+&quot; means a brand hit the cap. Ad life = median days each creative has been served.
          </span>
        ) : null}
      </section>

  );
}

/** More detail: you vs the rival picked in the profile, channel by channel. */
function HeadToHead({ d, rival }: { d: Dashboard; rival: string }) {
  const theme = useTheme();
  const me: Comp | undefined = d.comp.find((c) => c.me);
  const clientBrand = me?.brand ?? d.client.name;
  const clientShort = me?.short ?? d.client.short;
  const cp = d.comp.find((c) => c.brand === rival);
  if (!cp) return null;
  const h2h = withLatestGoogle(d.h2h[rival] ?? [], latestGoogle(d), clientBrand, clientShort, rival, cp.short);
  if (!h2h.length) return null;
  const cpHue = brandHue(d, rival);
  return (
            <div
              style={sx(CARD, {
                padding: PANEL_PAD,
                display: "flex",
                flexDirection: "column",
                gap: SP.l,
              })}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
                <H3>
                  Head to head: {clientShort} vs {cp.short}
                </H3>
                <div
                  style={{
                    display: "flex",
                    gap: SP.l,
                    ...T.meta,
                    color: MUTED,
                  }}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: SP.s,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: theme.primary,
                      }}
                    />
                    {clientShort}
                  </span>
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: SP.s,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 3,
                        background: cpHue,
                      }}
                    />
                    {cp.short}
                  </span>
                </div>
              </div>
              {h2h.map((r) => (
                <div
                  key={r.l}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: SP.xs,
                  }}
                >
                  <div style={{ display: "flex", gap: SP.s, ...T.small }}>
                    <span style={{ flex: "1 1 auto", fontWeight: 600 }}>{r.l}</span>
                    <span style={sx({ ...T.meta, fontWeight: 600 }, leadStyle(r.ls))}>{r.lead}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                    <HBar w={r.yw} color={theme.primary} />
                    <span
                      style={{
                        width: 64,
                        flex: "none",
                        ...T.meta,
                        fontWeight: 600,
                        textAlign: "right",
                        ...NUM,
                      }}
                    >
                      {r.yv}
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: SP.s }}>
                    <HBar w={r.cw} color={cpHue} />
                    <span
                      style={{
                        width: 64,
                        flex: "none",
                        ...T.meta,
                        fontWeight: 600,
                        textAlign: "right",
                        ...NUM,
                      }}
                    >
                      {r.cv}
                    </span>
                  </div>
                </div>
              ))}
            </div>
  );
}

/** More detail: the rival's top posts and longest-running ads. */
function BestCreatives({ d, rival, open }: { d: Dashboard; rival: string; open: ScreenProps["open"] }) {
  const cp = d.comp.find((c) => c.brand === rival);
  const list = useMemo(() => dedupeItems(competitorCreatives(d.items, rival), d.creativeGroups), [d.items, rival, d.creativeGroups]);
  return (
    <>
      {cp ? (
        <section style={SECTION}>
          <H2 title={<IconTitle icon="content">{`${cp.short}’s best creatives`}</IconTitle>} sub="Their top posts and longest-running ads. Click to see why they work." />
          {list.length ? (
            <div style={GRID4} className={GRID4_CLASS}>
              {list.map((it) => (
                <CreativeCard key={it.id} item={it} open={open} />
              ))}
            </div>
          ) : (
            <span
              style={{
                ...T.small,
                color: MUTED,
                border: `1px dashed ${BORDER}`,
                borderRadius: R.m,
                padding: SP.l,
              }}
            >
              No creatives collected for {cp.short} yet.
            </span>
          )}
        </section>
      ) : null}
    </>
  );
}

export default function CompetitorsScreen({ d, open, initial }: ScreenProps) {
  const me: Comp | undefined = d.comp.find((c) => c.me);
  const clientBrand = me?.brand ?? d.client.name;
  const rivals = d.comp.filter((c) => c.brand !== clientBrand);
  const [rival, setRival] = useState<string>(() => {
    const want = initial?.compBrand ?? initial?.brand;
    return want && rivals.some((r) => r.brand === want) ? want : (d.board?.threat?.brand && rivals.some((r) => r.brand === d.board.threat!.brand) ? d.board.threat.brand : (rivals[0]?.brand ?? ""));
  });
  // Arriving for a named rival (an older deep link): open Full data, where its head to head and creatives sit.
  const [full, setFull] = useState(!!initial?.compBrand);
  const v = d.screens?.comp;
  if (!v || v.empty) return <EmptyScreen stage="consider" title={SCREEN_TITLES.comp} />;
  const names = [...v.more.filter((n) => /Reddit/.test(n)), ...v.evidence.map((e) => e.claim.replace(/[.:;].*$/, "")), ...v.more.filter((n) => !/Reddit/.test(n))];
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
            <RedditPulse d={d} />
            {v.evidence.map((e) => (
              <CompEvidence key={e.id} e={e} d={d} />
            ))}
            <SideBySide d={d} />
            <section style={{ display: "flex", flexDirection: "column", gap: "var(--sp-3)" }}>
              <H2 title={<IconTitle icon="creators">Rival profiles</IconTitle>} sub="Pick a rival: what they do better, what you can borrow, where they are weak. Analyst notes." />
              <Profile d={d} rival={rival} setRival={setRival} />
            </section>
            <HeadToHead d={d} rival={rival} />
            <BestCreatives d={d} rival={rival} open={open} />
          </EvidenceList>
        </>
      }
    />
  );
}
