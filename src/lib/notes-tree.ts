// Folder tree helpers for the notes explorer and the folder API. Pure, so they
// test under `bun test`.

export type FolderRow = { id: string; parentId: string | null; name: string };
export type NoteRow = { id: string; title: string; folderId: string | null; updatedAt?: string };

/** `id` and every folder below it. */
export function subtree(folders: FolderRow[], id: string): Set<string> {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const f of folders) {
      if (f.parentId && out.has(f.parentId) && !out.has(f.id)) {
        out.add(f.id);
        grew = true;
      }
    }
  }
  return out;
}

/** A folder may move to the top level or to any folder outside its own subtree. */
export function canMoveFolder(folders: FolderRow[], id: string, target: string | null): boolean {
  return target === null || !subtree(folders, id).has(target);
}

/** Ancestors from the top level down to `id`, inclusive. */
export function ancestors(folders: FolderRow[], id: string | null): FolderRow[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const out: FolderRow[] = [];
  for (let f = id ? byId.get(id) : undefined; f && out.length <= folders.length; f = f.parentId ? byId.get(f.parentId) : undefined) {
    out.unshift(f);
  }
  return out;
}

/** What deleting a folder removes, for the confirmation. */
export function deleteImpact(folders: FolderRow[], notes: NoteRow[], id: string) {
  const ids = subtree(folders, id);
  return { folders: ids.size - 1, notes: notes.filter((n) => n.folderId && ids.has(n.folderId)).length };
}

export type SortBy = "name" | "updated";
const byName = (a: string, b: string) => a.localeCompare(b, "ar", { numeric: true });

/** Children of one folder (null: the top level): folders first, then notes. */
export function children(folders: FolderRow[], notes: NoteRow[], parent: string | null, sort: SortBy) {
  return {
    folders: folders.filter((f) => f.parentId === parent).sort((a, b) => byName(a.name, b.name)),
    notes: notes
      .filter((n) => n.folderId === parent)
      .sort((a, b) =>
        sort === "updated" ? (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "") : byName(a.title, b.title),
      ),
  };
}
