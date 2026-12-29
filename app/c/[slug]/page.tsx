import type { Metadata } from "next";
import { cookies } from "next/headers";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { notFound, redirect } from "next/navigation";
import Shell from "@/components/dashboard/Shell";
import { getStore, isSupabaseConfigured } from "@/lib/data/store";
import { buildDashboard } from "@/lib/insights";
import { authorizeClient } from "@/lib/server/auth";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * The approved dashboard design is served as static files from public/dash/<slug>.
 * Demo mode only: files in public/ skip the share-token check, so a client in
 * Supabase never goes there.
 */
function hasPublishedDesign(slug: string): boolean {
  if (isSupabaseConfigured() || !/^[a-z0-9-]+$/.test(slug)) return false;
  return existsSync(join(process.cwd(), "public", "dash", slug, "index.html"));
}

/**
 * One client's dashboard. Access needs the share token (`?t=`) or the signed
 * per-client cookie proxy.ts sets from it; anything else is a 404 so links
 * don't reveal which clients exist.
 */
export default async function ClientPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const query = await searchParams;
  const access = await authorizeClient(slug, query.t, await cookies());
  if (!access.ok) notFound();
  if (hasPublishedDesign(slug)) {
    const s = typeof query.s === "string" ? `?s=${encodeURIComponent(query.s)}` : "";
    redirect(`/dash/${slug}/index.html${s}`);
  }
  const dataset = await (await getStore()).getDataset(slug);
  if (!dataset) notFound();
  return <Shell d={buildDashboard(dataset)} />;
}
