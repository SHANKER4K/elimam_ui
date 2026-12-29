// Pure notebook helpers (#15): ref keys, the stored Markdown format, ref
// extraction on save, and export. No React/DOM so they test under `bun test`.

// Search collection → citation kind (the kinds CitationCard renders).
export const COLLECTION_KIND = {
  quran: "quran",
  hadith: "hadith",
  athar: "sunnah",
  tafsir: "tafsir",
  hadith_studies: "study",
  books: "book",
} as const;

// Slash commands: label → search collection.
export const SLASH_COMMANDS = [
  { title: "آية", collection: "quran", aliases: ["aya", "ayah", "quran"] },
  { title: "حديث", collection: "hadith", aliases: ["hadith"] },
  { title: "شجرة أسانيد", collection: "hadith", tree: true, aliases: ["isnad", "sanad", "إسناد", "سند"] },
  { title: "شجرة أسانيد أثر", collection: "athar", tree: true, aliases: ["isnad-athar", "إسناد أثر", "سند أثر"] },
  { title: "أثر", collection: "athar", aliases: ["athar", "اثر"] },
  { title: "قول", collection: "books", aliases: ["qawl", "book"] },
  { title: "تفسير", collection: "tafsir", aliases: ["tafsir"] },
  { title: "شرح حديث", collection: "hadith_studies", aliases: ["study", "sharh", "شرح"] },
] as const;
export type SourceCommand = (typeof SLASH_COMMANDS)[number];

/**
 * Canonical ref key: `${kind}:${corpus id}`, e.g. "quran:2:255" or
 * "hadith:bukhari:1". The backend's hadith ids carry a ".0" suffix
 * (bukhari:1.0); it is dropped so reader pages can build the same key
 * from a book key + number.
 */
export function noteRef(kind: string, id: string): string {
  return `${kind}:${id.replace(/\.0$/, "")}`;
}

// Local hadith book slugs → backend corpus book keys.
export const HADITH_SLUG_TO_KEY: Record<string, string> = {
  "sahih-al-bukhari": "bukhari",
  "sahih-muslim": "muslim",
};

// A note's `doc` column holds `{ md }`: Obsidian-style Markdown whose
// citations are the chat's own tags, one per line:
//   <quran id="2:255" surah="البقرة">…</quran>
// Notes written before the Markdown editor hold BlockNote's block array; they
// are converted on open, and the server keeps the array as `legacy` on the
// first Markdown save.
export type NoteDoc = { md: string; legacy?: unknown[] };

export const CITE_TAG_RE = /<(quran|tafsir|hadith|book|books|athar|sunnah|study)\b([^>]*)>([^\n]*?)<\/\1>/g;
// The isnad tree of a narration. The chat's tag carries the drawing too; a note keeps only its name.
export const ISNAD_TAG_RE = /[ \t]*<isnad\b([^>]*)>[\s\S]*?<\/isnad>[ \t]*/g;
// [[target]] or [[target|label]]; target is a note id or a title.
export const NOTE_LINK_RE = /\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]/g;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/\n+/g, " ");
export const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export function readAttrs(attrs: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of attrs.matchAll(/([a-z_]+)="([^"]*)"/g)) out[m[1]] = unesc(m[2]);
  return out;
}

/** A tree in a note: only which narration, so its drawing always comes from the backend. */
export const isnadTag = ({ id, of }: { id: string; of?: string }) =>
  `<isnad id="${esc(id)}"${of ? ` of="${esc(of)}"` : ""}></isnad>`;

/** One citation as a Markdown line, in the chat's tag format. */
export function citationTag(c: PickedCitation): string {
  const attrs = { id: c.refId, ...(c.grade ? { grade: c.grade } : {}), ...c.meta };
  const a = Object.entries(attrs).map(([k, v]) => ` ${k}="${esc(String(v))}"`).join("");
  return `<${c.kind}${a}>${esc(c.quote)}</${c.kind}>`;
}

/** The Markdown of a stored doc, converting a legacy block array. */
export function noteMarkdown(doc: unknown): string {
  if (Array.isArray(doc)) return blocksToMarkdown(doc as NoteBlock[]);
  const md = (doc as NoteDoc | null)?.md;
  return typeof md === "string" ? md : "";
}

/**
 * A chat answer as note Markdown. The model may write a citation tag inside a
 * sentence or over several lines; a note renders it only alone on one line.
 */
export function answerMarkdown(answer: string): string {
  return answer
    .replace(ISNAD_TAG_RE, (_m, attrs: string) => {
      const { id = "", of } = readAttrs(attrs);
      return `\n\n${isnadTag({ id, of })}\n\n`;
    })
    .replace(
      /[ \t]*<(quran|tafsir|hadith|book|books|athar|sunnah|study)\b([^>]*)>([\s\S]*?)<\/\1>[ \t]*/g,
      (_m, kind: string, attrs: string, quote: string) =>
        `\n\n<${kind}${attrs.replace(/\s+/g, " ")}>${quote.replace(/\s+/g, " ").trim()}</${kind}>\n\n`,
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** The first words of a note as plain text, for a list. `md` may be cut anywhere. */
export function excerpt(md: string, max = 200): string {
  const text = md
    .replace(CITE_TAG_RE, " ")
    .replace(/<\/?[a-z][^>]*(>|$)/gi, " ")
    .replace(NOTE_LINK_RE, (_m, target: string, label?: string) => label ?? target)
    .replace(/!?\[([^\]\n]*)\]\([^)\s]*\)/g, "$1")
    .replace(/^\s*(#{1,6}|>|[-*]( \[[ x]\])?|\d+\.)\s+/gm, "")
    .replace(/[*_~`]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max).trimEnd()}…` : text;
}

/** [[links]] as plain words: the notes they open are the author's own. */
export const unlinkNotes = (md: string) =>
  md.replace(NOTE_LINK_RE, (_m, target: string, label?: string) => label ?? target);

export type ExtractedCitation = {
  blockId: string;
  ref: string;
  quoteSnapshot: string | null;
  gradeSnapshot: string | null;
};

/** Citations and distinct [[link]] targets (note ids or titles) in a note. */
export function extractRefs(md: string): { citations: ExtractedCitation[]; links: string[] } {
  const citations: ExtractedCitation[] = [];
  for (const m of (md ?? "").matchAll(CITE_TAG_RE)) {
    const a = readAttrs(m[2]);
    if (!a.id) continue;
    const kind = m[1] === "books" ? "book" : m[1] === "athar" ? "sunnah" : m[1];
    citations.push({
      blockId: `c${citations.length}`,
      ref: noteRef(kind, a.id),
      quoteSnapshot: unesc(m[3]) || null,
      gradeSnapshot: a.grade || null,
    });
  }
  const links = new Set([...(md ?? "").matchAll(NOTE_LINK_RE)].map((m) => m[1].trim()));
  return { citations, links: [...links] };
}

/** Human source line for a citation footnote. */
export function citationLabel(kind: string, refId: string, meta: Record<string, string>): string {
  const num = refId.split(":").at(-1)?.replace(/\.0$/, "");
  if (kind === "quran") return `القرآن الكريم، ${meta.surah ?? ""} ${meta.ayah_number ?? refId}`.trim();
  if (kind === "tafsir" && meta.tafsir_book) return `تفسير ${meta.tafsir_book}، ${meta.surah ?? ""} ${meta.ayah_number ?? ""}`.trim();
  if (kind === "hadith" && !meta.book_name) return `${meta.book ?? refId.split(":")[0]}، حديث رقم ${num}`;
  return [meta.book_name, meta.author, meta.category_name, meta.page_start && `صفحة ${meta.page_start}`]
    .filter(Boolean)
    .join("، ") || refId;
}

/** Portable Markdown: citation tags become quotes with footnotes, [[id|title]] becomes [[title]]. */
export function exportMarkdown(title: string, md: string): string {
  const notes: string[] = [];
  const body = md
    .replace(CITE_TAG_RE, (_m, kind: string, attrs: string, quote: string) => {
      const { id = "", ...meta } = readAttrs(attrs);
      notes.push(citationLabel(kind, id, meta));
      return `> ${unesc(quote)} [^${notes.length}]`;
    })
    .replace(NOTE_LINK_RE, (_m, target: string, label?: string) => `[[${label ?? target}]]`);
  const foot = notes.length ? `\n\n${notes.map((f, i) => `[^${i + 1}]: ${f}`).join("\n")}` : "";
  return `# ${title}\n\n${body.trimEnd()}${foot}\n`;
}

// --- Legacy BlockNote JSON → Markdown -------------------------------------

// Minimal structural view of BlockNote's JSON.
type InlineNode = { type: string; text?: string; href?: string; styles?: Record<string, unknown>; content?: InlineNode[]; props?: Record<string, string> };
export type NoteBlock = {
  id: string;
  type: string;
  props?: Record<string, string | boolean | number>;
  content?: InlineNode[] | unknown;
  children?: NoteBlock[];
};

function inline(nodes: unknown): string {
  if (!Array.isArray(nodes)) return "";
  return (nodes as InlineNode[]).map((n) => {
    if (n.type === "noteLink") return `[[${n.props?.noteId}|${n.props?.title || "بلا عنوان"}]]`;
    if (n.type === "link") return `[${inline(n.content)}](${n.href ?? ""})`;
    let t = n.text ?? "";
    const s = n.styles ?? {};
    if (!t.trim()) return t;
    if (s.code) t = `\`${t}\``;
    if (s.bold) t = `**${t}**`;
    if (s.italic) t = `*${t}*`;
    if (s.strike) t = `~~${t}~~`;
    return t; // shortcut: underline and colours are dropped; the server keeps the original blocks as `legacy`
  }).join("");
}

function tableRows(content: unknown): string {
  const rows = (content as { rows?: { cells?: unknown[] }[] })?.rows ?? [];
  const cell = (c: unknown) => inline(Array.isArray(c) ? c : (c as { content?: unknown })?.content).replace(/\|/g, "\\|");
  const lines = rows.map((r) => `| ${(r.cells ?? []).map(cell).join(" | ")} |`);
  if (lines.length) lines.splice(1, 0, `|${" --- |".repeat(rows[0].cells?.length ?? 1)}`);
  return lines.join("\n");
}

function block(b: NoteBlock): string {
  const p = b.props ?? {};
  const text = inline(b.content);
  switch (b.type) {
    case "heading": return `${"#".repeat(Math.min(Number(p.level) || 1, 6))} ${text}`;
    case "bulletListItem": case "toggleListItem": return `- ${text}`;
    case "numberedListItem": return `1. ${text}`;
    case "checkListItem": return `- [${p.checked ? "x" : " "}] ${text}`;
    case "quote": return `> ${text}`;
    case "codeBlock": return `\`\`\`${p.language ?? ""}\n${text}\n\`\`\``;
    case "divider": return "---";
    case "table": return tableRows(b.content);
    case "image": return `![${p.caption || p.name || ""}](${p.url ?? ""})`;
    case "audio": case "video": case "file": return `[${p.name || p.url || b.type}](${p.url ?? ""})`;
    case "citation": {
      let meta: Record<string, string> = {};
      try { meta = JSON.parse(String(p.meta || "{}")); } catch {}
      return p.refId
        ? citationTag({ kind: String(p.kind), refId: String(p.refId), quote: String(p.quote ?? ""), grade: String(p.grade ?? ""), meta })
        : "";
    }
    default: return text;
  }
}

const LIST = new Set(["bulletListItem", "numberedListItem", "checkListItem", "toggleListItem"]);

export function blocksToMarkdown(blocks: NoteBlock[], indent = ""): string {
  let out = "";
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    if (i > 0) out += LIST.has(b.type) && prev && LIST.has(prev.type) ? "\n" : "\n\n";
    out += block(b).split("\n").map((l) => indent + l).join("\n");
    if (b.children?.length) out += `\n${LIST.has(b.type) ? "" : "\n"}${blocksToMarkdown(b.children, indent + "  ")}`;
  });
  return out;
}

export type PickedCitation = {
  kind: string;
  refId: string;
  quote: string;
  grade: string;
  meta: Record<string, string>;
};

const META_KEYS = ["surah", "surah_number", "ayah_number", "tafsir_book", "book", "hadith_number", "book_name", "author", "category_name", "page_start", "page_end", "heading", "unit_type", "book_type_label"];

/**
 * Vector-search hit → citation block props. The ref id is rebuilt from the
 * structured fields when present (the same "2:255" / "bukhari:1" shapes the
 * chat's citation tags and the reader pages use), else the corpus id.
 */
export function hitToCitation(
  collection: keyof typeof COLLECTION_KIND,
  payload: Record<string, unknown>,
): PickedCitation {
  const meta: Record<string, string> = {};
  for (const k of META_KEYS) if (payload[k] != null && payload[k] !== "") meta[k] = String(payload[k]);
  const { surah_number: s, ayah_number: a, tafsir_book: t, book: b, hadith_number: n } = meta;
  const refId =
    collection === "quran" && s && a ? `${s}:${a}`
    : collection === "tafsir" && t && s && a ? `${t}:${s}:${a}`
    : collection === "hadith" && b && n ? `${b}:${n}`
    : String(payload.ids ?? payload.chunk_id ?? payload.id ?? "");
  return {
    kind: COLLECTION_KIND[collection],
    refId,
    quote: String(payload.text ?? ""),
    grade: payload.grade ? String(payload.grade) : "",
    meta,
  };
}
