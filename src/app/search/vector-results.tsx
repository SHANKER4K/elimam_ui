"use client";

import { Clock, Search } from "lucide-react";
import { ErrorCard } from "@/components/error-card";
import { IsnadButton } from "@/components/isnad-tree";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { HADITH_BOOK_NAMES, TAFSIR_BOOK_NAMES } from "@/lib/citation";
import { countOf } from "@/lib/format";
import { cardIsnad } from "@/lib/isnad";
import { hitToCitation } from "@/lib/notes";
import { cn } from "@/lib/utils";
import { COLLECTION_LABELS, DISPLAY_FIELDS, type Collection } from "@/lib/vector-search-config";

export interface VectorHit {
  collection: Collection;
  score?: number;
  reranker_score?: number;
  payload?: Record<string, unknown>;
  [key: string]: unknown;
}

/** The hit's id as the backend cites it: the seeded ids of `books` repeat, so its point id is added. */
function corpusId(hit: VectorHit): string {
  const { refId } = hitToCitation(hit.collection, hit.payload ?? {});
  return hit.collection === "books" ? `${refId}@${hit.id}` : refId;
}

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function metadataRows(collection: Collection, payload: Record<string, unknown>) {
  return DISPLAY_FIELDS[collection]
    .filter((f) => payload[f.key] !== undefined && payload[f.key] !== null)
    .map((f) => {
      const value = formatValue(payload[f.key]);
      const names = f.key === "book" ? HADITH_BOOK_NAMES : f.key === "tafsir_book" ? TAFSIR_BOOK_NAMES : {};
      return { ...f, value: names[value] ?? value };
    });
}

function sourceUrl(collection: Collection, payload: Record<string, unknown>): string | undefined {
  if (collection === "quran" || collection === "tafsir") {
    return payload.surah_number && payload.ayah_number
      ? `https://quran.com/${payload.surah_number}/${payload.ayah_number}`
      : undefined;
  }
  const source = formatValue(payload.source);
  return /^https?:\/\//.test(source) ? source : undefined;
}

export function VectorResults({
  grouped,
  results,
  loading,
  error,
  duration,
  onRetry,
}: {
  /** More than one source in the list: name each one above its results. */
  grouped: boolean;
  results: VectorHit[] | null;
  loading: boolean;
  error: boolean;
  duration: number | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> جارٍ البحث في الأرشيف…
      </p>
    );
  }

  if (error) return <ErrorCard message="تعذّر البحث. أعد المحاولة" action="أعد البحث" onAction={onRetry} />;

  if (!results) return null;

  if (results.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
        <h2 className="flex items-center gap-2 font-medium">
          <Search className="size-5 stroke-[1.5] text-muted-foreground" />
          لا توجد نتائج
        </h2>
        <p className="max-w-70 text-sm text-muted-foreground">
          جرّب كلمات أخرى، أو أضف مصادر من لوحة البحث، أو بدّل طريقة البحث إلى دلالي
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between px-1 text-[13px] font-medium text-muted-foreground">
        <span>{countOf(results.length, "نتيجة مطابقة", "نتيجتان مطابقتان", "نتائج مطابقة")}</span>
        {duration !== null && (
          <span className="flex items-center gap-1.5">
            <Clock className="size-3.5" />
            {(duration / 1000).toFixed(1)} ثانية
          </span>
        )}
      </div>

      <ul className="flex flex-col gap-3">
        {/* ponytail: backend sorts by cross-encoder reranker_score best-first;
            re-sorting client-side by first-stage score scrambles that order. */}
        {results.map((hit, i) => {
          const { collection } = hit;
          const payload = hit.payload ?? {};
          const score = hit.reranker_score ?? hit.score;
          const text = formatValue(payload.text);
          const href = sourceUrl(collection, payload);
          const quote = (
            <p
              className={cn(
                "text-xl leading-9 wrap-anywhere",
                collection === "quran" ? "font-quran" : "font-quote",
                !text && "font-sans text-sm text-muted-foreground",
              )}
            >
              {text || "لا يوجد نص"}
            </p>
          );
          return (
            <li key={`${collection}-${formatValue(payload.ids ?? payload.id)}-${i}`}>
              {grouped && results[i - 1]?.collection !== collection && (
                <h2 className={cn("mb-2 px-1 font-medium", i > 0 && "mt-4")}>{COLLECTION_LABELS[collection]}</h2>
              )}
              <Card className="rounded-2xl">
                <CardContent className="py-2">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block rounded-md outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {quote}
                    </a>
                  ) : (
                    quote
                  )}
                  <div className="mt-5 flex flex-wrap gap-2">
                    {typeof score === "number" && <Meta label="درجة التطابق" value={score.toFixed(2)} />}
                    {metadataRows(collection, payload).map((m) => (
                      <Meta key={m.key} label={m.label} value={m.value} />
                    ))}
                    <IsnadButton isnad={cardIsnad(collection, corpusId(hit), text)} />
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <Badge
      variant="outline"
      className="h-auto max-w-full shrink rounded-lg px-2.5 text-[13px] font-normal whitespace-normal text-muted-foreground"
    >
      <span className="font-medium text-foreground/75">{label}:</span>
      <span className="min-w-0 wrap-anywhere">{value}</span>
    </Badge>
  );
}
