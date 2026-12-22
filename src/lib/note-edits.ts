// The Imam's suggested changes to a note (no React/CodeMirror, tests under
// `bun test`). A suggestion stays out of the note, so out of autosave, until
// it is accepted.
import { answerMarkdown } from "./notes";

/** Replace `from`..`to` with `text`; `from === to` adds a paragraph there. */
export type Edit = { id: number; from: number; to: number; text: string };

/** The paragraph that ends at, or is separated only by blank lines from, `at`. */
export function paragraphBefore(doc: string, at: number): { from: number; to: number } | null {
  const to = doc.slice(0, at).trimEnd().length;
  if (!to) return null;
  const gap = [...doc.slice(0, to).matchAll(/\n[ \t]*\n/g)].at(-1);
  return { from: gap ? gap.index + gap[0].length : 0, to };
}

/**
 * The Imam's reply as edits: one replacement of `target`, or one addition per
 * paragraph at `at` so each can be accepted alone.
 */
export function planEdits(reply: string, at: number, target: { from: number; to: number } | null): Edit[] {
  const text = answerMarkdown(reply);
  if (!text) return [];
  if (target) return [{ id: 0, ...target, text }];
  // ponytail: splits a fenced code block that holds a blank line; the Imam does not write code
  return text.split(/\n[ \t]*\n/).map((part, id) => ({ id, from: at, to: at, text: part }));
}

/** An addition needs a blank line on each side that has text. */
function spaced(doc: string, { from, to, text }: Edit): string {
  if (from !== to) return text;
  const before = doc.slice(0, from);
  const after = doc.slice(to);
  const lead = !before.trim() || /\n[ \t]*\n$/.test(before) ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const trail = !after.trim() || /^\n[ \t]*\n/.test(after) ? "" : after.startsWith("\n") ? "\n" : "\n\n";
  return lead + text + trail;
}

export type Change = { from: number; to: number; insert: string };

/** Accept one edit: the change to make, and the other edits at their new positions. */
export function acceptEdit(doc: string, edits: Edit[], id: number): { change: Change; rest: Edit[] } | null {
  const index = edits.findIndex((e) => e.id === id);
  if (index < 0) return null;
  const { from, to } = edits[index];
  const insert = spaced(doc, edits[index]);
  const shift = insert.length - (to - from);
  // edits listed after this one land after its text, even at the same position
  const rest = edits.flatMap((e, i) =>
    i === index ? [] : i > index && e.from >= to ? [{ ...e, from: e.from + shift, to: e.to + shift }] : [e],
  );
  return { change: { from, to, insert }, rest };
}

/** Accept every edit as one change, so one undo takes them all back. */
export function acceptAll(doc: string, edits: Edit[]): Change | null {
  if (!edits.length) return null;
  const from = Math.min(...edits.map((e) => e.from));
  const to = Math.max(...edits.map((e) => e.to));
  let next = doc;
  let left = edits;
  while (left.length) {
    const { change, rest } = acceptEdit(next, left, left[0].id)!;
    next = next.slice(0, change.from) + change.insert + next.slice(change.to);
    left = rest;
  }
  return { from, to, insert: next.slice(from, next.length - (doc.length - to)) };
}
