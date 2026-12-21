import Link from "next/link";

export default function ClientNotFound() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        boxSizing: "border-box",
        color: "#0B0A0B",
      }}
    >
      <div
        style={{
          background: "#FFFFFF",
          border: "1px solid #ECECEC",
          borderRadius: 20,
          padding: 28,
          maxWidth: 460,
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        <span style={{ fontSize: 12, color: "#5E5E5E" }}>Schbang Intel</span>
        <h1 style={{ margin: 0, fontSize: 26, lineHeight: "32px", fontWeight: 700, letterSpacing: "-0.03em" }}>
          This dashboard is not available
        </h1>
        <p style={{ margin: 0, fontSize: 14, lineHeight: "21px", color: "#4A4A4A" }}>
          The link may be wrong or may have expired. Ask your Schbang team for a fresh link.
        </p>
        <Link
          href="/"
          style={{
            alignSelf: "flex-start",
            marginTop: 6,
            display: "inline-flex",
            alignItems: "center",
            minHeight: 44,
            padding: "0 18px",
            borderRadius: 999,
            background: "#FF6428",
            color: "#FFFFFF",
            fontWeight: 700,
            fontSize: 13,
            textDecoration: "none",
          }}
        >
          Go to Schbang Intel
        </Link>
      </div>
    </main>
  );
}
