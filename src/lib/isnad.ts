import { describeCitation, stripDiacritics } from "./citation";
import { HADITH_SLUG_TO_KEY, ISNAD_TAG_RE, readAttrs } from "./notes";

/** A narration the backend can draw. `of` is its opening words, for a record that holds many. */
export type Isnad = { id: string; of?: string };

// Curated fc450 chunk ids are `book_id:fc450:index`; legacy citations used the
// older seeded shapes below (still supported by the backend isnad DB/readers).
const NEW_CHUNK = /^\d+:fc450:\d+$/;

// How each kind of legacy citation spells its corpus id (elimam: retrieval/isnad.py).
const IDS: Record<string, RegExp> = {
  hadith: /^[a-z]+:\d+(\.\d+)?$/,
  sunnah: /^\d+:\d+:\d+$/,
  tafsir: /^[a-z_]+:\d+:\d+$/,
  book: /^[\d:]+@\d+$/, // without the @ part it names several chunks
};
const KIND: Record<string, string> = { athar: "sunnah", books: "book", hadith_studies: "study" };

// These collections leave the isnads out.
const WITHOUT_ISNADS = /^(nawawi|qudsi|dehlawi):/;

/** The narration an <isnad> tag or a request names, or null when no tree can exist for it. */
export function isnadOf(rawId: string | undefined, of?: string): Isnad | null {
  // the chat's HTML sanitizer prefixes every `id` attribute
  const id = rawId?.replace(/^user-content-/, "") ?? "";
  if (!id) return null;
  if (NEW_CHUNK.test(id)) return of ? { id, of } : { id };
  if (IDS.hadith.test(id)) return WITHOUT_ISNADS.test(id) ? null : { id };
  if (IDS.sunnah.test(id)) return of ? { id, of } : { id };
  return of && (IDS.tafsir.test(id) || IDS.book.test(id)) ? { id, of } : null;
}

const TOLD = /(?:^|[^\u0621-\u064a])(?=و?(?:حدثنا|حدثني|أخبرنا|أخبرني|أنبأنا|أنبأني|ثنا|سمعت)\s)/;

/** The same for a source card: `kind` is its tag/collection, `text` the words it shows. */
export function cardIsnad(kind: string, id: string | undefined, text: string): Isnad | null {
  kind = KIND[kind] ?? kind;
  const raw = id?.replace(/^user-content-/, "") ?? "";
  if (!raw || kind === "quran") return null;
  const isNew = NEW_CHUNK.test(raw);
  if (!isNew && !IDS[kind]?.test(raw)) return null;
  const plain = stripDiacritics(text).replace(/["<>&]/g, " ");

  if (isNew) {
    // New hadith/athar units are single narrations; sections (tafsir, books,
    // sharh) need the opening words of the intended narration.
    if (kind === "hadith") return isnadOf(raw);
    const start = kind === "sunnah" ? 0 : (TOLD.exec(plain)?.index ?? plain.length);
    const of = plain.slice(start).trim().split(/\s+/).slice(0, 12).join(" ");
    if (kind === "sunnah") return isnadOf(raw, of || undefined);
    return of ? isnadOf(raw, of) : null;
  }

  // Legacy ids: hadith/sunnah always; tafsir/books only when an isnad opens the text.
  const start = kind === "sunnah" ? 0 : (TOLD.exec(plain)?.index ?? plain.length);
  return isnadOf(raw, plain.slice(start).trim().split(/\s+/).slice(0, 12).join(" "));
}

// The seed floors al-Bukhari's 26 fractional numbers, so in the reader each of
// these names two different hadiths. A wrong tree is worse than none.
const TWO_HADITHS = new Set([774, 1390, 3756, 4931, 5441]);

/** The same for a hadith of the local reader (book slug + number, legacy seeded ids). */
export function readerIsnadId(bookSlug: string, number: number): Isnad | null {
  const book = HADITH_SLUG_TO_KEY[bookSlug];
  if (book === "bukhari" && TWO_HADITHS.has(number)) return null;
  return book ? isnadOf(`${book}:${number}`) : null;
}

/** Trees named in words, for places that show or export a note's text without drawing. */
export const isnadWords = (md: string) =>
  md.replace(ISNAD_TAG_RE, (_m, attrs: string) => {
    const { id, of } = readAttrs(attrs);
    const source = of
      ? `«${of}…»`
      : describeCitation("hadith", id, {}).source || `الرواية ${id}`;
    return `شجرة أسانيد ${source}`;
  });
