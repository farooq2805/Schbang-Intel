import { NotesBodySchema } from "@/app/admin/_lib/schemas";
import { adminPrologue, serverError } from "../_shared";

export const dynamic = "force-dynamic";

/** POST /api/admin/notes {slug, notes}: saves a client's analyst notes. */
export async function POST(req: Request) {
  const p = await adminPrologue(req, NotesBodySchema);
  if ("error" in p) return p.error;
  try {
    const client = await p.store.getClientBySlug(p.body.slug);
    if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
    await p.store.saveNotes(client.id, p.body.notes, "admin");
    return Response.json({ ok: true });
  } catch (e) {
    return serverError(e);
  }
}
