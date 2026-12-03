// Markdown formatting commands for the note editor's toolbar and shortcuts.
// Pure over CodeMirror state, so they test without a DOM.
import { EditorSelection, type EditorState, type TransactionSpec } from "@codemirror/state";

/** Bold (`**`), italic (`_`), strike (`~~`), code (`` ` ``): wraps each selection, or unwraps it if already wrapped. */
export function toggleWrap(state: EditorState, mark: string): TransactionSpec {
  const n = mark.length;
  return state.changeByRange((r) => {
    // Markers outside surrounding spaces would not parse as emphasis.
    let { from, to } = r;
    while (from < to && /\s/.test(state.sliceDoc(from, from + 1))) from++;
    while (to > from && /\s/.test(state.sliceDoc(to - 1, to))) to--;
    const text = state.sliceDoc(from, to);
    if (state.sliceDoc(from - n, from) === mark && state.sliceDoc(to, to + n) === mark) {
      return {
        changes: [{ from: from - n, to: from }, { from: to, to: to + n }],
        range: EditorSelection.range(from - n, to - n),
      };
    }
    if (text.length >= 2 * n && text.startsWith(mark) && text.endsWith(mark)) {
      return { changes: { from, to, insert: text.slice(n, -n) }, range: EditorSelection.range(from, to - 2 * n) };
    }
    return {
      changes: [{ from, insert: mark }, { from: to, insert: mark }],
      range: EditorSelection.range(from + n, to + n),
    };
  });
}

const BLOCK_PREFIX = /^(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )/;
const kind = (p: string) => (/^\d/.test(p) ? "1. " : /\[/.test(p) ? "- [ ] " : p);

/**
 * Line formats ("# ", "## ", "- ", "1. ", "- [ ] ", "> ", or "" for plain text)
 * on every selected line. Applying the format a line already has removes it.
 */
export function toggleLinePrefix(state: EditorState, prefix: string): TransactionSpec {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    for (let n = state.doc.lineAt(r.from).number; n <= state.doc.lineAt(r.to).number; n++) lines.add(n);
  }
  const all = [...lines].map((n) => state.doc.line(n));
  const off = prefix !== "" && all.every((l) => kind(BLOCK_PREFIX.exec(l.text.trimStart())?.[0] ?? "") === prefix);
  const changes = all.map((l, i) => {
    const indent = /^\s*/.exec(l.text)![0].length;
    const old = BLOCK_PREFIX.exec(l.text.slice(indent))?.[0] ?? "";
    const next = off ? "" : prefix === "1. " ? `${i + 1}. ` : prefix;
    return { from: l.from + indent, to: l.from + indent + old.length, insert: next };
  });
  return { changes };
}

/** `[selection](https://)` with the URL selected for typing. */
export function insertLink(state: EditorState): TransactionSpec {
  return state.changeByRange((r) => {
    const text = state.sliceDoc(r.from, r.to) || "رابط";
    const url = "https://";
    const insert = `[${text}](${url})`;
    const urlFrom = r.from + text.length + 3;
    return { changes: { from: r.from, to: r.to, insert }, range: EditorSelection.range(urlFrom, urlFrom + url.length) };
  });
}
