import type { CSSProperties, ReactNode } from "react";

/** Plain admin styling, consistent with the dashboard (Sora, #F6F5F2, white cards, Schbang orange). */

export const INK = "#0B0A0B";
export const ORANGE = "#FF6428";
export const MUTED = "#5E5E5E";
export const BORDER = "#ECECEC";

export const card: CSSProperties = {
  background: "#FFFFFF",
  border: `1px solid ${BORDER}`,
  borderRadius: 20,
  padding: 20,
};
export const btn: CSSProperties = {
  background: ORANGE,
  color: "#FFFFFF",
  border: "none",
  borderRadius: 999,
  padding: "10px 18px",
  fontSize: 14,
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
  textDecoration: "none",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  whiteSpace: "nowrap",
};
export const btnGhost: CSSProperties = {
  ...btn,
  background: "#FFFFFF",
  color: INK,
  border: "1px solid #DADADA",
};
export const input: CSSProperties = {
  width: "100%",
  padding: "9px 12px",
  border: "1px solid #DADADA",
  borderRadius: 10,
  fontSize: 14,
  fontFamily: "inherit",
  background: "#FFFFFF",
  color: INK,
};
export const label: CSSProperties = { display: "flex", flexDirection: "column", gap: 6, fontSize: 13, fontWeight: 600 };
export const th: CSSProperties = { padding: "10px 12px", fontWeight: 600, fontSize: 12, color: MUTED, textAlign: "left" };
export const td: CSSProperties = { padding: "10px 12px", borderTop: "1px solid #F0F0F0", fontSize: 14, verticalAlign: "top" };

export function Card({ children, style }: { children?: ReactNode; style?: CSSProperties }) {
  return <section style={{ ...card, ...style }}>{children}</section>;
}

export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <h1 style={{ margin: 0, fontSize: 26, fontWeight: 600, letterSpacing: "-0.02em" }}>{title}</h1>
        {sub ? <span style={{ fontSize: 13, color: MUTED }}>{sub}</span> : null}
      </div>
      {children ? <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{children}</div> : null}
    </div>
  );
}

export function H2({ children }: { children: ReactNode }) {
  return <h2 style={{ margin: "0 0 12px", fontSize: 18, fontWeight: 600, letterSpacing: "-0.01em" }}>{children}</h2>;
}

export function StatusPill({ status }: { status: string }) {
  const c =
    status === "succeeded" ? ["#E7F6EC", "#147A3A"] : status === "failed" ? ["#FDECEC", "#B42318"] : ["#FFF4E5", "#9A5B00"];
  return (
    <span style={{ background: c[0], color: c[1], borderRadius: 999, padding: "3px 10px", fontSize: 12, fontWeight: 600 }}>
      {status}
    </span>
  );
}

/** "21 Dec 2026, 10:43" in UTC (stable on server and client). */
export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return "never";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const m = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${d.getUTCDate()} ${m} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

/** Shown on every admin page when Supabase is not configured. */
export function SetupState() {
  const code: CSSProperties = { background: "#F6F5F2", borderRadius: 6, padding: "1px 6px", fontSize: 13 };
  return (
    <Card style={{ maxWidth: 720 }}>
      <H2>Connect Supabase to manage clients</H2>
      <p style={{ margin: "0 0 12px", fontSize: 14, color: MUTED, lineHeight: "22px" }}>
        The app is serving the bundled demo client. Client management, notes and refreshes need a Supabase project.
      </p>
      <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14, lineHeight: "26px" }}>
        <li>Create a project at supabase.com (Postgres + Storage).</li>
        <li>
          Run <code style={code}>supabase/migrations/*.sql</code> in the SQL editor (or <code style={code}>supabase db push</code>).
        </li>
        <li>
          Create a public Storage bucket named <code style={code}>media</code>.
        </li>
        <li>
          Set <code style={code}>SUPABASE_URL</code> and <code style={code}>SUPABASE_SERVICE_ROLE_KEY</code> in the
          deployment environment (and <code style={code}>APIFY_TOKEN</code> to enable refreshes).
        </li>
        <li>Redeploy, then come back here to add the first client.</li>
      </ol>
    </Card>
  );
}
