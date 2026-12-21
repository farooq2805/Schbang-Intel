"use client";

import { useState } from "react";
import { btn, input, label, MUTED } from "../_lib/ui";

export default function LoginForm({ next }: { next: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.assign(next);
        return;
      }
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      setError(j.error ?? `Sign-in failed (${res.status}).`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <label style={label}>
        Password
        <input
          type="password"
          autoComplete="current-password"
          required
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          style={input}
        />
      </label>
      {error ? (
        <p role="alert" style={{ margin: 0, color: "#B42318", fontSize: 13 }}>
          {error}
        </p>
      ) : null}
      <button type="submit" disabled={busy || !password} style={{ ...btn, justifyContent: "center", opacity: busy ? 0.6 : 1 }}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p style={{ margin: 0, fontSize: 12, color: MUTED }}>Schbang staff only.</p>
    </form>
  );
}
