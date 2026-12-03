import { headers } from "next/headers";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { noteFolders } from "@/db/schema";
import { auth } from "@/lib/auth";

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Signed-in user id, or null. Every notes route is owner-scoped by this. */
export async function currentUserId(): Promise<string | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  return session?.user.id ?? null;
}

export const unauthorized = () =>
  Response.json({ message: "Unauthorized" }, { status: 401 });
export const notFound = () =>
  Response.json({ message: "Not found" }, { status: 404 });

/**
 * A folder target from a request body: undefined (absent), null (top level),
 * the id of one of the caller's folders, or false (invalid or not theirs).
 */
export async function folderTarget(raw: unknown, userId: string): Promise<string | null | undefined | false> {
  if (raw === undefined) return undefined;
  if (raw === null) return null;
  if (typeof raw !== "string" || !UUID_RE.test(raw)) return false;
  const [row] = await db
    .select({ id: noteFolders.id })
    .from(noteFolders)
    .where(and(eq(noteFolders.id, raw), eq(noteFolders.userId, userId)));
  return row ? row.id : false;
}

export const folderName = (raw: unknown) =>
  typeof raw === "string" && raw.trim() ? raw.trim().slice(0, 200) : null;
