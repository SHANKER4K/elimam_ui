import Link from "next/link";
import { redirect } from "next/navigation";
import { PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { articlesOf } from "@/lib/articles";
import { currentUserId } from "@/lib/notes-server";
import { ArticleList } from "../article-list";

export const metadata = { title: "منشوراتي", robots: { index: false } };

export default async function MyArticlesPage() {
  const userId = await currentUserId();
  if (!userId) redirect("/auth/sign-in");
  const articles = await articlesOf(userId);
  if (articles.length > 0) return <ArticleList articles={articles} mine />;
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <h2 className="flex items-center gap-2 font-medium">
        <PenLine className="size-5 stroke-[1.5] text-muted-foreground" />
        لم تنشر شيئًا بعد
      </h2>
      <p className="max-w-70 text-sm text-muted-foreground">
        انشر ملاحظة من ملاحظاتك، أو إجابة من محادثة مع الإمام
      </p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button asChild size="sm">
          <Link href="/notes">من ملاحظاتي</Link>
        </Button>
        <Button asChild size="sm" variant="outline">
          <Link href="/">من محادثة</Link>
        </Button>
      </div>
    </div>
  );
}
