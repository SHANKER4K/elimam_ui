// Fetches the persisted message history of a chat thread from the Python
// backend. Used to hydrate the chat UI when the user lands on /[uuid]
// directly (e.g. shared link, page reload).

export type HistoryMessage = {
  id: string;
  session_id: string;
  role: "user" | "assistant" | "system" | "tool";
  content: string | null;
  sequence: number;
  created_at: string;
};

export async function fetchHistory(uuid: string): Promise<HistoryMessage[]> {
  const r = await fetch(`/api/backend/messages/${uuid}`, {
    next: { revalidate: 0, tags: ['chat-history'] },
  });
  if (!r.ok) return [];
  return (await r.json()) as HistoryMessage[];
}

// The chat a path shows: the session id on "/<uuid>", null (new chat) on "/".
// The chat follows this, so a URL change it did not make itself resets it.
export function sessionFromPath(path: string): string | null {
  const m = /^\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(path);
  return m ? m[1] : null;
}
