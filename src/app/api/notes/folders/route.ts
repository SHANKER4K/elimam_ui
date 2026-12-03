import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { noteFolders } from "@/db/schema";
import { currentUserId, folderName, folderTarget, unauthorized } from "@/lib/notes-server";

// GET /api/notes/folders — the caller's folders, flat; the client builds the tree.
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const rows = await db
    .select({ id: noteFolders.id, parentId: noteFolders.parentId, name: noteFolders.name })
    .from(noteFolders)
    .where(eq(noteFolders.userId, userId))
    .orderBy(asc(noteFolders.name));
  return Response.json(rows);
}

// POST /api/notes/folders { name, parentId? }
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return unauthorized();
  const body = await req.json().catch(() => ({}));
  const name = folderName(body.name);
  if (!name) return Response.json({ message: "name required" }, { status: 400 });
  const parentId = await folderTarget(body.parentId, userId);
  if (parentId === false) return Response.json({ message: "Unknown folder" }, { status: 400 });
  const [row] = await db
    .insert(noteFolders)
    .values({ userId, name, parentId: parentId ?? null })
    .returning({ id: noteFolders.id, parentId: noteFolders.parentId, name: noteFolders.name });
  return Response.json(row, { status: 201 });
}
