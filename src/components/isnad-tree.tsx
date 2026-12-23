"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { Network } from "lucide-react";
import { ErrorCard } from "@/components/error-card";
import { Button } from "@/components/ui/button";
import type { Isnad } from "@/lib/isnad";

const Wait = () => <span className="my-3 block text-sm text-muted-foreground">جارٍ رسم الأسانيد…</span>;

// Mermaid is large: it loads with the first tree a reader opens.
const IsnadGraph = dynamic(() => import("./isnad-graph").then((m) => m.IsnadGraph), { ssr: false, loading: Wait });

type Drawing = { source: string; shown: number; total: number; covers?: string; read?: string };

async function load({ id, of }: Isnad): Promise<Drawing | null> {
  const r = await fetch(`/api/isnad?${new URLSearchParams({ ids: id, ...(of && { of }) })}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** The isnad tree of a hadith, an athar or a report in a tafsir or a book. */
export function IsnadTree({ isnad }: { isnad: Isnad }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["isnad", isnad],
    queryFn: () => load(isnad),
    staleTime: Infinity,
    retry: 1,
  });
  if (error) return <ErrorCard message="تعذّر تحميل الأسانيد" action="أعد المحاولة" onAction={() => void refetch()} />;
  if (data === undefined) return <Wait />;
  if (!data) {
    return <span className="my-3 block text-sm text-muted-foreground">لم نجد سندًا في هذا النص.</span>;
  }
  return (
    <IsnadGraph shown={data.shown} total={data.total} covers={data.covers} read={data.read}>
      {data.source}
    </IsnadGraph>
  );
}

/** Opens the tree under the row of buttons it sits in; that row must wrap. */
export function IsnadButton({ isnad }: { isnad: Isnad | null }) {
  const [open, setOpen] = useState(false);
  if (!isnad) return null;
  return (
    <>
      <Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Network data-icon="inline-start" />
        {open ? "إخفاء الأسانيد" : "شجرة الأسانيد"}
      </Button>
      {open && (
        <span className="order-last block w-full min-w-0">
          <IsnadTree isnad={isnad} />
        </span>
      )}
    </>
  );
}
