"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SourceKey } from "@/lib/model/rows";
import { SOURCE_LABELS, SOURCES } from "../_lib/schemas";
import { btn, btnGhost, MUTED } from "../_lib/ui";
import { postJson } from "./post";

/** 'Refresh now' for a whole client, or one source (compact = only the main button). */
export default function RefreshButtons({ slug, compact = false }: { slug: string; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(sources?: SourceKey[]) {
    const key = sources?.[0] ?? "all";
    if (!window.confirm(`Run ${sources ? SOURCE_LABELS[sources[0]] : "every source"} for ${slug} now? This bills Apify.`)) return;
    setBusy(key);
    setMsg(null);
    try {
      await postJson("/api/admin/refresh", sources ? { slug, sources } : { slug });
      setMsg({ ok: true, text: "Refresh finished." });
      router.refresh();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={!!busy} onClick={() => run()}>
          {busy === "all" ? "Refreshing…" : "Refresh now"}
        </button>
        {compact
          ? null
          : SOURCES.map((s) => (
              <button
                key={s}
                type="button"
                style={{ ...btnGhost, padding: "7px 12px", fontSize: 12, opacity: busy ? 0.6 : 1 }}
                disabled={!!busy}
                onClick={() => run([s])}
              >
                {busy === s ? "Running…" : SOURCE_LABELS[s]}
              </button>
            ))}
      </div>
      {msg ? (
        <span role="status" style={{ fontSize: 13, color: msg.ok ? "#147A3A" : "#B42318" }}>
          {msg.text}
        </span>
      ) : busy ? (
        <span style={{ fontSize: 13, color: MUTED }}>Apify runs can take a few minutes. Keep this tab open.</span>
      ) : null}
    </div>
  );
}
