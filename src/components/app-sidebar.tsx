"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { useAuth, useSession } from "@better-auth-ui/react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  BookMarked,
  Library,
  Search,
  TextSearch,
  Heart,
  Info,
  Moon,
  Sun,
  MessageSquare,
  NotebookPen,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import Logo from "@/assets/logo.png";
import { SidebarProfile } from "@/components/sidebar-profile";
import { openCommandPalette } from "@/components/command-palette";
import { useCreateNote } from "@/components/notebook/use-notes";
import { NotesExplorer } from "@/components/notebook/notes-explorer";
import type { AppAuthClient } from "@/lib/auth-client";

const navItems = [
  { href: "/", label: "محادثة جديدة", icon: MessageSquare },
  { href: "/quran", label: "القرآن", icon: BookOpen },
  { href: "/hadith", label: "الحديث", icon: BookMarked },
  { href: "/themes", label: "المواضيع", icon: Library },
  { href: "/search", label: "البحث المتقدم", icon: TextSearch },
];

const secondaryItems = [
  { href: "/favorites", label: "المفضلة", icon: Heart },
  { href: "/about", label: "عن المنصة", icon: Info },
];

function NavItem({ href, label, icon: Icon }: (typeof navItems)[number]) {
  const pathname = usePathname();
  const active = pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={active}>
        <Link href={href} aria-current={active ? "page" : undefined}>
          <Icon className="size-4 stroke-[1.5]" />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function MyNotes({ onOpen }: { onOpen: () => void }) {
  const pathname = usePathname();
  const { create, busy } = useCreateNote();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpen} isActive={pathname.startsWith("/notes")}>
              <NotebookPen className="size-4 stroke-[1.5]" />
              <span>ملاحظاتي</span>
            </SidebarMenuButton>
            <SidebarMenuAction
              onClick={() => create()}
              disabled={busy}
              aria-label="ملاحظة جديدة"
              title="ملاحظة جديدة"
            >
              <Plus />
            </SidebarMenuAction>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

// While one of these is up, the pointer is expected to be away from the peeking sidebar.
const HOLDS_PEEK =
  "[role=menu], [role=dialog], [role=alertdialog], [data-slot=sidebar-container] input:focus";

/** Hovering the button shows the closed sidebar over the page until the pointer leaves both. */
function usePeek(pinned: boolean) {
  const [peek, setPeek] = useState(false);
  useEffect(() => {
    if (!peek || pinned) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cancel = () => {
      clearTimeout(timer);
      timer = undefined;
    };
    const onPointer = (e: PointerEvent) => {
      const inside = (e.target as Element).closest("[data-slot=sidebar-container], [data-sidebar-toggle]");
      if (inside || document.querySelector(HOLDS_PEEK)) cancel();
      else timer ??= setTimeout(() => setPeek(false), 150);
    };
    const root = document.documentElement;
    root.addEventListener("pointermove", onPointer);
    root.addEventListener("pointerleave", onPointer);
    return () => {
      cancel();
      root.removeEventListener("pointermove", onPointer);
      root.removeEventListener("pointerleave", onPointer);
    };
  }, [peek, pinned]);
  return [peek && !pinned, setPeek] as const;
}

export function AppSidebar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { open, setOpenMobile } = useSidebar();
  const [peek, setPeek] = usePeek(open);
  // The notes explorer is drawn over the sidebar; it starts open on note pages.
  const [explorer, setExplorer] = useState(() => pathname.startsWith("/notes"));
  const { authClient } = useAuth<AppAuthClient>();
  const { data: session } = useSession(authClient);

  // The drawer does not close itself when one of its links navigates.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  return (
    <>
    <SidebarTrigger
      data-sidebar-toggle=""
      aria-label="الشريط الجانبي"
      aria-expanded={open}
      className="fixed start-2 top-2 z-40 hidden md:inline-flex"
      onPointerEnter={(e) => e.pointerType === "mouse" && setPeek(true)}
      onClick={() => setPeek(false)}
    />
    <Sidebar
      side="right"
      inert={!open && !peek}
      className={cn("z-30", peek && "shadow-lg group-data-[collapsible=offcanvas]:right-0!")}
    >
      <SidebarHeader>
        <SidebarMenu>
          {/* room for the button above */}
          <SidebarMenuItem className="md:ps-10">
            <SidebarMenuButton asChild size="lg">
              <Link href="/">
                <Image src={Logo} alt="" width={28} height={28} className="shrink-0 rounded-sm" />
                <span className="grid leading-tight">
                  <span className="text-sm font-bold">Elimam</span>
                  <span className="text-xs text-muted-foreground">مساحة بحث موثّقة</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              variant="outline"
              className="bg-background text-muted-foreground"
              onClick={() => {
                setOpenMobile(false);
                setPeek(false);
                openCommandPalette();
              }}
              aria-keyshortcuts="Control+K Meta+K"
            >
              <Search className="size-4 stroke-[1.5]" />
              <span className="flex-1 text-start">بحث في كل شيء…</span>
              <kbd className="rounded border px-1 font-mono text-xs" dir="ltr">
                ⌘K
              </kbd>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <NavItem key={item.href} {...item} />
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {session?.user && (
          <>
            <SidebarSeparator />
            <MyNotes onOpen={() => setExplorer(true)} />
          </>
        )}
      </SidebarContent>

      {explorer && session?.user && (
        <NotesExplorer userId={session.user.id} onClose={() => setExplorer(false)} />
      )}

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          {secondaryItems.map((item) => (
            <NavItem key={item.href} {...item} />
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
            >
              {/* Swapped by CSS: the server cannot know a "system" theme. */}
              <Sun className="hidden size-4 stroke-[1.5] dark:block" />
              <Moon className="size-4 stroke-[1.5] dark:hidden" />
              <span className="hidden dark:inline">الوضع النهاري</span>
              <span className="dark:hidden">الوضع الليلي</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarProfile />
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
    </>
  );
}

/** Phone header: the sidebar is a drawer there. */
export function MobileTopbar() {
  return (
    <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 md:hidden">
      <SidebarTrigger />
      <Link href="/" className="flex-1 text-sm font-bold">
        Elimam
      </Link>
      <Button variant="ghost" size="icon-sm" onClick={openCommandPalette} aria-label="بحث">
        <Search className="size-4 stroke-[1.5]" />
      </Button>
    </header>
  );
}
