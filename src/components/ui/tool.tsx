"use client"

import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import {
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace"
import { formatToolDuration } from "@/lib/format"
import {
  Book,
  BookOpen,
  Landmark,
  Library,
  List,
  ScrollText,
  Search,
  Settings,
  XCircle,
} from "lucide-react"

export type ToolPreviewRow = { ids?: string; text: string }

/** Tool-card fields; filled from AG-UI tool-call event metadata (lib/chat-events). */
export type ToolCall = {
  title: string
  subtitle?: string
  icon?: string
  status: "running" | "ok" | "empty" | "error"
  summary?: string
  count?: number | null
  durationMs?: number | null
  errorMessage?: string
  preview?: ToolPreviewRow[]
}

const ICONS: Record<string, typeof Search> = {
  search: Search,
  quran: BookOpen,
  tafsir: Book,
  hadith: ScrollText,
  book: Library,
  athar: Landmark,
  list: List,
  tool: Settings,
}

const ToolLine = ({ call }: { call: ToolCall }) => {
  const running = call.status === "running"
  const failed = call.status === "error"
  const Icon = failed ? XCircle : (call.icon && ICONS[call.icon]) || Settings
  const outcome = failed
    ? "فشل"
    : call.status === "empty"
      ? "لا توجد نتائج"
      : !running && call.summary
  const meta = [outcome, formatToolDuration(call.durationMs)]
    .filter(Boolean)
    .join(" · ")

  return (
    <TraceLine status={running ? "running" : failed ? "error" : undefined}>
      <TraceIcon>{running ? <Spinner /> : <Icon />}</TraceIcon>
      <TraceTitle>
        {call.title}
        {call.subtitle && ` — ${call.subtitle}`}
      </TraceTitle>
      {meta && <TraceDescription>{meta}</TraceDescription>}
    </TraceLine>
  )
}

export type ToolProps = {
  call: ToolCall
  open: boolean
  onOpenChange: (open: boolean) => void
}

const Tool = ({ call, open, onOpenChange }: ToolProps) => {
  const error = call.status === "error" ? call.errorMessage : undefined
  const line = <ToolLine call={call} />

  if (!error && !call.preview?.length) return line

  return (
    <TraceCollapsible open={open} onOpenChange={onOpenChange}>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="flex flex-col gap-2">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {call.preview?.map((row, i) => (
          <div key={i} className="flex items-start gap-2">
            {row.ids && (
              <Badge variant="outline" dir="ltr" className="font-mono">
                {row.ids}
              </Badge>
            )}
            <p dir="rtl" className="font-arabic text-sm leading-7 whitespace-pre-wrap">
              {row.text}
            </p>
          </div>
        ))}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  )
}

export { Tool, ToolLine }
