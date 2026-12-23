"use client";

import { Streamdown } from "streamdown";
import { CitationCard, type CitationKind } from "@/components/citation-card";
import { IsnadTree } from "@/components/isnad-tree";
import { CITATION_ATTRS, CITATION_TAGS } from "@/lib/citation";
import { isnadId } from "@/lib/isnad";

const allowedTags = { isnad: ["id"], ...Object.fromEntries(CITATION_TAGS.map((t) => [t, CITATION_ATTRS])) };
const components = {
  // drawn from the id alone: whatever an author writes inside the tag is ignored
  isnad: (p: { id?: string }) => {
    const id = isnadId(p.id);
    return id && <IsnadTree id={id} />;
  },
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
      literalTagContent={[...CITATION_TAGS, "isnad"]}
      components={components}
    >
      {md}
    </Streamdown>
  );
}
