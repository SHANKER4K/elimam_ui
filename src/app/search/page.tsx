import type { Metadata } from "next";
import { COLLECTIONS } from "@/lib/vector-search-config";
import { VectorSearchTool } from "./vector-search";

export const metadata: Metadata = {
  title: "البحث",
  robots: { index: false, follow: true },
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; in?: string | string[] }>;
}) {
  // filled in by the ⌘K palette
  const { q, in: source } = await searchParams;
  const initialQuery = typeof q === "string" ? q.slice(0, 1000) : "";
  const initialSource = COLLECTIONS.find((c) => c === source);
  return (
    <VectorSearchTool
      key={`${initialSource}:${initialQuery}`}
      initialQuery={initialQuery}
      initialSource={initialSource}
    />
  );
}
