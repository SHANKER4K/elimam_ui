"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import type { ChatStatus } from "ai";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";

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
import { MessageResponse } from "@/components/ai-elements/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import {
  Message,
  MessageContent,
  MessageFooter,
} from "@/components/ui/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Skeleton } from "@/components/ui/skeleton";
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
import { formatToolDuration } from "@/lib/format";
import { citationsToPlainText, joinCitationLines } from "@/lib/citation";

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
          ? "جارٍ التفكير..."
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
    if (!urlSessionId) return;
    fetchHistory(urlSessionId)
      .then((rows) => {
        // a slow answer for a chat we already left must not land here
        if (sessionIdRef.current !== urlSessionId) return;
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
      .catch(() => {});
  }, [urlSessionId]);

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
      .catch(() => setMyProviders(null));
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
    const text = input.trim();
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

  function renderTurnItems(): ReactNode[] {
    return groupSteps(messages).map((item, i, items) => {
      if (Array.isArray(item)) {
        return (
          <MessageScrollerItem key={i} messageId={String(i)}>
            <Steps steps={item} active={busy && i === items.length - 1} />
          </MessageScrollerItem>
        );
      }
      const msg = item;
      const isUser = msg.role === "user";
      return (
        <MessageScrollerItem
          key={i}
          messageId={String(i)}
          scrollAnchor={isUser}
        >
          <Message align={isUser ? "end" : "start"}>
            <MessageContent>
              {isUser ? (
                <Bubble variant="muted" align="end">
                  {/* plain text: a typed citation tag must not look like a source */}
                  <BubbleContent dir="auto" className="whitespace-pre-wrap">
                    {msg.content}
                  </BubbleContent>
                </Bubble>
              ) : (
                <>
                  <div className="max-w-xl leading-relaxed">
                    <MessageResponse>{joinCitationLines(msg.content)}</MessageResponse>
                  </div>
                  <MessageFooter className="justify-end px-0 transition-opacity focus-within:opacity-100 md:opacity-0 md:group-hover/message:opacity-100">
                    <CopyButton
                      text={citationsToPlainText(msg.content.trim())}
                      variant="ghost"
                      size="icon"
                    />
                  </MessageFooter>
                </>
              )}
            </MessageContent>
          </Message>
        </MessageScrollerItem>
      );
    });
  }

  return (
    <>
      <main className="flex h-[calc(100svh-3rem)] flex-col md:h-svh">
        {messages.length === 0 ? (
          <div className="flex-1 overflow-y-auto px-4">
            <div className="flex flex-col items-center justify-center flex-1 py-24 text-center gap-8">
              {urlSessionId && (
                <Link
                  href="/"
                  className="text-xs text-muted-foreground hover:text-foreground"
                  dir="rtl"
                >
                  ← محادثة جديدة
                </Link>
              )}
              <div className="relative w-12 h-12 flex items-center justify-center mb-2">
                <div className="absolute w-full h-px bg-primary/30" />
                <div className="absolute h-full w-px bg-primary/30" />
                <div className="size-3 rotate-45 bg-primary/20" />
              </div>
              <div className="flex flex-col items-center gap-3">
                <h1 className="font-arabic text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
                  ما الذي تريد أن تتعلمه؟
                </h1>
                <p className="text-muted-foreground text-sm max-w-xs leading-relaxed">
                  اسأل عن آية أو حديث أو مسألة، وسأجيبك بمصادر من القرآن والسنة
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 w-full max-w-lg">
                {suggestedPrompts.map((prompt) => (
                  <Button
                    key={prompt}
                    variant="outline"
                    onClick={() => setInput(prompt)}
                  >
                    {prompt}
                  </Button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          // mounted only with messages, so a loaded history opens at its end
          <MessageScrollerProvider autoScroll>
            <MessageScroller className="flex-1">
              <MessageScrollerViewport>
                <MessageScrollerContent className="mx-auto w-full max-w-3xl px-4 py-8">
                  {renderTurnItems()}
                  {/* Skeleton only before the first visible activity of the
                      turn; once thinking/tool/text arrives, that is the indicator. */}
                  {status === "submitted" && (
                    <MessageScrollerItem className="flex flex-col gap-3">
                      <Skeleton className="h-4 w-3/4" />
                      <Skeleton className="h-4 w-1/2" />
                      <Skeleton className="h-20 w-full" />
                    </MessageScrollerItem>
                  )}
                </MessageScrollerContent>
              </MessageScrollerViewport>
              <MessageScrollerButton />
            </MessageScroller>
          </MessageScrollerProvider>
        )}

        <div className="max-w-3xl mx-auto w-full px-4 pb-4 pt-2">
          <form onSubmit={handleSubmit}>
            <InputGroup className="rounded-2xl bg-card">
              <InputGroupTextarea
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
                aria-label="سؤالك"
                placeholder="اكتب سؤالك هنا..."
                className="max-h-[200px] min-h-[44px]"
              />
              <InputGroupAddon align="block-end" className="flex-wrap">
                {models.length === 0 ? (
                  <InputGroupButton
                    size="sm"
                    onClick={() => router.push("/settings/providers")}
                  >
                    أضف مزوداً لبدء المحادثة
                  </InputGroupButton>
                ) : (
                  <ModelSelector
                    open={modelSelectorOpen}
                    onOpenChange={setModelSelectorOpen}
                  >
                    <ModelSelectorTrigger asChild>
                      <InputGroupButton size="sm">
                        {selectedModel?.chefSlug && (
                          <ModelSelectorLogo
                            provider={selectedModel.chefSlug}
                          />
                        )}
                        {selectedModel?.name && (
                          <ModelSelectorName>
                            {selectedModel.name}
                          </ModelSelectorName>
                        )}
                      </InputGroupButton>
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
                    <InputGroupButton size="sm" aria-label="مستوى التفكير">
                      {variantLabel(variant)}
                      <ChevronDown />
                    </InputGroupButton>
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

                <InputGroupButton
                  className="ms-auto"
                  variant="default"
                  size="icon-sm"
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
                  {status === "submitted" ? (
                    <Spinner />
                  ) : status === "streaming" ? (
                    <Square />
                  ) : (
                    <ArrowUp />
                  )}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </form>
          <p className="mt-2 text-center text-xs text-muted-foreground/60">
            قد يخطئ الذكاء الاصطناعي، تحقق من المصادر
          </p>
        </div>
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
