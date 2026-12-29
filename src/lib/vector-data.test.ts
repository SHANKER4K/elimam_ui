import { expect, test } from "bun:test";
import { buildFiltersPayload } from "./vector-data";

test("buildFiltersPayload drops unknown/empty values and coerces int keys", () => {
  expect(
    buildFiltersPayload("quran", { surah: "الفاتحة", surah_number: "7", bogus: "x", empty: "  " })
  ).toEqual({ surah: "الفاتحة", surah_number: 7 });
  expect(buildFiltersPayload("hadith", { author: "ابن تيمية", book_id: "", bogus: "x" })).toEqual({ author: "ابن تيمية" });
  expect(buildFiltersPayload("athar", { book_id: "852", category: "كتب السنة" })).toEqual({ book_id: 852, category: "كتب السنة" });
  expect(buildFiltersPayload("hadith_studies", { book_type_label: "كتاب" })).toEqual({ book_type_label: "كتاب" });
});
