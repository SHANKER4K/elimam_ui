import { expect, test } from "bun:test";
import { cardIsnad, isnadOf, isnadWords, readerIsnadId } from "./isnad";
import { answerMarkdown, excerpt, isnadTag } from "./notes";

test("a hadith and an athar have a tree by their id; a tafsir and a book by their words too", () => {
  expect(isnadOf("user-content-bukhari:1.0")).toEqual({ id: "bukhari:1.0" });
  expect(isnadOf("6:13039:159")).toEqual({ id: "6:13039:159" });
  expect(isnadOf("tabary:5:44", "حدثنا هناد")).toEqual({ id: "tabary:5:44", of: "حدثنا هناد" });
  expect(isnadOf("9:123:4@77", "حدثنا هناد")).toEqual({ id: "9:123:4@77", of: "حدثنا هناد" });
  for (const id of [undefined, "", "bukhari", "nawawi:1", "2:255", "bukhari:1&x=2", "bukhari:undefined", "tabary:5:44", "9:123:4@77"]) {
    expect(isnadOf(id)).toBeNull();
  }
});

test("a card names its narration by the words its isnad opens with", () => {
  const text = "وقال ابن جرير: حَدَّثَنَا هَنَّادٌ، قال: حدثنا وكيع";
  expect(cardIsnad("tafsir", "tabary:5:44", text)).toEqual({ id: "tabary:5:44", of: "حدثنا هناد، قال: حدثنا وكيع" });
  expect(cardIsnad("athar", "user-content-6:13039:159", "عن الحسن قال: كذا")?.id).toBe("6:13039:159");
  expect(cardIsnad("tafsir", "tabary:5:44", "القول في تأويل الآية")).toBeNull();
  expect(cardIsnad("quran", "2:255", "الله لا إله إلا هو")).toBeNull();
  // a chunk of a book, cited without its point id, looks like an athar of another book
  expect(cardIsnad("book", "9:123:4", text)).toBeNull();
});

test("a reader number that names two hadiths has no tree", () => {
  expect(readerIsnadId("sahih-al-bukhari", 1)).toEqual({ id: "bukhari:1" });
  expect(readerIsnadId("sahih-al-bukhari", 1390)).toBeNull();
  expect(readerIsnadId("sahih-muslim", 1390)).toEqual({ id: "muslim:1390" });
  expect(readerIsnadId("unknown-book", 1)).toBeNull();
});

test("an answer's tree goes into a note as its id on a line of its own", () => {
  const answer = 'طرقه: <isnad id="bukhari:1.0" shown="12" total="28">flowchart TD\np ==&gt; n1</isnad> ورجاله ثقات';
  const md = answerMarkdown(answer);
  expect(md).toBe(`طرقه:\n\n${isnadTag({ id: "bukhari:1.0" })}\n\nورجاله ثقات`);
  expect(answerMarkdown(md)).toBe(md);
  expect(excerpt(md)).toBe("طرقه: ورجاله ثقات");
  expect(isnadWords(isnadTag({ id: "bukhari:1.0" }))).toBe("شجرة أسانيد صحيح البخاري · حديث 1");
});

test("a tree of one report among many keeps its words from the chat to the note", () => {
  const isnad = { id: "tabary:5:44", of: 'حدثنا "هناد"' };
  const answer = `<isnad id="tabary:5:44" shown="1" total="1" read="text" of="حدثنا &quot;هناد&quot;">flowchart TD</isnad>`;
  expect(answerMarkdown(answer)).toBe(isnadTag(isnad));
  expect(isnadWords(isnadTag(isnad))).toBe('شجرة أسانيد «حدثنا "هناد"…»');
});
