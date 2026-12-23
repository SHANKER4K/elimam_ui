import { describeCitation } from "./citation";
import { HADITH_SLUG_TO_KEY, ISNAD_TAG_RE } from "./notes";

// Books whose hadiths the backend can draw (elimam: retrieval/isnad_links.csv).
const ISNAD_BOOKS = new Set(["bukhari", "muslim", "abudawud", "tirmidhi", "nasai", "ibnmajah", "malik"]);

/** A hadith's corpus id ("bukhari:1.0"), or null when no tree can exist for it. */
export function isnadId(rawId: string | undefined): string | null {
  // the chat's HTML sanitizer prefixes every `id` attribute
  const id = rawId?.replace(/^user-content-/, "") ?? "";
  return /^[a-z]+:\d+(\.\d+)?$/.test(id) && ISNAD_BOOKS.has(id.split(":")[0]) ? id : null;
}

// The seed floors al-Bukhari's 26 fractional numbers, so in the reader each of
// these names two different hadiths. A wrong tree is worse than none.
const TWO_HADITHS = new Set([774, 1390, 3756, 4931, 5441]);

/** The same for a hadith of the local reader (book slug + number). */
export function readerIsnadId(bookSlug: string, number: number): string | null {
  const book = HADITH_SLUG_TO_KEY[bookSlug];
  if (book === "bukhari" && TWO_HADITHS.has(number)) return null;
  return isnadId(`${book}:${number}`);
}

/** A tree in a note: only the hadith's id, so its drawing always comes from the backend. */
export const isnadTag = (id: string) => `<isnad id="${id}"></isnad>`;

/** Trees named in words, for places that show or export a note's text without drawing. */
export const isnadWords = (md: string) =>
  md.replace(ISNAD_TAG_RE, (_m, id: string) => `شجرة أسانيد ${describeCitation("hadith", id, {}).source}`);
