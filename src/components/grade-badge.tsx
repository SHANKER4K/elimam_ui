"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { GRADE_LABELS, normalizeGrade, type GradeCanonical } from "@/lib/grade";

const STYLES: Record<GradeCanonical, string> = {
  sahih: "bg-(--grade-sahih-bg) text-(--grade-sahih-fg)",
  hasan: "bg-(--grade-hasan-bg) text-(--grade-hasan-fg)",
  daif: "bg-(--grade-daif-bg) text-(--grade-daif-fg)",
  very_daif: "bg-(--grade-very_daif-bg) text-(--grade-very_daif-fg)",
  mawdu: "bg-(--grade-mawdu-bg) text-(--grade-mawdu-fg)",
  unknown: "bg-(--grade-unknown-bg) text-(--grade-unknown-fg)",
};

/**
 * Grade pill. `grade` may be a canonical value or any raw label (legacy enum,
 * citation-tag Arabic, a stored favorite); `raw` and `grader` go in the tooltip.
 */
export function GradeBadge({
  grade,
  raw,
  grader,
}: {
  grade: string | null | undefined;
  raw?: string | null;
  grader?: string | null;
}) {
  const canonical = normalizeGrade(grade);
  const label = GRADE_LABELS[canonical];
  // The raw label (e.g. "Sahih Isnaad") is more precise than our bucket.
  const detail = [raw, grader].filter(Boolean).join(" — ");

  const pill = (
    <span
      className={`text-xs px-2 py-0.5 rounded-full ${STYLES[canonical]} font-medium inline-flex items-center gap-1.5`}
      aria-label={detail ? `${label}: ${detail}` : label}
      tabIndex={detail ? 0 : undefined}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {label}
    </span>
  );
  if (!detail || detail === label) return pill;
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>{pill}</TooltipTrigger>
        <TooltipContent>{detail}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
