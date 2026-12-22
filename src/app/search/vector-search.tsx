"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Search } from "lucide-react";
import { ChatLink } from "@/components/chat-link";
import { Button } from "@/components/ui/button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { useSidebar } from "@/components/ui/sidebar";
import {
  COLLECTIONS,
  COLLECTION_LABELS,
  buildFiltersPayload,
  type Collection,
} from "@/lib/vector-search-config";
import { extractSearchError } from "@/lib/search-error";
import { cn } from "@/lib/utils";
import type { Method } from "./advanced-search-filters";
import { VectorResults, type VectorHit } from "./vector-results";

// carries the book and author lists, which the search itself does not need
const AdvancedSearchFilters = dynamic(
  () => import("./advanced-search-filters").then((m) => m.AdvancedSearchFilters),
  { ssr: false },
);

async function searchOne(collection: Collection, body: object, signal: AbortSignal): Promise<VectorHit[]> {
  const response = await fetch("/api/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, collection }),
    signal,
  });
  const data = await response.json();
  const rows: unknown[] = Array.isArray(data.results) ? data.results : [];
  const first = rows[0];
  // Legacy backends answered 200 with [{ error }] instead of a status code.
  if (first !== null && typeof first === "object" && "error" in first && !("payload" in first)) {
    throw new Error(extractSearchError(rows, response.status));
  }
  if (!response.ok) throw new Error(extractSearchError(data, response.status));
  return (rows as VectorHit[]).map((hit) => ({ ...hit, collection }));
}

export function VectorSearchTool({
  initialQuery = "",
  initialSource = "quran",
}: {
  initialQuery?: string;
  initialSource?: Collection;
}) {
  const { state: sidebar } = useSidebar();
  const [method, setMethod] = useState<Method>("sparse");
  const [picked, setPicked] = useState<Collection[]>([initialSource]);
  const [query, setQuery] = useState(initialQuery);
  const [topK, setTopK] = useState(10);
  const [pool, setPool] = useState(20);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [results, setResults] = useState<VectorHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [duration, setDuration] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // filters belong to one source; with several picked there is nothing they all share
  const single = picked.length === 1 ? picked[0] : null;

  async function run() {
    if (!query.trim()) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError(false);
    const start = performance.now();
    try {
      const lists = await Promise.all(
        picked.map((collection) =>
          searchOne(
            collection,
            {
              method,
              query_text: query,
              top_k: topK,
              pool,
              filters: single ? buildFiltersPayload(single, filters) : {},
            },
            controller.signal,
          ),
        ),
      );
      // Scores of different sources do not compare, so each keeps its own ranking.
      setResults(lists.flat());
      setDuration(performance.now() - start);
    } catch (e) {
      if (controller.signal.aborted) return;
      console.error("search failed", e);
      setError(true);
      setResults(null);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  // Arriving from the ⌘K palette with a question: answer it straight away.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (initialQuery) void run();
    return () => abortRef.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(collection: Collection) {
    setFilters({});
    setPicked((cur) => {
      if (!cur.includes(collection)) return COLLECTIONS.filter((c) => c === collection || cur.includes(c));
      return cur.length > 1 ? cur.filter((c) => c !== collection) : cur; // never none
    });
  }

  return (
    <div className="flex flex-1 flex-col md:h-svh md:flex-none md:flex-row">
      <form
        role="search"
        aria-label="البحث"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
        className={cn(
          "flex shrink-0 flex-col gap-4 border-b bg-sidebar p-3 text-sm md:w-68 md:overflow-y-auto md:border-b-0",
          // closed sidebar: run under the floating button instead of leaving a white strip
          sidebar === "collapsed" && "md:-ms-12 md:w-80 md:ps-15",
        )}
      >
        <div className="flex items-center gap-2">
          <Button asChild variant="ghost" size="icon-sm" className="text-muted-foreground">
            <ChatLink aria-label="رجوع" title="رجوع">
              <ArrowRight />
            </ChatLink>
          </Button>
          <h1 className="text-base font-medium">البحث</h1>
        </div>

        <InputGroup className="bg-background shadow-none">
          <InputGroupInput
            type="search"
            enterKeyHint="search"
            aria-label="ما الذي تبحث عنه؟"
            placeholder="بحث"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="default" size="icon-xs" className="size-7" aria-label="ابحث">
              <Search />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>

        <div role="group" aria-labelledby="sources-label">
          <span id="sources-label" className="text-[13px] font-medium text-muted-foreground">
            ابحث في
          </span>
          <div className="mt-1 grid grid-cols-2 gap-0.5 md:grid-cols-1">
            {COLLECTIONS.map((c) => {
              const on = picked.includes(c);
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(c)}
                  className={cn(
                    "flex h-8 items-center justify-between rounded-md px-2 text-start outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring",
                    on && "bg-sidebar-accent font-medium",
                  )}
                >
                  {COLLECTION_LABELS[c]}
                  {on && <Check className="size-4 text-primary" />}
                </button>
              );
            })}
          </div>
        </div>

        <AdvancedSearchFilters
          collection={single}
          filters={filters}
          method={method}
          pool={pool}
          topK={topK}
          onFiltersChange={setFilters}
          onMethodChange={setMethod}
          onPoolChange={setPool}
          onTopKChange={setTopK}
        />
      </form>

      <main className="min-w-0 flex-1 md:overflow-y-auto">
        <div className="mx-auto w-full max-w-3xl px-4 py-8" aria-live="polite">
          <VectorResults
            grouped={(results?.length ?? 0) > 0 && new Set(results?.map((r) => r.collection)).size > 1}
            results={results}
            loading={loading}
            error={error}
            duration={duration}
            onRetry={run}
          />
        </div>
      </main>
    </div>
  );
}
