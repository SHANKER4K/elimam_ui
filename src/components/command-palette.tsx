"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useSession } from "@better-auth-ui/react";
import { useQuery } from "@tanstack/react-query";
import { FileText, LibraryBig, Search, Sparkles, SquareArrowOutUpLeft } from "lucide-react";

import type { AppAuthClient } from "@/lib/auth-client";
import { askImam } from "@/lib/ask";
import { fold, matchPages } from "@/lib/palette";
import { COLLECTION_LABELS } from "@/lib/vector-search-config";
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
  DialogClose,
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
  const { data: allThemes = [] } = useQuery({
    queryKey: ["theme-names"],
    enabled: open,
    staleTime: Infinity,
    queryFn: async () => {
      const r = await fetch("/api/themes");
      if (!r.ok) throw new Error(`themes ${r.status}`);
      return (await r.json()) as { slug: string; nameAr: string }[];
    },
  });
  const themes = q ? allThemes.filter((t) => fold(t.nameAr).includes(fold(q))).slice(0, 3) : [];

  // Asking comes first, except when the query names a page: "القرآن" + Enter opens it.
  const exact = q ? pages.find((p) => fold(p.label) === fold(q)) : undefined;
  const first = exact?.href ?? (q ? "ask" : (pages[0]?.href ?? ""));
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
    // Already there: a late push to "/" would replace the URL of a chat that just started.
    if (href !== window.location.pathname) router.push(href);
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
      <DialogContent
        showCloseButton={false}
        className="top-4 translate-y-0 gap-0 overflow-hidden rounded-xl p-0 sm:top-18 sm:max-w-150"
      >
        <DialogTitle className="sr-only">بحث وأوامر</DialogTitle>
        <DialogDescription className="sr-only">
          اسأل الإمام، أو ابحث في المكتبة، أو انتقل إلى صفحة أو ملاحظة
        </DialogDescription>
        <Command shouldFilter={false} value={selected} onValueChange={setSelected} label="بحث وأوامر" className="p-0">
          <div className="flex items-center border-b px-2 py-1.5">
            <div className="flex-1 **:data-[slot=input-group]:border-0 **:data-[slot=input-group]:bg-transparent **:data-[slot=input-group]:ring-0!">
              <CommandInput
                value={query}
                onValueChange={setQuery}
                placeholder="ابحث في المكتبة أو اكتب أمرًا"
                className="text-base"
              />
            </div>
            <DialogClose className="me-1 rounded border px-1.5 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
              <span className="sr-only">إغلاق</span>
              <kbd dir="ltr" aria-hidden>Esc</kbd>
            </DialogClose>
          </div>
          <CommandList className="max-h-[min(24rem,70svh)] p-0.5">
            {q && (
              <CommandGroup heading="اسأل">
                <CommandItem
                  value="ask"
                  onSelect={() => {
                    go("/"); // first: on "/" asking puts the new chat in the URL at once
                    askImam(q);
                  }}
                >
                  <Sparkles />
                  <span className="truncate">اسأل الإمام: {q}</span>
                </CommandItem>
              </CommandGroup>
            )}
            {q && (
              <CommandGroup heading="ابحث في المكتبة">
                {(["quran", "hadith"] as const).map((c) => (
                  <CommandItem
                    key={c}
                    value={`search:${c}`}
                    onSelect={() => go(`/search?q=${encodeURIComponent(q)}&in=${c}`)}
                  >
                    <Search />
                    <span className="truncate">
                      {q} في {COLLECTION_LABELS[c]}
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {(themes.length > 0 || pages.length > 0) && (
              <CommandGroup heading="انتقل إلى">
                {themes.map((t) => (
                  <CommandItem key={t.slug} value={`/themes/${t.slug}`} onSelect={() => go(`/themes/${t.slug}`)}>
                    <LibraryBig />
                    <span className="truncate">موضوع: {t.nameAr}</span>
                  </CommandItem>
                ))}
                {pages.map((p) => (
                  <CommandItem key={p.href} value={p.href} onSelect={() => go(p.href)}>
                    <SquareArrowOutUpLeft />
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
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
