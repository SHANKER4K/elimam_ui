"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ExternalLink, Library, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CopyButton } from "./copy-button";
import { GradeBadge } from "./grade-badge";
import { IsnadButton } from "./isnad-tree";
import { describeCitation, type CitationAttrs } from "@/lib/citation";
import { GRADE_CAUTION, citationGrade } from "@/lib/grade";
import { cardIsnad } from "@/lib/isnad";
import { cn } from "@/lib/utils";

export type CitationKind =
  | "quran"
  | "tafsir"
  | "hadith"
  | "book"
  | "books"
  | "athar"
  | "sunnah"
  | "study";

export type CitationProps = CitationAttrs & {
  kind: CitationKind;
  id?: string;
  match?: string;
  grade?: string;
  /** Set inside a note: shows "remove from note". */
  onRemove?: () => void;
  /** Set in an article: a person wrote the tag, so the text is not vouched for as the database's. */
  byAuthor?: boolean;
  children?: ReactNode;
};

function flatten(children: ReactNode): string {
  if (children === null || children === undefined || typeof children === "boolean")
    return "";
  if (typeof children === "string" || typeof children === "number")
    return String(children);
  if (Array.isArray(children)) return children.map(flatten).join("");
  return "";
}

/**
 * The one source card, used in chat answers (from the <quran>, <hadith>, …
 * tags persisted in messages.content) and in notes. Spans only, because the
 * markdown renderer may place it inside a paragraph.
 */
export function CitationCard(props: CitationProps) {
  const { kind, id, match, onRemove, byAuthor } = props;
  const text = flatten(props.children).trim();
  if (!text) return null;

  const { source, href, copySuffix } = describeCitation(kind, id, props);
  const grade = citationGrade(kind, props.grade);
  const caution = grade && GRADE_CAUTION[grade];
  // about a third of the index is ungraded, so that warning stays quiet
  const loud = Boolean(caution) && grade !== "unknown";
  const quran = kind === "quran";

  return (
    <span
      data-slot="citation-card"
      className="my-3 block overflow-hidden rounded-xl border border-border bg-card text-start"
    >
      <span
        className={cn(
          "flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-2 text-[13px] text-muted-foreground",
          loud && "border-(--caution-border) bg-(--caution-bg) text-(--caution-fg)",
        )}
      >
        <span className="inline-flex items-center gap-1 font-medium">
          {loud ? <TriangleAlert className="size-3.5" /> : <Library className="size-3.5" />}
          {byAuthor ? "نصٌّ نقله الكاتب" : "نصٌّ من القاعدة"}
        </span>
        {match === "fuzzy" && <span>تطابق تقريبي</span>}
        <span className="ms-auto">
          {grade ? (
            <GradeBadge grade={grade} raw={props.grade} />
          ) : (
            quran && (
              <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs font-medium text-primary">
                قرآن
              </span>
            )
          )}
        </span>
      </span>

      {source && (
        <span className="block px-4 pt-3 text-[13px] font-medium text-muted-foreground">
          {source}
        </span>
      )}
      <span
        dir="rtl"
        className={cn(
          "block px-4 pt-2 whitespace-pre-wrap text-foreground",
          quran ? "font-quran text-2xl leading-scripture" : "font-quote text-xl leading-10",
        )}
      >
        {quran ? `﴿ ${text} ﴾` : `«${text}»`}
      </span>

      {caution && (
        <span
          className={cn(
            "mx-4 mt-3 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground",
            loud && "rounded-md border border-(--caution-border) bg-(--caution-bg) px-3 py-2 text-(--caution-fg)",
          )}
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          {caution}
        </span>
      )}

      <span className="flex flex-wrap items-center gap-2 p-3">
        <CopyButton
          text={text}
          citationText={copySuffix ? text + copySuffix : undefined}
        />
        {href && (
          <Button asChild variant="secondary" size="sm">
            {href.startsWith("http") ? (
              <a href={href} target="_blank" rel="noopener noreferrer">
                افتح الحديث
                <ExternalLink data-icon="inline-end" />
              </a>
            ) : (
              <Link href={href}>افتح الآية</Link>
            )}
          </Button>
        )}
        <IsnadButton isnad={cardIsnad(kind, id, text)} />
        {onRemove && (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove}>
            <Trash2 data-icon="inline-start" />
            إزالة من الملاحظة
          </Button>
        )}
      </span>
    </span>
  );
}
