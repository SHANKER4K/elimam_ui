import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { notes } from "@/db/schema";
import { currentUserId, folderTarget, unauthorized } from "@/lib/notes-server";

// GET /api/notes?q= — the caller's notes, newest first. `q` filters by title
// (the [[ link picker).
export async function GET(req: Request) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const q = new URL(req.url).searchParams.get("q")?.trim().slice(0, 100);
  const rows = await db
    .select({ id: notes.id, title: notes.title, folderId: notes.folderId, updatedAt: notes.updatedAt })
    .from(notes)
    .where(
      q
        ? and(eq(notes.userId, userId), ilike(notes.title, `%${q.replace(/[%_\\]/g, "\\$&")}%`))
        : eq(notes.userId, userId),
    )
    .orderBy(desc(notes.updatedAt))
    .limit(q ? 10 : 2000); // shortcut: the explorer loads every note; page it past a few thousand
  return Response.json(rows);
}

// POST /api/notes { title?, folderId? } — create an empty note.
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const title = typeof body.title === "string" ? body.title.slice(0, 500) : "";
  const folderId = await folderTarget(body.folderId, userId);
  if (folderId === false) return Response.json({ message: "Unknown folder" }, { status: 400 });
  const [row] = await db
    .insert(notes)
    .values({ userId, title, folderId: folderId ?? null })
    .returning({ id: notes.id, title: notes.title });
  return Response.json(row, { status: 201 });
}
