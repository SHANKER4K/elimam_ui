"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useSession } from "@better-auth-ui/react";
import { FileText, Search, Sparkles } from "lucide-react";

import type { AppAuthClient } from "@/lib/auth-client";
import { matchPages } from "@/lib/palette";
import { useNotes } from "@/components/notebook/use-notes";
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const OPEN_EVENT = "elimam:palette";

/** Open the palette from anywhere, including the drawer that is about to unmount. */
export const openCommandPalette = () => window.dispatchEvent(new Event(OPEN_EVENT));

export function CommandPalette() {
  const router = useRouter();
  const { authClient } = useAuth<AppAuthClient>();
  const { data: session } = useSession(authClient);
  const userId = session?.user.id;
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const q = query.trim();
  // ponytail: one request per keystroke while open (10 rows); debounce if it shows up in logs.
  const { data = [] } = useNotes(userId, q, open);
  const notes = userId ? data.slice(0, q ? 10 : 5) : [];
  const pages = matchPages(q, !!userId);

  // Notes arrive after typing, so pick the first item ourselves: Enter must not
  // stay on "search by meaning" once a matching page or note is listed above it.
  const first = pages[0]?.href ?? (notes[0] ? `/notes/${notes[0].id}` : "meaning");
  const [selected, setSelected] = useState(first);
  const [lastFirst, setLastFirst] = useState(first);
  if (first !== lastFirst) {
    setLastFirst(first);
    setSelected(first);
  }

  function change(next: boolean) {
    setOpen(next);
    if (!next) setQuery("");
  }
  function go(href: string) {
    change(false);
    router.push(href);
  }

  useEffect(() => {
    const show = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => {
      // e.code too: on an Arabic layout the K key types "ن".
      if (!(e.metaKey || e.ctrlKey) || (e.code !== "KeyK" && e.key.toLowerCase() !== "k")) return;
      if (e.defaultPrevented) return; // the note editor uses it for links
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener(OPEN_EVENT, show);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent showCloseButton={false} className="top-1/4 translate-y-0 overflow-hidden p-0">
        <DialogTitle className="sr-only">بحث</DialogTitle>
        <DialogDescription className="sr-only">
          انتقل إلى صفحة أو ملاحظة، أو ابحث بالمعنى
        </DialogDescription>
        <Command shouldFilter={false} value={selected} onValueChange={setSelected} label="بحث">
          <CommandInput value={query} onValueChange={setQuery} placeholder="بحث في كل شيء…" />
          <CommandList>
            {pages.length > 0 && (
              <CommandGroup heading="الصفحات">
                {pages.map((p) => (
                  <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}>
                    <FileText />
                    {p.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {notes.length > 0 && (
              <CommandGroup heading="ملاحظاتي">
                {notes.map((n) => (
                  <CommandItem key={n.id} value={`/notes/${n.id}`} onSelect={() => go(`/notes/${n.id}`)}>
                    <FileText />
                    <span className="truncate" dir="auto">{n.title || "بلا عنوان"}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {q ? (
              <CommandGroup heading="المتن">
                <CommandItem value="meaning" onSelect={() => go(`/search?q=${encodeURIComponent(q)}`)}>
                  <Sparkles />
                  <span className="truncate">ابحث بالمعنى عن «{q}»</span>
                </CommandItem>
              </CommandGroup>
            ) : (
              <p className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
                <Search className="size-3.5" /> اكتب للبحث بالمعنى في المتن
              </p>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
