const arNumber = new Intl.NumberFormat("ar-EG", { maximumFractionDigits: 1 });

/** Formats a tool duration in Arabic: ms under 1s, seconds after. */
export function formatToolDuration(
  ms: number | null | undefined,
): string | null {
  if (ms === null || ms === undefined) return null;
  if (ms < 1000) return `${arNumber.format(Math.round(ms))} ملّي ثانية`;
  return `${arNumber.format(ms / 1000)} ثانية`;
}

const arDate = new Intl.DateTimeFormat("ar-EG-u-nu-latn", { day: "numeric", month: "long", year: "numeric" });
/** "22 ديسمبر 2026" */
export const formatDate = (date: Date) => arDate.format(date);

const arPlural = new Intl.PluralRules("ar");
/** A count with its Arabic noun: 1 نتيجة، نتيجتان، 3 نتائج، 11 نتيجة. */
export function countOf(n: number, one: string, two: string, few: string): string {
  const rule = arPlural.select(n);
  if (rule === "two") return two;
  return `${n} ${rule === "few" || rule === "zero" ? few : one}`;
}
