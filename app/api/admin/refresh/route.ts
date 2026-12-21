import { RefreshSchema } from "@/app/admin/_lib/schemas";
import { refreshClient } from "@/lib/ingest/refresh";
import { adminPrologue, serverError } from "../_shared";

export const dynamic = "force-dynamic";
/** Apify runs can take minutes. */
export const maxDuration = 300;

/**
 * POST /api/admin/refresh {slug, sources?}: runs the ingest for one client
 * (all sources, or the listed ones). Bills Apify; needs APIFY_TOKEN.
 */
export async function POST(req: Request) {
  const p = await adminPrologue(req, RefreshSchema);
  if ("error" in p) return p.error;
  if (!process.env.APIFY_TOKEN) {
    return Response.json({ error: "Refresh is disabled: set APIFY_TOKEN." }, { status: 503 });
  }
  try {
    const client = await p.store.getClientBySlug(p.body.slug);
    if (!client) return Response.json({ error: "Client not found." }, { status: 404 });
    const result = await refreshClient(p.body.slug, { sources: p.body.sources });
    return Response.json({ ok: true, result: result ?? null });
  } catch (e) {
    return serverError(e);
  }
}
