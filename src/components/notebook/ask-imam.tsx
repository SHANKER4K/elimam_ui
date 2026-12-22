"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Sparkles, X } from "lucide-react";
import type { ChatModel } from "@/components/chat";
import { Button } from "@/components/ui/button";
import { applyEvent, groupSteps, type ChatMessage } from "@/lib/chat-events";
import { listMyProviders } from "@/lib/providers";
import { cn } from "@/lib/utils";

/** `rewrite` replaces the paragraph above; the others add below it. */
export type AskKind = "add" | "rewrite";

const QUICK: { label: string; kind: AskKind; prompt: string }[] = [
  { label: "أكمل كلامي", kind: "add", prompt: "أكمل كلامي من موضع الكتابة بالأسلوب نفسه." },
  {
    label: "حسّن الصياغة",
    kind: "rewrite",
    prompt: "أعد صياغة الفقرة التي تسبق موضع الكتابة بأسلوب أوضح دون تغيير معناها، واكتب الفقرة الجديدة وحدها.",
  },
  { label: "استشهد بمصدر", kind: "add", prompt: "استشهد لما كتبته بمصدر من القرآن أو السنة، وقدّم له بجملة تمهيدية." },
];

const HERE = "[موضع الكتابة]";

/** Asks the chat backend once, in a session of its own, and returns the answer's text. */
async function askOnce(model: ChatModel, prompt: string, signal: AbortSignal): Promise<string> {
  // loaded on the first question: opening a note does not need it
  const [{ HttpAgent }, mine] = await Promise.all([import("@ag-ui/client"), listMyProviders()]);
  signal.throwIfAborted();
  const connection = mine.connections.find((c) => (c.slug ?? c.name) === model.chef);
  if (connection?.requiresKey && !connection.hasKey) {
    throw new Error(`أضف مفتاح ${connection.name} من صفحة المزوّدين أولًا`);
  }
  const agent = new HttpAgent({
    url: "/api/chat",
    threadId: crypto.randomUUID(),
    initialMessages: [{ id: crypto.randomUUID(), role: "user", content: prompt }],
  });
  const stop = () => agent.abortRun();
  signal.addEventListener("abort", stop);
  let messages: ChatMessage[] = [];
  try {
    await agent.runAgent(
      {
        runId: crypto.randomUUID(),
        forwardedProps: {
          model_provider: model.chef,
          model_name: model.id,
          model_variant: model.variants[0] ?? "low",
          user_provider_id: connection?.id ?? null,
          web: true,
        },
      },
      { onEvent: ({ event }) => void (messages = applyEvent(messages, event, performance.now())) },
    );
  } finally {
    signal.removeEventListener("abort", stop);
  }
  signal.throwIfAborted();
  const failed = messages.find((m) => m.type === "message" && m.error);
  if (failed?.type === "message") throw new Error(failed.content);
  // the text before a tool call only announces the search
  const last = groupSteps(messages).at(-1);
  return last && !Array.isArray(last) ? last.content : "";
}

export function AskImam({
  models,
  title,
  getNote,
  canRewrite,
  reviewing,
  onAnswer,
  onAgain,
  onClose,
}: {
  models: ChatModel[];
  title: string;
  /** The note's text on each side of the cursor. */
  getNote: () => [before: string, after: string];
  canRewrite: boolean;
  /** Suggestions are waiting to be accepted or rejected. */
  reviewing: boolean;
  /** Returns false when the answer held nothing to insert. */
  onAnswer: (answer: string, kind: AskKind) => boolean;
  onAgain: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState("");
  const [asked, setAsked] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const run = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const editing = !working && !reviewing;

  useEffect(() => () => run.current?.abort(), []);
  useEffect(() => {
    if (editing) input.current?.focus();
  }, [editing]);

  async function send(label: string, prompt: string, kind: AskKind) {
    const controller = new AbortController();
    run.current = controller;
    setAsked(label);
    setError("");
    setWorking(true);
    const [before, after] = getNote();
    try {
      const answer = await askOnce(
        models[0],
        `أكتب ملاحظة وأريد مساعدتك فيها.\n\nالمطلوب: ${prompt}\n\nاكتب النص الذي يُدرج في الملاحظة وحده بصيغة Markdown، بلا مقدمة ولا تعليق.\n\nالملاحظة كاملة:\n\n# ${title || "بلا عنوان"}\n\n${before}${HERE}${after}`,
        controller.signal,
      );
      if (onAnswer(answer, kind)) setText("");
      else setError("لم يصل ردّ يمكن إدراجه. جرّب طلبًا آخر");
    } catch (e) {
      if (controller.signal.aborted) return;
      // the relay's JSON body (400 API key not set, 409…) arrives as `payload`
      const payload = (e as { payload?: { detail?: unknown } }).payload;
      const detail = payload ? payload.detail : e instanceof Error && /[؀-ۿ]/.test(e.message) && e.message;
      setError(typeof detail === "string" && detail ? detail : "تعذّر الوصول إلى الإمام. أعد المحاولة");
    } finally {
      if (run.current === controller) setWorking(false);
    }
  }

  function stop() {
    run.current?.abort();
    setWorking(false);
  }

  return (
    <div
      dir="rtl"
      role="group"
      aria-label="اسأل الإمام"
      className={cn(
        "-mx-3 mt-1.5 mb-2.5 rounded-xl border bg-background p-2 text-sm leading-normal",
        editing && "border-primary ring-3 ring-primary/15",
      )}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (editing && text.trim() && models.length) void send(text.trim(), text.trim(), "add");
        }}
      >
        <Sparkles className="ms-1 size-4 shrink-0 text-primary" />
        {editing && (
          <>
            <input
              ref={input}
              value={text}
              onChange={(e) => setText(e.target.value)}
              aria-label="ماذا تريد من الإمام؟"
              placeholder="ماذا تريد من الإمام؟"
              disabled={!models.length}
              className="h-8 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit" size="icon-sm" className="size-7" aria-label="أرسل" disabled={!text.trim()}>
              <ArrowUp />
            </Button>
          </>
        )}
        {working && (
          <>
            <span role="status" className="flex-1 text-muted-foreground">
              الإمام يقرأ الملاحظة ويكتب…
            </span>
            <Button type="button" variant="secondary" size="sm" className="h-7" onClick={stop}>
              إيقاف
            </Button>
          </>
        )}
        {reviewing && (
          <>
            <span className="min-w-0 flex-1 truncate">{asked}</span>
            <Button type="button" variant="secondary" size="sm" className="h-7" onClick={onAgain}>
              طلب آخر
            </Button>
          </>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="size-7 text-muted-foreground"
          aria-label="إغلاق"
          onClick={onClose}
        >
          <X />
        </Button>
      </form>
      {editing && models.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {QUICK.map((q) => (
            <Button
              key={q.label}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 rounded-full text-[13px] font-normal shadow-none"
              disabled={q.kind === "rewrite" && !canRewrite}
              onClick={() => send(q.label, q.prompt, q.kind)}
            >
              {q.label}
            </Button>
          ))}
          <span className="ms-auto text-[13px] text-muted-foreground">يقرأ الإمام الملاحظة كلها</span>
        </div>
      )}
      {!models.length && (
        <p className="mt-1 px-1 text-[13px] text-muted-foreground">
          أضف نموذجًا من{" "}
          <Link href="/settings/providers" className="text-primary underline underline-offset-2">
            صفحة المزوّدين
          </Link>{" "}
          أولًا
        </p>
      )}
      {editing && error && (
        <p role="alert" className="mt-2 px-1 text-[13px] wrap-anywhere text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
