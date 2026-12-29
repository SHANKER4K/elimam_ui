export const COLLECTIONS = [
  "quran",
  "hadith",
  "athar",
  "tafsir",
  "hadith_studies",
  "books",
] as const;

export type Collection = (typeof COLLECTIONS)[number];

export const COLLECTION_LABELS: Record<Collection, string> = {
  quran: "القرآن الكريم",
  hadith: "الحديث النبوي",
  athar: "الآثار وأقوال السلف",
  tafsir: "التفسير",
  hadith_studies: "شروح الحديث وعلومه",
  books: "الكتب",
};

export const FILTER_SCHEMA: Record<
  Collection,
  Record<string, "int" | "str">
> = {
  quran: { surah_number: "int", surah: "str", ayah_number: "int" },
  hadith: {
    book_id: "int",
    author: "str",
    category: "str",
    book_type_label: "str",
  },
  athar: {
    book_id: "int",
    author: "str",
    category: "str",
    book_type_label: "str",
  },
  tafsir: {
    book_id: "int",
    author: "str",
    category: "str",
    book_type_label: "str",
  },
  hadith_studies: {
    book_id: "int",
    author: "str",
    category: "str",
    book_type_label: "str",
  },
  books: {
    book_id: "int",
    author: "str",
    category: "str",
    book_type_label: "str",
  },
};

export const DISPLAY_FIELDS: Record<
  Collection,
  { key: string; label: string }[]
> = {
  quran: [
    { key: "surah", label: "السورة" },
    { key: "ayah_number", label: "رقم الآية" },
  ],
  hadith: [
    { key: "book_name", label: "الكتاب" },
    { key: "author", label: "المؤلف" },
    { key: "category_name", label: "التصنيف" },
    { key: "page_start", label: "الصفحة" },
  ],
  athar: [
    { key: "book_name", label: "الكتاب" },
    { key: "author", label: "المؤلف" },
    { key: "category_name", label: "التصنيف" },
    { key: "page_start", label: "الصفحة" },
  ],
  tafsir: [
    { key: "book_name", label: "كتاب التفسير" },
    { key: "author", label: "المؤلف" },
    { key: "category_name", label: "التصنيف" },
    { key: "page_start", label: "الصفحة" },
  ],
  hadith_studies: [
    { key: "book_name", label: "الكتاب" },
    { key: "author", label: "المؤلف" },
    { key: "category_name", label: "التصنيف" },
    { key: "page_start", label: "الصفحة" },
  ],
  books: [
    { key: "book_name", label: "الكتاب" },
    { key: "author", label: "المؤلف" },
    { key: "category_name", label: "التصنيف" },
    { key: "book_type_label", label: "نوع الكتاب" },
    { key: "page_start", label: "الصفحة" },
  ],
};

export function buildFiltersPayload(
  collection: Collection,
  raw: Record<string, string>,
): Record<string, string | number> {
  const schema = FILTER_SCHEMA[collection];
  const out: Record<string, string | number> = {};

  for (const [key, value] of Object.entries(raw)) {
    if (!(key in schema) || value.trim() === "") continue;
    out[key] = schema[key] === "int" ? Number(value) : value.trim();
  }

  return out;
}
