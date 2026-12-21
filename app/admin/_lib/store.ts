import type { SupabaseStore } from "@/lib/data/supabase-store";
import type { BrandRow, ClientRow, RunRow } from "@/lib/model/rows";

/**
 * The Supabase store for admin writes, or null when Supabase is not configured
 * (admin pages then show the setup steps).
 */
export async function getAdminStore(): Promise<SupabaseStore | null> {
  const [{ getServerSupabase }, { createSupabaseStore }] = await Promise.all([
    import("@/lib/server/supabase"),
    import("@/lib/data/supabase-store"),
  ]);
  const db = getServerSupabase();
  return db ? createSupabaseStore(db) : null;
}


export interface AdminClientSummary {
  client: ClientRow;
  lastRun: RunRow | null;
}

/** Every client with its share token and newest run. */
export async function listClientSummaries(store: SupabaseStore): Promise<AdminClientSummary[]> {
  const list = await store.listClients();
  const out = await Promise.all(
    list.map(async (c): Promise<AdminClientSummary | null> => {
      const [client, runs] = await Promise.all([store.getClientBySlug(c.slug), store.listRuns(c.id, 5)]);
      return client ? { client, lastRun: runs.find((r) => r.finished_at) ?? runs[0] ?? null } : null;
    }),
  );
  return out.filter((x): x is AdminClientSummary => x !== null);
}

/**
 * The client row with the full brand_colors jsonb (tint/border included) and
 * its brands. Read-only helper; the store has no brands-only reader yet.
 */
export async function getClientForEdit(
  slug: string,
): Promise<{ client: ClientRow; brands: BrandRow[] } | null> {
  const [{ getServerSupabase }, { mapClient, mapBrand }] = await Promise.all([
    import("@/lib/server/supabase"),
    import("@/lib/data/supabase-store"),
  ]);
  const db = getServerSupabase();
  if (!db) return null;
  const { data: rows, error } = await db.from("clients").select("*").eq("slug", slug).limit(1);
  if (error) throw new Error(`clients: ${error.message}`);
  const raw = rows?.[0] as Record<string, unknown> | undefined;
  if (!raw) return null;
  const client = mapClient(raw);
  const colors = (typeof raw.brand_colors === "string" ? JSON.parse(raw.brand_colors) : raw.brand_colors) as
    | ClientRow["brand_colors"]
    | null;
  if (colors?.tint) client.brand_colors.tint = colors.tint;
  if (colors?.border) client.brand_colors.border = colors.border;
  const { data: b, error: be } = await db
    .from("brands")
    .select("*")
    .eq("client_id", client.id)
    .order("sort", { ascending: true });
  if (be) throw new Error(`brands: ${be.message}`);
  return { client, brands: ((b ?? []) as Record<string, unknown>[]).map(mapBrand) };
}
