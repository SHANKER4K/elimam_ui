"use client";

import { type ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { mermaid } from "@streamdown/mermaid";

// Per drawing, not mermaid.initialize(): that is global and would restyle every
// other diagram. Colours are CSS below, so they follow the theme.
const LAYOUT = `%%{init: ${JSON.stringify({
  fontFamily: "inherit",
  themeVariables: { fontSize: "13px" },
  flowchart: { useMaxWidth: false, nodeSpacing: 10, rankSpacing: 28, wrappingWidth: 100, padding: 6 },
})}}%%\n`;

const COLOURS = [
  "[&_.node_:is(rect,path,polygon)]:fill-card! [&_.node_:is(rect,path,polygon)]:stroke-foreground/25!",
  "[&_.nodeLabel]:text-foreground!",
  "[&_.edge-thickness-normal]:stroke-foreground/40! [&_.edge-thickness-thick]:stroke-foreground!",
  "[&_.marker]:fill-foreground! [&_.marker]:stroke-foreground!",
  "[&_.node.weak_rect]:fill-(--caution-bg)! [&_.node.weak_rect]:stroke-(--caution-border)! [&_.node.weak_.nodeLabel]:text-(--caution-fg)!",
  "[&_.node.gap_rect]:[stroke-dasharray:4_3]! [&_.node.gap_.nodeLabel]:text-muted-foreground!",
  "[&_.node.unknown_rect]:[stroke-dasharray:1_3]! [&_.node.unknown_rect]:stroke-foreground/60!",
].join(" ");

type IsnadProps = {
  shown?: string | number;
  total?: string | number;
  /** Our ids held by the one source record the chains come from. */
  covers?: string;
  /** "text" when the chains were read from the narrations themselves. */
  read?: string;
  children?: ReactNode;
};

/**
 * The chains of a narration, from the <isnad> tag the backend fills in. Shown at
 * its natural size and scrolled: fitted to the column, the names are unreadable.
 * Spans only, like the citation card: it may be placed inside a paragraph.
 */
export function IsnadGraph({ shown, total, covers = "", read, children }: IsnadProps) {
  const source = String(children ?? "").trim();
  const id = `isnad-${useId().replace(/\W/g, "")}`;
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let stale = false;
    mermaid
      .getMermaid()
      .render(id, LAYOUT + source)
      .then((result) => !stale && setSvg(result.svg))
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [id, source]);

  // Open on the narration's own chain. The backend writes it first, so its
  // second box is near the top of it.
  useLayoutEffect(() => {
    const second = box.current?.querySelectorAll(".node")[1];
    if (!second) return;
    const node = second.getBoundingClientRect();
    const view = box.current.getBoundingClientRect();
    box.current.scrollLeft += node.x + node.width / 2 - (view.x + view.width / 2);
  }, [svg]);

  const merged = covers.split(" ").length > 1;

  return (
    <span role="figure" className="my-3 block overflow-hidden rounded-xl border border-border bg-card">
      <span
        ref={box}
        dir="rtl"
        tabIndex={0}
        role="group"
        aria-label="رسم الأسانيد"
        className={`block overflow-x-auto p-4 ${COLOURS}`}
      >
        {failed ? (
          <span className="text-sm text-muted-foreground">تعذّر رسم الأسانيد.</span>
        ) : svg ? (
          <span className="mx-auto block w-max" dangerouslySetInnerHTML={{ __html: svg }} />
        ) : (
          <span className="text-sm text-muted-foreground">جارٍ رسم الأسانيد…</span>
        )}
      </span>
      <span className="block border-t border-border bg-muted px-4 py-2 text-[13px] leading-relaxed text-muted-foreground">
        {read
          ? `${Number(total) > 1 ? `${shown} من ${total} طريقًا لهذا اللفظ في كتبنا، والسهم الغليظ سند هذا النص` : "سند هذا النص"} كما قُرئ منه. الملوّن راوٍ ضعيف أو مجهول، والمنقّط لم نتبيّن من هو.`
          : `${shown} من ${total} طريقًا في الكتب التسعة. السهم الغليظ سند هذا الحديث، والملوّن راوٍ ضعيف أو مجهول.`}
        {merged && " يجمع المصدر هذا الحديث وأحاديث مجاورة له في موضع واحد، فقد يكون بعض الأسانيد الغليظة لها."}{" "}
        {read ? "تراجم الرجال:" : "المصدر:"}{" "}
        <a
          href="https://huggingface.co/datasets/emadjumaah/hadith-kg"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
        >
          مشروع الجامع
        </a>
      </span>
    </span>
  );
}
