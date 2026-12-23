// The Imam inside the note editor: where his prompt sits, and his suggested
// changes drawn as red (goes) and green (comes) lines with accept/reject.
import { Facet, StateEffect, StateField, type EditorState, type Range, type Text } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { isnadWords } from "@/lib/isnad";
import { acceptAll, acceptEdit, type Edit } from "@/lib/note-edits";
import { CITE_TAG_RE, unesc } from "@/lib/notes";

type ImamState = { ask: number | null; edits: Edit[]; decorations: DecorationSet };
/** Receives the element the prompt is rendered into, or null when it goes. */
export type MountAsk = (el: HTMLElement | null) => void;

export const setAsk = StateEffect.define<number | null>();
export const setEdits = StateEffect.define<Edit[]>();

const mountAsk = Facet.define<MountAsk, MountAsk>({ combine: (v) => v[0] });

class AskWidget extends WidgetType {
  constructor(readonly mount: MountAsk) { super(); }
  eq() { return true; }
  toDOM() {
    const el = document.createElement("div");
    this.mount(el);
    return el;
  }
  destroy() { this.mount(null); }
  ignoreEvent() { return true; }
}

function button(label: string, cls: string, onClick: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = label;
  b.onclick = onClick;
  return b;
}

class EditWidget extends WidgetType {
  constructor(readonly edit: Edit) { super(); }
  eq(o: EditWidget) { return o.edit.id === this.edit.id && o.edit.text === this.edit.text; }
  toDOM(view: EditorView) {
    const el = document.createElement("div");
    el.className = "cm-imam-edit";
    el.setAttribute("role", "group");
    el.setAttribute("aria-label", "تعديل مقترح");
    const body = el.appendChild(document.createElement("div"));
    body.className = "cm-imam-new";
    for (const line of this.edit.text.split("\n")) {
      const cite = [...line.matchAll(CITE_TAG_RE)][0];
      const p = body.appendChild(document.createElement("div"));
      p.dir = "auto";
      p.textContent = cite ? `«${unesc(cite[3])}»` : isnadWords(line);
      if (cite) p.className = "cm-imam-quote";
    }
    const actions = el.appendChild(document.createElement("div"));
    actions.className = "cm-imam-actions";
    const { id } = this.edit;
    actions.append(
      button("رفض", "cm-imam-reject", () => resolveEdit(view, id, false)),
      button("قبول", "cm-imam-accept", () => resolveEdit(view, id, true)),
    );
    return el;
  }
  ignoreEvent() { return true; }
}

function draw(doc: Text, ask: number | null, edits: Edit[], mount: MountAsk): DecorationSet {
  const out: Range<Decoration>[] = [];
  edits.forEach((e, i) => {
    if (e.to > e.from) {
      for (let pos = e.from; pos <= e.to; ) {
        const l = doc.lineAt(pos);
        out.push(Decoration.line({ class: "cm-imam-old" }).range(l.from));
        pos = l.to + 1;
      }
    }
    out.push(Decoration.widget({ widget: new EditWidget(e), block: true, side: i + 1 }).range(doc.lineAt(e.to).to));
  });
  if (ask !== null) {
    out.push(Decoration.widget({ widget: new AskWidget(mount), block: true, side: 1000 }).range(doc.lineAt(ask).to));
  }
  return Decoration.set(out, true);
}

// Block decorations must come from a state field, not a view plugin.
const field = StateField.define<ImamState>({
  create: () => ({ ask: null, edits: [], decorations: Decoration.none }),
  update(value, tr) {
    let { ask, edits } = value;
    let touched = tr.docChanged;
    if (tr.docChanged) {
      if (ask !== null) ask = tr.changes.mapPos(ask);
      edits = edits.map((e) => ({ ...e, from: tr.changes.mapPos(e.from), to: tr.changes.mapPos(e.to) }));
    }
    for (const e of tr.effects) {
      if (e.is(setEdits)) edits = e.value; // already at their new positions
      else if (e.is(setAsk)) ask = e.value;
      else continue;
      touched = true;
    }
    if (!touched) return value;
    return { ask, edits, decorations: draw(tr.state.doc, ask, edits, tr.state.facet(mountAsk)) };
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.decorations),
});

export const imamEdits = (mount: MountAsk) => [mountAsk.of(mount), field];

export const pendingEdits = (state: EditorState): Edit[] => state.field(field).edits;
export const askPosition = (state: EditorState): number | null => state.field(field).ask;

export function resolveEdit(view: EditorView, id: number, accept: boolean) {
  const edits = pendingEdits(view.state);
  const done = accept ? acceptEdit(view.state.doc.toString(), edits, id) : null;
  view.dispatch({ changes: done?.change, effects: setEdits.of(done?.rest ?? edits.filter((e) => e.id !== id)) });
}

export function resolveAll(view: EditorView, accept: boolean) {
  const change = accept ? acceptAll(view.state.doc.toString(), pendingEdits(view.state)) : null;
  view.dispatch({ changes: change ?? undefined, effects: setEdits.of([]) });
}
