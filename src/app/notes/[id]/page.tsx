import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { noteLinks, notes } from "@/db/schema";
import { noteMarkdown } from "@/lib/notes";
import { UUID_RE, currentUserId } from "@/lib/notes-server";
import { NoteEditor } from "@/components/notebook/notebook";

export const metadata: Metadata = { title: "ملاحظة", robots: { index: false } };

export default async function NotePage({ params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUserId();
  if (!userId) redirect("/auth/sign-in");
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const [note] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, userId)));
  if (!note) notFound();
  const backlinks = await db
    .select({ id: notes.id, title: notes.title })
    .from(noteLinks)
    .innerJoin(notes, eq(notes.id, noteLinks.fromNoteId))
    .where(and(eq(noteLinks.toNoteId, id), eq(notes.userId, userId)));

  // key: remount the editor when navigating between notes via [[links]]
  return (
    <NoteEditor
      key={note.id}
      noteId={note.id}
      initialTitle={note.title}
      initialMd={noteMarkdown(note.doc)}
      backlinks={backlinks}
    />
  );
}
