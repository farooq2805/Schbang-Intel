import Link from "next/link";
import ClientForm from "../../../_components/ClientForm";
import { emptyBrand, type ClientFormInitial } from "../../../_components/client-form-types";
import { getAdminStore } from "../../../_lib/store";
import { MUTED, PageHead, SetupState } from "../../../_lib/ui";

export const dynamic = "force-dynamic";

export default async function NewClientPage() {
  const store = await getAdminStore();
  const initial: ClientFormInitial = {
    name: "",
    slug: "",
    country: "IN",
    category: "",
    active: true,
    colors: { primary: "#FF6428", accent: "#0B0A0B", tint: "", border: "" },
    ai_questions: [],
    ai_engines: ["chatgpt", "perplexity", "gemini"],
    brands: [emptyBrand(), emptyBrand(), emptyBrand(), emptyBrand(), emptyBrand()],
  };
  return (
    <>
      <Link href="/admin" style={{ fontSize: 13, color: MUTED }}>
        ← Clients
      </Link>
      <PageHead title="New client" />
      {store ? <ClientForm initial={initial} /> : <SetupState />}
    </>
  );
}
