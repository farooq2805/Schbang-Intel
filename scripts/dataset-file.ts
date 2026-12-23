/**
 * Rewrites one top-level key of a demo dataset.json in place (1-space indent,
 * as the file is written), leaving every other byte as it is so the diff shows
 * only that key. Shared by the keyword import scripts.
 */
export function spliceKey(raw: string, key: string, value: unknown): string {
  const start = raw.indexOf(`\n "${key}": `);
  if (start < 0) throw new Error(`Top-level key ${key} not found in dataset.json`);
  const afterStart = start + `\n "${key}": `.length;
  const next = raw.slice(afterStart).search(/\n "[^"]+": /);
  const body = JSON.stringify(value, null, 1).replace(/\n/g, "\n ");
  if (next < 0) {
    const end = raw.lastIndexOf("\n}");
    return `${raw.slice(0, afterStart)}${body}${raw.slice(end)}`;
  }
  return `${raw.slice(0, afterStart)}${body},${raw.slice(afterStart + next)}`;
}
