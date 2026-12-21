"use client";

import { useRouter } from "next/navigation";
import { useState, type CSSProperties } from "react";
import { ClientFormSchema, ENGINES, MAX_COMPETITORS, zodMessage, type ClientForm as ClientFormValue } from "../_lib/schemas";
import { btn, btnGhost, Card, H2, input, label, MUTED, td, th } from "../_lib/ui";
import { postJson } from "./post";
import { emptyBrand, type BrandDraft, type ClientFormInitial } from "./client-form-types";

export type { ClientFormInitial };

const cell: CSSProperties = { ...input, padding: "7px 9px", fontSize: 13, minWidth: 110 };
const ENGINE_LABEL: Record<string, string> = { chatgpt: "ChatGPT", perplexity: "Perplexity", gemini: "Gemini" };

export default function ClientForm({ initial }: { initial: ClientFormInitial }) {
  const router = useRouter();
  const editing = Boolean(initial.originalSlug);
  const [v, setV] = useState(initial);
  const [questions, setQuestions] = useState(initial.ai_questions.join("\n"));
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof ClientFormInitial>(k: K, val: ClientFormInitial[K]) => setV((p) => ({ ...p, [k]: val }));
  const setBrand = (i: number, k: keyof BrandDraft, val: string) =>
    setV((p) => ({ ...p, brands: p.brands.map((b, j) => (j === i ? { ...b, [k]: val } : b)) }));

  function toPayload(): ClientFormValue {
    const brand = (b: BrandDraft) => ({
      ...(b.id ? { id: b.id } : {}),
      name: b.name,
      short: b.short || b.name,
      ig_handle: b.ig_handle,
      website: b.website,
      domain: b.domain,
      meta_page_name: b.meta_page_name,
      aliases: b.aliases
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
    });
    const [client, ...competitors] = v.brands;
    return {
      ...(v.originalSlug ? { originalSlug: v.originalSlug } : {}),
      name: v.name,
      slug: v.slug,
      country: v.country.toUpperCase(),
      category: v.category,
      active: v.active,
      colors: v.colors,
      ai_questions: questions
        .split("\n")
        .map((q) => q.trim())
        .filter(Boolean),
      ai_engines: v.ai_engines as ClientFormValue["ai_engines"],
      client: brand({ ...client, name: client.name || v.name }),
      competitors: competitors.filter((b) => b.name.trim()).map(brand),
    };
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const payload = toPayload();
    const parsed = ClientFormSchema.safeParse(payload);
    if (!parsed.success) {
      setMsg({ ok: false, text: zodMessage(parsed.error) });
      return;
    }
    setBusy(true);
    try {
      const r = await postJson<{ slug: string; removedPending?: number }>("/api/admin/clients", payload);
      const note = r.removedPending ? ` (${r.removedPending} removed competitor(s) still stored)` : "";
      setMsg({ ok: true, text: `Saved${note}.` });
      if (!editing) router.push(`/admin/clients/${r.slug}`);
      else router.refresh();
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <Card>
        <H2>Client</H2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          <label style={label}>
            Name
            <input style={input} value={v.name} required onChange={(e) => set("name", e.target.value)} />
          </label>
          <label style={label}>
            Slug (URL)
            <input
              style={{ ...input, background: editing ? "#F6F5F2" : "#FFFFFF" }}
              value={v.slug}
              required
              readOnly={editing}
              pattern="[a-z0-9][a-z0-9-]*"
              onChange={(e) => set("slug", e.target.value.toLowerCase())}
            />
          </label>
          <label style={label}>
            Country
            <input style={input} value={v.country} maxLength={2} onChange={(e) => set("country", e.target.value.toUpperCase())} />
          </label>
          <label style={label}>
            Category (used in copy, e.g. &ldquo;protein bar&rdquo;)
            <input style={input} value={v.category} maxLength={80} onChange={(e) => set("category", e.target.value)} />
          </label>
          <label style={{ ...label, flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 22 }}>
            <input type="checkbox" checked={v.active} onChange={(e) => set("active", e.target.checked)} />
            Active (included in the weekly refresh)
          </label>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14, marginTop: 16 }}>
          {(["primary", "accent", "tint", "border"] as const).map((k) => (
            <label key={k} style={label}>
              {k === "primary" ? "Primary colour" : k === "accent" ? "Accent colour" : `${k[0].toUpperCase()}${k.slice(1)} (optional)`}
              <span style={{ display: "flex", gap: 8 }}>
                <input
                  type="color"
                  aria-label={`${k} colour picker`}
                  value={/^#[0-9a-fA-F]{6}$/.test(v.colors[k]) ? v.colors[k] : "#FFFFFF"}
                  onChange={(e) => set("colors", { ...v.colors, [k]: e.target.value.toUpperCase() })}
                  style={{ width: 40, height: 38, border: "1px solid #DADADA", borderRadius: 10, padding: 2, background: "#fff" }}
                />
                <input
                  style={input}
                  value={v.colors[k]}
                  placeholder={k === "tint" || k === "border" ? "derived" : "#RRGGBB"}
                  onChange={(e) => set("colors", { ...v.colors, [k]: e.target.value.trim() })}
                />
              </span>
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <H2>AI visibility</H2>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 18 }}>
          <label style={label}>
            Buyer questions (one per line)
            <textarea
              style={{ ...input, minHeight: 180, lineHeight: "22px", resize: "vertical" }}
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
            />
          </label>
          <fieldset style={{ border: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            <legend style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Engines</legend>
            {ENGINES.map((en) => (
              <label key={en} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
                <input
                  type="checkbox"
                  checked={v.ai_engines.includes(en)}
                  onChange={(e) =>
                    set("ai_engines", e.target.checked ? [...v.ai_engines, en] : v.ai_engines.filter((x) => x !== en))
                  }
                />
                {ENGINE_LABEL[en] ?? en}
              </label>
            ))}
          </fieldset>
        </div>
      </Card>

      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <H2>Brands</H2>
          <button
            type="button"
            style={{ ...btnGhost, padding: "7px 14px", fontSize: 13 }}
            disabled={v.brands.length > MAX_COMPETITORS}
            onClick={() => set("brands", [...v.brands, emptyBrand()])}
          >
            Add competitor
          </button>
        </div>
        <p style={{ margin: "0 0 12px", fontSize: 13, color: MUTED }}>
          First row is the client. Up to {MAX_COMPETITORS} competitors. Aliases are comma separated (names AI answers may use).
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                {["", "Name", "Short", "IG handle", "Website", "Domain", "Meta page name", "Aliases", ""].map((h, i) => (
                  <th key={i} style={th}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.brands.map((b, i) => (
                <tr key={i} style={i === 0 ? { background: "#FFF7F2" } : undefined}>
                  <td style={{ ...td, fontSize: 12, color: MUTED, whiteSpace: "nowrap" }}>{i === 0 ? "Client" : `#${i}`}</td>
                  {(["name", "short", "ig_handle", "website", "domain", "meta_page_name", "aliases"] as const).map((k) => (
                    <td key={k} style={td}>
                      <input
                        style={cell}
                        aria-label={`${k} ${i === 0 ? "client" : `competitor ${i}`}`}
                        value={b[k]}
                        placeholder={k === "name" && i === 0 ? v.name : k === "website" ? "https://" : ""}
                        onChange={(e) => setBrand(i, k, e.target.value)}
                      />
                    </td>
                  ))}
                  <td style={td}>
                    {i === 0 ? null : (
                      <button
                        type="button"
                        aria-label={`Remove competitor ${i}`}
                        style={{ ...btnGhost, padding: "5px 10px", fontSize: 12 }}
                        onClick={() => set("brands", v.brands.filter((_, j) => j !== i))}
                      >
                        Remove
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <button type="submit" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={busy}>
          {busy ? "Saving…" : editing ? "Save changes" : "Create client"}
        </button>
        {msg ? (
          <span role="status" style={{ fontSize: 13, color: msg.ok ? "#147A3A" : "#B42318" }}>
            {msg.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}
