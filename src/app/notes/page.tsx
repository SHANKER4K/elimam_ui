import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { currentUserId } from "@/lib/notes-server";
import { NewNoteButton } from "@/components/notebook/notebook";

export const metadata: Metadata = { title: "ملاحظاتي", robots: { index: false } };

export default async function NotesPage() {
  const userId = await currentUserId();
  if (!userId) redirect("/auth/sign-in");
  const rows = await db
    .select({ id: notes.id, title: notes.title, updatedAt: notes.updatedAt })
    .from(notes)
    .where(eq(notes.userId, userId))
    .orderBy(desc(notes.updatedAt));

  return (
    <main className="mx-auto w-full max-w-(--measure) px-6 py-16" dir="rtl">
      <div className="mb-8 flex items-center justify-between gap-4">
        <h1 className="text-[2rem] leading-tight font-bold">ملاحظاتي</h1>
        <NewNoteButton />
      </div>
      {rows.length === 0 ? (
        <p className="leading-8 text-muted-foreground">
          لا ملاحظات بعد. الملاحظة نصّ Markdown: اكتب <kbd>#</kbd> لعنوان، و<kbd>/آية</kbd> أو <kbd>/حديث</kbd> لإدراج مصدر، و<kbd>[[</kbd> للربط بملاحظة أخرى.
        </p>
      ) : (
        <>
          <h2 className="mb-1 px-2 text-xs font-bold text-muted-foreground">آخر ما عدّلت</h2>
          <ul>
            {rows.map((n) => (
              <li key={n.id}>
                <Link
                  href={`/notes/${n.id}`}
                  className="flex items-baseline justify-between gap-4 rounded-md px-2 py-1.5 hover:bg-accent"
                >
                  <span className="truncate" dir="auto">{n.title || "بلا عنوان"}</span>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={n.updatedAt.toISOString()}>
                    {n.updatedAt.toLocaleDateString("ar-EG", { day: "numeric", month: "short", year: "numeric" })}
                  </time>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}
