import Link from "next/link";
import type { ArticleRow } from "@/lib/articles";
import { countOf, formatDate } from "@/lib/format";

export function ArticleList({ articles, mine = false }: { articles: ArticleRow[]; mine?: boolean }) {
  return (
    <ul className="max-w-3xl divide-y">
      {articles.map((a) => (
        <li key={a.id}>
          <Link
            href={`/themes/articles/${a.id}`}
            className="group block rounded-md py-5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {mine && (
              <span className="inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[13px] font-medium text-primary">
                منشور
              </span>
            )}
            <h2 className="mt-2 mb-1 text-xl font-bold wrap-anywhere group-hover:text-primary" dir="auto">
              {a.title}
            </h2>
            {a.excerpt && <p className="mb-2 line-clamp-2 text-sm text-muted-foreground">{a.excerpt}</p>}
            <p className="text-[13px] text-muted-foreground">
              {[
                !mine && a.author,
                formatDate(a.date),
                a.citations > 0 && countOf(a.citations, "استشهاد", "استشهادان", "استشهادات"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
