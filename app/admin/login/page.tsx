import type { Metadata } from "next";
import { isAdminConfigured } from "@/lib/server/auth";
import LoginForm from "../_components/LoginForm";
import { Card, MUTED } from "../_lib/ui";
import { Wordmark } from "../_components/Wordmark";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Sign in · Schbang Intel", robots: { index: false, follow: false } };

/** Only same-site admin paths are allowed as the post-login target. */
function safeNext(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return s && /^\/admin(\/[A-Za-z0-9/_-]*)?$/.test(s) && s !== "/admin/login" ? s : "/admin";
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const enabled = isAdminConfigured();
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, background: "#F6F5F2" }}>
      <Card style={{ width: "100%", maxWidth: 380, display: "flex", flexDirection: "column", gap: 18, padding: 28 }}>
        <Wordmark />
        {enabled ? (
          <LoginForm next={safeNext(sp.next)} />
        ) : (
          <div style={{ fontSize: 14, lineHeight: "22px" }}>
            <strong>Admin is disabled.</strong>
            <p style={{ margin: "6px 0 0", color: MUTED }}>
              Set <code>ADMIN_PASSWORD</code> and <code>SESSION_SECRET</code> (a long random string, e.g.{" "}
              <code>openssl rand -hex 32</code>) in the environment and redeploy.
            </p>
          </div>
        )}
      </Card>
    </main>
  );
}
