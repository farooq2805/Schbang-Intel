import type { z } from "zod";
import { requireAdmin } from "@/lib/server/auth";
import { getAdminStore } from "@/app/admin/_lib/store";
import { zodMessage } from "@/app/admin/_lib/schemas";
import type { SupabaseStore } from "@/lib/data/supabase-store";

/**
 * Common prologue for admin write routes: session check, Supabase check,
 * JSON parse and zod validation. Returns either a ready error Response or the
 * parsed body and store.
 */
export async function adminPrologue<S extends z.ZodTypeAny>(
  req: Request,
  schema: S,
): Promise<{ error: Response } | { body: z.output<S>; store: SupabaseStore }> {
  const denied = await requireAdmin(req);
  if (denied) return { error: denied };
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { error: Response.json({ error: "Invalid JSON body." }, { status: 400 }) };
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return { error: Response.json({ error: zodMessage(parsed.error) }, { status: 400 }) };
  const store = await getAdminStore();
  if (!store) {
    return { error: Response.json({ error: "Connect Supabase to manage clients." }, { status: 503 }) };
  }
  return { body: parsed.data, store };
}

export function serverError(e: unknown): Response {
  const msg = e instanceof Error ? e.message : String(e);
  console.error("[admin]", msg);
  return Response.json({ error: msg.slice(0, 500) }, { status: 500 });
}
