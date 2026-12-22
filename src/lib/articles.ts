import { and, desc, eq, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { noteCitations, notes, users } from "@/db/schema";
import { excerpt } from "@/lib/notes";

// A published theme is a note whose visibility is "public".
const published = and(eq(notes.visibility, "public"), sql`${users.banned} is not true`);
const NO_NAME = "كاتب بلا اسم"; // never fall back to the email

async function listArticles(where: SQL | undefined) {
  const rows = await db
    .select({
      id: notes.id,
      title: notes.title,
      // enough for two lines without loading every note
      start: sql<string | null>`left(${notes.doc}->>'md', 1500)`,
      author: users.displayName,
      // ponytail: last edit stands in for the publish date; add notes.published_at if that matters
      date: notes.updatedAt,
      citations: db.$count(noteCitations, eq(noteCitations.noteId, notes.id)),
    })
    .from(notes)
    .innerJoin(users, eq(users.id, notes.userId))
    .where(where)
    .orderBy(desc(notes.updatedAt))
    .limit(100); // ponytail: newest 100; page the list past that
  return rows.map(({ start, author, ...row }) => ({
    ...row,
    title: row.title || "بلا عنوان",
    excerpt: excerpt(start ?? ""),
    author: author || NO_NAME,
  }));
}

export type ArticleRow = Awaited<ReturnType<typeof listArticles>>[number];

export const publishedArticles = () => listArticles(published);
export const articlesOf = (userId: string) =>
  listArticles(and(eq(notes.visibility, "public"), eq(notes.userId, userId)));

export async function getArticle(id: string) {
  const [row] = await db
    .select({ id: notes.id, title: notes.title, doc: notes.doc, author: users.displayName, date: notes.updatedAt })
    .from(notes)
    .innerJoin(users, eq(users.id, notes.userId))
    .where(and(eq(notes.id, id), published));
  return row ? { ...row, title: row.title || "بلا عنوان", author: row.author || NO_NAME } : null;
}
