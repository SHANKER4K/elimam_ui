import Link from "next/link";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { ChatLink } from "@/components/chat-link";
import { Button } from "@/components/ui/button";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

const LINK = "hover:text-foreground transition-colors px-2 py-0.5 rounded-full hover:bg-muted";
const Separator = () => <ChevronLeft className="size-3 shrink-0 text-muted-foreground/50" />;

/** Top of a reader page: these open from a citation, so the way back is the conversation. */
export function ReaderNav({ items }: { items: BreadcrumbItem[] }) {
  return (
    <div className="mb-6">
      <Breadcrumbs items={items} chat />
      <Button asChild variant="ghost" size="sm">
        <ChatLink>
          <ArrowRight data-icon="inline-start" />
          العودة إلى المحادثة
        </ChatLink>
      </Button>
    </div>
  );
}

export function Breadcrumbs({ items, chat = false }: { items: BreadcrumbItem[]; chat?: boolean }) {
  return (
    <nav aria-label="مسار التنقل" className="mb-4">
      <ol className="flex items-center gap-1 text-sm text-muted-foreground flex-wrap">
        <li>
          <Link href="/" className={LINK}>
            الرئيسية
          </Link>
        </li>
        {chat && (
          <li className="flex items-center gap-1">
            <Separator />
            <ChatLink className={LINK}>المحادثة</ChatLink>
          </li>
        )}
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-1">
            <Separator />
            {item.href ? (
              <Link href={item.href} className={LINK}>
                {item.label}
              </Link>
            ) : (
              <span className="text-foreground font-medium px-2 py-0.5">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
