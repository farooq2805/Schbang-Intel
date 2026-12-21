import { TokenSchema } from "@/app/admin/_lib/schemas";
import { newShareToken } from "@/lib/server/auth";
import { adminPrologue, serverError } from "../_shared";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/token {slug}: issues a new share token. Old links and the
 * per-client cookies issued for them stop working immediately.
 */
export async function POST(req: Request) {
  const p = await adminPrologue(req, TokenSchema);
  if ("error" in p) return p.error;
  try {
    const client = await p.store.getClientBySlug(p.body.slug);
    if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
    const token = newShareToken();
    // Only the identifying columns + token: the upsert leaves other columns untouched.
    await p.store.upsertClient({ id: client.id, slug: client.slug, name: client.name, share_token: token });
    return Response.json({ ok: true, token });
  } catch (e) {
    return serverError(e);
  }
}
