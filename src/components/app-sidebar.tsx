"use client";

import { useEffect } from "react";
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  BookMarked,
  FileText,
  Library,
  Search,
  Heart,
  Info,
  Moon,
  Sun,
  MessageSquare,
  NotebookPen,
  Plus,
} from "lucide-react";
import Logo from "@/assets/logo.png";
import { SidebarProfile } from "@/components/sidebar-profile";
import { openCommandPalette } from "@/components/command-palette";
import { useCreateNote, useNotes } from "@/components/notebook/use-notes";
import type { AppAuthClient } from "@/lib/auth-client";

const navItems = [
  { href: "/", label: "محادثة جديدة", icon: MessageSquare },
  { href: "/quran", label: "القرآن", icon: BookOpen },
  { href: "/hadith", label: "الحديث", icon: BookMarked },
  { href: "/themes", label: "المواضيع", icon: Library },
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
      <SidebarMenuButton asChild isActive={active} tooltip={label}>
        <Link href={href} aria-current={active ? "page" : undefined}>
          <Icon className="size-4 stroke-[1.5]" />
          <span>{label}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function MyNotes({ userId }: { userId: string }) {
  const pathname = usePathname();
  const { data: notes = [] } = useNotes(userId);
  const { create, busy } = useCreateNote();
  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={pathname === "/notes"} tooltip="ملاحظاتي">
              <Link href="/notes">
                <NotebookPen className="size-4 stroke-[1.5]" />
                <span>ملاحظاتي</span>
              </Link>
            </SidebarMenuButton>
            <SidebarMenuAction
              className="right-auto left-1"
              onClick={create}
              disabled={busy}
              aria-label="ملاحظة جديدة"
              title="ملاحظة جديدة"
            >
              <Plus />
            </SidebarMenuAction>
            <SidebarMenuSub className="translate-x-0 border-s border-l-0">
              {notes.map((n) => (
                <SidebarMenuSubItem key={n.id}>
                  <SidebarMenuSubButton
                    asChild
                    isActive={pathname === `/notes/${n.id}`}
                    className="translate-x-0"
                  >
                    <Link href={`/notes/${n.id}`}>
                      <FileText className="stroke-[1.5]" />
                      <span dir="auto">{n.title || "بلا عنوان"}</span>
                    </Link>
                  </SidebarMenuSubButton>
                </SidebarMenuSubItem>
              ))}
            </SidebarMenuSub>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const { setOpenMobile } = useSidebar();
  const { authClient } = useAuth<AppAuthClient>();
  const { data: session } = useSession(authClient);

  // The drawer does not close itself when one of its links navigates.
  useEffect(() => {
    setOpenMobile(false);
  }, [pathname, setOpenMobile]);

  return (
    <Sidebar side="right" collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip="Elimam">
              <Link href="/">
                <Image src={Logo} alt="" width={28} height={28} className="shrink-0 rounded-sm" />
                <span className="grid leading-tight">
                  <span className="font-display text-sm font-bold">Elimam</span>
                  <span className="text-xs text-muted-foreground">مساحة بحث موثّقة</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              variant="outline"
              tooltip="بحث"
              className="bg-background text-muted-foreground"
              onClick={() => {
                setOpenMobile(false);
                openCommandPalette();
              }}
              aria-keyshortcuts="Control+K Meta+K"
            >
              <Search className="size-4 stroke-[1.5]" />
              <span className="flex-1 text-start">بحث في كل شيء…</span>
              <kbd className="rounded border px-1 font-mono text-xs group-data-[collapsible=icon]:hidden" dir="ltr">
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
            <MyNotes userId={session.user.id} />
          </>
        )}
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border">
        <SidebarMenu>
          {secondaryItems.map((item) => (
            <NavItem key={item.href} {...item} />
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              tooltip="تبديل المظهر"
            >
              {/* Swapped by CSS: the server cannot know a "system" theme. */}
              <Sun className="hidden size-4 stroke-[1.5] dark:block" />
              <Moon className="size-4 stroke-[1.5] dark:hidden" />
              <span className="hidden dark:inline">الوضع النهاري</span>
              <span className="dark:hidden">الوضع الليلي</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarTrigger className="w-full justify-start gap-2 text-sm [&_svg]:size-4" />
          </SidebarMenuItem>
          <SidebarProfile />
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

/** Phone header: the sidebar is a drawer there. */
export function MobileTopbar() {
  return (
    <header className="sticky top-0 z-40 flex h-12 shrink-0 items-center gap-2 border-b bg-background px-3 md:hidden">
      <SidebarTrigger />
      <Link href="/" className="flex-1 font-display text-sm font-bold">
        Elimam
      </Link>
      <Button variant="ghost" size="icon-sm" onClick={openCommandPalette} aria-label="بحث">
        <Search className="size-4 stroke-[1.5]" />
      </Button>
    </header>
  );
}
