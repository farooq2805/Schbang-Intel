"use client";

import { useState, type CSSProperties } from "react";
import type { ClientNotes } from "@/lib/model/notes";
import { NotesSchema, zodMessage } from "../_lib/schemas";
import { btn, btnGhost, Card, H2, input, label, MUTED } from "../_lib/ui";
import { postJson } from "./post";

type Field = {
  key: string;
  label: string;
  kind?: "text" | "textarea" | "select" | "lines";
  options?: string[];
  width?: number; // grid columns span (of 6)
};

type Row = Record<string, unknown>;

const ta: CSSProperties = { ...input, minHeight: 64, lineHeight: "20px", resize: "vertical" };
const small: CSSProperties = { ...btnGhost, padding: "5px 10px", fontSize: 12 };

function FieldInput({ f, value, onChange }: { f: Field; value: unknown; onChange: (v: unknown) => void }) {
  if (f.kind === "select") {
    return (
      <select style={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)}>
        {f.options!.map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  if (f.kind === "lines") {
    const arr = Array.isArray(value) ? (value as string[]) : [];
    return (
      <textarea
        style={ta}
        value={arr.join("\n")}
        onChange={(e) => onChange(e.target.value.split("\n"))}
        onBlur={(e) => onChange(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean))}
      />
    );
  }
  if (f.kind === "textarea") return <textarea style={ta} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
  return <input style={input} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />;
}

function ListEditor({
  title,
  hint,
  rows,
  fields,
  blank,
  onChange,
}: {
  title: string;
  hint?: string;
  rows: Row[];
  fields: Field[];
  blank: Row;
  onChange: (rows: Row[]) => void;
}) {
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const next = rows.slice();
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };
  return (
    <Card>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <H2>{title}</H2>
        <button type="button" style={small} onClick={() => onChange([...rows, { ...blank }])}>
          Add
        </button>
      </div>
      {hint ? <p style={{ margin: "-4px 0 12px", fontSize: 13, color: MUTED }}>{hint}</p> : null}
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {rows.length === 0 ? <span style={{ fontSize: 13, color: MUTED }}>None yet.</span> : null}
        {rows.map((r, i) => (
          <div key={i} style={{ border: "1px solid #F0F0F0", borderRadius: 14, padding: 12 }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 10 }}>
              {fields.map((f) => (
                <label key={f.key} style={{ ...label, gridColumn: `span ${f.width ?? 2}` }}>
                  {f.label}
                  <FieldInput f={f} value={r[f.key]} onChange={(val) => onChange(rows.map((x, j) => (j === i ? { ...x, [f.key]: val } : x)))} />
                </label>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6, marginTop: 10, justifyContent: "flex-end" }}>
              <button type="button" style={small} onClick={() => move(i, -1)} aria-label="Move up">
                ↑
              </button>
              <button type="button" style={small} onClick={() => move(i, 1)} aria-label="Move down">
                ↓
              </button>
              <button type="button" style={small} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

export default function NotesEditor({
  slug,
  initial,
  brandNames,
  competitorNames,
  questions,
}: {
  slug: string;
  initial: ClientNotes;
  brandNames: string[];
  competitorNames: string[];
  questions: string[];
}) {
  const [notes, setNotes] = useState<ClientNotes>(initial);
  const [mode, setMode] = useState<"form" | "json">("form");
  const [json, setJson] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const set = <K extends keyof ClientNotes>(k: K, v: ClientNotes[K]) => setNotes((n) => ({ ...n, [k]: v }));

  /** Keys present in the notes plus the current brands/questions, so stale keys stay visible. */
  const keysOf = (rec: Record<string, unknown>, base: string[]) => [...new Set([...base, ...Object.keys(rec)])];

  function switchMode(m: "form" | "json") {
    setMsg(null);
    if (m === "json") {
      setJson(JSON.stringify(notes, null, 2));
      setMode("json");
      return;
    }
    const parsed = parseJson();
    if (parsed) {
      setNotes(parsed);
      setMode("form");
    }
  }

  function parseJson(): ClientNotes | null {
    let raw: unknown;
    try {
      raw = JSON.parse(json);
    } catch (e) {
      setMsg({ ok: false, text: `Invalid JSON: ${(e as Error).message}` });
      return null;
    }
    const r = NotesSchema.safeParse(raw);
    if (!r.success) {
      setMsg({ ok: false, text: zodMessage(r.error) });
      return null;
    }
    return r.data;
  }

  async function save() {
    setMsg(null);
    const candidate = mode === "json" ? parseJson() : notes;
    if (!candidate) return;
    // Drop empty map entries so the dashboard falls back cleanly.
    const clean = (rec: Record<string, string>) => Object.fromEntries(Object.entries(rec).filter(([, v]) => v.trim()));
    const out: ClientNotes = {
      ...candidate,
      positioning: clean(candidate.positioning),
      aiFixes: clean(candidate.aiFixes),
      profiles: Object.fromEntries(
        Object.entries(candidate.profiles).filter(([, p]) => Object.values(p).some((x) => x.trim())),
      ),
      roadmap: candidate.roadmap.map((r) => ({ ...r, items: r.items.map((s) => s.trim()).filter(Boolean) })),
    };
    const r = NotesSchema.safeParse(out);
    if (!r.success) {
      setMsg({ ok: false, text: zodMessage(r.error) });
      return;
    }
    setBusy(true);
    try {
      await postJson("/api/admin/notes", { slug, notes: r.data });
      setNotes(r.data);
      if (mode === "json") setJson(JSON.stringify(r.data, null, 2));
      setMsg({ ok: true, text: "Notes saved." });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const tab = (m: "form" | "json", text: string) => (
    <button
      type="button"
      onClick={() => switchMode(m)}
      style={mode === m ? { ...small, background: "#0B0A0B", color: "#fff", border: "1px solid #0B0A0B" } : small}
    >
      {text}
    </button>
  );

  const saveBar = (
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
      <button type="button" style={{ ...btn, opacity: busy ? 0.6 : 1 }} disabled={busy} onClick={save}>
        {busy ? "Saving…" : "Save notes"}
      </button>
      <span style={{ display: "inline-flex", gap: 6 }}>
        {tab("form", "Form")}
        {tab("json", "JSON")}
      </span>
      {msg ? (
        <span role="status" style={{ fontSize: 13, color: msg.ok ? "#147A3A" : "#B42318" }}>
          {msg.text}
        </span>
      ) : null}
    </div>
  );

  if (mode === "json") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {saveBar}
        <Card>
          <textarea
            aria-label="Notes JSON"
            spellCheck={false}
            style={{ ...input, minHeight: 600, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, lineHeight: "18px" }}
            value={json}
            onChange={(e) => setJson(e.target.value)}
          />
        </Card>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {saveBar}

      <Card>
        <H2>Overview headline</H2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 10 }}>
          {(
            [
              ["badge", "Badge", 2],
              ["title", "Title", 2],
              ["accent", "Accent (in client colour)", 2],
            ] as const
          ).map(([k, l, w]) => (
            <label key={k} style={{ ...label, gridColumn: `span ${w}` }}>
              {l}
              <input style={input} value={notes.headline[k]} onChange={(e) => set("headline", { ...notes.headline, [k]: e.target.value })} />
            </label>
          ))}
          <label style={{ ...label, gridColumn: "span 6" }}>
            Body
            <textarea style={ta} value={notes.headline.body} onChange={(e) => set("headline", { ...notes.headline, body: e.target.value })} />
          </label>
        </div>
      </Card>

      {(["winning", "losing"] as const).map((k) => (
        <ListEditor
          key={k}
          title={k === "winning" ? "Where you're winning" : "Where you're losing"}
          hint="Big figure + one sentence."
          rows={notes[k] as Row[]}
          blank={{ v: "", t: "" }}
          fields={[
            { key: "v", label: "Figure", width: 1 },
            { key: "t", label: "Sentence", width: 5 },
          ]}
          onChange={(rows) => set(k, rows as ClientNotes[typeof k])}
        />
      ))}

      <Card>
        <H2>Positioning</H2>
        <p style={{ margin: "-4px 0 12px", fontSize: 13, color: MUTED }}>One line per brand.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {keysOf(notes.positioning, brandNames).map((b) => (
            <label key={b} style={label}>
              {b}
              {brandNames.includes(b) ? "" : " (not a current brand)"}
              <input
                style={input}
                value={notes.positioning[b] ?? ""}
                onChange={(e) => set("positioning", { ...notes.positioning, [b]: e.target.value })}
              />
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <H2>Competitor profiles</H2>
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {keysOf(notes.profiles, competitorNames).map((b) => {
            const p = notes.profiles[b] ?? { better: "", borrow: "", weak: "", watch: "" };
            return (
              <div key={b} style={{ border: "1px solid #F0F0F0", borderRadius: 14, padding: 12 }}>
                <strong style={{ fontSize: 14 }}>
                  {b}
                  {competitorNames.includes(b) ? "" : " (not a current competitor)"}
                </strong>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 8 }}>
                  {(
                    [
                      ["better", "What they do better"],
                      ["borrow", "What to borrow"],
                      ["weak", "Where they're weak"],
                      ["watch", "What to watch"],
                    ] as const
                  ).map(([k, l]) => (
                    <label key={k} style={label}>
                      {l}
                      <textarea
                        style={ta}
                        value={p[k]}
                        onChange={(e) => set("profiles", { ...notes.profiles, [b]: { ...p, [k]: e.target.value } })}
                      />
                    </label>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <ListEditor
        title="Financials"
        hint="RoC filings, press. Shown on Overview and Website & business."
        rows={notes.finance as Row[]}
        blank={{ l: "", v: "", s: "", tone: "neutral" }}
        fields={[
          { key: "l", label: "Label" },
          { key: "v", label: "Value", width: 1 },
          { key: "s", label: "Source / note", width: 2 },
          { key: "tone", label: "Tone", kind: "select", options: ["good", "bad", "neutral"], width: 1 },
        ]}
        onChange={(rows) => set("finance", rows as ClientNotes["finance"])}
      />

      <ListEditor
        title="What the business data says"
        rows={notes.webInsights as Row[]}
        blank={{ h: "", p: "", tone: "warn" }}
        fields={[
          { key: "h", label: "Heading", width: 2 },
          { key: "p", label: "Text", kind: "textarea", width: 3 },
          { key: "tone", label: "Tone", kind: "select", options: ["good", "bad", "warn"], width: 1 },
        ]}
        onChange={(rows) => set("webInsights", rows as ClientNotes["webInsights"])}
      />

      <ListEditor
        title="Social content: analyst cards"
        hint="Added after the computed content insights, e.g. a sponsorship drawing backlash."
        rows={(notes.socialInsights ?? []) as Row[]}
        blank={{ h: "", p: "", tone: "bad" }}
        fields={[
          { key: "h", label: "Heading", width: 2 },
          { key: "p", label: "Text", kind: "textarea", width: 3 },
          { key: "tone", label: "Tone", kind: "select", options: ["good", "bad", "warn"], width: 1 },
        ]}
        onChange={(rows) => set("socialInsights", rows as ClientNotes["socialInsights"])}
      />

      <ListEditor
        title="Growth plan"
        rows={notes.plan as Row[]}
        blank={{ area: "", color: "#FF6428", evidence: "", move: "", kpi: "", target: "", service: "" }}
        fields={[
          { key: "area", label: "Area" },
          { key: "color", label: "Colour", width: 1 },
          { key: "service", label: "Schbang service", width: 3 },
          { key: "evidence", label: "Evidence", kind: "textarea", width: 3 },
          { key: "move", label: "Move", kind: "textarea", width: 3 },
          { key: "kpi", label: "KPI", width: 3 },
          { key: "target", label: "Target", width: 3 },
        ]}
        onChange={(rows) => set("plan", rows as ClientNotes["plan"])}
      />

      <ListEditor
        title="Roadmap"
        rows={notes.roadmap as Row[]}
        blank={{ days: "", title: "", items: [] }}
        fields={[
          { key: "days", label: "Days", width: 1 },
          { key: "title", label: "Title", width: 5 },
          { key: "items", label: "Items (one per line)", kind: "lines", width: 6 },
        ]}
        onChange={(rows) => set("roadmap", rows as ClientNotes["roadmap"])}
      />

      <Card>
        <H2>AI fixes</H2>
        <p style={{ margin: "-4px 0 12px", fontSize: 13, color: MUTED }}>Fix suggestion per buyer question the client loses.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {keysOf(notes.aiFixes, questions).map((q) => (
            <label key={q} style={label}>
              {q}
              {questions.includes(q) ? "" : " (no longer asked)"}
              <textarea style={ta} value={notes.aiFixes[q] ?? ""} onChange={(e) => set("aiFixes", { ...notes.aiFixes, [q]: e.target.value })} />
            </label>
          ))}
        </div>
      </Card>

      <Card>
        <H2>Sources line</H2>
        <textarea style={ta} value={notes.sources} onChange={(e) => set("sources", e.target.value)} />
      </Card>

      {saveBar}
    </div>
  );
}
