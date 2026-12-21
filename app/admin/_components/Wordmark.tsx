export function Wordmark({ sub = "Admin" }: { sub?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/schbang_mark.png" alt="" width={28} height={28} style={{ borderRadius: 8 }} />
      <span style={{ fontFamily: "var(--font-montserrat), Montserrat, sans-serif", fontWeight: 700, fontSize: 18, letterSpacing: "-0.01em" }}>
        Schbang Intel
      </span>
      {sub ? <span style={{ fontSize: 12, color: "#5E5E5E", fontWeight: 500 }}>{sub}</span> : null}
    </div>
  );
}
