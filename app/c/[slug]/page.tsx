import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import Shell from "@/components/dashboard/Shell";
import { getStore } from "@/lib/data/store";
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
 * One client's dashboard. Access needs the share token (`?t=`) or the signed
 * per-client cookie proxy.ts sets from it; anything else is a 404 so links
 * don't reveal which clients exist.
 */
export default async function ClientPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const access = await authorizeClient(slug, (await searchParams).t, await cookies());
  if (!access.ok) notFound();
  const dataset = await (await getStore()).getDataset(slug);
  if (!dataset) notFound();
  return <Shell d={buildDashboard(dataset)} />;
}
