"use client";

// "Connect to unlock" screen (prototype lockS). The Shell passes the copy in `lock`.
import type { ScreenProps } from "../types";
import { INK } from "../ui";

export default function LockedScreen({ lock }: ScreenProps) {
  if (!lock) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ background: INK, color: "#FFFFFF", borderRadius: 24, padding: 28, display: "flex", flexDirection: "column", gap: 10 }}>
        <span style={{ alignSelf: "flex-start", padding: "5px 12px", borderRadius: 999, background: "#262626", fontSize: 12, fontWeight: 700 }}>
          Connect to unlock
        </span>
        <b style={{ fontSize: 28, lineHeight: "34px" }}>{lock.title}</b>
        <span style={{ fontSize: 15, color: "#D4D4D4" }}>{lock.what}</span>
        <span style={{ fontSize: 13, color: "#A3A3A3" }}>
          <b style={{ color: "#FFFFFF" }}>Data source:</b> {lock.src}
        </span>
      </div>
      <div aria-hidden="true" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 12 }}>
        {[0, 1, 2].map((i) => (
          <div key={i} style={{ height: 140, borderRadius: 20, background: "#EDEDED" }} />
        ))}
      </div>
    </div>
  );
}
