"use client";

/**
 * Technical SEO (brand x check, pass / warn / fail) and schema markup (brand x
 * JSON-LD type, present / absent) matrices.
 */
import type { CheckMatrix, SchemaMatrix } from "@/lib/model/dashboard";
import { BrandLogo, CARD, GOOD, INK, MUTED, NUM, PANEL_PAD, R, SP, ScrollTable, SectionHead, T, TD, TH, sx, useTheme } from "../ui";
import { StateDot } from "./parts";

function BrandCell({ logo, short, me, blocked, score }: { logo: string; short: string; me: boolean; blocked?: boolean; score?: string }) {
  const theme = useTheme();
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: SP.s, whiteSpace: "nowrap" }}>
      <BrandLogo src={logo} size={24} />
      <span style={{ display: "flex", flexDirection: "column" }}>
        <span style={{ ...T.small, fontWeight: me ? 700 : 600 }}>{short}</span>
        {blocked ? (
          <span style={{ ...T.meta, color: MUTED }}>Blocked (HTTP 403)</span>
        ) : score ? (
          <span style={{ ...T.meta, ...NUM, color: MUTED }}>{score}</span>
        ) : null}
      </span>
      {me ? (
        <span style={{ ...T.meta, fontWeight: 700, padding: "0 6px", borderRadius: R.pill, background: theme.primary, color: INK }}>You</span>
      ) : null}
    </span>
  );
}

/** "Home 300 chars · Listing 141 chars" -> "300 / 141 chars" (the full value is in the cell title). */
/** Units moved from the cells into the column header. */
const UNIT: Record<string, string> = { title: "chars", meta_desc: "chars", weight: "KB" };

/** "Home 300 chars · Listing 141 chars" -> "300 / 141" (the full value is in the cell title). */
export function compact(v: string): string {
  return v
    .split(" · ")
    .map((x) => x.replace(/^(Home|Listing|Product page|Search results) /, "").replace(/ (chars|KB)$/, ""))
    .join(" / ");
}

const STICKY = { position: "sticky" as const, left: 0, zIndex: 1, background: "#FFFFFF" };

export function TechMatrix({ m }: { m: CheckMatrix }) {
  if (!m.rows.length) return null;
  return (
    <section style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 })}>
      <SectionHead title="Technical SEO" sub="Home + product listing pages. Hover a column for why it matters." />
      <ScrollTable label="Technical SEO checks by brand" minWidth={1000}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, ...STICKY, textAlign: "left" }}>
                Brand
              </th>
              {m.checks.map((c) => (
                <th
                  key={c.k}
                  scope="col"
                  title={c.why}
                  style={{
                    ...TH,
                    textAlign: "center",
                    verticalAlign: "bottom",
                    width: 76,
                    padding: `${SP.s}px ${SP.xs}px`,
                    color: MUTED,
                    cursor: "help",
                  }}
                >
                  {c.label}
                  {UNIT[c.k] ? <span style={{ display: "block", fontWeight: 500 }}>({UNIT[c.k]})</span> : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => {
              const blocked = r.of === 0 && r.cells.every((c) => c.state === "na");
              return (
                <tr key={r.brand} style={r.me ? { background: "#FAFAF5" } : undefined}>
                  <td style={{ ...TD, ...STICKY, background: r.me ? "#FAFAF5" : "#FFFFFF" }}>
                    <BrandCell logo={r.logo} short={r.short} me={r.me} blocked={blocked} score={`${r.pass}/${r.of} passed`} />
                  </td>
                  {blocked ? (
                    <td
                      colSpan={m.checks.length}
                      style={{
                        ...TD,
                        ...T.meta,
                        color: MUTED,
                        textAlign: "center",
                        background: "repeating-linear-gradient(135deg, #FAFAFA 0 8px, #F3F3F3 8px 16px)",
                      }}
                    >
                      Site blocks automated fetches (HTTP 403): not readable
                    </td>
                  ) : (
                    r.cells.map((c, i) => (
                      <td key={c.k} title={`${m.checks[i].label}: ${c.v}`} style={{ ...TD, textAlign: "center", padding: `${SP.s}px ${SP.xs}px` }}>
                        <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
                          <StateDot state={c.state} />
                          <span
                            style={{
                              ...T.meta,
                              ...NUM,
                              fontSize: 12,
                              color: MUTED,
                              maxWidth: 84,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {compact(c.v)}
                          </span>
                        </span>
                      </td>
                    ))
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </ScrollTable>
      <div style={{ display: "flex", flexWrap: "wrap", gap: SP.l, alignItems: "center", ...T.meta, color: MUTED }}>
        {(["pass", "warn", "fail", "na"] as const).map((s) => (
          <span key={s} style={{ display: "inline-flex", alignItems: "center", gap: SP.xs }}>
            <StateDot state={s} size={16} /> {s === "na" ? "n/a or not needed" : s[0].toUpperCase() + s.slice(1)}
          </span>
        ))}
      </div>
      <span style={{ ...T.meta, color: MUTED }}>{m.note}</span>
    </section>
  );
}

export function SchemaGrid({ m }: { m: SchemaMatrix }) {
  if (!m.rows.length) return null;
  return (
    <section style={sx(CARD, { padding: PANEL_PAD, display: "flex", flexDirection: "column", gap: SP.l, minWidth: 0 })}>
      <SectionHead title="Schema markup" sub="Structured data Google reads for rich results (stars, prices, breadcrumbs, FAQs)" />
      <ScrollTable label="Schema types by brand" minWidth={860}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th scope="col" style={{ ...TH, ...STICKY, textAlign: "left" }}>
                Brand
              </th>
              {m.types.map((t) => (
                <th
                  key={t}
                  scope="col"
                  style={{
                    ...TH,
                    textAlign: "center",
                    width: 76,
                    padding: `${SP.s}px ${SP.xs}px`,
                    color: MUTED,
                    fontSize: 12,
                    minWidth: 84,
                  }}
                >
                  {t.replace(/([a-z])([A-Z])/g, "$1\u200B$2")}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.rows.map((r) => (
              <tr key={r.brand} style={r.me ? { background: "#FAFAF5" } : undefined}>
                <td style={{ ...TD, ...STICKY, background: r.me ? "#FAFAF5" : "#FFFFFF" }}>
                  <BrandCell logo={r.logo} short={r.short} me={r.me} blocked={r.blocked} score={`${r.n}/${m.types.length} types`} />
                </td>
                {r.blocked ? (
                  <td
                    colSpan={m.types.length}
                    style={{
                      ...TD,
                      ...T.meta,
                      color: MUTED,
                      textAlign: "center",
                      background: "repeating-linear-gradient(135deg, #FAFAFA 0 8px, #F3F3F3 8px 16px)",
                    }}
                  >
                    Blocked: not readable
                  </td>
                ) : (
                  r.has.map((h, i) => (
                    <td key={m.types[i]} style={{ ...TD, textAlign: "center" }}>
                      <span
                        role="img"
                        aria-label={`${m.types[i]}: ${h ? "present" : "absent"}`}
                        style={{
                          display: "inline-block",
                          width: 16,
                          height: 16,
                          borderRadius: "50%",
                          background: h ? GOOD : "transparent",
                          border: h ? `2px solid ${GOOD}` : "2px solid #D0D0D0",
                        }}
                      />
                    </td>
                  ))
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollTable>
      <span style={{ ...T.meta, color: MUTED }}>{m.note}</span>
    </section>
  );
}
