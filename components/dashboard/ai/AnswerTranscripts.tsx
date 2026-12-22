"use client";

/**
 * "See the answers": every captured AI answer as a chat transcript, grouped by
 * buyer question, with tracked brand names highlighted in brand colours (the
 * client strongest) and cited domains as chips. Text is the captured answer
 * re-laid out by Schbang; it is not a screenshot.
 */
import { useId, useState, type CSSProperties } from "react";
import type { AiAnswerBlock, AiAnswerCard, AiAnswerPart, AiDeepView, Dashboard } from "@/lib/model/dashboard";
import { BAD, BAD_BG, BG, BORDER, BORDER_STRONG, CARD, Chips, GOOD, GOOD_BG, INK, LABEL, MUTED, R, SP, T, brandHue, sx, useTheme } from "../ui";
import { BrandMark, IconTile, PlatformLogo, SectionIcon, useBrand } from "../icons";

export type QSel = "missing" | "all" | `q${number}`;

/** "#RRGGBB" + alpha byte; anything else falls back to a neutral tint. */
function tint(hex: string, a: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}${a}` : "#0B0A0B14";
}

function useHues(d: Pick<Dashboard, "board" | "client">) {
  const theme = useTheme();
  const map = new Map<string, { bg: string; line: string; me: boolean }>();
  for (const b of d.client.roster) {
    if (b.isClient) map.set(b.id, { bg: theme.primary, line: INK, me: true });
    else {
      const c = brandHue(d, b.name, "#6B6B6B");
      map.set(b.id, { bg: tint(c, "29"), line: c, me: false });
    }
  }
  return map;
}

function Parts({ parts, hues }: { parts: AiAnswerPart[]; hues: ReturnType<typeof useHues> }) {
  return (
    <>
      {parts.map((p, i) => {
        const h = p.b ? hues.get(p.b) : undefined;
        const style: CSSProperties = { fontWeight: p.s ? 600 : undefined };
        if (h) {
          Object.assign(style, {
            background: h.bg,
            color: INK,
            fontWeight: h.me ? 700 : 600,
            padding: "0 3px",
            borderRadius: 4,
            boxShadow: h.me ? `inset 0 0 0 1px ${INK}` : `inset 0 -2px 0 ${h.line}`,
          });
          return (
            <mark key={i} style={style}>
              {p.t}
            </mark>
          );
        }
        return p.s ? (
          <strong key={i} style={style}>
            {p.t}
          </strong>
        ) : (
          <span key={i}>{p.t}</span>
        );
      })}
    </>
  );
}

function Blocks({ blocks, hues }: { blocks: AiAnswerBlock[]; hues: ReturnType<typeof useHues> }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: SP.s, ...T.small, lineHeight: "20px", overflowWrap: "anywhere" }}>
      {blocks.map((b, i) => {
        if (b.k === "hr") return <hr key={i} style={{ border: 0, borderTop: `1px solid ${BORDER}`, margin: `${SP.xs}px 0`, width: "100%" }} />;
        if (b.k === "h")
          return (
            <p key={i} style={{ margin: `${SP.xs}px 0 0`, ...T.body, fontWeight: 700 }}>
              <Parts parts={b.parts} hues={hues} />
            </p>
          );
        if (b.k === "li")
          return (
            <p key={i} style={{ margin: 0, paddingLeft: 16, position: "relative" }}>
              <span aria-hidden="true" style={{ position: "absolute", left: 4, color: MUTED }}>•</span>
              <Parts parts={b.parts} hues={hues} />
            </p>
          );
        return (
          <p key={i} style={{ margin: 0, whiteSpace: "pre-line" }}>
            <Parts parts={b.parts} hues={hues} />
          </p>
        );
      })}
    </div>
  );
}

/** A brand logo that stands alone, so it carries the brand name as alt text. */
function NamedMark({ id }: { id: string }) {
  const b = useBrand(id);
  return <BrandMark brandId={id} size={20} alt={b?.name ?? ""} />;
}

function Status({ a, client }: { a: AiAnswerCard; client: string }) {
  const named = a.named;
  return (
    <span style={{ ...T.meta, fontWeight: 600, padding: "2px 8px", borderRadius: R.pill, background: named ? GOOD_BG : BAD_BG, color: named ? GOOD : BAD, whiteSpace: "nowrap" }}>
      {named ? (a.pos ? `${client} named #${a.pos}` : `${client} named`) : `${client} not named`}
    </span>
  );
}

function AnswerCard({
  a,
  q,
  client,
  clientDomain,
  hues,
}: {
  a: AiAnswerCard;
  q: string;
  client: string;
  clientDomain: string;
  hues: ReturnType<typeof useHues>;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const long = a.blocks.length > 8;
  return (
    <article
      aria-label={`${a.engineLabel} answer`}
      style={sx(CARD, { borderRadius: R.l, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden", border: `1px solid ${a.named ? BORDER : "#F3C9C5"}` })}
    >
      <header style={{ display: "flex", alignItems: "center", gap: SP.s, padding: `${SP.m}px ${SP.l}px`, borderBottom: `1px solid ${BORDER}`, background: "#FCFCFB", flexWrap: "wrap" }}>
        <PlatformLogo id={a.engine} size={20} title="" />
        <b style={T.body}>{a.engineLabel}</b>
        <Status a={a} client={client} />
        <span style={{ flex: "1 1 auto" }} />
        <span style={{ ...T.meta, color: MUTED }}>Captured {a.captured}</span>
      </header>
      <div style={{ padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m, flex: "1 1 auto" }}>
        <div style={{ alignSelf: "flex-end", maxWidth: "85%", background: INK, color: "#FFFFFF", borderRadius: "16px 16px 4px 16px", padding: "10px 14px", ...T.small, lineHeight: "20px" }}>
          {q}
        </div>
        <div style={{ display: "flex", gap: SP.s, alignItems: "flex-start" }}>
          <span style={{ width: 28, height: 28, borderRadius: "50%", background: BG, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
            <PlatformLogo id={a.engine} size={16} title="" />
          </span>
          <div style={{ position: "relative", minWidth: 0, flex: "1 1 auto" }}>
            <div id={bodyId} style={{ maxHeight: open || !long ? undefined : 360, overflow: "hidden" }}>
              <Blocks blocks={a.blocks} hues={hues} />
            </div>
            {long && !open ? (
              <span aria-hidden="true" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 72, background: "linear-gradient(rgba(255,255,255,0), #FFFFFF)" }} />
            ) : null}
          </div>
        </div>
        {long ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={() => setOpen((o) => !o)}
            className="si-chip"
            style={{ alignSelf: "flex-start", marginLeft: 36, fontFamily: "inherit", ...T.small, fontWeight: 600, minHeight: 36, padding: "6px 12px", borderRadius: R.pill, background: "#FFFFFF", border: `1px solid ${BORDER_STRONG}`, color: INK, cursor: "pointer" }}
          >
            {open ? "Show less" : "Show full answer"}
          </button>
        ) : null}
      </div>
      <footer style={{ padding: `${SP.m}px ${SP.l}px`, borderTop: `1px solid ${BORDER}`, display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={{ display: "flex", alignItems: "center", gap: SP.s, flexWrap: "wrap" }}>
          <span style={LABEL}>Tracked brands named</span>
          {a.brands.length ? a.brands.map((id) => <NamedMark key={id} id={id} />) : <span style={{ ...T.meta, color: MUTED }}>none</span>}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: SP.xs, flexWrap: "wrap" }}>
          <span style={{ ...LABEL, marginRight: SP.xs }}>Sources cited</span>
          {a.domains.length ? (
            a.domains.map((x) => {
              const own = !!clientDomain && x.toLowerCase().endsWith(clientDomain.toLowerCase());
              return (
                <span key={x} style={{ padding: "2px 8px", borderRadius: R.pill, background: own ? "#FFF6B8" : BG, border: own ? `1px solid ${INK}` : "1px solid transparent", ...T.meta }}>
                  {x}
                </span>
              );
            })
          ) : (
            <span style={{ ...T.meta, color: MUTED }}>none listed</span>
          )}
        </span>
      </footer>
    </article>
  );
}

export function AnswerTranscripts({
  d,
  deep,
  qSel,
  onQSel,
}: {
  d: Pick<Dashboard, "board" | "client">;
  deep: AiDeepView;
  qSel: QSel;
  onQSel: (q: QSel) => void;
}) {
  const [eng, setEng] = useState<string>("all");
  const hues = useHues(d);
  const clientRow = d.client.roster.find((b) => b.isClient);
  const client = d.client.short || d.client.name;
  const missingQs = deep.questions.filter((q) => q.missing > 0);
  const qs =
    qSel === "all" ? deep.questions : qSel === "missing" ? missingQs : deep.questions.filter((q) => `q${q.i}` === qSel);
  const engines = [...new Map(deep.answers.map((a) => [a.engine, a.engineLabel])).entries()];
  const shown = (qi: number) => deep.answers.filter((a) => a.qi === qi && (eng === "all" || a.engine === eng));
  const total = qs.reduce((n, q) => n + shown(q.i).length, 0);

  return (
    <section id="ai-answers" aria-labelledby="ai-answers-h" style={{ display: "flex", flexDirection: "column", gap: SP.l, scrollMarginTop: 72 }}>
      <div style={{ display: "flex", gap: SP.m, alignItems: "flex-start" }}>
        <IconTile name="chat" size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <h2 id="ai-answers-h" style={{ margin: 0, ...T.h2 }}>See the answers</h2>
          <span style={{ ...T.small, color: MUTED }}>
            What each AI told a shopper, word for word. Captured {deep.captured}.
          </span>
        </div>
      </div>

      <div role="note" style={{ display: "flex", gap: SP.s, alignItems: "center", ...T.meta, color: MUTED }}>
        <SectionIcon name="info" size={14} />
        <span>Captured answer text, shown in Schbang’s layout (not a screenshot). Links are reduced to their text.</span>
      </div>

      <div style={sx(CARD, { borderRadius: R.l, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.m })}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.m, alignItems: "center" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: SP.xs, minWidth: "min(360px, 100%)", flex: "1 1 360px" }}>
            <span style={LABEL}>Question</span>
            <select
              value={qSel}
              onChange={(e) => onQSel(e.target.value as QSel)}
              style={{ fontFamily: "inherit", ...T.small, minHeight: 40, padding: "8px 12px", borderRadius: R.s, border: `1px solid ${BORDER_STRONG}`, background: "#FFFFFF", color: INK, maxWidth: "100%" }}
            >
              <option value="missing">Questions where {client} is missing ({missingQs.length})</option>
              <option value="all">All questions ({deep.questions.length})</option>
              {deep.questions.map((q) => (
                <option key={q.i} value={`q${q.i}`}>
                  {q.q}
                </option>
              ))}
            </select>
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
            <span style={LABEL}>Engine</span>
            <Chips
              label="Filter answers by engine"
              value={eng}
              onChange={setEng}
              options={[
                { key: "all", label: "All engines" },
                ...engines.map(([k, l]) => ({
                  key: k,
                  label: (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <PlatformLogo id={k} size={16} title="" />
                      {l}
                    </span>
                  ),
                })),
              ]}
            />
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: SP.s, alignItems: "center", ...T.meta }}>
          <span style={LABEL}>Highlights</span>
          {d.client.roster.map((b) => {
            const h = hues.get(b.id)!;
            return (
              <span key={b.id} style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <BrandMark brandId={b.id} size={16} />
                <mark style={{ background: h.bg, color: INK, padding: "0 4px", borderRadius: 4, fontWeight: h.me ? 700 : 600, boxShadow: h.me ? `inset 0 0 0 1px ${INK}` : `inset 0 -2px 0 ${h.line}` }}>{b.short}</mark>
              </span>
            );
          })}
          <span style={{ color: MUTED }}>· {total} answer{total === 1 ? "" : "s"} shown</span>
        </div>
      </div>

      {qs.map((q) => {
        const list = shown(q.i);
        if (!list.length) return null;
        const miss = deep.answers.filter((a) => a.qi === q.i && !a.named).map((a) => a.engineLabel);
        return (
          <div key={q.i} style={{ display: "flex", flexDirection: "column", gap: SP.m }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.s }}>
              <h3 style={{ margin: 0, ...T.title }}>“{q.q}”</h3>
              <span style={{ ...T.meta, fontWeight: 600, padding: "2px 8px", borderRadius: R.pill, background: miss.length ? BAD_BG : GOOD_BG, color: miss.length ? BAD : GOOD }}>
                {miss.length ? `Missing on ${miss.join(", ")}` : `${client} named on every engine`}
              </span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(340px, 100%), 1fr))", gap: 16, alignItems: "start" }}>
              {list.map((a) => (
                <AnswerCard key={a.id} a={a} q={q.q} client={client} clientDomain={clientRow?.domain ?? ""} hues={hues} />
              ))}
            </div>
          </div>
        );
      })}
      {!total ? <span style={{ ...T.small, color: MUTED }}>No captured answers match these filters.</span> : null}
    </section>
  );
}
