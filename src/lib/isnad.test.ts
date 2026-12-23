import { expect, test } from "bun:test";
import { isnadId, isnadTag, isnadWords, readerIsnadId } from "./isnad";
import { answerMarkdown, excerpt } from "./notes";

test("only a hadith of a book with isnads has a tree", () => {
  expect(isnadId("user-content-bukhari:1.0")).toBe("bukhari:1.0");
  expect(isnadId("abudawud:4607")).toBe("abudawud:4607");
  for (const id of [undefined, "", "bukhari", "nawawi:1", "2:255", "bukhari:1&x=2", "bukhari:undefined"]) {
    expect(isnadId(id)).toBeNull();
  }
});

test("a reader number that names two hadiths has no tree", () => {
  expect(readerIsnadId("sahih-al-bukhari", 1)).toBe("bukhari:1");
  expect(readerIsnadId("sahih-al-bukhari", 1390)).toBeNull();
  expect(readerIsnadId("sahih-muslim", 1390)).toBe("muslim:1390");
  expect(readerIsnadId("unknown-book", 1)).toBeNull();
});

test("an answer's tree goes into a note as its id on a line of its own", () => {
  const answer = 'طرقه: <isnad id="bukhari:1.0" shown="12" total="28">flowchart TD\np ==&gt; n1</isnad> ورجاله ثقات';
  const md = answerMarkdown(answer);
  expect(md).toBe(`طرقه:\n\n${isnadTag("bukhari:1.0")}\n\nورجاله ثقات`);
  expect(answerMarkdown(md)).toBe(md);
  expect(excerpt(md)).toBe("طرقه: ورجاله ثقات");
  expect(isnadWords(isnadTag("bukhari:1.0"))).toBe("شجرة أسانيد صحيح البخاري · حديث 1");
});
