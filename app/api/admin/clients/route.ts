import { ClientFormSchema } from "@/app/admin/_lib/schemas";
import type { BrandInput, ClientInput } from "@/lib/data/supabase-store";
import { adminPrologue, serverError } from "../_shared";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/clients: create or update a client and its brands.
 * Body: ClientFormSchema (app/admin/_lib/schemas.ts).
 */
export async function POST(req: Request) {
  const p = await adminPrologue(req, ClientFormSchema);
  if ("error" in p) return p.error;
  const { body: f, store } = p;
  try {
    if (f.originalSlug && f.originalSlug !== f.slug) {
      return Response.json({ error: "Changing a client's slug is not supported." }, { status: 400 });
    }
    const existing = await store.getClientBySlug(f.slug);
    if (!f.originalSlug && existing) {
      return Response.json({ error: `A client with slug "${f.slug}" already exists.` }, { status: 409 });
    }
    if (f.originalSlug && !existing) return Response.json({ error: "Client not found." }, { status: 404 });

    const names = [f.client, ...f.competitors].map((b) => b.name.toLowerCase());
    if (new Set(names).size !== names.length) {
      return Response.json({ error: "Brand names must be unique." }, { status: 400 });
    }

    const colors: ClientInput["brand_colors"] = { primary: f.colors.primary, accent: f.colors.accent };
    if (f.colors.tint) colors.tint = f.colors.tint;
    if (f.colors.border) colors.border = f.colors.border;

    const client = await store.upsertClient({
      ...(existing ? { id: existing.id } : {}),
      slug: f.slug,
      name: f.name,
      country: f.country,
      category: f.category ?? null,
      active: f.active,
      brand_colors: colors,
      ai_questions: f.ai_questions,
      ai_engines: f.ai_engines,
    });

    const brands: BrandInput[] = [f.client, ...f.competitors].map((b, i) => ({
      ...(b.id ? { id: b.id } : {}),
      name: b.name,
      short: b.short,
      is_client: i === 0,
      sort: i,
      ig_handle: b.ig_handle,
      website: b.website,
      domain: b.domain,
      meta_page_name: b.meta_page_name,
      aliases: b.aliases,
    }));
    const saved = await store.upsertBrands(client.id, brands);

    // Competitors removed in the form are deleted (their rows cascade).
    const keep = new Set(brands.map((b) => b.name));
    const stale = saved.filter((b) => !keep.has(b.name)).map((b) => b.id);
    if (stale.length) await store.deleteBrands(client.id, stale);

    return Response.json({ ok: true, slug: client.slug, removedPending: 0 });
  } catch (e) {
    return serverError(e);
  }
}
