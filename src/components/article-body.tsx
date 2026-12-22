"use client";

import { Streamdown } from "streamdown";
import { CitationCard, type CitationKind } from "@/components/citation-card";
import { CITATION_ATTRS, CITATION_TAGS } from "@/lib/citation";

const allowedTags = Object.fromEntries(CITATION_TAGS.map((t) => [t, CITATION_ATTRS]));
const components = {
  ...Object.fromEntries(
    CITATION_TAGS.map((tag) => [
      tag,
      (p: Record<string, unknown>) => <CitationCard {...p} kind={tag as CitationKind} byAuthor />,
    ]),
  ),
  blockquote: ({ children }: { children?: React.ReactNode }) => (
    <blockquote className="border-s-2 border-border ps-3 font-quote text-xl leading-loose">{children}</blockquote>
  ),
};

/**
 * A published note. Leaves out the chat renderer's code highlighting, maths and
 * diagrams, which would triple the page's JavaScript.
 */
export function ArticleBody({ md }: { md: string }) {
  return (
    <Streamdown
      mode="static"
      controls={false}
      className="text-base leading-loose [&>*:first-child]:mt-0"
      allowedTags={allowedTags}
      literalTagContent={[...CITATION_TAGS]}
      components={components}
    >
      {md}
    </Streamdown>
  );
}
