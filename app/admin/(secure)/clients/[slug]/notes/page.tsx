import Link from "next/link";
import { notFound } from "next/navigation";
import NotesEditor from "../../../../_components/NotesEditor";
import { getAdminStore, getClientForEdit } from "../../../../_lib/store";
import { MUTED, PageHead, SetupState } from "../../../../_lib/ui";

export const dynamic = "force-dynamic";

export default async function NotesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const store = await getAdminStore();
  if (!store) {
    return (
      <>
        <PageHead title="Notes" />
        <SetupState />
      </>
    );
  }
  const found = await getClientForEdit(slug);
  if (!found) notFound();
  const { client, brands } = found;
  const notes = await store.getNotes(client.id);
  const sorted = [...brands].sort((a, b) => Number(b.is_client) - Number(a.is_client) || a.sort - b.sort);
  return (
    <>
      <Link href={`/admin/clients/${client.slug}`} style={{ fontSize: 13, color: MUTED }}>
        ← {client.name}
      </Link>
      <PageHead title="Analyst notes" sub={`${client.name}: the hand-written parts of the dashboard.`} />
      <NotesEditor
        slug={client.slug}
        initial={notes}
        brandNames={sorted.map((b) => b.name)}
        competitorNames={sorted.filter((b) => !b.is_client).map((b) => b.name)}
        questions={client.ai_questions}
      />
    </>
  );
}
