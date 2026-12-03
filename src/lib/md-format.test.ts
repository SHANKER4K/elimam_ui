import { expect, test } from "bun:test";
import { EditorSelection, EditorState } from "@codemirror/state";
import { insertLink, toggleLinePrefix, toggleWrap } from "./md-format";

const at = (doc: string, from: number, to = from) =>
  EditorState.create({ doc, selection: EditorSelection.single(from, to) });
const run = (s: EditorState, spec: ReturnType<typeof toggleWrap>) => s.update(spec).state;

test("toggleWrap wraps, trims spaces, and unwraps both ways", () => {
  const s1 = run(at("قال صبر جميل", 4, 8), toggleWrap(at("قال صبر جميل", 4, 8), "**"));
  expect(s1.doc.toString()).toBe("قال **صبر** جميل");
  expect(s1.sliceDoc(s1.selection.main.from, s1.selection.main.to)).toBe("صبر");
  expect(run(s1, toggleWrap(s1, "**")).doc.toString()).toBe("قال صبر جميل");
  const s2 = at("قال **صبر** جميل", 4, 11);
  expect(run(s2, toggleWrap(s2, "**")).doc.toString()).toBe("قال صبر جميل");
  const s3 = at("أ ", 0);
  expect(run(s3, toggleWrap(s3, "_")).doc.toString()).toBe("__أ ");
});

test("toggleLinePrefix sets, replaces and removes line formats", () => {
  const s = at("أول\n- ثان", 0, 7);
  const numbered = run(s, toggleLinePrefix(s, "1. "));
  expect(numbered.doc.toString()).toBe("1. أول\n2. ثان");
  expect(run(numbered, toggleLinePrefix(numbered, "1. ")).doc.toString()).toBe("أول\nثان");
  const h = at("## عنوان", 3);
  expect(run(h, toggleLinePrefix(h, "# ")).doc.toString()).toBe("# عنوان");
  expect(run(h, toggleLinePrefix(h, "")).doc.toString()).toBe("عنوان");
  const t = at("  - [x] مهمة", 5);
  expect(run(t, toggleLinePrefix(t, "- [ ] ")).doc.toString()).toBe("  مهمة");
});

test("insertLink selects the URL", () => {
  const s = run(at("انظر هنا", 5, 8), insertLink(at("انظر هنا", 5, 8)));
  expect(s.doc.toString()).toBe("انظر [هنا](https://)");
  expect(s.sliceDoc(s.selection.main.from, s.selection.main.to)).toBe("https://");
});
