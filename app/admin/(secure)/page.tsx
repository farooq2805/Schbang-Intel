import Link from "next/link";
import { getAdminStore, listClientSummaries } from "../_lib/store";
import { btn, btnGhost, Card, fmtWhen, MUTED, PageHead, SetupState, StatusPill, td, th } from "../_lib/ui";
import CopyLink from "../_components/CopyLink";

export const dynamic = "force-dynamic";

export default async function AdminHome() {
  const store = await getAdminStore();
  if (!store) {
    return (
      <>
        <PageHead title="Clients" />
        <SetupState />
      </>
    );
  }
  const clients = await listClientSummaries(store);
  return (
    <>
      <PageHead title="Clients" sub={`${clients.length} client${clients.length === 1 ? "" : "s"}`}>
        <Link href="/admin/clients/new" style={btn}>
          New client
        </Link>
      </PageHead>
      <Card style={{ padding: 0, overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead>
            <tr>
              <th style={th}>Name</th>
              <th style={th}>Slug</th>
              <th style={th}>Last refresh</th>
              <th style={th}>Private link</th>
              <th style={th} />
            </tr>
          </thead>
          <tbody>
            {clients.length === 0 ? (
              <tr>
                <td style={{ ...td, color: MUTED }} colSpan={5}>
                  No clients yet. Create the first one.
                </td>
              </tr>
            ) : null}
            {clients.map(({ client, lastRun }) => (
              <tr key={client.id}>
                <td style={td}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                    <span
                      aria-hidden
                      style={{ width: 12, height: 12, borderRadius: 4, background: client.brand_colors.primary || "#DADADA" }}
                    />
                    {client.name}
                  </span>
                  {client.active ? null : <span style={{ fontSize: 12, color: MUTED }}> (inactive)</span>}
                </td>
                <td style={{ ...td, color: MUTED }}>{client.slug}</td>
                <td style={td}>
                  {lastRun ? (
                    <span style={{ display: "inline-flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13 }}>{fmtWhen(lastRun.finished_at ?? lastRun.started_at)}</span>
                      <StatusPill status={lastRun.status} />
                    </span>
                  ) : (
                    <span style={{ color: MUTED, fontSize: 13 }}>never</span>
                  )}
                </td>
                <td style={td}>
                  <CopyLink slug={client.slug} token={client.share_token} />
                </td>
                <td style={{ ...td, textAlign: "right", whiteSpace: "nowrap" }}>
                  <Link href={`/admin/clients/${client.slug}`} style={{ ...btnGhost, padding: "6px 12px", fontSize: 13 }}>
                    Manage
                  </Link>{" "}
                  <Link href={`/admin/clients/${client.slug}/notes`} style={{ ...btnGhost, padding: "6px 12px", fontSize: 13 }}>
                    Notes
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}
