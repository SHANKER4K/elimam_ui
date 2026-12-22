import { expect, test } from "bun:test";
import { acceptAll, acceptEdit, paragraphBefore, planEdits, type Change } from "./note-edits";

const apply = (doc: string, c: Change) => doc.slice(0, c.from) + c.insert + doc.slice(c.to);

test("finds the paragraph above the cursor", () => {
  const doc = "أول\n\nثانٍ\nتابع\n\n";
  const p = paragraphBefore(doc, doc.length)!;
  expect(doc.slice(p.from, p.to)).toBe("ثانٍ\nتابع");
  expect(paragraphBefore("\n\n", 2)).toBeNull();
});

test("adds each paragraph on its own, keeping order and blank lines", () => {
  const doc = "نص\n\nخاتمة";
  const edits = planEdits("أ\n\nب", 2, null);
  expect(edits.length).toBe(2);
  // accept the second first: the first must still go above it
  const two = acceptEdit(doc, edits, 1)!;
  const mid = apply(doc, two.change);
  expect(mid).toBe("نص\n\nب\n\nخاتمة");
  const one = acceptEdit(mid, two.rest, 0)!;
  expect(apply(mid, one.change)).toBe("نص\n\nأ\n\nب\n\nخاتمة");
  expect(apply(doc, acceptAll(doc, edits)!)).toBe("نص\n\nأ\n\nب\n\nخاتمة");
});

test("fills an empty note and an empty line without extra blank lines", () => {
  expect(apply("", acceptAll("", planEdits("أ\n\nب", 0, null))!)).toBe("أ\n\nب");
  const doc = "نص\n\n\nآخر";
  expect(apply(doc, acceptAll(doc, planEdits("أ", 4, null))!)).toBe("نص\n\nأ\n\nآخر");
});

test("a rewrite replaces only its paragraph", () => {
  const doc = "أ\n\nقديم\n\nب";
  const edits = planEdits("جديد", 7, paragraphBefore(doc, 7));
  expect(edits).toHaveLength(1);
  expect(apply(doc, acceptAll(doc, edits)!)).toBe("أ\n\nجديد\n\nب");
});

test("an empty reply suggests nothing", () => {
  expect(planEdits("  \n", 0, null)).toEqual([]);
});
