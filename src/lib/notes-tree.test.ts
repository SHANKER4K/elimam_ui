import { expect, test } from "bun:test";
import { ancestors, canMoveFolder, children, deleteImpact, subtree, type FolderRow, type NoteRow } from "./notes-tree";

const folders: FolderRow[] = [
  { id: "a", parentId: null, name: "العقيدة" },
  { id: "b", parentId: "a", name: "اليوم الآخر" },
  { id: "c", parentId: "b", name: "الساعة" },
  { id: "d", parentId: null, name: "الفقه" },
];
const notes: NoteRow[] = [
  { id: "1", title: "أ", folderId: "a", updatedAt: "2026-01-01" },
  { id: "2", title: "ب", folderId: "a", updatedAt: "2026-02-01" },
  { id: "3", title: "علامات", folderId: "c" },
  { id: "4", title: "حر", folderId: null },
];

test("subtree and moves never create a cycle", () => {
  expect([...subtree(folders, "a")].sort()).toEqual(["a", "b", "c"]);
  expect(canMoveFolder(folders, "a", "c")).toBe(false);
  expect(canMoveFolder(folders, "a", "a")).toBe(false);
  expect(canMoveFolder(folders, "b", "d")).toBe(true);
  expect(canMoveFolder(folders, "c", null)).toBe(true);
});

test("ancestors, delete impact and sorted children", () => {
  expect(ancestors(folders, "c").map((f) => f.id)).toEqual(["a", "b", "c"]);
  expect(ancestors(folders, null)).toEqual([]);
  expect(deleteImpact(folders, notes, "a")).toEqual({ folders: 2, notes: 3 });
  const top = children(folders, notes, null, "name");
  expect(top.folders.map((f) => f.id)).toEqual(["a", "d"]);
  expect(top.notes.map((n) => n.id)).toEqual(["4"]);
  expect(children(folders, notes, "a", "name").notes.map((n) => n.id)).toEqual(["1", "2"]);
  expect(children(folders, notes, "a", "updated").notes.map((n) => n.id)).toEqual(["2", "1"]);
});
