/**
 * Small chart parts for the evidence blocks on the Ads and Competitors
 * screens: a sorted bar list (one brand per row) and the "You" tag. They use
 * the kit's type classes only (body 14, meta 12), the client colour for the
 * client's bar and the rival grey for everyone else: position and a direct
 * label show the leader, never red or green.
 */
import type { CSSProperties, ReactNode } from "react";
import { BrandLogo } from "../../ui";

export interface BarRow {
  key: string;
  name: string;
  logo?: string | null;
  me: boolean;
  value: number;
  label: string; // the display value: "754", "45%", "30+"
}

/** "You" next to the client's name: a client-colour chip with ink text (the colour is never the text). */
export function You() {
  return (
    <span
      className="si-t-meta"
      style={{ padding: "0 6px", borderRadius: "var(--radius-chip)", background: "var(--client)", color: "var(--ink)", fontWeight: 600, flex: "none", whiteSpace: "nowrap" }}
    >
      You
    </span>
  );
}

/** A brand cell: logo, short name, "You" on the client. */
export function BrandName({ name, logo, me }: { name: string; logo?: string | null; me: boolean }) {
  return (
    <span style={{ display: "flex", alignItems: "center", gap: "var(--sp-2)", minWidth: 0 }}>
      {logo ? <BrandLogo src={logo} size={20} /> : null}
      <span className="si-t-body" style={{ fontWeight: me ? 600 : 400, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
        {name}
      </span>
      {me ? <You /> : null}
    </span>
  );
}

const TRACK: CSSProperties = { height: 10, borderRadius: 5, background: "var(--rival-track)", overflow: "hidden", minWidth: 0 };

/** One bar on a 0-max scale; the client's bar is the client colour with a thin ink edge so a light colour still reads. */
export function Bar({ value, max, me }: { value: number; max: number; me: boolean }) {
  const pct = max > 0 ? Math.max(value > 0 ? 2 : 0, Math.round((value / max) * 100)) : 0;
  return (
    <span style={TRACK} aria-hidden="true">
      <span
        style={{
          display: "block",
          height: "100%",
          width: `${pct}%`,
          borderRadius: 5,
          background: me ? "var(--client)" : "var(--rival)",
          boxShadow: me ? "inset 0 0 0 1px rgba(11, 10, 11, 0.4)" : undefined,
        }}
      />
    </span>
  );
}

/**
 * Brands as sorted bars, highest first (or in the given order with
 * `sorted={false}`). `title` labels the list for screen readers and, when
 * `showTitle` is set, above the bars.
 */
export function BarList({ rows, title, showTitle, sorted = true, foot }: { rows: BarRow[]; title: string; showTitle?: boolean; sorted?: boolean; foot?: ReactNode }) {
  const list = sorted ? [...rows].sort((a, b) => b.value - a.value) : rows;
  const max = Math.max(1, ...list.map((r) => r.value));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--sp-2)", minWidth: 0 }}>
      {showTitle ? (
        <span className="si-t-meta si-muted" style={{ fontWeight: 600 }}>
          {title}
        </span>
      ) : null}
      <ul aria-label={title} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--sp-2)" }}>
        {list.map((r) => (
          <li
            key={r.key}
            aria-label={`${r.name}${r.me ? " (you)" : ""}: ${r.label}`}
            style={{ display: "grid", gridTemplateColumns: "minmax(104px, 168px) minmax(0, 1fr) 52px", alignItems: "center", gap: "var(--sp-3)", minHeight: 28 }}
          >
            <BrandName name={r.name} logo={r.logo} me={r.me} />
            <Bar value={r.value} max={max} me={r.me} />
            <b className="si-t-body si-num" style={{ fontWeight: 600, textAlign: "right" }}>
              {r.label}
            </b>
          </li>
        ))}
      </ul>
      {foot ? <span className="si-t-meta si-muted">{foot}</span> : null}
    </div>
  );
}

/** A quoted line from an ad or a thread, with who said it (brand or community) and when. Scraped text, shown as is. */
export function Quote({ who, text, meta }: { who: string; text: string; meta?: string }) {
  return (
    <figure style={{ margin: 0, display: "flex", flexDirection: "column", gap: "var(--sp-1)", padding: "var(--sp-3) var(--sp-4)", borderRadius: "var(--radius-inner)", background: "var(--bg, #f6f5f2)", minWidth: 0 }}>
      <blockquote className="si-t-body" style={{ margin: 0, overflowWrap: "anywhere", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
        “{text}”
      </blockquote>
      <figcaption className="si-t-meta si-muted">
        <b style={{ color: "var(--ink)", fontWeight: 600 }}>{who}</b>
        {meta ? `, ${meta}` : ""}
      </figcaption>
    </figure>
  );
}
