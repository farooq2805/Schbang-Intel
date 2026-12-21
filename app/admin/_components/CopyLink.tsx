"use client";

import { useState } from "react";
import { btnGhost, MUTED } from "../_lib/ui";

/** Shows the client's private link (with token) and a copy button. Origin comes from the browser. */
export default function CopyLink({ slug, token }: { slug: string; token: string }) {
  const path = `/c/${slug}?t=${encodeURIComponent(token)}`;
  const [copied, setCopied] = useState(false);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <a href={path} target="_blank" rel="noreferrer" style={{ fontSize: 13, color: MUTED, wordBreak: "break-all" }}>
        {path.length > 48 ? path.slice(0, 48) + "…" : path}
      </a>
      <button
        type="button"
        style={{ ...btnGhost, padding: "5px 12px", fontSize: 12 }}
        onClick={async () => {
          const url = window.location.origin + path;
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            window.prompt("Copy the link", url);
          }
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </span>
  );
}
