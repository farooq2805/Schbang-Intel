import Link from "next/link";
import { notFound } from "next/navigation";
import ClientForm, { type ClientFormInitial } from "../../../_components/ClientForm";
import CopyLink from "../../../_components/CopyLink";
import RefreshButtons from "../../../_components/RefreshButtons";
import TokenButton from "../../../_components/TokenButton";
import { SOURCE_LABELS } from "../../../_lib/schemas";
import { getAdminStore, getClientForEdit } from "../../../_lib/store";
import { btnGhost, Card, fmtWhen, H2, MUTED, PageHead, SetupState, StatusPill, td, th } from "../../../_lib/ui";

export const dynamic = "force-dynamic";

export default async function EditClientPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getAdminStore();
  if (!store) {
    return (
      <>
        <PageHead title="Client" />
        <SetupState />
      </>
    );
  }
  const found = await getClientForEdit(slug);
  if (!found) notFound();
  const { client, brands } = found;
  const runs = await store.listRuns(client.id, 30);

  const sorted = [...brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  const initial: ClientFormInitial = {
    originalSlug: client.slug,
    name: client.name,
    slug: client.slug,
    country: client.country || "IN",
    category: client.category ?? "",
    active: client.active,
    colors: {
      primary: client.brand_colors.primary || "#FF6428",
      accent: client.brand_colors.accent || "#0B0A0B",
      tint: client.brand_colors.tint ?? "",
      border: client.brand_colors.border ?? "",
    },
    ai_questions: client.ai_questions,
    ai_engines: client.ai_engines,
    brands: (sorted.length ? sorted : [{ name: client.name, short: client.name } as (typeof brands)[number]]).map((b) => ({
      id: b.id,
      name: b.name ?? "",
      short: b.short ?? "",
      ig_handle: b.ig_handle ?? "",
      website: b.website ?? "",
      domain: b.domain ?? "",
      meta_page_name: b.meta_page_name ?? "",
      aliases: (b.aliases ?? []).join(", "),
    })),
  };

  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: MUTED }}>
        ← Clients
      </Link>
      <PageHead title={client.name} sub={`/c/${client.slug}`}>
        <Link href={`/admin/clients/${client.slug}/notes`} style={btnGhost}>
          Edit notes
        </Link>
      </PageHead>

      <Card>
        <H2>Private link</H2>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
          <CopyLink slug={client.slug} token={client.share_token} />
          <TokenButton slug={client.slug} />
        </div>
      </Card>

      <Card>
        <H2>Refresh data</H2>
        <p style={{ margin: "-4px 0 12px", fontSize: 13, color: MUTED }}>
          Runs the Apify actors for every source, or just one. Each run bills the Apify account.
        </p>
        <RefreshButtons slug={client.slug} />
      </Card>

      <ClientForm initial={initial} />

      <Card style={{ padding: 0, overflowX: "auto" }}>
        <div style={{ padding: "18px 20px 0" }}>
          <H2>Run log</H2>
        </div>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={th}>Started</th>
              <th style={th}>Source</th>
              <th style={th}>Status</th>
              <th style={{ ...th, textAlign: "right" }}>Items</th>
              <th style={{ ...th, textAlign: "right" }}>Cost</th>
              <th style={th}>Error</th>
            </tr>
          </thead>
          <tbody>
            {runs.length === 0 ? (
              <tr>
                <td style={{ ...td, color: MUTED }} colSpan={6}>
                  No runs yet.
                </td>
              </tr>
            ) : null}
            {runs.map((r) => (
              <tr key={r.id}>
                <td style={{ ...td, whiteSpace: "nowrap", fontSize: 13 }}>{fmtWhen(r.started_at)}</td>
                <td style={td}>{SOURCE_LABELS[r.source] ?? r.source}</td>
                <td style={td}>
                  <StatusPill status={r.status} />
                </td>
                <td style={{ ...td, textAlign: "right" }}>{r.items.toLocaleString("en-IN")}</td>
                <td style={{ ...td, textAlign: "right" }}>{r.cost_usd == null ? "–" : `$${r.cost_usd.toFixed(2)}`}</td>
                <td style={{ ...td, fontSize: 12, color: "#B42318", maxWidth: 360, wordBreak: "break-word" }}>{r.error ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
