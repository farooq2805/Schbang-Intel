import type { ClientRow, Dataset } from "@/lib/model/rows";

/**
 * Read side of the data layer. Two implementations:
 * - demo store (`./demo-store`): reads `data/demo/<slug>/dataset.json`, no keys needed;
 * - Supabase store (`./supabase-store`): used when SUPABASE_URL and
 *   SUPABASE_SERVICE_ROLE_KEY are set.
 * Server only.
 */
export interface DataStore {
  listClients(): Promise<Pick<ClientRow, "id" | "slug" | "name" | "active">[]>;
  getDataset(slug: string): Promise<Dataset | null>;
}

export function isSupabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

/** The Supabase store when configured, else the demo store. */
export async function getStore(): Promise<DataStore> {
  if (isSupabaseConfigured()) {
    const [{ getServerSupabase }, { createSupabaseStore }] = await Promise.all([
      import("@/lib/server/supabase"),
      import("./supabase-store"),
    ]);
    const db = getServerSupabase();
    if (db) return createSupabaseStore(db);
  }
  const { getDemoStore } = await import("./demo-store");
  return getDemoStore();
}
