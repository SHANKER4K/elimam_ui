"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { autocompletion, type Completion, type CompletionContext } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { EditorView, keymap, placeholder } from "@codemirror/view";
import {
  Bold,
  BookOpen,
  ChevronDown,
  Code,
  Download,
  Heading,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTodo,
  PanelLeft,
  Quote,
  Strikethrough,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { CitationCard, type CitationKind } from "@/components/citation-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { insertLink, toggleLinePrefix, toggleWrap } from "@/lib/md-format";
import { cn } from "@/lib/utils";
import { COLLECTION_KIND, SLASH_COMMANDS, citationTag, exportMarkdown, extractRefs } from "@/lib/notes";
import { CitationPicker, type PickedCitation } from "./citation-picker";
import { citationCards, livePreview, type CiteData, type MountCite } from "./live-preview";
import { DeleteNoteButton } from "./notebook";
import { useRefreshNotes } from "./use-notes";

type Status = "saved" | "saving" | "error";
type Collection = keyof typeof COLLECTION_KIND;
const KEEPALIVE_MAX = 60_000; // browsers refuse keepalive bodies over 64KB

const FORMAT_COMMANDS: { label: string; insert: string }[] = [
  { label: "عنوان ١", insert: "# " },
  { label: "عنوان ٢", insert: "## " },
  { label: "عنوان ٣", insert: "### " },
  { label: "قائمة", insert: "- " },
  { label: "قائمة مهام", insert: "- [ ] " },
  { label: "اقتباس", insert: "> " },
  { label: "فاصل", insert: "---\n" },
];

const MOD = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

const HEADINGS = [
  { label: "عنوان ١", prefix: "# ", className: "text-xl font-bold" },
  { label: "عنوان ٢", prefix: "## ", className: "text-lg font-bold" },
  { label: "عنوان ٣", prefix: "### ", className: "font-bold" },
  { label: "نص عادي", prefix: "", className: "" },
];

const wordCount = (md: string) =>
  md.replace(/<[^>]+>/g, " ").replace(/[#>*_~`[\]|-]/g, " ").split(/\s+/).filter(Boolean).length;

function outline(md: string) {
  const out: { level: number; text: string; line: number }[] = [];
  let fenced = false;
  md.split("\n").forEach((l, i) => {
    if (/^\s*```/.test(l)) fenced = !fenced;
    const m = !fenced && /^(#{1,6})\s+(.+)$/.exec(l);
    if (m) out.push({ level: m[1].length, text: m[2].replace(/[*_~`]/g, ""), line: i + 1 });
  });
  return out;
}

export default function NoteEditorImpl({
  noteId,
  initialTitle,
  initialMd,
  backlinks,
}: {
  noteId: string;
  initialTitle: string;
  initialMd: string;
  backlinks: { id: string; title: string }[];
}) {
  const router = useRouter();
  const refreshNotes = useRefreshNotes();
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const [md, setMd] = useState(initialMd);
  const [title, setTitle] = useState(initialTitle);
  const [status, setStatus] = useState<Status>("saved");
  const [picker, setPicker] = useState<Collection | null>(null);
  const [pane, setPane] = useState(true);
  const insertAt = useRef<number | null>(null);
  // Cards render through portals into CodeMirror's widget elements, so they keep
  // this tree's router, theme and tooltip context.
  const [cards, setCards] = useState(new Map<HTMLElement, { cite: CiteData; remove: () => void }>());
  const cardSeq = useRef(0);
  const mountCite = useRef<MountCite>((el, cite, remove) => {
    el.dataset.card = String(++cardSeq.current);
    setCards((m) => new Map(m).set(el, { cite, remove }));
    return () =>
      setCards((m) => {
        const next = new Map(m);
        next.delete(el);
        return next;
      });
  }).current;

  // Saves run one at a time: two PATCHes in flight can land out of order and
  // an older note would overwrite a newer one.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef<{ title?: string; md?: string }>({});

  // shortcut: debounced last-write-wins autosave; a second tab editing the same note overwrites.
  function schedule(ms: number) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      chain.current = chain.current.then(() => flush());
    }, ms);
  }
  function save(patch: { title?: string; md?: string }) {
    pending.current = { ...pending.current, ...patch };
    setStatus("saving");
    schedule(800);
  }
  async function flush(leaving = false) {
    const body = pending.current;
    if (!Object.keys(body).length) return;
    pending.current = {};
    const json = JSON.stringify(body);
    try {
      const r = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: json,
        keepalive: leaving && json.length < KEEPALIVE_MAX,
      });
      if (!r.ok) throw new Error(String(r.status));
      if (!Object.keys(pending.current).length) setStatus("saved");
      if (body.title !== undefined) refreshNotes();
    } catch {
      // Put the change back under anything typed since, and try again.
      pending.current = { ...body, ...pending.current };
      setStatus("error");
      if (!leaving && !timer.current) schedule(5000);
    }
  }
  useEffect(() => {
    const onHide = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      chain.current = chain.current.then(() => flush(true));
    };
    window.addEventListener("pagehide", onHide);
    return () => window.removeEventListener("pagehide", onHide);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openNote(target: string) {
    if (/^[0-9a-f-]{36}$/i.test(target)) return router.push(`/notes/${target}`);
    // [[Title]]: open the note with that exact title, or create it (as Obsidian does).
    const r = await fetch(`/api/notes?q=${encodeURIComponent(target)}`);
    const rows: { id: string; title: string }[] = r.ok ? await r.json() : [];
    const hit = rows.find((n) => n.title === target);
    if (hit) return router.push(`/notes/${hit.id}`);
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: target }),
    });
    if (res.ok) {
      refreshNotes();
      router.push(`/notes/${(await res.json()).id}`);
    }
  }

  async function linkSource(ctx: CompletionContext) {
    const m = ctx.matchBefore(/\[\[[^\]\n]*/);
    if (!m) return null;
    const q = m.text.slice(2);
    const r = await fetch(`/api/notes?q=${encodeURIComponent(q)}`);
    const rows: { id: string; title: string }[] = r.ok ? await r.json() : [];
    const link = (id: string, t: string): Completion["apply"] => (v, _c, from, to) => {
      const close = v.state.sliceDoc(to, to + 2) === "]]" ? 2 : 0;
      const text = `[[${id}|${t.replace(/[\]|\n]/g, " ").trim() || "بلا عنوان"}]]`;
      v.dispatch({ changes: { from, to: to + close, insert: text }, selection: { anchor: from + text.length } });
    };
    const options: Completion[] = rows
      .filter((n) => n.id !== noteId)
      .map((n) => ({ label: n.title || "بلا عنوان", type: "text", apply: link(n.id, n.title) }));
    if (q.trim()) {
      options.push({
        label: `ملاحظة جديدة: ${q}`,
        type: "keyword",
        apply: async (v, c, from, to) => {
          const res = await fetch("/api/notes", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ title: q.trim() }),
          });
          if (!res.ok) return;
          const n = await res.json();
          refreshNotes();
          (link(n.id, n.title) as (...a: unknown[]) => void)(v, c, from, to);
        },
      });
    }
    return { from: m.from, options, filter: false };
  }

  function slashSource(ctx: CompletionContext) {
    const m = ctx.matchBefore(/(?:^|\s)\/[^\s/]*$/);
    if (!m) return null;
    const from = m.from + m.text.indexOf("/");
    const q = m.text.slice(m.text.indexOf("/") + 1).toLowerCase();
    const options: Completion[] = [
      ...SLASH_COMMANDS.map((c) => ({
        label: c.title,
        detail: "مصدر",
        aliases: [c.title, ...c.aliases],
        apply: (v: EditorView, _c: Completion, f: number, t: number) => {
          v.dispatch({ changes: { from: f, to: t } });
          insertAt.current = f;
          setPicker(c.collection);
        },
      })),
      ...FORMAT_COMMANDS.map((c) => ({
        label: c.label,
        aliases: [c.label],
        apply: (v: EditorView, _c: Completion, f: number, t: number) => {
          const l = v.state.doc.lineAt(f);
          const rest = (v.state.sliceDoc(l.from, f) + v.state.sliceDoc(t, l.to)).trim();
          const text = c.insert + rest;
          v.dispatch({ changes: { from: l.from, to: l.to, insert: text }, selection: { anchor: l.from + text.length } });
        },
      })),
    ].filter((o) => !q || o.aliases.some((a) => a.toLowerCase().startsWith(q)));
    return { from, options, filter: false };
  }

  // The editor is created once per note (the page keys this component by id).
  useEffect(() => {
    const v = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initialMd,
        extensions: [
          history(),
          keymap.of([
            { key: "Mod-b", run: (v) => (v.dispatch(toggleWrap(v.state, "**")), true) },
            { key: "Mod-i", run: (v) => (v.dispatch(toggleWrap(v.state, "_")), true) },
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          markdown({ base: markdownLanguage }),
          EditorView.lineWrapping,
          EditorView.perLineTextDirection.of(true),
          EditorView.contentAttributes.of({ dir: "rtl", "aria-label": "نص الملاحظة" }),
          placeholder("اكتب هنا… استخدم / لإدراج آية أو حديث، و [[ لربط ملاحظة"),
          livePreview,
          citationCards(mountCite),
          autocompletion({ override: [linkSource, slashSource], icons: false }),
          EditorView.domEventHandlers({
            mousedown: (e) => {
              const el = (e.target as HTMLElement).closest<HTMLElement>("[data-note],[data-href]");
              if (!el) return false;
              e.preventDefault();
              if (el.dataset.note) openNote(el.dataset.note);
              else window.open(el.dataset.href, "_blank", "noopener,noreferrer");
              return true;
            },
          }),
          EditorView.updateListener.of((u) => {
            if (!u.docChanged) return;
            const text = u.state.doc.toString();
            setMd(text);
            save({ md: text });
          }),
        ],
      }),
    });
    view.current = v;
    return () => v.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function format(spec: (s: EditorState) => TransactionSpec) {
    const v = view.current;
    if (!v) return;
    v.dispatch(spec(v.state));
    v.focus();
  }

  function insertCitation(c: PickedCitation) {
    const v = view.current;
    if (!v) return;
    const tag = citationTag(c);
    const ref = extractRefs(tag).citations[0]?.ref;
    if (ref && extractRefs(v.state.doc.toString()).citations.some((x) => x.ref === ref)) {
      toast.info("هذا المصدر مُدرج في الملاحظة");
      return;
    }
    const at = insertAt.current ?? v.state.selection.main.head;
    const l = v.state.doc.lineAt(at);
    const insert = l.text.trim() ? `\n${tag}\n` : `${tag}\n`;
    const from = l.text.trim() ? l.to : l.from;
    v.dispatch({ changes: { from, to: l.to, insert }, selection: { anchor: from + insert.length } });
    v.focus();
  }

  function exportFile() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([exportMarkdown(title, md)], { type: "text/markdown" }));
    a.download = `${title || "note"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const heads = useMemo(() => outline(md), [md]);
  const refs = useMemo(() => extractRefs(md).citations, [md]);
  const words = useMemo(() => wordCount(md), [md]);
  const fmt = (n: number) => n.toLocaleString("ar-EG");

  function jump(lineNo: number) {
    const v = view.current;
    if (!v) return;
    const pos = v.state.doc.line(Math.min(lineNo, v.state.doc.lines)).from;
    v.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 48 }) });
    v.focus();
  }

  return (
    <div className="note-workspace flex h-[calc(100svh-3rem)] flex-col md:h-svh" dir="rtl">
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-(--measure) px-6 pb-[40vh]">
            <div
              role="toolbar"
              aria-label="تنسيق النص"
              className="sticky top-0 z-10 -mx-2 mb-8 flex justify-center bg-background/80 px-2 py-2 backdrop-blur-sm"
            >
              <div className="flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border bg-background p-1 shadow-xs">
                <ToolButton icon={Bold} label="عريض" keys={`${MOD}+B`} onClick={() => format((s) => toggleWrap(s, "**"))} />
                <ToolButton icon={Italic} label="مائل" keys={`${MOD}+I`} onClick={() => format((s) => toggleWrap(s, "_"))} />
                <ToolButton icon={Strikethrough} label="يتوسطه خط" onClick={() => format((s) => toggleWrap(s, "~~"))} />
                <ToolButton icon={Code} label="شيفرة" onClick={() => format((s) => toggleWrap(s, "`"))} />
                <Separator orientation="vertical" className="mx-1 h-5" />
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="gap-0.5 px-2" aria-label="عنوان">
                          <Heading />
                          <ChevronDown className="size-3 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>عنوان</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="center" onCloseAutoFocus={(e) => e.preventDefault()}>
                    {HEADINGS.map((h) => (
                      <DropdownMenuItem key={h.label} className={h.className} onSelect={() => format((s) => toggleLinePrefix(s, h.prefix))}>
                        {h.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <ToolButton icon={List} label="قائمة نقطية" onClick={() => format((s) => toggleLinePrefix(s, "- "))} />
                <ToolButton icon={ListOrdered} label="قائمة مرقمة" onClick={() => format((s) => toggleLinePrefix(s, "1. "))} />
                <ToolButton icon={ListTodo} label="قائمة مهام" onClick={() => format((s) => toggleLinePrefix(s, "- [ ] "))} />
                <ToolButton icon={Quote} label="اقتباس" onClick={() => format((s) => toggleLinePrefix(s, "> "))} />
                <Separator orientation="vertical" className="mx-1 h-5" />
                <ToolButton icon={Link2} label="رابط" onClick={() => format(insertLink)} />
                <Separator orientation="vertical" className="mx-1 h-5" />
                <DropdownMenu>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="gap-0.5 px-2 text-muted-foreground hover:text-foreground" aria-label="إدراج مرجع">
                          <BookOpen />
                          <ChevronDown className="size-3 opacity-60" />
                        </Button>
                      </DropdownMenuTrigger>
                    </TooltipTrigger>
                    <TooltipContent>إدراج مرجع</TooltipContent>
                  </Tooltip>
                  <DropdownMenuContent align="center">
                    {SLASH_COMMANDS.map((c) => (
                      <DropdownMenuItem
                        key={c.collection}
                        onSelect={() => {
                          insertAt.current = null;
                          setPicker(c.collection);
                        }}
                      >
                        {c.title}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                <ToolButton icon={Download} label="تصدير Markdown" onClick={exportFile} />
                <DeleteNoteButton noteId={noteId} />
                <ToolButton
                  icon={PanelLeft}
                  label={pane ? "إخفاء اللوحة الجانبية" : "إظهار اللوحة الجانبية"}
                  pressed={pane}
                  className="hidden lg:inline-flex"
                  onClick={() => setPane((p) => !p)}
                />
              </div>
            </div>
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                save({ title: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "ArrowDown") {
                  e.preventDefault();
                  view.current?.focus();
                }
              }}
              placeholder="بلا عنوان"
              aria-label="عنوان الملاحظة"
              dir="auto"
              className="mb-4 w-full bg-transparent text-[2rem] leading-tight font-bold outline-none placeholder:text-muted-foreground/50"
            />
            <div ref={host} className="note-editor" />
          </div>
        </div>

        {pane && (
          <aside className="hidden w-64 shrink-0 overflow-y-auto border-s bg-sidebar px-3 py-4 text-[13px] lg:block">
            <PaneSection title="المخطط">
              {heads.length ? (
                heads.map((h) => (
                  <button
                    key={h.line}
                    type="button"
                    onClick={() => jump(h.line)}
                    className="block w-full truncate rounded px-2 py-1 text-start text-muted-foreground hover:bg-sidebar-accent hover:text-foreground"
                    style={{ paddingInlineStart: `${(h.level - 1) * 12 + 8}px` }}
                    dir="auto"
                  >
                    {h.text}
                  </button>
                ))
              ) : (
                <Empty>لا عناوين بعد. ابدأ السطر بـ # لعنوان.</Empty>
              )}
            </PaneSection>
            <PaneSection title={`الإشارات الواردة · ${fmt(backlinks.length)}`}>
              {backlinks.length ? (
                backlinks.map((b) => (
                  <Link
                    key={b.id}
                    href={`/notes/${b.id}`}
                    className="block truncate rounded px-2 py-1 text-sidebar-primary hover:bg-sidebar-accent"
                    dir="auto"
                  >
                    {b.title || "بلا عنوان"}
                  </Link>
                ))
              ) : (
                <Empty>لا ملاحظة تربط إلى هذه.</Empty>
              )}
            </PaneSection>
            <PaneSection title={`المصادر · ${fmt(refs.length)}`}>
              {refs.length ? (
                refs.map((c) => (
                  <p key={c.blockId} className="truncate px-2 py-1 font-mono text-xs text-muted-foreground" dir="ltr">
                    {c.ref}
                  </p>
                ))
              ) : (
                <Empty>اكتب /آية أو /حديث لإدراج مصدر.</Empty>
              )}
            </PaneSection>
          </aside>
        )}
      </div>

      <footer className="flex h-6 shrink-0 items-center justify-end gap-4 border-t px-3 text-xs text-muted-foreground">
        <span>{fmt(backlinks.length)} إشارات</span>
        <span>{fmt(words)} كلمة</span>
        <span role="status" className={status === "error" ? "text-destructive" : undefined}>
          {status === "saving" ? "جارٍ الحفظ…" : status === "error" ? "تعذّر الحفظ، نعيد المحاولة" : "محفوظ"}
        </span>
      </footer>

      {[...cards].map(([el, { cite, remove }]) =>
        createPortal(
          <CitationCard
            {...cite.attrs}
            kind={cite.kind as CitationKind}
            id={cite.attrs.id}
            grade={cite.attrs.grade}
            onRemove={remove}
          >
            {cite.text}
          </CitationCard>,
          el,
          el.dataset.card,
        ),
      )}
      <CitationPicker
        key={picker ?? "closed"}
        collection={picker}
        onOpenChange={(o) => !o && setPicker(null)}
        onPick={(c) => {
          setPicker(null);
          insertCitation(c);
        }}
      />
    </div>
  );
}

function ToolButton({
  icon: Icon,
  label,
  keys,
  pressed,
  className,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  keys?: string;
  pressed?: boolean;
  className?: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={label}
          aria-keyshortcuts={keys?.replace("⌘", "Meta").replace("Ctrl", "Control")}
          aria-pressed={pressed}
          // keep the editor's selection: the click must not take focus first
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClick}
          className={cn("text-muted-foreground hover:text-foreground", className)}
        >
          <Icon />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">
        {label}
        {keys && <kbd dir="ltr" className="font-sans text-[11px] opacity-70">{keys}</kbd>}
      </TooltipContent>
    </Tooltip>
  );
}

function PaneSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-5">
      <h2 className="mb-1 px-2 text-xs font-bold text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

const Empty = ({ children }: { children: React.ReactNode }) => (
  <p className="px-2 py-1 text-xs text-muted-foreground">{children}</p>
);
