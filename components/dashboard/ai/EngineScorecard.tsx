"use client";

/**
 * Per-engine scorecard: one column per AI engine (logo, mention rate, rank
 * among tracked brands, the most-named brand with its logo, own-site
 * citations, most-cited domains), then the reach-weighted view.
 */
import type { AiEngineCard, AiWeighted, Dashboard } from "@/lib/model/dashboard";
import { pyFixed } from "@/lib/insights/format";
import { BG, BORDER, CARD, Card, INK, LABEL, MUTED, NUM, R, SP, T, brandHue, sx, useTheme } from "../ui";
import { BrandMark, IconTile, PlatformLogo, SectionIcon, useBrand } from "../icons";

function BrandName({ id }: { id: string }) {
  const b = useBrand(id);
  return <>{b?.short ?? id}</>;
}

function Metric({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: SP.m, padding: `${SP.s}px 0`, borderTop: `1px solid ${BORDER}` }}>
      <span style={{ ...T.small, color: MUTED }}>{label}</span>
      <span style={{ ...T.small, fontWeight: 600, textAlign: "right", display: "inline-flex", alignItems: "center", gap: SP.xs, ...NUM }}>{children}</span>
    </div>
  );
}

function LeaderRow({ d, id, n, of, me }: { d: Pick<Dashboard, "board" | "client">; id: string; n: number; of: number; me: boolean }) {
  const theme = useTheme();
  const b = useBrand(id);
  const fill = me ? theme.primary : brandHue(d, b?.name ?? id, "#9A9A9A");
  return (
    <div style={{ display: "grid", gridTemplateColumns: "20px 92px minmax(0, 1fr) 28px", gap: SP.s, alignItems: "center", ...T.meta }}>
      <BrandMark brandId={id} size={20} />
      <span style={{ fontWeight: me ? 700 : 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b?.short ?? id}</span>
      <span aria-hidden="true" style={{ height: 8, background: "#F2F2F2", borderRadius: 4 }}>
        <span style={{ display: "block", height: 8, borderRadius: 4, width: `${(n / Math.max(of, 1)) * 100}%`, background: fill, boxShadow: me ? `inset 0 0 0 1px ${INK}` : undefined }} />
      </span>
      <b style={{ textAlign: "right", ...NUM }}>{n}</b>
    </div>
  );
}

function EngineColumn({ e, d, clientId, clientName, win }: { e: AiEngineCard; d: Pick<Dashboard, "board" | "client">; clientId: string; clientName: string; win: number }) {
  const theme = useTheme();
  const clientN = e.board.find((x) => x.brandId === clientId)?.n ?? 0;
  const tied = e.board.filter((x) => x.n === clientN).length > 1;
  const leadIsClient = e.top.some((t) => t.brandId === clientId);
  return (
    <article style={sx(CARD, { borderRadius: R.l, padding: SP.xl, display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 })}>
      <header style={{ display: "flex", alignItems: "center", gap: SP.m }}>
        <span style={{ width: 40, height: 40, borderRadius: 10, background: BG, display: "inline-flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
          <PlatformLogo id={e.key} size={24} title="" />
        </span>
        <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <h3 style={{ margin: 0, ...T.title }}>{e.label}</h3>
          <span style={{ ...T.meta, color: MUTED, ...NUM }}>
            {e.share === null ? "Referral share not measured" : `${pyFixed(e.share, 1)}% of AI referrals (${win}-month avg)`}
          </span>
        </div>
      </header>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={{ display: "flex", alignItems: "baseline", gap: SP.s }}>
          <b style={{ ...T.stat }}>{e.hits} of {e.of}</b>
          <span style={{ ...T.small, color: MUTED }}>answers name {clientName}</span>
        </span>
        <span aria-hidden="true" style={{ height: 10, background: "#F2F2F2", borderRadius: 5 }}>
          <span style={{ display: "block", height: 10, borderRadius: 5, background: theme.primary, width: `${e.pct}%`, boxShadow: `inset 0 0 0 1px ${INK}` }} />
        </span>
      </div>

      <div style={{ background: BG, borderRadius: R.m, padding: `${SP.m}px ${SP.l}px`, display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={{ ...LABEL, display: "inline-flex", alignItems: "center", gap: 6 }}>
          <SectionIcon name="win" size={14} />
          {e.top.length > 1 ? "Most named, tied" : "Most named brand"}
        </span>
        {e.top.length ? (
          <span style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: SP.m }}>
            {e.top.map((t) => (
              <span key={t.brandId} style={{ display: "inline-flex", alignItems: "center", gap: SP.s, ...T.body, fontWeight: 700 }}>
                <BrandMark brandId={t.brandId} size={28} />
                <BrandName id={t.brandId} />
              </span>
            ))}
            <span style={{ ...T.small, color: MUTED, ...NUM }}>
              in {e.top[0].n} of {e.of} answers
            </span>
          </span>
        ) : (
          <span style={{ ...T.small, color: MUTED }}>No tracked brand named</span>
        )}
      </div>

      <div>
        <Metric label="Named first">{e.first} of {e.hits || 0}</Metric>
        <Metric label="Average position when named">{e.avgPos ? `#${e.avgPos}` : "Not ranked"}</Metric>
        <Metric label="Rank among tracked brands">{e.rank ? `${tied ? "Tied " : ""}#${e.rank} of ${e.rankOf}` : "Not named"}</Metric>
        <Metric label="Answers citing your site">{e.cited} of {e.of}</Metric>
        <Metric label="Links cited">{e.citations}</Metric>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
        <span style={LABEL}>Answers naming each brand, of {e.of}</span>
        {e.board.map((x) => (
          <LeaderRow key={x.brandId} d={d} id={x.brandId} n={x.n} of={e.of} me={x.brandId === clientId} />
        ))}
        {!leadIsClient && e.top.length ? (
          <span style={{ ...T.meta, color: MUTED }}>
            <BrandName id={e.top[0].brandId} /> leads here by {e.top[0].n - clientN}.
          </span>
        ) : null}
      </div>

      {e.domains.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: SP.s }}>
          <span style={LABEL}>Most-cited sources</span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: SP.xs }}>
            {e.domains.map((x) => (
              <span key={x.d} style={{ padding: "4px 10px", borderRadius: R.pill, background: BG, ...T.meta, ...NUM }}>
                {x.d} <span style={{ color: MUTED }}>×{x.n}</span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </article>
  );
}

export function EngineScorecard({
  d,
  engines,
  weighted,
  note,
  win,
}: {
  d: Pick<Dashboard, "board" | "client">;
  engines: AiEngineCard[];
  weighted: AiWeighted | null;
  note: string;
  win: number; // months in the referral-share average
}) {
  const clientId = d.client.roster.find((b) => b.isClient)?.id ?? "";
  const clientName = d.client.short || d.client.name;
  return (
    <section aria-labelledby="ai-engines" style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
      <div style={{ display: "flex", gap: SP.m, alignItems: "flex-start" }}>
        <IconTile name="rank" size={40} />
        <div style={{ display: "flex", flexDirection: "column", gap: SP.xs }}>
          <h2 id="ai-engines" style={{ margin: 0, ...T.h2 }}>Engine by engine: who each AI names</h2>
          <span style={{ ...T.small, color: MUTED }}>{note}</span>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 16 }}>
        {engines.map((e) => (
          <EngineColumn key={e.key} e={e} d={d} clientId={clientId} clientName={clientName} win={win} />
        ))}
      </div>
      {weighted ? (
        <Card style={{ display: "flex", flexDirection: "column", gap: SP.l }}>
          <div style={{ display: "flex", gap: SP.m, alignItems: "center" }}>
            <IconTile name="chart" />
            <h3 style={{ margin: 0, ...T.title }}>{clientName}’s AI visibility, weighted by where AI referrals come from</h3>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))", gap: SP.m }}>
            {[
              { k: `Weighted by ${win}-month referral share`, v: weighted.pct, strong: true },
              { k: "Every answer counted equally", v: weighted.plain, strong: false },
              ...(weighted.alt ? [{ k: weighted.alt.label, v: weighted.alt.pct, strong: false }] : []),
            ].map((x) => (
              <div key={x.k} style={{ background: x.strong ? INK : BG, color: x.strong ? "#FFFFFF" : INK, borderRadius: R.m, padding: SP.l, display: "flex", flexDirection: "column", gap: SP.xs }}>
                <span style={{ ...LABEL, color: x.strong ? "#D4D4D4" : MUTED }}>{x.k}</span>
                <b style={T.stat}>{x.v}</b>
              </div>
            ))}
          </div>
          <span style={{ ...T.meta, color: MUTED, lineHeight: "18px" }}>
            <b style={{ color: INK }}>How it is worked out:</b> {weighted.formula} Shares used: {weighted.basis} The gap between the
            numbers shows how much the answer depends on which month you trust.
          </span>
        </Card>
      ) : null}
    </section>
  );
}
