/** Client header data: name, logo, handle, colours, capture date and the footer source line. */
import type { Dataset } from "@/lib/model/rows";
import type { ClientView } from "@/lib/model/dashboard";
import { dayMonYear } from "./format";
import { clientBrand } from "./competitors";

export function buildClient(ds: Dataset): ClientView {
  const b = clientBrand(ds);
  return {
    slug: ds.client.slug,
    name: ds.client.name,
    short: b.short,
    logo: b.logo_path ?? "",
    handle: b.ig_handle ? `@${b.ig_handle}` : "",
    colors: { primary: ds.client.brand_colors.primary, accent: ds.client.brand_colors.accent },
    asOf: ds.asOf,
    asOfLabel: dayMonYear(ds.asOf),
    sources: (ds.notes.sources ?? "").replace(/\s*\(via [^)]*\)/gi, ""),
  };
}
