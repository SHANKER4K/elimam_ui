"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRight,
  ArrowUpDown,
  ChevronDown,
  ChevronsDownUp,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Pencil,
  Search,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { ancestors, canMoveFolder, children, deleteImpact, subtree, type SortBy } from "@/lib/notes-tree";
import { cn } from "@/lib/utils";
import { useCreateNote, useFolders, useNotes, useRefreshNotes, type FolderRow, type NoteRow } from "./use-notes";

type Item = { kind: "folder" | "note"; id: string };
const INDENT = 16;
const fmt = (n: number) => n.toLocaleString("ar-EG");

// Per-browser conveniences only; the tree itself lives on the server.
function useStored<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }, [key, value]);
  return [value, setValue] as const;
}

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(String(r.status));
  return r.status === 204 ? null : r.json();
}

/**
 * Obsidian-style file explorer for notes: folders to any depth, drag to move,
 * right-click (or long-press) menus, inline rename. Drawn over the app sidebar.
 */
export function NotesExplorer({ userId, onClose }: { userId: string; onClose: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const refresh = useRefreshNotes();
  const { data: notes = [] } = useNotes(userId);
  const { data: folders = [] } = useFolders(userId);
  const { create: createNote } = useCreateNote();

  const [openIds, setOpenIds] = useStored<string[]>("notes-explorer-open", []);
  const [sort, setSort] = useStored<SortBy>("notes-explorer-sort", "name");
  const open = useMemo(() => new Set(openIds), [openIds]);
  const [filter, setFilter] = useState("");
  const [renaming, setRenaming] = useState<Item | null>(null);
  const [moving, setMoving] = useState<Item | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null | undefined>(undefined); // null: top level
  const dragging = useRef<Item | null>(null);

  const activeId = /^\/notes\/([0-9a-f-]{36})/i.exec(pathname)?.[1];
  const activeNote = notes.find((n) => n.id === activeId);

  const expand = (ids: (string | null | undefined)[]) =>
    setOpenIds((cur) => [...new Set([...cur, ...(ids.filter(Boolean) as string[])])]);
  const toggle = (id: string) =>
    setOpenIds((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  // Reveal the open note.
  useEffect(() => {
    if (activeNote?.folderId) expand(ancestors(folders, activeNote.folderId).map((f) => f.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeNote?.folderId, folders.length]);

  // New items go where the open note is, as in Obsidian.
  const here = activeNote?.folderId ?? null;

  async function newFolder(parentId: string | null) {
    try {
      const f = await send("/api/notes/folders", "POST", { name: "مجلد جديد", parentId });
      refresh();
      expand([parentId]);
      setRenaming({ kind: "folder", id: f.id });
    } catch {
      toast.error("تعذّر إنشاء المجلد");
    }
  }

  async function newNote(folderId: string | null) {
    expand([folderId]);
    await createNote(folderId);
  }

  async function rename(item: Item, name: string) {
    setRenaming(null);
    const current = item.kind === "folder" ? folders.find((f) => f.id === item.id)?.name : notes.find((n) => n.id === item.id)?.title;
    if (!name.trim() || name.trim() === current) return;
    try {
      if (item.kind === "folder") await send(`/api/notes/folders/${item.id}`, "PATCH", { name });
      else await send(`/api/notes/${item.id}`, "PATCH", { title: name.trim() });
      refresh();
    } catch {
      toast.error("تعذّرت إعادة التسمية");
    }
  }

  function canDrop(item: Item | null, target: string | null) {
    if (!item) return false;
    if (item.kind === "folder") {
      const f = folders.find((x) => x.id === item.id);
      return f?.parentId !== target && canMoveFolder(folders, item.id, target);
    }
    return notes.find((n) => n.id === item.id)?.folderId !== target;
  }

  async function move(item: Item, target: string | null) {
    if (!canDrop(item, target)) return;
    try {
      if (item.kind === "folder") await send(`/api/notes/folders/${item.id}`, "PATCH", { parentId: target });
      else await send(`/api/notes/${item.id}`, "PATCH", { folderId: target });
      expand([target]);
      refresh();
    } catch {
      toast.error("تعذّر النقل");
    }
  }

  async function remove(item: Item) {
    setDeleting(null);
    const inside =
      item.kind === "folder"
        ? activeNote?.folderId != null && subtree(folders, item.id).has(activeNote.folderId)
        : item.id === activeId;
    try {
      await send(item.kind === "folder" ? `/api/notes/folders/${item.id}` : `/api/notes/${item.id}`, "DELETE");
      refresh();
      if (inside) router.push("/notes");
    } catch {
      toast.error("تعذّر الحذف");
    }
  }

  // Drag and drop: a note row drops into its own folder, a folder row into itself.
  const dragProps = (item: Item, target: string | null) => ({
    draggable: renaming?.id !== item.id,
    onDragStart: (e: DragEvent) => {
      dragging.current = item;
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", item.id);
    },
    onDragEnd: () => {
      dragging.current = null;
      setDropTarget(undefined);
    },
    onDragOver: (e: DragEvent) => {
      if (!canDrop(dragging.current, target)) return;
      e.preventDefault();
      e.stopPropagation();
      setDropTarget(target);
    },
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (dragging.current) move(dragging.current, target);
      setDropTarget(undefined);
    },
  });

  const rowKeys = (item: Item) => (e: KeyboardEvent) => {
    if (e.key === "F2") {
      e.preventDefault();
      setRenaming(item);
    } else if (e.key === "Delete") {
      e.preventDefault();
      setDeleting(item);
    }
  };

  function renderFolder(f: FolderRow, depth: number): ReactNode {
    const isOpen = open.has(f.id) || filter !== "";
    const kids = children(folders, notes, f.id, sort);
    const item: Item = { kind: "folder", id: f.id };
    const Icon = isOpen ? FolderOpen : Folder;
    return (
      <li key={f.id}>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div
              {...dragProps(item, f.id)}
              className={cn(
                "group/row flex h-7 items-center gap-1.5 rounded-md pe-2 text-sidebar-foreground hover:bg-sidebar-accent",
                dropTarget === f.id && "bg-sidebar-primary/10 ring-1 ring-sidebar-primary/50 ring-inset",
              )}
              style={{ paddingInlineStart: depth * INDENT + 4 }}
            >
              {renaming?.id === f.id ? (
                <RenameInput icon={Icon} value={f.name} onDone={(v) => rename(item, v)} onCancel={() => setRenaming(null)} />
              ) : (
                <button
                  type="button"
                  onClick={() => toggle(f.id)}
                  onKeyDown={rowKeys(item)}
                  aria-expanded={isOpen}
                  className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
                >
                  <ChevronDown
                    className={cn(
                      "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
                      !isOpen && "-rotate-90 rtl:rotate-90",
                    )}
                  />
                  <Icon className="size-4 shrink-0 stroke-[1.5] text-muted-foreground" />
                  <span className="truncate font-medium" dir="auto">{f.name}</span>
                  {kids.notes.length > 0 && (
                    <span className="ms-auto text-[11px] text-muted-foreground tabular-nums">{fmt(kids.notes.length)}</span>
                  )}
                </button>
              )}
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-52">
            <ContextMenuItem onSelect={() => newNote(f.id)}>
              <FilePlus2 /> ملاحظة جديدة هنا
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => newFolder(f.id)}>
              <FolderPlus /> مجلد فرعي
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onSelect={() => setRenaming(item)}>
              <Pencil /> إعادة التسمية <ContextMenuShortcut>F2</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => setMoving(item)}>
              <FolderInput /> نقل إلى…
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={() => setDeleting(item)}>
              <Trash2 /> حذف المجلد
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
        {isOpen && (kids.folders.length > 0 || kids.notes.length > 0) && (
          <ul className="relative">
            {/* indent guide */}
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 w-px bg-sidebar-border"
              style={{ insetInlineStart: depth * INDENT + 11 }}
            />
            {kids.folders.map((c) => renderFolder(c, depth + 1))}
            {kids.notes.map((n) => renderNote(n, depth + 1))}
          </ul>
        )}
      </li>
    );
  }

  function renderNote(n: NoteRow, depth: number, path?: string): ReactNode {
    const item: Item = { kind: "note", id: n.id };
    const active = n.id === activeId;
    return (
      <li key={n.id}>
        <ContextMenu>
          <ContextMenuTrigger asChild>
            <div {...dragProps(item, n.folderId)} className="rounded-md">
              {renaming?.id === n.id ? (
                <div className="flex h-7 items-center gap-1.5 pe-2" style={{ paddingInlineStart: depth * INDENT + 4 }}>
                  <RenameInput icon={FileText} value={n.title} onDone={(v) => rename(item, v)} onCancel={() => setRenaming(null)} />
                </div>
              ) : (
                <Link
                  href={`/notes/${n.id}`}
                  onKeyDown={rowKeys(item)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-7 items-center gap-1.5 rounded-md pe-2 text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    active && "bg-sidebar-primary/10 font-medium text-sidebar-primary hover:bg-sidebar-primary/15 hover:text-sidebar-primary",
                  )}
                  style={{ paddingInlineStart: depth * INDENT + 24 }}
                >
                  <FileText className="size-4 shrink-0 stroke-[1.5]" />
                  <span className="grid min-w-0">
                    <span className="truncate" dir="auto">{n.title || "بلا عنوان"}</span>
                    {path && <span className="truncate text-[11px] text-muted-foreground" dir="auto">{path}</span>}
                  </span>
                </Link>
              )}
            </div>
          </ContextMenuTrigger>
          <ContextMenuContent className="w-52">
            <ContextMenuItem onSelect={() => setRenaming(item)}>
              <Pencil /> إعادة التسمية <ContextMenuShortcut>F2</ContextMenuShortcut>
            </ContextMenuItem>
            <ContextMenuItem onSelect={() => setMoving(item)}>
              <FolderInput /> نقل إلى…
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem variant="destructive" onSelect={() => setDeleting(item)}>
              <Trash2 /> حذف الملاحظة
            </ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </li>
    );
  }

  const top = children(folders, notes, null, sort);
  const q = filter.trim().toLowerCase();
  const matches = q ? notes.filter((n) => (n.title || "بلا عنوان").toLowerCase().includes(q)) : [];
  const pathOf = (folderId: string | null) => ancestors(folders, folderId).map((f) => f.name).join(" / ");

  const deletingFolder = deleting?.kind === "folder" ? folders.find((f) => f.id === deleting.id) : undefined;
  const deletingNote = deleting?.kind === "note" ? notes.find((n) => n.id === deleting.id) : undefined;
  const impact = deletingFolder ? deleteImpact(folders, notes, deletingFolder.id) : null;

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col bg-sidebar text-[13.5px] duration-200 animate-in fade-in-0 slide-in-from-left-2"
      dir="rtl"
      aria-label="مستكشف الملاحظات"
      role="region"
    >
      <div className="flex items-center gap-1 px-2 pt-2 pb-1 md:ps-12">
        <ToolButton icon={ArrowRight} label="رجوع" onClick={onClose} />
        <Link href="/notes" className="flex-1 truncate rounded-md px-1 text-sm font-bold hover:text-sidebar-primary">
          ملاحظاتي
        </Link>
      </div>

      <div className="flex items-center gap-0.5 border-b border-sidebar-border px-2 pb-2">
        <ToolButton icon={FilePlus2} label="ملاحظة جديدة" onClick={() => newNote(here)} />
        <ToolButton icon={FolderPlus} label="مجلد جديد" onClick={() => newFolder(here)} />
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="الترتيب" className="text-muted-foreground hover:text-foreground">
                  <ArrowUpDown />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>الترتيب</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="start" className="w-44">
            <DropdownMenuLabel>ترتيب الملاحظات</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={sort} onValueChange={(v) => setSort(v as SortBy)}>
              <DropdownMenuRadioItem value="name">بالاسم (أ ← ي)</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="updated">آخر تعديل</DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        <ToolButton icon={ChevronsDownUp} label="طيّ الكل" onClick={() => setOpenIds([])} />
      </div>

      <label className="mx-2 mt-2 mb-1 flex items-center gap-2 rounded-md border border-sidebar-border bg-background/60 px-2 focus-within:ring-2 focus-within:ring-sidebar-ring">
        <Search className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setFilter("")}
          placeholder="تصفية الملاحظات…"
          aria-label="تصفية الملاحظات"
          className="h-7 min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted-foreground"
        />
      </label>

      <div
        className={cn(
          "min-h-0 flex-1 overflow-y-auto px-1.5 py-1",
          dropTarget === null && "bg-sidebar-primary/5 ring-1 ring-sidebar-primary/40 ring-inset",
        )}
        onDragOver={(e) => {
          if (!canDrop(dragging.current, null)) return;
          e.preventDefault();
          setDropTarget(null);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropTarget(undefined);
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (dragging.current) move(dragging.current, null);
          setDropTarget(undefined);
        }}
      >
        {q ? (
          matches.length ? (
            <ul>{matches.map((n) => renderNote(n, 0, pathOf(n.folderId)))}</ul>
          ) : (
            <p className="px-2 py-3 text-xs text-muted-foreground">لا ملاحظة بهذا الاسم.</p>
          )
        ) : top.folders.length || top.notes.length ? (
          <ul>
            {top.folders.map((f) => renderFolder(f, 0))}
            {top.notes.map((n) => renderNote(n, 0))}
          </ul>
        ) : (
          <p className="px-2 py-3 text-xs leading-6 text-muted-foreground">
            لا ملاحظات بعد. أنشئ ملاحظة أو مجلدًا من الأزرار أعلاه.
          </p>
        )}
      </div>

      <div className="flex items-center justify-between border-t border-sidebar-border px-3 py-2 text-[11.5px] text-muted-foreground">
        <span>
          {fmt(notes.length)} ملاحظة · {fmt(folders.length)} مجلد
        </span>
        <span className="hidden md:inline">اسحب للنقل · زر الفأرة الأيمن للخيارات</span>
      </div>

      <MoveDialog
        item={moving}
        folders={folders}
        notes={notes}
        canDrop={canDrop}
        onClose={() => setMoving(null)}
        onMove={(item, target) => {
          setMoving(null);
          move(item, target);
        }}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deletingFolder ? `حذف المجلد «${deletingFolder.name}»؟` : `حذف «${deletingNote?.title || "بلا عنوان"}»؟`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {impact
                ? impact.notes || impact.folders
                  ? `سيُحذف نهائيًا مع ${fmt(impact.notes)} ملاحظة و${fmt(impact.folders)} مجلد فرعي بداخله. لا يمكن التراجع.`
                  : "المجلد فارغ. سيُحذف نهائيًا."
                : "ستُحذف الملاحظة نهائيًا. لا يمكن التراجع."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => deleting && remove(deleting)}>
              حذف نهائيًا
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ToolButton({ icon: Icon, label, onClick }: { icon: LucideIcon; label: string; onClick: () => void }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} className="text-muted-foreground hover:text-foreground">
          <Icon className="stroke-[1.6]" />
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function RenameInput({
  icon: Icon,
  value,
  onDone,
  onCancel,
}: {
  icon: LucideIcon;
  value: string;
  onDone: (v: string) => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState(value);
  const done = useRef(false);
  const finish = (fn: () => void) => {
    if (done.current) return;
    done.current = true;
    fn();
  };
  return (
    <span className="flex min-w-0 flex-1 items-center gap-1.5 ps-5">
      <Icon className="size-4 shrink-0 stroke-[1.5] text-muted-foreground" />
      <input
        autoFocus
        value={v}
        onChange={(e) => setV(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") finish(() => onDone(v));
          if (e.key === "Escape") finish(onCancel);
        }}
        onBlur={() => finish(() => onDone(v))}
        aria-label="الاسم الجديد"
        dir="auto"
        className="h-6 min-w-0 flex-1 rounded-sm border border-sidebar-ring bg-background px-1.5 outline-none"
      />
    </span>
  );
}

function MoveDialog({
  item,
  folders,
  notes,
  canDrop,
  onClose,
  onMove,
}: {
  item: Item | null;
  folders: FolderRow[];
  notes: NoteRow[];
  canDrop: (item: Item | null, target: string | null) => boolean;
  onClose: () => void;
  onMove: (item: Item, target: string | null) => void;
}) {
  const name =
    item?.kind === "folder" ? folders.find((f) => f.id === item.id)?.name : notes.find((n) => n.id === item?.id)?.title;
  const targets = folders
    .filter((f) => canDrop(item, f.id))
    .map((f) => ({ id: f.id, path: ancestors(folders, f.id).map((a) => a.name).join(" / ") }))
    .sort((a, b) => a.path.localeCompare(b.path, "ar"));
  return (
    <CommandDialog
      open={!!item}
      onOpenChange={(o) => !o && onClose()}
      title={`نقل «${name || "بلا عنوان"}»`}
      description="اختر المجلد الذي تنقل إليه"
    >
      <Command dir="rtl">
        <CommandInput placeholder={`نقل «${name || "بلا عنوان"}» إلى…`} />
        <CommandList>
          <CommandEmpty>لا مجلد بهذا الاسم.</CommandEmpty>
          <CommandGroup>
            {item && canDrop(item, null) && (
              <CommandItem value="المستوى الأعلى" onSelect={() => onMove(item, null)}>
                <FolderOpen /> المستوى الأعلى
              </CommandItem>
            )}
            {targets.map((t) => (
              <CommandItem key={t.id} value={t.path} onSelect={() => item && onMove(item, t.id)}>
                <Folder /> <span dir="auto">{t.path}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </Command>
    </CommandDialog>
  );
}
