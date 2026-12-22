/**
 * Matches a search keyword to the tracked brand it names, from BrandRow
 * fields only (name, short, aliases, Instagram handle, Meta page name, domain
 * stem). No brand names are hard-coded: rename a brand and its terms follow.
 *
 * A brand's terms, normalised (lower-case, punctuation -> space):
 *  - name, short, each alias, the handle with "." / "_" as spaces, the domain stem;
 *  - the sub-brand left when the short name is removed from the full name, if
 *    it has 2+ words ("RiteBite Max Protein" minus "RiteBite" -> "max protein").
 * A keyword matches a term as a whole-word phrase, or with spaces removed on
 * both sides (so "yogabar" matches "Yoga Bar"). Longest matching term wins;
 * terms shorter than 4 characters are ignored.
 */
export interface BrandTermSource {
  id: string;
  name: string;
  short: string;
  aliases: string[];
  ig_handle: string | null;
  meta_page_name?: string | null;
  domain: string | null;
}

export const normTerm = (s: string): string =>
  s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");

const compact = (s: string): string => s.replace(/ /g, "");

/** The normalised search terms that name one brand, longest first. */
export function brandTerms(b: BrandTermSource): string[] {
  const out = new Set<string>();
  const add = (s: string | null | undefined) => {
    const n = normTerm(s ?? "");
    if (compact(n).length >= 4) out.add(n);
  };
  add(b.name);
  add(b.short);
  for (const a of b.aliases) add(a);
  add(b.ig_handle);
  add(b.domain ? b.domain.replace(/^www\./, "").split(".")[0] : null);
  const name = normTerm(b.name).split(" ");
  const short = new Set(normTerm(b.short).split(" "));
  const rest = name.filter((w) => !short.has(w));
  if (rest.length >= 2 && rest.length < name.length) add(rest.join(" "));
  return [...out].sort((x, y) => y.length - x.length || x.localeCompare(y));
}

/** Returns a function keyword -> brand id (or null). */
export function brandTermMatcher(brands: BrandTermSource[]): (keyword: string) => string | null {
  const terms = brands
    .flatMap((b) => brandTerms(b).map((t) => ({ id: b.id, t, c: compact(t) })))
    .sort((x, y) => y.c.length - x.c.length);
  return (keyword: string) => {
    const k = normTerm(keyword);
    const padded = ` ${k} `;
    const kc = compact(k);
    for (const { id, t, c } of terms) {
      if (padded.includes(` ${t} `)) return id;
      // Space-insensitive match only on word boundaries of the compact form's words.
      if (c.length >= 6 && kc.includes(c) && k.split(" ").some((_, i, w) => compact(w.slice(i).join(" ")).startsWith(c))) return id;
    }
    return null;
  };
}
