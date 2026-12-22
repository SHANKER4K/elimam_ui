"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

const KEY = "last-chat";

/** Called by the chat page: remembers the conversation on screen for this tab. */
export function rememberChat(sessionId: string | null) {
  sessionStorage.setItem(KEY, sessionId ? `/${sessionId}` : "/");
}

/** A link back to the conversation this tab last showed, not to a blank one. */
export function ChatLink(props: Omit<ComponentProps<typeof Link>, "href">) {
  const router = useRouter();
  return (
    <Link
      {...props}
      href="/"
      onClick={(e) => {
        const last = sessionStorage.getItem(KEY);
        // a new tab has its own session storage: let the browser open "/" there
        if (!last || last === "/" || e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        router.push(last);
      }}
    />
  );
}
