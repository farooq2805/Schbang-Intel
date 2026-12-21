"use client";

import { btnGhost } from "../_lib/ui";

export default function LogoutButton() {
  return (
    <button
      type="button"
      style={{ ...btnGhost, padding: "7px 14px", fontSize: 13 }}
      onClick={async () => {
        await fetch("/api/admin/logout", { method: "POST" }).catch(() => null);
        window.location.assign("/admin/login");
      }}
    >
      Sign out
    </button>
  );
}
