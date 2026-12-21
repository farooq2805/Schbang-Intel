import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, verifyAdminSession } from "@/lib/server/auth";
import LogoutButton from "../_components/LogoutButton";
import { Wordmark } from "../_components/Wordmark";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin · Schbang Intel", robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // proxy.ts already gates /admin; checked again here as defence in depth.
  const jar = await cookies();
  if (!(await verifyAdminSession(jar.get(ADMIN_COOKIE)?.value))) redirect("/admin/login");
  return (
    <div style={{ minHeight: "100vh", background: "#F6F5F2" }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 28px",
          background: "#FFFFFF",
          borderBottom: "1px solid #ECECEC",
        }}
      >
        <Link href="/admin" style={{ textDecoration: "none", color: "inherit" }}>
          <Wordmark />
        </Link>
        <LogoutButton />
      </header>
      <main style={{ maxWidth: 1180, margin: "0 auto", padding: "28px 24px 64px", display: "flex", flexDirection: "column", gap: 24 }}>
        {children}
      </main>
    </div>
  );
}
