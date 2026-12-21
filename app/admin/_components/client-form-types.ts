/** Shared (server + client) shapes for ClientForm. */

export interface BrandDraft {
  id?: string;
  name: string;
  short: string;
  ig_handle: string;
  website: string;
  domain: string;
  meta_page_name: string;
  aliases: string; // comma separated
}

export interface ClientFormInitial {
  originalSlug?: string;
  name: string;
  slug: string;
  country: string;
  category: string; // what the client sells, used in copy ("protein bar")
  active: boolean;
  colors: { primary: string; accent: string; tint: string; border: string };
  ai_questions: string[];
  ai_engines: string[];
  brands: BrandDraft[]; // [client, ...competitors]
}

export function emptyBrand(): BrandDraft {
  return { name: "", short: "", ig_handle: "", website: "", domain: "", meta_page_name: "", aliases: "" };
}
