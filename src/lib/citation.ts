import { noteRef } from "./notes";

/**
 * Strips Arabic diacritics (tashkeel) from text.
 */
export function stripDiacritics(text: string): string {
  return text.replace(
    /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g,
    "",
  );
}

export function formatVerseCitation(
  verseText: string,
  surahName: string,
  verseNumber: number,
): string {
  return `${verseText} ﴿${surahName}: ${verseNumber}﴾`;
}

export function formatHadithCitation(
  hadithText: string,
  bookName: string,
  hadithNumber: number,
  narrator?: string | null,
): string {
  let citation = `${hadithText}\n${bookName}، حديث رقم ${hadithNumber}`;
  if (narrator) {
    citation += `، عن ${narrator}`;
  }
  return citation;
}

/** Arabic names for the old hadith book slugs (legacy citations/readers). */
export const HADITH_BOOK_NAMES: Record<string, string> = {
  bukhari: "صحيح البخاري",
  muslim: "صحيح مسلم",
  abudawud: "سنن أبي داود",
  ibnmajah: "سنن ابن ماجه",
  malik: "موطأ مالك",
  nasai: "سنن النسائي",
  tirmidhi: "جامع الترمذي",
  nawawi: "الأربعون النووية",
  qudsi: "الأحاديث القدسية",
};

/** Arabic names for the old tafsir slugs (legacy citations). */
export const TAFSIR_BOOK_NAMES: Record<string, string> = {
  saadi: "السعدي",
  katheer: "ابن كثير",
  moyassar: "الميسر",
  tabary: "الطبري",
  baghawy: "البغوي",
};

// Canonical citation tags (elimam#17) — persisted in messages.content.
export const CITATION_ATTRS = [
  "id",
  "match",
  "surah",
  "surah_number",
  "ayah_number",
  "tafsir_book",
  "book",
  "grade",
  "book_name",
  "author",
  "category_name",
  "unit_type",
  "page_start",
  "page_end",
  "book_type_label",
];
export const CITATION_TAGS = [
  "quran",
  "tafsir",
  "hadith",
  "book",
  "books",
  "athar",
  "sunnah",
  "study",
] as const;

const CITATION_TAG_RE =
  /<(quran|tafsir|hadith|book|books|athar|sunnah|study)\b([^>]*)>([\s\S]*?)<\/\1>/g;

/** Answers saved before the backend dropped blank lines from card text can
 * hold one inside a tag, which ends the markdown HTML block and splits the
 * card: the rest of the quote falls out as plain text. */
export function joinCitationLines(content: string): string {
  return content.replace(CITATION_TAG_RE, (tag) => tag.replace(/\n\s*\n/g, "\n"));
}

function citationCardTexts(paragraph: string): string[] {
  return [...paragraph.matchAll(CITATION_TAG_RE)].map((m) => m[3]);
}

function normalizedWords(text: string): Set<string> {
  const words = stripDiacritics(text)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu);
  return new Set(words ?? []);
}

/** The model sometimes quotes the same source a second time right under the
 * card. Similarity uses word overlap so re-tashkeel or a small addition still
 * counts as the same text. */
function echoesCard(quote: string, cards: string[]): boolean {
  const q = normalizedWords(quote);
  if (!q.size) return false;
  return cards.some((card) => {
    const c = normalizedWords(card);
    if (!c.size) return false;
    let shared = 0;
    for (const w of q) if (c.has(w)) shared++;
    return shared / Math.min(q.size, c.size) >= 0.6;
  });
}

function dropEchoedQuoteParagraphs(block: string): string {
  const lines = block.split("\n");
  if (!lines.some((l) => /^\s*>/.test(l))) return block;

  type Para = { inner: string[]; raw: string[] };
  const paragraphs: Para[] = [];
  let current: Para = { inner: [], raw: [] };
  for (const line of lines) {
    const inner = line.replace(/^\s*>\s?/, "");
    if (!inner.trim()) {
      if (current.raw.length) {
        paragraphs.push(current);
        current = { inner: [], raw: [] };
      }
    } else {
      current.inner.push(inner);
      current.raw.push(line);
    }
  }
  if (current.raw.length) paragraphs.push(current);

  const kept: Para[] = [];
  let lastCards: string[] = [];
  let changed = false;
  for (const para of paragraphs) {
    const text = para.inner.join("\n");
    const cards = citationCardTexts(text);
    if (cards.length) {
      lastCards = cards;
      kept.push(para);
      continue;
    }
    const trimmed = text.trim();
    if (lastCards.length && trimmed.startsWith("«") && echoesCard(trimmed, lastCards)) {
      changed = true;
      continue;
    }
    lastCards = [];
    kept.push(para);
  }
  if (!changed) return block;
  return kept.map((p) => p.raw.join("\n")).join("\n>\n");
}

/** Drops a blockquote paragraph that repeats the text of the citation card
 * directly above it (the model writes both the card and a plain quote). */
export function dedupeCitationQuotes(content: string): string {
  return joinCitationLines(content)
    .split(/(\n{2,})/)
    .map((part) =>
      part.startsWith("\n") || !part.includes("<")
        ? part
        : dropEchoedQuoteParagraphs(part),
    )
    .join("");
}

function readAttr(attrs: string, name: string): string | null {
  const m = attrs.match(new RegExp(`${name}="([^"]*)"`));
  return m ? m[1] : null;
}

/** Resolves (surah, ayah) from a verse citation id: quran is "2:255",
 * legacy tafsir may carry a book prefix ("saadi:2:255"). */
export function parseVerseRef(
  tag: string,
  id: string | undefined,
): { surah?: number; ayah?: number } {
  if (!id) return {};
  let parts = id.split(":");
  if (tag === "tafsir" && TAFSIR_BOOK_NAMES[parts[0]] !== undefined) {
    parts = parts.slice(1);
  }
  const surah = parseInt(parts[0] ?? "", 10);
  const ayah = parseInt(parts[1] ?? "", 10);
  return {
    ...(Number.isFinite(surah) ? { surah } : {}),
    ...(Number.isFinite(ayah) ? { ayah } : {}),
  };
}

function pageAttr(a: CitationAttrs): string {
  return a.page_start ? `صفحة ${a.page_start}` : "";
}

/** Converts a message containing citation tags into clean Arabic plain
 * text: «text» [reference] — used when copying the whole response. */
export function citationsToPlainText(content: string): string {
  // An <isnad> holds a drawing's source, not words.
  return dedupeCitationQuotes(content).replace(/<isnad\b[\s\S]*?<\/isnad>\s*/g, "").replace(
    CITATION_TAG_RE,
    (_match, tag: string, attrs: string, inner: string) => {
      const text = inner.trim();
      const id = readAttr(attrs, "id") ?? "";
      const a = readCitationAttrs(attrs);
      let ref = "";
      if (tag === "quran") {
        const parsed = parseVerseRef(tag, id);
        const surah =
          a.surah ?? readAttr(attrs, "surah_number") ??
          (parsed.surah !== undefined ? String(parsed.surah) : "");
        const ayah =
          readAttr(attrs, "ayah_number") ??
          (parsed.ayah !== undefined ? String(parsed.ayah) : "");
        ref =
          surah && ayah
            ? /^\d/.test(surah)
              ? `${surah}:${ayah}`
              : `${surah}: ${ayah}`
            : [surah, ayah].filter(Boolean).join("");
      } else if (tag === "tafsir") {
        const parsed = parseVerseRef(tag, id);
        const surah = readAttr(attrs, "surah_number") ??
          (parsed.surah !== undefined ? String(parsed.surah) : "");
        const ayah = readAttr(attrs, "ayah_number") ??
          (parsed.ayah !== undefined ? String(parsed.ayah) : "");
        ref = surah && ayah
          ? /^\d/.test(surah) ? `${surah}:${ayah}` : `${surah}: ${ayah}`
          : [a.book_name, pageAttr(a)].filter(Boolean).join("، ");
      } else if (tag === "hadith") {
        const legacyBook = readAttr(attrs, "book");
        if (legacyBook) {
          const book = HADITH_BOOK_NAMES[legacyBook] ?? legacyBook;
          const number = id.split(":")[1]?.replace(/\.0$/, "") ?? "";
          ref = [book, number ? `رقم ${number}` : ""].filter(Boolean).join("، ");
        } else {
          ref = [a.book_name, pageAttr(a)].filter(Boolean).join("، ");
        }
      } else {
        ref =
          a.book_name ??
          TAFSIR_BOOK_NAMES[a.tafsir_book ?? ""] ??
          "";
      }
      return `«${text}»${ref ? ` [${ref}]` : ""}`;
    },
  );
}

export type CitationAttrs = {
  surah?: string;
  surah_number?: string | number;
  ayah_number?: string | number;
  tafsir_book?: string;
  book?: string;
  book_name?: string;
  author?: string;
  category_name?: string;
  unit_type?: string;
  page_start?: string | number;
  page_end?: string | number;
  book_type_label?: string;
};

function readCitationAttrs(attrs: string): CitationAttrs {
  const out: CitationAttrs = {};
  for (const key of CITATION_ATTRS) {
    const value = readAttr(attrs, key);
    if (value !== null) (out as Record<string, string>)[key] = value;
  }
  return out;
}

// The model's tag names that differ from the kinds notes store.
const KIND_ALIAS: Record<string, string> = { books: "book", athar: "sunnah" };

/** What a citation card shows besides the quote and grade. */
export function describeCitation(kind: string, rawId: string | undefined, a: CitationAttrs) {
  // The chat's HTML sanitizer prefixes every `id` attribute against DOM clobbering.
  const id = rawId?.replace(/^user-content-/, "");
  const ref = id ? noteRef(KIND_ALIAS[kind] ?? kind, id) : "";
  let parts: (string | false | undefined)[] = [a.book_name, a.category_name];
  let href: string | null = null;
  let copySuffix: string | null = null;

  const bookParts = [a.book_name, a.author, a.category_name, pageAttr(a)]
    .filter(Boolean)
    .join(" · ");

  if (kind === "quran") {
    const parsed = parseVerseRef(kind, id);
    const surah = Number(a.surah_number ?? parsed.surah ?? NaN);
    const ayah = Number(a.ayah_number ?? parsed.ayah ?? NaN);
    const located = Number.isFinite(surah) && Number.isFinite(ayah);
    if (located) href = `/quran/${surah}/${ayah}`;
    const verse = located ? `${a.surah ?? `سورة ${surah}`}: ${ayah}` : a.surah;
    parts = [verse];
    if (a.surah && located) copySuffix = ` ﴿${a.surah}: ${ayah}﴾`;
  } else if (kind === "tafsir") {
    const parsed = parseVerseRef(kind, id);
    const surah = Number(a.surah_number ?? parsed.surah ?? NaN);
    const ayah = Number(a.ayah_number ?? parsed.ayah ?? NaN);
    const located = Number.isFinite(surah) && Number.isFinite(ayah);
    if (located) {
      href = `/quran/${surah}/${ayah}`;
      const mufassir = TAFSIR_BOOK_NAMES[a.tafsir_book ?? id?.split(":")[0] ?? ""];
      const verse = `${a.surah ?? `سورة ${surah}`}: ${ayah}`;
      parts = [mufassir && `تفسير ${mufassir}`, verse];
    } else {
      parts = [bookParts];
    }
  } else if (kind === "hadith") {
    const legacy = Boolean(a.book) || /^[a-z]+:[\d.]+$/.test(id ?? "");
    if (legacy) {
      const key = a.book ?? id?.split(":")[0] ?? "";
      const book = HADITH_BOOK_NAMES[key] ?? key;
      const number = id?.split(":")[1]?.replace(/\.0$/, "");
      parts = [book, number && `حديث ${number}`];
      if (a.book && number) href = `https://sunnah.com/${a.book}:${number}`;
      if (book && number) copySuffix = `\n${book}، حديث رقم ${number}`;
    } else {
      parts = [bookParts];
      if (bookParts) copySuffix = `\n${bookParts}`;
    }
  } else {
    parts = [bookParts];
  }
  return { ref, source: parts.filter(Boolean).join(" · "), href, copySuffix };
}
