import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/db";
import { noteCitations, noteLinks, notes } from "@/db/schema";
import { extractRefs, type NoteDoc } from "@/lib/notes";
import { UUID_RE, currentUserId, folderTarget, notFound, unauthorized } from "@/lib/notes-server";

type Ctx = { params: Promise<{ id: string }> };
const MAX_DOC_BYTES = 1_000_000;

async function own(id: string, userId: string) {
  if (!UUID_RE.test(id)) return null;
  const [row] = await db
    .select()
    .from(notes)
    .where(and(eq(notes.id, id), eq(notes.userId, userId)));
  return row ?? null;
}

// GET — the note plus its backlinks (the caller's notes that [[link]] to it).
export async function GET(_req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const note = await own((await params).id, userId);
  if (!note) return notFound();
  const backlinks = await db
    .select({ id: notes.id, title: notes.title })
    .from(noteLinks)
    .innerJoin(notes, eq(notes.id, noteLinks.fromNoteId))
    .where(and(eq(noteLinks.toNoteId, note.id), eq(notes.userId, userId)));
  return Response.json({ ...note, backlinks });
}

// PATCH { title?, md?, folderId?, visibility? } — autosave and moves. Re-derives the citation/link index from
// the Markdown in the same transaction so backlinks never drift from content.
export async function PATCH(req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const note = await own((await params).id, userId);
  if (!note) return notFound();

  const raw = await req.text();
  if (raw.length > MAX_DOC_BYTES) {
    return Response.json({ message: "Note too large" }, { status: 413 });
  }
  let body: { title?: unknown; md?: unknown; doc?: unknown; folderId?: unknown; visibility?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ message: "Invalid JSON" }, { status: 400 });
  }
  // An editor tab opened before the Markdown switch still sends `doc`; fail so it shows "save failed" instead of dropping the edit.
  if (body.doc !== undefined) return Response.json({ message: "Reload the page" }, { status: 409 });
  if (body.md !== undefined && typeof body.md !== "string") {
    return Response.json({ message: "md must be a string" }, { status: 400 });
  }
  const md = body.md as string | undefined;
  const { visibility } = body;
  if (visibility !== undefined && visibility !== "public" && visibility !== "private") {
    return Response.json({ message: "visibility must be public or private" }, { status: 400 });
  }
  const patch: Partial<typeof notes.$inferInsert> = { updatedAt: new Date() };
  if (visibility) patch.visibility = visibility as "public" | "private";
  if (typeof body.title === "string") patch.title = body.title.slice(0, 500);
  const folderId = await folderTarget(body.folderId, userId);
  if (folderId === false) return Response.json({ message: "Unknown folder" }, { status: 400 });
  if (folderId !== undefined) patch.folderId = folderId;
  if (md !== undefined) {
    // Keep a pre-Markdown note's original blocks, so the conversion can be redone.
    const old = note.doc as unknown[] | NoteDoc;
    const legacy = Array.isArray(old) ? (old.length ? old : undefined) : old?.legacy;
    patch.doc = { md, ...(legacy ? { legacy } : {}) } satisfies NoteDoc;
  }

  await db.transaction(async (tx) => {
    await tx.update(notes).set(patch).where(eq(notes.id, note.id));
    if (md === undefined) return;
    const { citations, links } = extractRefs(md);
    await tx.delete(noteCitations).where(eq(noteCitations.noteId, note.id));
    await tx.delete(noteLinks).where(eq(noteLinks.fromNoteId, note.id));
    if (citations.length) {
      await tx.insert(noteCitations).values(citations.map((c) => ({ ...c, noteId: note.id })));
    }
    // [[target]] is a note id or an exact title. Only the caller's own notes
    // match; a forged id must not create an edge into someone else's note.
    const ids = links.filter((l) => UUID_RE.test(l));
    const titles = links.filter((l) => !UUID_RE.test(l)).slice(0, 200);
    if (ids.length || titles.length) {
      const mine = await tx
        .select({ id: notes.id })
        .from(notes)
        .where(and(
          eq(notes.userId, userId),
          or(
            ids.length ? inArray(notes.id, ids) : undefined,
            titles.length ? inArray(notes.title, titles) : undefined,
          ),
        ));
      const rows = mine
        .filter((r) => r.id !== note.id)
        .map((r) => ({ fromNoteId: note.id, toNoteId: r.id }));
      if (rows.length) await tx.insert(noteLinks).values(rows).onConflictDoNothing();
    }
  });
  return Response.json({ ok: true });
}

export async function DELETE(_req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const note = await own((await params).id, userId);
  if (!note) return notFound();
  await db.delete(notes).where(eq(notes.id, note.id)); // citations/links cascade
  return new Response(null, { status: 204 });
}
