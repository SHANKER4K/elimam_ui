import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleBody } from "@/components/article-body";
import { getArticle } from "@/lib/articles";
import { describeCitation } from "@/lib/citation";
import { formatDate } from "@/lib/format";
import { CITE_TAG_RE, excerpt, noteMarkdown, readAttrs, unlinkNotes } from "@/lib/notes";
import { UUID_RE } from "@/lib/notes-server";
import { truncate } from "@/lib/seo";

type Props = { params: Promise<{ id: string }> };

// A private note answers exactly like one that does not exist.
async function load(params: Props["params"]) {
  const { id } = await params;
  const article = UUID_RE.test(id) ? await getArticle(id) : null;
  if (!article) notFound();
  return article;
}

export async function generateMetadata({ params }: Props) {
  const article = await load(params);
  return {
    title: truncate(article.title, 70),
    description: excerpt(noteMarkdown(article.doc), 155),
    // written by users and not reviewed
    robots: { index: false },
  };
}

function sources(md: string) {
  const out = new Map<string, string | null>();
  for (const [, kind, attrs] of md.matchAll(CITE_TAG_RE)) {
    const { id, ...rest } = readAttrs(attrs);
    const { source, href } = describeCitation(kind, id, rest);
    if (source) out.set(source, href);
  }
  return [...out];
}

export default async function ArticlePage({ params }: Props) {
  const article = await load(params);
  const md = unlinkNotes(noteMarkdown(article.doc));
  const cited = sources(md);

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      <Link href="/themes/people" className="mb-6 inline-block text-sm font-medium hover:text-primary">
        العودة إلى المواضيع
      </Link>
      <article>
        <h1 className="mt-3 mb-2 text-[2rem] leading-tight font-bold wrap-anywhere" dir="auto">
          {article.title}
        </h1>
        <p className="mb-8 border-b pb-4 text-sm text-muted-foreground">
          {article.author} · <time dateTime={article.date.toISOString()}>{formatDate(article.date)}</time>
        </p>
        <ArticleBody md={md} />
        {cited.length > 0 && (
          <>
            <h2 className="mt-8 mb-2 font-medium">المصادر</h2>
            <ol className="list-decimal ps-5 text-sm leading-loose">
              {cited.map(([source, href]) => (
                <li key={source}>
                  {!href ? (
                    source
                  ) : href.startsWith("http") ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-primary hover:underline">
                      {source}
                    </a>
                  ) : (
                    <Link href={href} className="hover:text-primary hover:underline">
                      {source}
                    </Link>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </article>
    </main>
  );
}
