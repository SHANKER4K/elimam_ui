"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { Network } from "lucide-react";
import { ErrorCard } from "@/components/error-card";
import { Button } from "@/components/ui/button";

const Wait = () => <span className="my-3 block text-sm text-muted-foreground">جارٍ رسم الأسانيد…</span>;

// Mermaid is large: it loads with the first tree a reader opens.
const IsnadGraph = dynamic(() => import("./isnad-graph").then((m) => m.IsnadGraph), { ssr: false, loading: Wait });

type Drawing = { source: string; shown: number; total: number; covers: string };

async function load(id: string): Promise<Drawing | null> {
  const r = await fetch(`/api/isnad?ids=${encodeURIComponent(id)}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}

/** The isnad tree of a hadith, by its corpus id ("bukhari:1"). */
export function IsnadTree({ id }: { id: string }) {
  const { data, error, refetch } = useQuery({
    queryKey: ["isnad", id],
    queryFn: () => load(id),
    staleTime: Infinity,
    retry: 1,
  });
  if (error) return <ErrorCard message="تعذّر تحميل الأسانيد" action="أعد المحاولة" onAction={() => void refetch()} />;
  if (data === undefined) return <Wait />;
  if (!data) {
    return <span className="my-3 block text-sm text-muted-foreground">لا توجد أسانيد لهذا الحديث في المصدر.</span>;
  }
  return (
    <IsnadGraph shown={data.shown} total={data.total} covers={data.covers}>
      {data.source}
    </IsnadGraph>
  );
}

/** Opens the tree under the row of buttons it sits in; that row must wrap. */
export function IsnadButton({ id }: { id: string | null }) {
  const [open, setOpen] = useState(false);
  if (!id) return null;
  return (
    <>
      <Button type="button" variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Network data-icon="inline-start" />
        {open ? "إخفاء الأسانيد" : "شجرة الأسانيد"}
      </Button>
      {open && (
        <span className="order-last block w-full min-w-0">
          <IsnadTree id={id} />
        </span>
      )}
    </>
  );
}
