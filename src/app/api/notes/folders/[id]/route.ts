import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { noteFolders } from "@/db/schema";
import { canMoveFolder } from "@/lib/notes-tree";
import { UUID_RE, currentUserId, folderName, folderTarget, notFound, unauthorized } from "@/lib/notes-server";

type Ctx = { params: Promise<{ id: string }> };

const mine = (userId: string) =>
  db
    .select({ id: noteFolders.id, parentId: noteFolders.parentId, name: noteFolders.name })
    .from(noteFolders)
    .where(eq(noteFolders.userId, userId));

// PATCH { name?, parentId? } — rename or move. A folder cannot move into itself
// or anything below it.
export async function PATCH(req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();
  const folders = await mine(userId);
  if (!folders.some((f) => f.id === id)) return notFound();

  const body = await req.json().catch(() => ({}));
  const patch: { name?: string; parentId?: string | null } = {};
  if (body.name !== undefined) {
    const name = folderName(body.name);
    if (!name) return Response.json({ message: "name required" }, { status: 400 });
    patch.name = name;
  }
  const parentId = await folderTarget(body.parentId, userId);
  if (parentId === false) return Response.json({ message: "Unknown folder" }, { status: 400 });
  if (parentId !== undefined) {
    if (!canMoveFolder(folders, id, parentId)) {
      return Response.json({ message: "A folder cannot move inside itself" }, { status: 400 });
    }
    patch.parentId = parentId;
  }
  if (!Object.keys(patch).length) return Response.json({ ok: true });
  await db.update(noteFolders).set(patch).where(and(eq(noteFolders.id, id), eq(noteFolders.userId, userId)));
  return Response.json({ ok: true });
}

// DELETE — the folder, its subfolders and every note in them, through the
// foreign-key cascades. The explorer confirms with the counts first.
export async function DELETE(_req: Request, { params }: Ctx) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const { id } = await params;
  if (!UUID_RE.test(id)) return notFound();
  const gone = await db
    .delete(noteFolders)
    .where(and(eq(noteFolders.id, id), eq(noteFolders.userId, userId)))
    .returning({ id: noteFolders.id });
  return gone.length ? new Response(null, { status: 204 }) : notFound();
}
