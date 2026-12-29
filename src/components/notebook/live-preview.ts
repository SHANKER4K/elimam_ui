// Obsidian-style live preview for CodeMirror 6: Markdown marks hide on lines
// the cursor is not on, citation tag lines render as cards, [[links]] as links.
import { syntaxTree } from "@codemirror/language";
import { StateField, type EditorState, type Range } from "@codemirror/state";
import {
  Decoration,
  EditorView,
  ViewPlugin,
  WidgetType,
  type DecorationSet,
  type ViewUpdate,
} from "@codemirror/view";
import { NOTE_LINK_RE, readAttrs, unesc } from "@/lib/notes";

/** Lines touched by a selection: their Markdown shows as source. */
function activeLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) lines.add(n);
  }
  return lines;
}

const hide = Decoration.replace({});
const mark = (cls: string, attributes?: Record<string, string>) => Decoration.mark({ class: cls, attributes });
const line = (cls: string) => Decoration.line({ class: cls });
const autoDir = Decoration.line({ attributes: { dir: "auto" } });

class Bullet extends WidgetType {
  eq() { return true; }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-bullet";
    s.textContent = "•";
    return s;
  }
}

class Checkbox extends WidgetType {
  constructor(readonly checked: boolean, readonly pos: number) { super(); }
  eq(o: Checkbox) { return o.checked === this.checked && o.pos === this.pos; }
  toDOM(view: EditorView) {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = this.checked;
    box.className = "cm-task";
    box.setAttribute("aria-label", "مهمة");
    box.onmousedown = (e) => {
      e.preventDefault();
      view.dispatch({ changes: { from: this.pos + 1, to: this.pos + 2, insert: this.checked ? " " : "x" } });
    };
    return box;
  }
  ignoreEvent() { return true; }
}

function inlineDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const active = activeLines(state);
  const out: Range<Decoration>[] = [];
  const isActive = (pos: number) => active.has(state.doc.lineAt(pos).number);

  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const l = state.doc.lineAt(pos);
      // a line without a letter yet ("/", "1.") keeps the note's direction
      if (/\p{L}/u.test(l.text)) out.push(autoDir.range(l.from));
      // [[target|label]]: show only the label.
      if (!active.has(l.number)) {
        for (const m of l.text.matchAll(NOTE_LINK_RE)) {
          const start = l.from + m.index!;
          const end = start + m[0].length;
          const labelFrom = m[2] ? start + 2 + m[1].length + 1 : start + 2;
          out.push(hide.range(start, labelFrom));
          out.push(mark("cm-wikilink", { "data-note": m[1].trim() }).range(labelFrom, end - 2));
          out.push(hide.range(end - 2, end));
        }
      } else {
        for (const m of l.text.matchAll(NOTE_LINK_RE)) {
          const start = l.from + m.index!;
          out.push(mark("cm-wikilink-src").range(start, start + m[0].length));
        }
      }
      pos = l.to + 1;
    }

    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const n = node.name;
        const off = !isActive(node.from);
        if (/^ATXHeading\d$/.test(n)) {
          out.push(line(`cm-h${n.slice(-1)}`).range(state.doc.lineAt(node.from).from));
        } else if (n === "HeaderMark" && off) {
          const lineEnd = state.doc.lineAt(node.from).to;
          out.push(hide.range(node.from, Math.min(node.to + 1, lineEnd)));
        } else if (n === "StrongEmphasis") out.push(mark("cm-strong").range(node.from, node.to));
        else if (n === "Emphasis") out.push(mark("cm-em").range(node.from, node.to));
        else if (n === "Strikethrough") out.push(mark("cm-strike").range(node.from, node.to));
        else if (n === "InlineCode") out.push(mark("cm-inline-code").range(node.from, node.to));
        else if ((n === "EmphasisMark" || n === "StrikethroughMark" || n === "CodeMark") && off) {
          if (node.node.parent?.name !== "FencedCode") out.push(hide.range(node.from, node.to));
        } else if (n === "Link") {
          // `[[x]]` also parses as a link; the wikilink pass owns it.
          if (state.sliceDoc(node.from, node.from + 2) === "[[" || state.sliceDoc(node.from - 1, node.from) === "[") return false;
          const marks = node.node.getChildren("LinkMark");
          const url = node.node.getChild("URL");
          if (marks.length < 2) return false;
          const textFrom = marks[0].to;
          const textTo = marks[1].from;
          const href = url ? state.sliceDoc(url.from, url.to) : "";
          if (textTo > textFrom) out.push(mark("cm-md-link", href ? { "data-href": href } : undefined).range(textFrom, textTo));
          if (off) {
            out.push(hide.range(node.from, textFrom));
            out.push(hide.range(textTo, node.to));
          }
          return false;
        } else if (n === "Blockquote") {
          for (let p = node.from; p <= node.to; ) {
            const l = state.doc.lineAt(p);
            out.push(line("cm-quote").range(l.from));
            p = l.to + 1;
          }
        } else if (n === "QuoteMark" && off) {
          const lineEnd = state.doc.lineAt(node.from).to;
          out.push(hide.range(node.from, Math.min(node.to + 1, lineEnd)));
        } else if (n === "HorizontalRule" && off) {
          out.push(line("cm-hr").range(state.doc.lineAt(node.from).from));
          out.push(hide.range(node.from, node.to));
        } else if (n === "FencedCode") {
          for (let p = node.from; p <= node.to; ) {
            const l = state.doc.lineAt(p);
            out.push(line("cm-codeblock").range(l.from));
            p = l.to + 1;
          }
        } else if (n === "ListMark" && off) {
          const list = node.node.parent?.parent?.name;
          const task = node.node.parent?.getChild("Task");
          if (task) out.push(hide.range(node.from, Math.min(node.to + 1, state.doc.lineAt(node.from).to)));
          else if (list === "BulletList") out.push(Decoration.replace({ widget: new Bullet() }).range(node.from, node.to));
        } else if (n === "TaskMarker" && off) {
          const checked = /x/i.test(state.sliceDoc(node.from, node.to));
          out.push(Decoration.replace({ widget: new Checkbox(checked, node.from) }).range(node.from, node.to));
          if (checked) out.push(mark("cm-done").range(node.to, state.doc.lineAt(node.from).to));
        }
      },
    });
  }
  return Decoration.set(out, true);
}

export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = inlineDecorations(view); }
    update(u: ViewUpdate) {
      if (u.docChanged || u.selectionSet || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) {
        this.decorations = inlineDecorations(u.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

// --- Citation cards --------------------------------------------------------

const CITE_LINE_RE = /^\s*<(quran|tafsir|hadith|book|books|athar|sunnah|study|isnad)\b([^>]*)>(.*)<\/\1>\s*$/;

export type CiteData = { kind: string; attrs: Record<string, string>; text: string };
/** Mounts a card into `el`; returns its unmount. `remove` deletes the line. */
export type MountCite = (el: HTMLElement, cite: CiteData, remove: () => void) => () => void;

class CiteWidget extends WidgetType {
  constructor(readonly src: string, readonly cite: CiteData, readonly mount: MountCite) { super(); }
  eq(o: CiteWidget) { return o.src === this.src; }
  toDOM(view: EditorView) {
    const el = document.createElement("div");
    el.className = "cm-cite";
    el.dir = "rtl";
    const remove = () => {
      const l = view.state.doc.lineAt(view.posAtDOM(el));
      const to = l.number < view.state.doc.lines ? l.to + 1 : l.to;
      view.dispatch({ changes: { from: l.from, to } });
    };
    (el as HTMLElement & { unmount?: () => void }).unmount = this.mount(el, this.cite, remove);
    return el;
  }
  destroy(el: HTMLElement) { (el as HTMLElement & { unmount?: () => void }).unmount?.(); }
  ignoreEvent() { return true; }
}

// shortcut: rescans every line on each edit or cursor move; fine for notes of a few thousand lines.
function citeDecorations(state: EditorState, mount: MountCite): DecorationSet {
  const active = activeLines(state);
  const out: Range<Decoration>[] = [];
  for (let n = 1; n <= state.doc.lines; n++) {
    if (active.has(n)) continue;
    const l = state.doc.line(n);
    const m = CITE_LINE_RE.exec(l.text);
    if (!m) continue;
    const cite = { kind: m[1], attrs: readAttrs(m[2]), text: unesc(m[3]) };
    out.push(Decoration.replace({ widget: new CiteWidget(l.text, cite, mount), block: true }).range(l.from, l.to));
  }
  return Decoration.set(out);
}

/** Block decorations must come from a state field, not a view plugin. */
export function citationCards(mount: MountCite) {
  return StateField.define<DecorationSet>({
    create: (s) => citeDecorations(s, mount),
    update: (deco, tr) => (tr.docChanged || tr.selection ? citeDecorations(tr.state, mount) : deco),
    provide: (f) => EditorView.decorations.from(f),
  });
}
