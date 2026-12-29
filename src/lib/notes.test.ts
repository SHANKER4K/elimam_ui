import { expect, test } from "bun:test";
import { blocksToMarkdown, citationTag, exportMarkdown, extractRefs, hitToCitation, noteMarkdown, noteRef, type NoteBlock } from "./notes";

const cite = (id: string, kind: string, refId: string, extra: Record<string, string> = {}): NoteBlock => ({
  id,
  type: "citation",
  props: { kind, refId, quote: "نص", grade: "", meta: "{}", ...extra },
});

const doc: NoteBlock[] = [
  { id: "p1", type: "paragraph", content: [
    { type: "text", text: "انظر " },
    { type: "noteLink", props: { noteId: "n2", title: "الصبر" } },
    { type: "noteLink", props: { noteId: "n2", title: "الصبر" } }, // duplicate link
  ] },
  cite("c1", "quran", "2:255", { meta: JSON.stringify({ surah: "البقرة", ayah_number: "255" }) }),
  { id: "l1", type: "bulletListItem", content: [], children: [
    cite("c2", "hadith", "bukhari:1.0", { grade: "صحيح", meta: JSON.stringify({ book: "صحيح البخاري" }) }),
  ] },
  cite("bad", "quran", ""), // no ref id: ignored
];

test("noteRef drops the backend's .0 hadith suffix", () => {
  expect(noteRef("hadith", "bukhari:1.0")).toBe("hadith:bukhari:1");
  expect(noteRef("quran", "2:255")).toBe("quran:2:255");
});

test("legacy blocks convert to Markdown with chat citation tags and [[id|title]] links", () => {
  expect(noteMarkdown(doc)).toBe(
    "انظر [[n2|الصبر]][[n2|الصبر]]\n\n" +
    '<quran id="2:255" surah="البقرة" ayah_number="255">نص</quran>\n\n' +
    "- \n" +
    '  <hadith id="bukhari:1.0" grade="صحيح" book="صحيح البخاري">نص</hadith>\n\n',
  );
  expect(blocksToMarkdown([
    { id: "h", type: "heading", props: { level: 2 }, content: [{ type: "text", text: "عنوان", styles: { bold: true } }] },
    { id: "a", type: "checkListItem", props: { checked: true }, content: [{ type: "text", text: "تم" }] },
    { id: "b", type: "numberedListItem", content: [{ type: "link", href: "https://x.example", content: [{ type: "text", text: "رابط" }] }] },
  ])).toBe("## **عنوان**\n\n- [x] تم\n1. [رابط](https://x.example)");
  expect(noteMarkdown({ md: "# x" })).toBe("# x");
  expect(noteMarkdown(null)).toBe("");
});

test("extractRefs reads citation tags and distinct link targets from Markdown", () => {
  const md = noteMarkdown(doc) + "\nو [[عنوان فقط]]";
  expect(extractRefs(md)).toEqual({
    citations: [
      { blockId: "c0", ref: "quran:2:255", quoteSnapshot: "نص", gradeSnapshot: null },
      { blockId: "c1", ref: "hadith:bukhari:1", quoteSnapshot: "نص", gradeSnapshot: "صحيح" },
    ],
    links: ["n2", "عنوان فقط"],
  });
  expect(extractRefs("")).toEqual({ citations: [], links: [] });
});

test("citation tags escape quotes and markup, and round-trip through extractRefs", () => {
  const tag = citationTag({ kind: "book", refId: "0:1", quote: 'قال "لا" <b>\nسطر', grade: "", meta: { book_name: 'كتاب "س"' } });
  expect(tag).not.toContain("\n");
  expect(extractRefs(tag).citations[0]).toMatchObject({ ref: "book:0:1", quoteSnapshot: 'قال "لا" <b> سطر' });
});

test("export turns citations into footnoted quotes and links into [[title]]", () => {
  expect(exportMarkdown("ع", '<quran id="2:255" surah="البقرة" ayah_number="255">نص</quran>\nانظر [[n2|الصبر]]')).toBe(
    "# ع\n\n> نص [^1]\nانظر [[الصبر]]\n\n[^1]: القرآن الكريم، البقرة 255\n",
  );
});

test("hitToCitation rebuilds canonical ref ids from structured fields", () => {
  expect(hitToCitation("quran", { ids: 262, text: "آية", surah: "البقرة", surah_number: 2, ayah_number: 255 }))
    .toEqual({ kind: "quran", refId: "2:255", quote: "آية", grade: "", meta: { surah: "البقرة", surah_number: "2", ayah_number: "255" } });
  expect(hitToCitation("hadith", { ids: "x", text: "ح", book: "bukhari", hadith_number: 1, grade: "صحيح" }))
    .toMatchObject({ kind: "hadith", refId: "bukhari:1", grade: "صحيح" });
  expect(hitToCitation("tafsir", { text: "ت", tafsir_book: "muyassar", surah_number: 1, ayah_number: 2 }).refId).toBe("muyassar:1:2");
  expect(hitToCitation("books", { ids: "0:12:3", text: "ن", book_name: "الزهد" })).toMatchObject({ kind: "book", refId: "0:12:3" });
});

test("hitToCitation handles curated collections and fc450 chunk ids", () => {
  expect(hitToCitation("hadith", { ids: "519:fc450:00002", text: "ن", book_name: "عمدة الأحكام", author: "المقدسي", page_start: 7 }))
    .toMatchObject({ kind: "hadith", refId: "519:fc450:00002", meta: { book_name: "عمدة الأحكام", author: "المقدسي", page_start: "7" } });
  expect(hitToCitation("athar", { ids: "2900:fc450:00124", text: "أ", book_name: "الزهد" }))
    .toMatchObject({ kind: "sunnah", refId: "2900:fc450:00124" });
  expect(hitToCitation("hadith_studies", { ids: "5821:fc450:00047", text: "ش", book_name: "شرح" }))
    .toMatchObject({ kind: "study", refId: "5821:fc450:00047" });
  expect(extractRefs('<study id="5821:fc450:00047">مفردات</study>').citations[0]).toMatchObject({
    ref: "study:5821:fc450:00047",
    quoteSnapshot: "مفردات",
  });
});

