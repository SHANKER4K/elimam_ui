"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { ChatStatus } from "ai";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

import { useAuth, useSession } from "@better-auth-ui/react";
import type { AppAuthClient } from "@/lib/auth-client";
import { fetchHistory, sessionFromPath } from "@/lib/chat-history";
import { HttpAgent, EventType } from "@ag-ui/client";
import {
  applyEvent,
  currentStep,
  errorMessage,
  groupSteps,
  settleAborted,
  type ChatMessage,
  type ChatStep,
} from "@/lib/chat-events";
import { listMyProviders, type MyProviders } from "@/lib/providers";
import { ApiKeyGate } from "@/components/api-key-gate";

import {
  ModelSelector,
  ModelSelectorContent,
  ModelSelectorEmpty,
  ModelSelectorGroup,
  ModelSelectorInput,
  ModelSelectorItem,
  ModelSelectorList,
  ModelSelectorLogo,
  ModelSelectorLogoGroup,
  ModelSelectorName,
  ModelSelectorTrigger,
} from "@/components/ai-elements/model-selector";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Message, MessageContent } from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Spinner } from "@/components/ui/spinner";
import { Tool, ToolLine } from "@/components/ui/tool";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { ArrowUp, Brain, ChevronDown, ListChecks, Square } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { ErrorCard } from "@/components/error-card";
import { formatToolDuration } from "@/lib/format";
import { cn } from "@/lib/utils";
import { citationsToPlainText, dedupeCitationQuotes, joinCitationLines } from "@/lib/citation";
import { onQuestion, takeQuestion } from "@/lib/ask";
import { rememberChat } from "@/components/chat-link";
import { useSaveAnswer } from "@/components/notebook/use-notes";

// Markdown, maths, diagrams and code highlighting are most of this page's
// JavaScript and only answers need them.
const loadMarkdown = () => import("@/components/ai-elements/message");
const MessageResponse = dynamic(() => loadMarkdown().then((m) => m.MessageResponse), { ssr: false });

export type ChatModel = {
  chef: string;
  chefSlug: string;
  id: string;
  name: string;
  providers: string[];
  variants: string[];
};

const suggestedPrompts = [
  "ما حكم صيام الست من شوال؟",
  "آيات عن الصبر",
  "أحاديث عن بر الوالدين",
  "ما هي ليلة القدر؟",
];

const VARIANT_LABELS: Record<string, string> = {
  low: "منخفض",
  medium: "متوسط",
  high: "مرتفع",
};
const variantLabel = (v: string) => VARIANT_LABELS[v] ?? v;

type ThinkingItem = Extract<ChatMessage, { type: "thinking" }>;
type StepOpen = { open: boolean; onOpenChange: (open: boolean) => void };

function ThinkingLine({ msg }: { msg: ThinkingItem }) {
  const streaming = msg.status === "streaming";
  const duration = formatToolDuration(msg.durationMs);
  return (
    <TraceLine status={streaming ? "running" : undefined}>
      <TraceIcon>
        <Brain />
      </TraceIcon>
      <TraceTitle>
        {streaming
          ? "جارٍ التفكير…"
          : duration
            ? `فكّر لمدة ${duration}`
            : "تفكير"}
      </TraceTitle>
    </TraceLine>
  );
}

function ThinkingBlock({ msg, ...state }: { msg: ThinkingItem } & StepOpen) {
  return (
    <TraceCollapsible {...state}>
      <TraceCollapsibleTrigger>
        <ThinkingLine msg={msg} />
      </TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="text-sm leading-7 whitespace-pre-wrap">
        {msg.content}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

const arCount = new Intl.NumberFormat("ar-EG");

// One closed line per block of thinking/tool steps: the current step while the
// block is working, a summary once it is done. Clicking it lists every step.
function Steps({ steps, active }: { steps: ChatStep[]; active: boolean }) {
  const [open, setOpen] = useState(false);
  const [openSteps, setOpenSteps] = useState<Record<number, boolean>>({});
  const single = steps.length === 1;

  const rows = steps.map((step, k) => {
    const state: StepOpen = {
      open: openSteps[k] ?? false,
      onOpenChange: (value) => {
        setOpenSteps((prev) => ({ ...prev, [k]: value }));
        // keeps an opened lone step visible when a second one arrives
        if (single) setOpen(value);
      },
    };
    return step.type === "tool" ? (
      <Tool key={k} call={step} {...state} />
    ) : (
      <ThinkingBlock key={k} msg={step} {...state} />
    );
  });

  if (single) return <Trace>{rows}</Trace>;

  const current = currentStep(steps);
  const failed = steps.filter((s) => s.status === "error").length;
  return (
    <Trace>
      <TraceCollapsible open={open} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>
          {active && !open ? (
            current.type === "tool" ? (
              <ToolLine call={current} />
            ) : (
              <ThinkingLine msg={current} />
            )
          ) : (
            <TraceLine
              status={active ? "running" : failed ? "error" : undefined}
            >
              <TraceIcon>
                <ListChecks />
              </TraceIcon>
              <TraceTitle>خطوات العمل</TraceTitle>
              <TraceDescription>
                {arCount.format(steps.length)}
                {failed > 0 && ` · فشل ${arCount.format(failed)}`}
              </TraceDescription>
            </TraceLine>
          )}
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent>
          <Trace>{rows}</Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}

/** What you can do with a finished answer. */
function AnswerActions({ question, answer }: { question: string; answer: string }) {
  const router = useRouter();
  const { save, busy } = useSaveAnswer();
  return (
    <div className="flex flex-wrap items-center gap-1 text-muted-foreground">
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={async () => {
          const id = await save(question, answer);
          if (!id) return;
          toast.success("أُضيفت الإجابة إلى ملاحظاتك", {
            action: { label: "افتح الملاحظة", onClick: () => router.push(`/notes/${id}`) },
          });
        }}
      >
        أضف إلى ملاحظاتي
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={async () => {
          const id = await save(question, answer);
          // the note opens with the publish question already asked
          if (id) router.push(`/notes/${id}?publish=1`);
        }}
      >
        انشر كموضوع
      </Button>
      <CopyButton text={citationsToPlainText(answer)} size="sm" />
    </div>
  );
}

export default function HomePage({ models }: { models: ChatModel[] }) {
  const router = useRouter();
  // The chat shown is the one in the URL (`/` = new chat, `/<uuid>` = that
  // session). pushState updates usePathname too, so this also sees our own
  // first-send URL change, Back/Forward and links to `/`.
  const urlSessionId = sessionFromPath(usePathname());
  const { authClient } = useAuth<AppAuthClient>();
  const { data: session } = useSession(authClient);
  const userId = session?.user?.id;

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [status, setStatus] = useState<ChatStatus>("ready");
  const busy = status === "submitted" || status === "streaming";
  const [modelId, setModelId] = useState<string>(models[0]?.id ?? "");
  const [variant, setVariant] = useState<string>(
    models[0]?.variants[0] ?? "low",
  );
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Grow the box with the text; from the second line on it takes a row of its own.
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const form = el.form;
    if (!input) form?.removeAttribute("data-multiline");
    el.style.height = "36px";
    if (el.scrollHeight > 36) form?.setAttribute("data-multiline", "");
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  // The session whose messages are on screen; null = blank new chat. It is
  // set before our own first-send pushState, so that URL change is a no-op.
  const sessionIdRef = useRef<string | null>(null);
  const pendingTextRef = useRef<string | null>(null);
  const agentRef = useRef<HttpAgent | null>(null);
  const [myProviders, setMyProviders] = useState<MyProviders | null>(null);
  const [gate, setGate] = useState<{
    open: boolean;
    connectionId: string;
    providerName: string;
    docsUrl: string | null;
  }>({ open: false, connectionId: "", providerName: "", docsUrl: null });

  // Follow the URL: when it names another chat than the one on screen (new
  // chat link, Back/Forward, another session), stop the running answer,
  // clear the screen and load that session's history.
  useEffect(() => {
    if (urlSessionId === sessionIdRef.current) return;
    agentRef.current?.abortRun();
    agentRef.current = null;
    pendingTextRef.current = null;
    sessionIdRef.current = urlSessionId;
    setMessages([]);
    setInput("");
    setStatus("ready");
    setLoadingHistory(!!urlSessionId);
    if (!urlSessionId) return;
    fetchHistory(urlSessionId)
      .then((rows) => {
        // a slow answer for a chat we already left must not land here
        if (sessionIdRef.current !== urlSessionId) return;
        setLoadingHistory(false);
        setMessages(
          rows
            .filter((r) => r.content !== null && r.role !== "system")
            .map((r) => ({
              type: "message" as const,
              role: r.role as "user" | "assistant",
              content: r.content ?? "",
            })),
        );
      })
      .catch(() => {
        if (sessionIdRef.current === urlSessionId) setLoadingHistory(false);
      });
  }, [urlSessionId]);

  // "Back to the chat" on the reader pages returns to this conversation.
  useEffect(() => rememberChat(urlSessionId), [urlSessionId]);

  // Leaving the chat page stops the answer instead of streaming into nothing.
  useEffect(() => () => agentRef.current?.abortRun(), []);

  const selectedModel = models.find((m) => m.id === modelId) ?? models[0];

  const chefs = [...new Set(models.map((m) => m.chef))];

  const selectedChef = selectedModel?.chef ?? "";

  // The caller's own connections, from the DB-backed `/me/providers` API. The
  // selected model always belongs to one of them, so its key state is known
  // synchronously once the list has loaded (no per-model `exists` probe).
  useEffect(() => {
    if (!userId) return;
    listMyProviders()
      .then(setMyProviders)
      .catch(() => setMyProviders({ catalog: [], connections: [] }));
  }, [userId]);

  const selectedConnection = myProviders?.connections.find(
    (c) => (c.slug ?? c.name) === selectedChef,
  );
  const keyStatus: "ok" | "missing" = !selectedConnection
    ? "ok"
    : selectedConnection.requiresKey && !selectedConnection.hasKey
      ? "missing"
      : "ok";

  const handleModelSelect = useCallback(
    (id: string) => {
      setModelId(id);
      const m = models.find((x) => x.id === id);
      setVariant(m?.variants[0] ?? "low");
      setModelSelectorOpen(false);
    },
    [models],
  );

  // First send from `/`: make the session id and show it in the URL. URL-only
  // navigation (no RSC round-trip, no remount) so the stream survives; the
  // ref is set first so the URL effect above sees no change.
  function startSession() {
    if (sessionIdRef.current) return;
    sessionIdRef.current = crypto.randomUUID();
    window.history.pushState(null, "", `/${sessionIdRef.current}`);
  }

  // ponytail: extracted so handleSubmit can re-fire it after the user
  // adds a key in the gate modal. Body is built fresh per call.
  async function runStream(text: string) {
    if (!userId) {
      setStatus("error");
      return;
    }
    startSession();
    // One agent per run: history stays server-authoritative (fetchHistory),
    // so only the new user message is sent; threadId is the session UUID.
    const agent = new HttpAgent({
      url: "/api/chat",
      threadId: sessionIdRef.current,
      initialMessages: [
        { id: crypto.randomUUID(), role: "user", content: text },
      ],
    });
    agentRef.current = agent;
    try {
      await agent.runAgent(
        {
          runId: crypto.randomUUID(),
          forwardedProps: {
            model_provider: selectedModel?.chef ?? "",
            model_name: selectedModel?.id ?? "",
            model_variant: variant,
            // Pins the session to the connection that will pay for it. Builtin
            // providers also resolve by slug; a custom connection has no slug,
            // so this is the only way the backend can find it.
            user_provider_id: selectedConnection?.id ?? null,
            web: true,
          },
        },
        {
          onEvent: ({ event }) => {
            // A user stop surfaces as a synthetic RUN_ERROR; keep it silent.
            if (agent.abortController.signal.aborted) return;
            if (event.type !== EventType.RUN_STARTED) setStatus("streaming");
            const now = performance.now();
            setMessages((prev) => applyEvent(prev, event, now));
          },
        },
      );
    } catch (e) {
      if (agent.abortController.signal.aborted) return; // settled in finally
      // Non-2xx from the relay: HttpAgent throws with the parsed JSON body
      // (400 API key not set, 404 session, 409...) as `payload`.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload = (e as any)?.payload ?? {};
      const detail = [payload.detail, payload.message, payload.error].find(
        (v) => typeof v === "string" && v,
      );
      setMessages((prev) => [...prev, errorMessage(detail)]);
    } finally {
      // Not current = aborted by a chat switch, whose screen is already reset.
      if (agentRef.current === agent) {
        // User stop: keep the partial answer, close anything left mid-stream.
        if (agent.abortController.signal.aborted) {
          const now = performance.now();
          setMessages((prev) => settleAborted(prev, now));
        }
        agentRef.current = null;
        setStatus("ready");
      }
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    submit(input.trim());
  }

  function submit(text: string) {
    if (!text || !userId || busy) return;
    setInput("");

    // If the selected model needs a key and the user hasn't set one,
    // stash the message and open the gate; we re-fire runStream after save.
    if (keyStatus === "missing" && selectedConnection) {
      pendingTextRef.current = text;
      setGate({
        open: true,
        connectionId: selectedConnection.id,
        providerName: selectedConnection.name,
        docsUrl:
          myProviders?.catalog.find((c) => c.slug === selectedConnection.slug)
            ?.docsUrl ?? null,
      });
      return;
    }

    setMessages((prev) => [
      ...prev,
      { type: "message", role: "user", content: text },
    ]);
    setStatus("submitted");
    runStream(text);
  }

  // A question handed over by the ⌘K palette. Waits for the connections, which
  // decide whether the model has a key. Runs after the URL effect above, so the
  // previous chat is already cleared.
  useEffect(() => {
    const take = () => {
      if (urlSessionId || !userId || !myProviders) return;
      const text = takeQuestion();
      if (!text) return;
      if (models.length) submit(text);
      else setInput(text);
    };
    take();
    return onQuestion(take);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSessionId, userId, myProviders]);

  // Ask the last question again, without the error it ended in.
  function retry() {
    const last = messages.findLast((m) => m.type === "message" && m.role === "user");
    if (last?.type !== "message" || busy) return;
    setMessages((prev) => prev.filter((m) => !(m.type === "message" && m.error)));
    setStatus("submitted");
    runStream(last.content);
  }

  function renderTurnItems(): ReactNode[] {
    let question = "";
    let answer = "";
    return groupSteps(messages).map((item, i, items) => {
      if (Array.isArray(item)) {
        return (
          <MessageScrollerItem key={i} messageId={String(i)}>
            <Steps steps={item} active={busy && i === items.length - 1} />
          </MessageScrollerItem>
        );
      }
      const isUser = item.role === "user";
      const content = isUser || item.error
        ? item.content
        : dedupeCitationQuotes(joinCitationLines(item.content));
      if (isUser) {
        question = item.content;
        answer = "";
      } else if (!item.error) answer = `${answer}\n\n${content}`.trim();
      const next = items[i + 1];
      // an answer can come in several parts around its tool calls: the
      // actions belong to all of it, below the last part
      const turnEnds = next ? !Array.isArray(next) && next.role === "user" : !busy;
      return (
        <MessageScrollerItem
          key={i}
          messageId={String(i)}
          scrollAnchor={isUser}
        >
          <Message>
            <MessageContent>
              {isUser ? (
                <Bubble variant="muted">
                  {/* plain text: a typed citation tag must not look like a source */}
                  <BubbleContent dir="auto" className="px-3.5 whitespace-pre-wrap">
                    {item.content}
                  </BubbleContent>
                </Bubble>
              ) : item.error ? (
                <ErrorCard message={item.content} action="أعد الإرسال" onAction={next ? undefined : retry} />
              ) : (
                <>
                  <div className="text-base leading-relaxed">
                    <MessageResponse>{content}</MessageResponse>
                  </div>
                  {turnEnds && <AnswerActions question={question} answer={answer} />}
                </>
              )}
            </MessageContent>
          </Message>
        </MessageScrollerItem>
      );
    });
  }

  const blank = messages.length === 0;

  return (
    <>
      <main
        className={cn(
          "flex h-[calc(100svh-3rem)] flex-col md:h-svh",
          blank && !loadingHistory && "justify-center overflow-y-auto pt-8 pb-[10vh]",
        )}
      >
        {blank ? (
          loadingHistory ? (
            <p role="status" className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
              <Spinner /> جارٍ تحميل المحادثة…
            </p>
          ) : (
            <h1 className="mx-auto mb-4 max-w-3xl px-4 text-center text-[1.75rem] leading-snug font-bold text-balance md:text-[2rem]">
              ما الذي تريد أن تتعلمه؟
            </h1>
          )
        ) : (
          // mounted only with messages, so a loaded history opens at its end
          <MessageScrollerProvider autoScroll>
            <MessageScroller className="flex-1">
              <MessageScrollerViewport>
                <MessageScrollerContent className="mx-auto w-full max-w-3xl px-4 py-8">
                  {renderTurnItems()}
                  {/* Only before the first visible activity of the turn; once
                      thinking/tool/text arrives, that is the indicator. */}
                  {status === "submitted" && (
                    <MessageScrollerItem>
                      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Spinner /> جارٍ التفكير…
                      </p>
                    </MessageScrollerItem>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        )}

        <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pt-2 pb-3">
          <form
            onSubmit={handleSubmit}
            onFocus={loadMarkdown}
            className="group/composer flex flex-wrap items-center gap-1 rounded-2xl border bg-background p-1.5 shadow-xs transition-[border-color,box-shadow] duration-150 has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-3 has-[textarea:focus-visible]:ring-ring/25"
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key !== "Enter" ||
                  e.shiftKey ||
                  e.nativeEvent.isComposing
                )
                  return;
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }}
              dir="auto"
              aria-label="سؤالك"
              placeholder="اسأل الإمام"
              className="h-9 min-w-30 flex-1 resize-none bg-transparent px-2.5 py-1.5 text-start text-base leading-6 outline-none placeholder:text-muted-foreground group-data-multiline/composer:basis-full"
            />
                {models.length === 0 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-[13px] text-muted-foreground"
                    onClick={() => router.push("/settings/providers")}
                  >
                    أضف مزوداً لبدء المحادثة
                  </Button>
                ) : (
                  <ModelSelector
                    open={modelSelectorOpen}
                    onOpenChange={setModelSelectorOpen}
                  >
                    <ModelSelectorTrigger asChild>
                      <Button type="button" variant="ghost" className="h-9 max-w-40 gap-1.5 px-2 text-[13px] text-muted-foreground">
                        <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-primary" />
                        <span className="truncate" dir="auto">{selectedModel?.name}</span>
                      </Button>
                    </ModelSelectorTrigger>
                    <ModelSelectorContent>
                      <ModelSelectorInput placeholder="ابحث عن النموذج..." />
                      <ModelSelectorList>
                        <ModelSelectorEmpty>
                          لا توجد نماذج مطابقة
                        </ModelSelectorEmpty>
                        {chefs.map((chef) => (
                          <ModelSelectorGroup heading={chef} key={chef}>
                            {models
                              .filter((m) => m.chef === chef)
                              .map((m) => (
                                <ModelSelectorItem
                                  key={m.id}
                                  onSelect={() => handleModelSelect(m.id)}
                                  value={m.chef + " " + m.name}
                                >
                                  <ModelSelectorLogo provider={m.chefSlug} />
                                  <ModelSelectorName>
                                    {m.name}
                                  </ModelSelectorName>
                                  <ModelSelectorLogoGroup>
                                    {m.providers.map((provider) => (
                                      <ModelSelectorLogo
                                        key={provider}
                                        provider={provider}
                                      />
                                    ))}
                                  </ModelSelectorLogoGroup>
                                  {modelId === m.id ? (
                                    <div className="ms-auto size-4 flex items-center justify-center">
                                      <svg
                                        xmlns="http://www.w3.org/2000/svg"
                                        width="16"
                                        height="16"
                                        viewBox="0 0 24 24"
                                        fill="none"
                                        stroke="currentColor"
                                        strokeWidth="3"
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                      >
                                        <polyline points="20 6 9 17 4 12" />
                                      </svg>
                                    </div>
                                  ) : (
                                    <div className="ms-auto size-4" />
                                  )}
                                </ModelSelectorItem>
                              ))}
                          </ModelSelectorGroup>
                        ))}
                      </ModelSelectorList>
                    </ModelSelectorContent>
                  </ModelSelector>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-9 gap-1 px-2 text-[13px] text-muted-foreground"
                      aria-label={`مستوى التفكير: ${variantLabel(variant)}`}
                    >
                      {variantLabel(variant)}
                      <ChevronDown className="size-3.5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" side="top">
                    <DropdownMenuRadioGroup
                      value={variant}
                      onValueChange={setVariant}
                    >
                      {(selectedModel?.variants ?? ["low"]).map((v) => (
                        <DropdownMenuRadioItem key={v} value={v}>
                          {variantLabel(v)}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </DropdownMenuContent>
                </DropdownMenu>

                <Button
                  className="ms-auto size-9 rounded-[10px]"
                  size="icon"
                  type={busy ? "button" : "submit"}
                  aria-label={busy ? "إيقاف" : "إرسال"}
                  onClick={
                    busy
                      ? (e) => {
                          // the button turns back into "submit" once the run settles
                          e.preventDefault();
                          agentRef.current?.abortRun();
                        }
                      : undefined
                  }
                >
                  {busy ? <Square /> : <ArrowUp />}
                </Button>
          </form>
          <p className="mt-1 text-center text-[13px] text-muted-foreground">
            قد يخطئ الذكاء الاصطناعي، تحقق من المصادر
          </p>
        </div>

        {blank && !loadingHistory && (
          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2 px-4 pt-1">
            {suggestedPrompts.map((prompt) => (
              <Button
                key={prompt}
                variant="outline"
                className="h-9 rounded-full px-3.5 text-muted-foreground shadow-none"
                onClick={() => {
                  setInput(prompt);
                  inputRef.current?.focus();
                }}
              >
                {prompt}
              </Button>
            ))}
          </div>
        )}
      </main>
      {userId && (
        <ApiKeyGate
          connectionId={gate.connectionId}
          providerName={gate.providerName}
          docsUrl={gate.docsUrl}
          open={gate.open}
          onOpenChange={(o) => setGate((g) => ({ ...g, open: o }))}
          onSaved={() => {
            listMyProviders()
              .then(setMyProviders)
              .catch(() => {});
            setGate((g) => ({ ...g, open: false }));
            if (pendingTextRef.current) {
              const text = pendingTextRef.current;
              pendingTextRef.current = null;
              setMessages((prev) => [
                ...prev,
                { type: "message", role: "user", content: text },
              ]);
              setStatus("submitted");
              runStream(text);
            }
          }}
        />
      )}
    </>
  );
}
