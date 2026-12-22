"use client";

/**
 * What shoppers say on Reddit (consumer pulse), read from d.reddit
 * (lib/insights/reddit.ts):
 * - ReputationRisk: compact Overview card (risk level, net sentiment, the two
 *   loudest complaints, the most upvoted negative excerpt, link to Content)
 * - RedditPulse: full Content-screen section (net sentiment + mix, theme bars
 *   with sentiment stacks, quote cards with upvotes and "Open thread", the
 *   thread list)
 * Public consumer opinion and allegations, never verified fact: every block
 * says so. No usernames anywhere. Each returns null when d.reddit is empty.
 */
import type { CSSProperties, ReactNode } from "react";
import type { Dashboard, RedditQuote, RedditSentSlice, RedditView } from "@/lib/model/dashboard";
import type { ScreenProps } from "../types";
import { IconTile, SectionIcon } from "../icons";
import { BAD, BAD_BG, BORDER, Button, Card, GOOD, GOOD_BG, INK, LABEL, MUTED, NUM, R, SECTION, SP, SectionHead, T } from "../ui";

type Go = ScreenProps["go"];

const CSS = `
.si-rd-top{display:grid;grid-template-columns:minmax(0,0.8fr) minmax(0,1.2fr);gap:16px;align-items:stretch}
.si-rd-main{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:16px;align-items:start}
.si-rd-quotes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
.si-rd-trow{display:grid;grid-template-columns:76px minmax(0,1fr) auto;gap:12px;align-items:center;padding:10px 0;border-top:1px solid #F0F0F0}
.si-rd-risk{display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1fr) minmax(0,1.3fr) auto;gap:20px;align-items:center}
.si-rd-link{color:#0B0A0B;font-weight:600;text-decoration:underline;text-underline-offset:3px}
.si-rd-link:focus-visible{outline:2px solid #FF6428;outline-offset:2px;border-radius:4px}
@media (max-width:1100px){.si-rd-risk{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
@media (max-width:900px){.si-rd-top,.si-rd-main{grid-template-columns:minmax(0,1fr)}}
@media (max-width:640px){.si-rd-risk{grid-template-columns:minmax(0,1fr)}.si-rd-quotes{display:flex;overflow-x:auto;scroll-snap-type:x mandatory;margin:0 -16px;padding:0 16px 6px;scroll-padding-inline:16px}.si-rd-quotes>*{flex:0 0 84%;scroll-snap-align:start}.si-rd-trow{grid-template-columns:72px minmax(0,1fr)}.si-rd-themes{grid-template-columns:minmax(0,1fr) minmax(0,1fr) 44px !important}.si-rd-tl{grid-column:1/-1;margin-top:4px}.si-rd-th0{display:none}.si-rd-tmeta{grid-column:2}}
`;

const usable = (r: RedditView | undefined): r is RedditView => !!r && !r.empty;

const SENT_DOT: Record<string, string> = { neg: BAD, mixed: "#B7791F", neutral: "#8A8A8A", pos: GOOD };
const SENT_WORD: Record<string, string> = { neg: "Negative", mixed: "Mixed", neutral: "No opinion", pos: "Positive" };
const RISK: Record<string, { bg: string; fg: string; bar: string }> = {
  high: { bg: BAD_BG, fg: BAD, bar: BAD },
  medium: { bg: "#FFF3D6", fg: "#7A4B00", bar: "#E0A43A" },
  low: { bg: GOOD_BG, fg: GOOD, bar: GOOD },
};

const netColor = (n: number) => (n <= -15 ? BAD : n >= 15 ? GOOD : "#7A4B00");
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : String(n));
const chip = (bg: string, fg: string): CSSProperties => ({ display: "inline-flex", alignItems: "center", padding: "2px 8px", borderRadius: R.pill, background: bg, color: fg, ...T.meta, fontWeight: 700, whiteSpace: "nowrap" });

function UpArrow({ size = 14, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 13V3M4 7l4-4 4 4" />
    </svg>
  );
}

function ExtLink({ href, children, label }: { href: string; children: ReactNode; label?: string }) {
  return (
    <a className="si-rd-link" href={href} target="_blank" rel="noopener noreferrer nofollow" aria-label={label} style={{ ...T.small, display: "inline-flex", alignItems: "center", gap: 4 }}>
      {children}
      <svg aria-hidden="true" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3h7v7M13 3 4 12" />
      </svg>
    </a>
  );
}

/** Stacked sentiment bar (negative | mixed | no opinion | positive). */
function Stack({ mix, h = 12, label }: { mix: RedditSentSlice[]; h?: number; label: string }) {
  return (
    <span role="img" aria-label={`${label}: ${mix.filter((s) => s.pct).map((s) => `${s.label} ${s.pct}%`).join(", ")}`} style={{ display: "flex", height: h, borderRadius: h / 2, overflow: "hidden", background: "#F2F2F2", minWidth: 0 }}>
      {mix.map((s) => (s.pct ? <span key={s.k} title={`${s.label} ${s.pct}%`} style={{ display: "block", height: h, width: s.w, background: s.c }} /> : null))}
    </span>
  );
}

function MixLegend({ mix, pct = true }: { mix: RedditSentSlice[]; pct?: boolean }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: `${SP.xs}px ${SP.m}px` }}>
      {mix.map((s) => (
        <span key={s.k} style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, color: INK }}>
          <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: s.c }} />
          {s.label}
          {pct ? <b style={NUM}>{s.pct}%</b> : null}
        </span>
      ))}
    </div>
  );
}

function Unverified({ dark = false }: { dark?: boolean }) {
  return <span style={chip(dark ? "#333333" : "#F2F2F2", dark ? "#E5E5E5" : MUTED)}>Public opinion, not verified</span>;
}

// ---------------------------------------------------------------------------
// Overview: reputation risk (one compact card)
// ---------------------------------------------------------------------------

export function ReputationRisk({ d, go }: { d: Dashboard; go: Go }) {
  const r = d.reddit;
  if (!usable(r)) return null;
  const k = RISK[r.risk.level] ?? RISK.medium;
  const q = r.risk.quote;
  const open = () => {
    go("content");
    setTimeout(() => document.getElementById("si-reddit")?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
  };
  return (
    <section aria-labelledby="si-ov-rep">
      <style>{CSS}</style>
      <Card pad={SP.l} style={{ borderColor: k.bar }}>
        <div className="si-rd-risk">
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
            <span style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
              <SectionIcon name="risk" size={20} />
              <h2 id="si-ov-rep" style={{ margin: 0, ...T.title }}>
                Reputation risk
              </h2>
              <span style={chip(k.bg, k.fg)}>{r.risk.label}</span>
            </span>
            <span style={{ display: "flex", alignItems: "baseline", gap: SP.s }}>
              <span style={{ ...T.stat, color: netColor(r.netSentiment) }}>{r.netLabel}</span>
              <span style={{ ...T.meta, color: MUTED }}>net sentiment on Reddit</span>
            </span>
            <Stack mix={r.mix} h={8} label="Sentiment on Reddit" />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
            <span style={LABEL}>Loudest complaints</span>
            {r.risk.top.slice(0, 2).map((t) => (
              <span key={t.k} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: SP.s, alignItems: "baseline", ...T.small }}>
                <b style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.label}</b>
                <span style={{ ...NUM, color: netColor(t.net), fontWeight: 700 }}>net {signed(t.net)}</span>
              </span>
            ))}
          </div>
          {q ? (
            <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: SP.xs, minWidth: 0 }}>
              <blockquote style={{ margin: 0, ...T.small, color: INK, fontStyle: "italic", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>“{q.text}”</blockquote>
              <figcaption style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center", ...T.meta, color: MUTED }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 2, color: INK, fontWeight: 700, ...NUM }}>
                  <UpArrow size={12} /> {q.upvotesLabel}
                </span>
                <span>{q.community}</span>
                <Unverified />
              </figcaption>
            </figure>
          ) : (
            <span />
          )}
          <Button light onClick={open} ariaLabel="What shoppers say on Reddit" style={{ whiteSpace: "nowrap", justifySelf: "start" }}>
            What shoppers say
          </Button>
        </div>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Content: the full section
// ---------------------------------------------------------------------------

function QuoteCard({ q, theme }: { q: RedditQuote; theme: string }) {
  return (
    <Card as="article" pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.s, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 4, ...T.title, fontWeight: 700, ...NUM }}>
          <UpArrow /> {q.upvotesLabel}
        </span>
        <span style={chip("#F2F2F2", INK)}>{theme}</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, fontWeight: 600, color: MUTED, textTransform: "capitalize" }}>
          <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: SENT_DOT[q.sentiment] ?? INK }} />
          {q.sentiment}
        </span>
      </div>
      <blockquote style={{ margin: 0, ...T.body, color: INK, overflowWrap: "anywhere" }}>“{q.text}”</blockquote>
      <span style={{ flex: 1 }} />
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: `${SP.xs}px ${SP.m}px` }}>
        <span style={{ ...T.meta, color: MUTED }}>
          {q.community}, {q.date}
        </span>
        <span style={{ flex: "1 1 auto" }} />
        <ExtLink href={q.url} label={`Open thread on Reddit: ${q.text.slice(0, 60)}`}>
          Open thread
        </ExtLink>
      </div>
    </Card>
  );
}

/** Quote cards: the lead quote of each theme, loudest complaints first, then product love; 4 max. */
function quoteDeck(r: RedditView): { q: RedditQuote; theme: string }[] {
  const neg = r.themes.filter((t) => t.k !== "product_love" && t.net < 0).sort((a, b) => b.upvotes * -b.net - a.upvotes * -a.net);
  const love = r.themes.find((t) => t.k === "product_love");
  const out: { q: RedditQuote; theme: string }[] = [];
  for (const t of [...neg.slice(0, 3), ...(love ? [love] : []), ...neg.slice(3)]) {
    const q = t.quotes.find((x) => !out.some((o) => o.q.text === x.text));
    if (q && out.length < 4) out.push({ q, theme: t.label });
  }
  return out;
}

export function RedditPulse({ d }: { d: Dashboard }) {
  const r = d.reddit;
  if (!usable(r)) return null;
  const deck = quoteDeck(r);
  const k = RISK[r.risk.level] ?? RISK.medium;
  return (
    <section id="si-reddit" style={{ ...SECTION, scrollMarginTop: 80 }} aria-labelledby="si-rd-h">
      <style>{CSS}</style>
      <SectionHead title={<span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}><IconTile name="chat" size={28} /><span id="si-rd-h">What shoppers say on Reddit</span></span>} sub={`Consumer pulse: ${r.capturedLabel}.`}>
        <Unverified />
      </SectionHead>

      <div className="si-rd-top">
        <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <div style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
            <span style={LABEL}>Net sentiment, upvote-weighted</span>
            <span style={chip(k.bg, k.fg)}>Reputation risk: {r.risk.label}</span>
          </div>
          <span style={{ display: "flex", alignItems: "baseline", gap: SP.m, flexWrap: "wrap" }}>
            <span style={{ fontSize: 56, lineHeight: "56px", fontWeight: 700, letterSpacing: "-0.03em", color: netColor(r.netSentiment), ...NUM }}>{r.netLabel}</span>
            <span style={{ ...T.small, color: MUTED }}>of -100 to +100</span>
          </span>
          <Stack mix={r.mix} h={16} label="All posts and comments" />
          <MixLegend mix={r.mix} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: SP.s }}>
            {[
              { l: "Threads", v: r.posts },
              { l: "Comments", v: r.comments },
              { l: "Upvotes", v: r.upvotes.toLocaleString("en-IN") },
            ].map((x) => (
              <div key={x.l} style={{ background: "#F6F5F2", borderRadius: R.s, padding: `${SP.s}px ${SP.m}px` }}>
                <span style={{ ...LABEL, display: "block" }}>{x.l}</span>
                <b style={{ ...T.title, ...NUM }}>{x.v}</b>
              </div>
            ))}
          </div>
          {r.notes.some((n) => /no rival comparison/i.test(n)) ? <span style={{ ...T.meta, color: MUTED }}>Only {r.brand} threads were captured: no rival comparison from Reddit yet.</span> : null}
        </Card>

        <Card pad={SP.l} style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: SP.s, flexWrap: "wrap" }}>
            <span style={LABEL}>Themes: share of upvotes and sentiment</span>
          </div>
          <div className="si-rd-themes" style={{ display: "grid", gridTemplateColumns: "minmax(96px,1.1fr) minmax(60px,1fr) minmax(60px,0.9fr) 52px", columnGap: SP.m, rowGap: SP.s, alignItems: "center" }}>
            <span className="si-rd-th0" style={{ ...T.meta, color: MUTED }}>Theme</span>
            <span style={{ ...T.meta, color: MUTED }}>Share of upvotes</span>
            <span style={{ ...T.meta, color: MUTED }}>Sentiment</span>
            <span style={{ ...T.meta, color: MUTED, textAlign: "right" }}>Net</span>
            {r.themes.map((t) => (
              <div key={t.k} style={{ display: "contents" }}>
                <span className="si-rd-tl" style={{ ...T.small, fontWeight: 600, minWidth: 0 }}>
                  {t.label} <span style={{ ...T.meta, color: MUTED, fontWeight: 500, ...NUM }}>({t.count})</span>
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: SP.s, minWidth: 0 }}>
                  <span style={{ flex: 1, height: 12, background: "#F2F2F2", borderRadius: 6, minWidth: 0 }}>
                    <span style={{ display: "block", height: 12, borderRadius: 6, width: t.w, background: INK }} />
                  </span>
                  <b style={{ ...T.meta, fontWeight: 700, ...NUM, width: 30, textAlign: "right" }}>{t.shareLabel}</b>
                </span>
                <Stack mix={t.mix} h={12} label={t.label} />
                <b style={{ ...T.small, fontWeight: 700, textAlign: "right", color: netColor(t.net), ...NUM }}>{signed(t.net)}</b>
              </div>
            ))}
          </div>
          <MixLegend mix={r.mix} pct={false} />
        </Card>
      </div>

      {deck.length ? (
        <div className="si-rd-quotes" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(240px, 100%), 1fr))` }}>
          {deck.map((x) => (
            <QuoteCard key={x.q.url + x.q.text} q={x.q} theme={x.theme} />
          ))}
        </div>
      ) : null}

      <Card pad={SP.l} style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ ...LABEL, paddingBottom: SP.s }}>Top threads by upvotes</span>
        {r.threads.map((t) => (
          <div key={t.id} className="si-rd-trow">
            <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 2, ...T.title, fontWeight: 700, ...NUM }}>
                <UpArrow size={12} /> {t.upvotesLabel}
              </span>
              <span style={{ ...T.meta, color: MUTED, ...NUM }}>{t.comments} comments</span>
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <a className="si-rd-link" href={t.url} target="_blank" rel="noopener noreferrer nofollow" style={{ ...T.small, fontWeight: 600, overflowWrap: "anywhere" }}>
                {t.title}
              </a>
              <span style={{ display: "flex", flexWrap: "wrap", gap: `2px ${SP.s}px`, alignItems: "center", ...T.meta, color: MUTED }}>
                <span>
                  {t.community}, {t.date}
                </span>
                {t.themes.map((th) => (
                  <span key={th} style={chip("#F2F2F2", INK)}>
                    {th}
                  </span>
                ))}
              </span>
            </span>
            <span className="si-rd-tmeta" style={{ display: "inline-flex", alignItems: "center", gap: 6, ...T.meta, fontWeight: 600, color: SENT_DOT[t.sentiment] }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 4, background: SENT_DOT[t.sentiment] }} />
              {SENT_WORD[t.sentiment]}
            </span>
          </div>
        ))}
      </Card>

      {r.notes.length ? (
        <details style={{ ...T.meta, color: MUTED, borderTop: `1px solid ${BORDER}`, paddingTop: SP.s }}>
          <summary style={{ cursor: "pointer", fontWeight: 600 }}>How this is measured</summary>
          <ul style={{ margin: `${SP.s}px 0 0`, paddingLeft: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
            {r.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
            {r.source ? <li>Source: {r.source}</li> : null}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
