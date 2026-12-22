import { publishedArticles } from "@/lib/articles";
import { ArticleList } from "../article-list";

export const metadata = { title: "بحوث ومقالات الناس", robots: { index: false } };
export const dynamic = "force-dynamic"; // a note shows up as soon as it is published

export default async function PeoplePage() {
  const articles = await publishedArticles();
  if (articles.length === 0) {
    return <p className="py-10 text-center text-muted-foreground">لم ينشر أحد شيئًا بعد</p>;
  }
  return <ArticleList articles={articles} />;
}
