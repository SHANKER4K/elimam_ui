// The "/" menu of the note editor: grouped commands with icons and Markdown hints.
import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { insertNewlineAndIndent } from "@codemirror/commands";
import type { EditorView } from "@codemirror/view";
import { SLASH_COMMANDS, type SourceCommand } from "@/lib/notes";

type SlashOption = Completion & { icon?: keyof typeof ICONS };

// Lucide paths: CodeMirror draws the options itself, outside React.
const ICONS = {
  ask: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z M19 15v4 M17 17h4",
  book: "M12 7v14 M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z",
  quote: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M8 10h8",
  scroll: "M8 21h12a2 2 0 0 0 2-2v-2H10v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4 M19 17V5a2 2 0 0 0-2-2H4",
  heading: "M6 4v16 M18 4v16 M6 12h12",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  task: "M3 5h6v6H3z M3 17l2 2 4-4 M13 6h8 M13 12h8 M13 18h8",
  block: "M17 6H3 M21 12H8 M21 18H8 M3 12v6",
  rule: "M3 12h18",
  tree: "M16 16h6v6h-6z M2 16h6v6H2z M9 2h6v6H9z M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3 M12 12V8",
} as const;

const GROUPS = {
  imam: { name: "الإمام", rank: 0 },
  sources: { name: "من المصادر", rank: 1 },
  format: { name: "التنسيق", rank: 2 },
};

const SOURCE_ICON = { quran: "book", hadith: "quote", athar: "scroll", books: "quote", tafsir: "book", hadith_studies: "quote" } as const;

const FORMATS: { label: string; insert: string; icon: keyof typeof ICONS }[] = [
  { label: "عنوان 1", insert: "# ", icon: "heading" },
  { label: "عنوان 2", insert: "## ", icon: "heading" },
  { label: "عنوان 3", insert: "### ", icon: "heading" },
  { label: "قائمة", insert: "- ", icon: "list" },
  { label: "قائمة مهام", insert: "- [ ] ", icon: "task" },
  { label: "اقتباس", insert: "> ", icon: "block" },
  { label: "فاصل", insert: "---\n", icon: "rule" },
];

export function slashSource(
  onAsk: (view: EditorView, at: number) => void,
  onSource: (command: SourceCommand, at: number) => void,
) {
  return (ctx: CompletionContext): CompletionResult | null => {
    const m = ctx.matchBefore(/(?:^|\s)\/[^\s/]*$/);
    if (!m) return null;
    const from = m.from + m.text.indexOf("/");
    const q = m.text.slice(m.text.indexOf("/") + 1).toLowerCase();
    const matches = (...names: string[]) => names.some((n) => n.toLowerCase().includes(q));

    const options: SlashOption[] = [];
    if (matches("اسأل الإمام", "اسال الامام", "ask")) {
      options.push({
        label: "اسأل الإمام",
        icon: "ask",
        section: GROUPS.imam,
        apply: (v, _c, f, t) => {
          v.dispatch({ changes: { from: f, to: t } });
          onAsk(v, f);
        },
      });
    }
    for (const c of SLASH_COMMANDS) {
      if (!matches(c.title, ...c.aliases)) continue;
      options.push({
        label: c.title,
        icon: "tree" in c ? "tree" : SOURCE_ICON[c.collection],
        section: GROUPS.sources,
        apply: (v, _c, f, t) => {
          v.dispatch({ changes: { from: f, to: t } });
          onSource(c, f);
        },
      });
    }
    for (const c of FORMATS) {
      if (!matches(c.label)) continue;
      options.push({
        label: c.label,
        detail: c.insert.trim(),
        icon: c.icon,
        section: GROUPS.format,
        apply: (v, _c, f, t) => {
          const l = v.state.doc.lineAt(f);
          const rest = (v.state.sliceDoc(l.from, f) + v.state.sliceDoc(t, l.to)).trim();
          const text = c.insert + rest;
          v.dispatch({ changes: { from: l.from, to: l.to, insert: text }, selection: { anchor: l.from + text.length } });
        },
      });
    }
    // Enter still starts a new line when the slash was only text.
    if (!options.length) options.push({ label: "لا يوجد أمر بهذا الاسم", type: "none", apply: insertNewlineAndIndent });
    return { from, options, filter: false };
  };
}

export function noteCompletions(sources: NonNullable<Parameters<typeof autocompletion>[0]>["override"]) {
  return autocompletion({
    override: sources,
    icons: false,
    optionClass: (c) => (c.type === "none" ? "cm-slash-none" : ""),
    addToOptions: [
      {
        position: 20,
        render: (c: SlashOption) => {
          if (!c.icon) return null;
          const ns = "http://www.w3.org/2000/svg";
          const svg = document.createElementNS(ns, "svg");
          svg.setAttribute("viewBox", "0 0 24 24");
          svg.setAttribute("aria-hidden", "true");
          svg.setAttribute("class", `cm-slash-icon cm-slash-${c.icon}`);
          svg.appendChild(document.createElementNS(ns, "path")).setAttribute("d", ICONS[c.icon]);
          return svg;
        },
      },
    ],
  });
}
