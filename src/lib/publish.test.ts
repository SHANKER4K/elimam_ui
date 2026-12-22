import { expect, test } from "bun:test";
import { countOf } from "./format";
import { answerMarkdown, excerpt, extractRefs, unlinkNotes } from "./notes";

const HADITH = '<hadith id="bukhari:1.0"\n book="bukhari">إنما\nالأعمال</hadith>';

test("a chat answer becomes a note whose sources are found", () => {
  const md = answerMarkdown(`قال: ${HADITH} انتهى.`);
  expect(md).toBe('قال:\n\n<hadith id="bukhari:1.0" book="bukhari">إنما الأعمال</hadith>\n\nانتهى.');
  expect(extractRefs(md).citations.map((c) => c.ref)).toEqual(["hadith:bukhari:1"]);
});

test("an excerpt is plain text, even when the note is cut inside a tag", () => {
  expect(excerpt('# عنوان\n\n**نص** [[abc|رابط]] و[موقع](https://a.b)\n- بند\n<quran id="1:1" su')).toBe(
    "عنوان نص رابط وموقع بند",
  );
  expect(excerpt("ك".repeat(300), 10)).toBe(`${"ك".repeat(10)}…`);
});

test("a published note does not carry the ids of private notes", () => {
  expect(unlinkNotes("انظر [[3f1c|خواطر]] و[[مسودة]]")).toBe("انظر خواطر ومسودة");
});

test("counts agree with their Arabic noun", () => {
  const c = (n: number) => countOf(n, "نتيجة", "نتيجتان", "نتائج");
  expect([1, 2, 3, 11].map(c)).toEqual(["1 نتيجة", "نتيجتان", "3 نتائج", "11 نتيجة"]);
});
