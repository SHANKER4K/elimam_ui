import { headers } from "next/headers";
import { notFound } from "next/navigation";

import HomePage from "@/components/chat";
import { auth } from "@/lib/auth";
import { loadChatModels } from "@/lib/chat-models";
import { UUID_RE } from "@/lib/notes-server";

export default async function Page({
  params,
}: {
  params: Promise<{ uuid: string }>;
}) {
  const { uuid } = await params;
  // this route catches any one-word path; only a session id is a chat
  if (!UUID_RE.test(uuid)) notFound();
  const session = await auth.api.getSession({ headers: await headers() });
  const models = session ? await loadChatModels(session.user.id) : [];
  return (
    <main>
      <HomePage models={models} sessionId={uuid} />
    </main>
  );
}
