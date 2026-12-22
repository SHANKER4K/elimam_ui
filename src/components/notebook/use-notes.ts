"use client";

import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { answerMarkdown } from "@/lib/notes";
import type { FolderRow, NoteRow } from "@/lib/notes-tree";

export type { FolderRow, NoteRow };

/** The signed-in user's notes, newest first; `q` filters by title. */
export function useNotes(userId: string | undefined, q = "", enabled = true) {
  return useQuery({
    // keyed by user so a second account never sees the first one's cache
    queryKey: ["notes", userId, q],
    enabled: !!userId && enabled,
    placeholderData: userId ? keepPreviousData : undefined,
    queryFn: async () => {
      const r = await fetch(`/api/notes${q ? `?q=${encodeURIComponent(q)}` : ""}`);
      if (!r.ok) throw new Error(`notes ${r.status}`);
      return (await r.json()) as NoteRow[];
    },
  });
}

/** The signed-in user's note folders, flat. */
export function useFolders(userId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ["note-folders", userId],
    enabled: !!userId && enabled,
    queryFn: async () => {
      const r = await fetch("/api/notes/folders");
      if (!r.ok) throw new Error(`folders ${r.status}`);
      return (await r.json()) as FolderRow[];
    },
  });
}

/** Refetch notes and folders after any change to either. */
export function useRefreshNotes() {
  const client = useQueryClient();
  return () => {
    client.invalidateQueries({ queryKey: ["notes"] });
    client.invalidateQueries({ queryKey: ["note-folders"] });
  };
}

export function useCreateNote() {
  const router = useRouter();
  const refresh = useRefreshNotes();
  const [busy, setBusy] = useState(false);
  async function create(folderId: string | null = null) {
    setBusy(true);
    try {
      const r = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId }),
      });
      if (!r.ok) throw new Error();
      const { id } = await r.json();
      refresh();
      router.push(`/notes/${id}`);
    } catch {
      toast.error("تعذّر إنشاء الملاحظة");
    } finally {
      setBusy(false);
    }
  }
  return { create, busy };
}

/** Turns a chat answer into a note; resolves to its id, or null after telling the user it failed. */
export function useSaveAnswer() {
  const refresh = useRefreshNotes();
  const [busy, setBusy] = useState(false);
  async function save(question: string, answer: string): Promise<string | null> {
    setBusy(true);
    try {
      const r = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: question.replace(/\s+/g, " ").trim().slice(0, 200) }),
      });
      if (!r.ok) throw new Error();
      const { id } = (await r.json()) as { id: string };
      const saved = await fetch(`/api/notes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ md: answerMarkdown(answer) }),
      });
      if (!saved.ok) {
        await fetch(`/api/notes/${id}`, { method: "DELETE" }); // don't leave an empty note behind
        throw new Error();
      }
      refresh();
      return id;
    } catch {
      toast.error("تعذّر حفظ الإجابة في ملاحظاتك");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { save, busy };
}
