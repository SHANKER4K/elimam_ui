"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/themes", label: "مواضيع المنصة" },
  { href: "/themes/people", label: "بحوث ومقالات الناس" },
  { href: "/themes/mine", label: "منشوراتي" },
];

/** Links, not a tab widget: each list has its own address and loads on its own. */
export function ThemeTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="أقسام المواضيع" className="mb-6 flex gap-4 overflow-x-auto border-b sm:gap-6">
      {TABS.map(({ href, label }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex h-10 shrink-0 items-center border-b-2 border-transparent px-1 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              active && "border-primary text-foreground",
            )}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AddTheme() {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button className="px-3.5">
          <Plus data-icon="inline-start" /> أضف موضوعًا
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-65">
        <DropdownMenuGroup>
          <DropdownMenuItem asChild>
            <Link href="/notes" className="flex-col items-start gap-0 px-3 py-2">
              <span className="font-medium">من ملاحظاتي</span>
              <span className="text-[13px] text-muted-foreground">اختر ملاحظة وانشرها</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/" className="flex-col items-start gap-0 px-3 py-2">
              <span className="font-medium">من محادثة مع الإمام</span>
              <span className="text-[13px] text-muted-foreground">اسأل ثم انشر الإجابة</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
