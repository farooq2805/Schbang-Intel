"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { btnGhost } from "../_lib/ui";
import { postJson } from "./post";

export default function TokenButton({ slug }: { slug: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
      <button
        type="button"
        style={{ ...btnGhost, padding: "7px 14px", fontSize: 13 }}
        disabled={busy}
        onClick={async () => {
          if (!window.confirm("Issue a new link? The current link stops working immediately.")) return;
          setBusy(true);
          setErr(null);
          try {
            await postJson("/api/admin/token", { slug });
            router.refresh();
          } catch (e) {
            setErr((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Regenerating…" : "Regenerate share token"}
      </button>
      {err ? <span style={{ color: "#B42318", fontSize: 13 }}>{err}</span> : null}
    </span>
  );
}
