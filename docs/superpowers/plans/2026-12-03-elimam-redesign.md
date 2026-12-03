# Elimam Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move SHK Islam to the new "Elimam" design (prototype `index.html`) without losing working behaviour or stored notes.

**Architecture:** Restyle the existing Next.js app in place, route by route. The prototype is the visual and interaction reference, not code to port: it switches views in one page and keeps data in `localStorage`, while the app keeps its URLs, server rendering, Postgres and the FastAPI relays. New backend work is limited to resolving one reference, listing athar, and filtering weak search hits.

**Tech Stack:** Next.js 16.3.5, Tailwind v4, shadcn/ui, BlockNote 0.57.0, cmdk, next-themes, Drizzle, FastAPI + Qdrant (`../islam`). **No new npm dependencies.**

**Status:** plan only. Nothing here has been built or run.

---

## Decisions to make first

Each has a recommended default. The tasks below assume the default.

### 1. Note editor: keep BlockNote, do not adopt Nimbalyst

> **Decided 2026-12-03:** the user chose Obsidian-style Markdown live preview. Notes now use CodeMirror 6 (branch `redesign/notes-markdown`); BlockNote is removed. Stored block notes convert to Markdown on open, and the server keeps the original blocks as `doc.legacy`. The Task 7 items about BlockNote menus, toolbars and paste no longer apply.

| | Nimbalyst editor | BlockNote (already in the app) |
|---|---|---|
| Open source | MIT | MPL-2.0 (the packages used here) |
| How to get it | `@nimbalyst/runtime` is `"private": true` and not on npm. You would copy source out of a desktop app | Installed |
| Size | The editor's import closure is about 383 files / 78,000 lines, with 40+ third-party packages (Mermaid, Vega, Yjs, many Lexical packages) | No change |
| Model | Markdown editor | Blocks, which matches the design |
| RTL | Partial: a theme class plus a separate extension | Working today with `dir="auto"` and CSS |
| Existing work | Rewrite citation blocks, `[[links]]`, slash menu, autosave, ref indexing; convert stored notes | Reused |

The design's editor is paragraphs plus citation cards, with plain-text paste. That is much less than either editor offers.

- **Recommended:** keep BlockNote and restrict and restyle it (Task 6).
- If BlockNote cannot be made to look like the design, the next option is plain Lexical (MIT, the library Nimbalyst is built on).
- If you still want Nimbalyst, spend at most two days on a spike first. Go only if all of these hold: it builds inside Next.js without the Claude/Codex SDKs or Monaco; a note with Arabic paragraphs and a citation card edits correctly in RTL; stored BlockNote JSON converts without loss; you accept maintaining the copied code yourself.

**Also looked at: [`h4ni0/obsidian-web`](https://github.com/h4ni0/obsidian-web)** (commit `19954ef`, read but not run). A CodeMirror 6 Markdown editor with Obsidian-style live preview, about 1,100 lines of editor code, with per-line `dir="auto"` that suits mixed Arabic and English.

- It has **no licence** (no file, none in `package.json`, none on GitHub), so its code and bundled Qomra fonts may not be copied without the author's permission.
- It edits Markdown text. This design needs citation cards, so it would need a new block-widget extension, conversion of stored notes, and a rewrite of `extractRefs`.
- Its notes app and sync server (one blob per vault, no authentication) do not fit this app.
- **Recommended:** keep BlockNote. If Markdown live preview is what you want, write the editor on CodeMirror 6 (MIT) and re-plan Task 7.

### 2. Features the design does not show

| Feature | Recommended default |
|---|---|
| `/search` (methods, filters) | Keep; reach it from the ⌘K palette |
| Favorites, about, reading progress, English translations | Keep; they pick up the new tokens |
| Sign-in screens, security and session settings, admin users | Keep |
| `[[note links]]`, Markdown export | Keep |
| Theme toggle (design follows the system only) | Keep the toggle, default to `system` |
| Model effort/variant selector | Keep, inside the model menu |
| Image export | **Remove.** `/api/export-image` has no session check, injects input into HTML, and returns 501 on Vercel |

### 3. Smaller choices

- **Domain:** rename the product to Elimam, keep `shkislam.vercel.app` until a new domain exists.
- **Attach button:** drop it. In the prototype it only says uploads are not part of the demo.
- **Reader "editorial summary":** do not ship it. The prototype's summaries are seed text. Show the real fields the database already has (`ayahs.tafsir_text`, `asbab_nuzul`, `hadiths.sharh`) under their own labels.
- **Trash:** add "delete forever" inside the trash. The prototype only restores, which would leave users no way to remove a note.

---

## Global constraints

- RTL first: `lang="ar"`, `dir="rtl"`; use logical properties (`ms-`, `pe-`, `start`).
- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code (`AGENTS.md`).
- Keep existing routes and URLs.
- Keep the AG-UI transport, `src/lib/chat-events.ts`, the citation tags, and the `note_citations` / `note_links` indexing.
- Grade vocabulary stays `very_daif`. The prototype's `daif_jiddan` is the same thing.
- Quran is never graded.
- A schema change needs the Drizzle migration here (`git add -f`, since `*.sql` is ignored) and a grep of `../islam/api/` for the table.
- The development host also runs the production containers. Do not restart or rebuild them as part of this work.
- Every task ends with `bun run test && bun run typecheck && bun run lint && bun run build`, plus its own check, in light and dark, at 1280px and 375px.

---

## Task 0: Prepare

- [ ] Rotate every credential that has been committed to the repo. This does not depend on the redesign and should not wait for it.
- [x] Stop tracking the agent transcript folder and ignore it.
- [x] `bun install`, then record the baseline (below).
- [x] Copy the prototype to `docs/design/elimam-prototype.html`, keeping its font licence comment.
- [x] Fix the prototype: its script used `#askBtn` but the element was missing, so `wire()` threw and later handlers never attached.
- [x] Open all six views of the fixed prototype in a headless DOM with no script errors.
- [ ] Look through the fixed prototype in a real browser. This is the reference for all later tasks.
- [x] Branch from `master`. One PR per task.
- [x] Get a passing `build` on Node (Vercel preview of PR #26).

**Baseline, 2026-12-03, Bun 1.3.11 with no Node and no `.env`** (use `bun --bun run …` where Node is missing):

| Check | Result |
|---|---|
| test | 20 pass, 0 fail |
| typecheck | pass |
| lint | 0 errors, 4 warnings |
| build | passes on Vercel. It does not finish under Bun on a machine without Node |

## Task 1: Tokens, fonts, name

**Files:** `src/app/globals.css`, `src/app/layout.tsx`, `DESIGN.md`, `src/lib/seo.ts`, `src/app/about/page.tsx`, `src/components/{app-sidebar,copy-button}.tsx`, the three `opengraph-image.tsx` files.

- [x] Map the prototype's tokens onto the shadcn variables so existing components change without edits:

  | Prototype | App variable |
  |---|---|
  | `--bg` | `--background`, `--card`, `--popover` |
  | `--surface` | `--muted`, `--secondary`, `--sidebar` |
  | `--fg` | `--foreground` |
  | `--muted` | `--muted-foreground` |
  | `--accent` (blue) | `--primary`, `--ring` |
  | `--hover` | `--accent` (in shadcn this is the hover surface, **not** the brand colour) |
  | `--border` | `--border`, `--input` |
  | `--danger` | `--destructive` |
  | radius 8px | `--radius` |
  | grade pairs | new `--grade-<name>-bg` / `--grade-<name>-fg` |

- [x] Put the dark values in the existing `.dark` block (next-themes stays); set `defaultTheme="system"`.
- [x] Load Noto Sans Arabic (variable, so existing 500 and 800 weights still work) and Noto Kufi Arabic (700) with `next/font/google`. The prototype embeds subsets of these; do not copy the base64. Remove Tajawal and Inter.
- [x] Scripture font (**Amiri Quran chosen** after a side-by-side comparison; it contains all 69 distinct characters in the 6,236 verses of quran.com `text_uthmani`): the prototype uses Amiri Quran, the app uses KFGQPC Uthmanic HAFS. Render a sample with small high letters, sajda and waqf marks in both against the stored `text_uthmani`. Switch only if Amiri Quran shows every mark correctly; otherwise keep KFGQPC.
- [x] Add the type scale, line heights and measures (`--measure: 780px`, `--prose: 68ch`).
- [x] `--meta` (#a39e98) is about 2.7:1 on white. Use it for decoration only; small text uses `--muted-foreground`.
- [x] Remove the grain overlay. Rename to Elimam. Rewrite `DESIGN.md` to describe the new system.

**Check:** `grep -ri "shk" src` finds only the domain, two `localStorage` keys (renaming them would lose favorites and reading progress) and test data; every existing page is readable in both themes.

## Task 2: App shell and command palette

**Files:** `src/components/app-sidebar.tsx`, `src/components/sidebar-profile.tsx`, `src/app/layout.tsx`, new `src/components/command-palette.tsx`, `src/proxy.ts`, `src/app/search/vector-search.tsx`.

- [x] Keep the Quran book image as the logo and icons; do not use the prototype's arch mark.
- [x] Sidebar order: workspace button, search (⌘K), new chat, Quran, hadith, themes, "ملاحظاتي" list with new-note, user chip. Favorites, about and the theme button sit above the user chip. The trash link waits for Task 7. Fetch notes from `/api/notes` with TanStack Query and invalidate on create, rename and delete. Hide the list when signed out.
- [x] Mobile: top bar plus the drawer the shadcn `Sidebar` already provides.
- [x] Palette on `ui/command`: pages, notes (`/api/notes?q=`), and "search by meaning", which opens `/search?q=…`. Add `?q=` support to the search page; it has none today. References are added in Task 4.
- [x] Fix `proxy.ts`: the `/:path` matcher redirects `/quran`, `/hadith`, `/themes`, `/about`, `robots.txt` and `sitemap.xml` to sign-in. A public nav is broken without this.

**Check:** signed out, those six URLs load; ⌘K works by keyboard only; the drawer opens and closes at 375px. (Redirect rules are covered by `src/lib/proxy.test.ts`; keyboard and drawer behaviour were checked once in a simulated DOM. Still to look at in a real browser.)

## Task 3: Citation card and grades

**Files:** `src/components/citation-card.tsx`, `src/components/grade-badge.tsx`, `src/lib/grade.ts`.

One card serves chat, reader and notes.

- [x] Layout: status band with the LTR ref id, grade pill (or "قرآن"), source line, text in ﴿ ﴾ or « », caution, "افتح في المكتبة", and in notes "إزالة من الملاحظة". Keep the copy action and the "تطابق تقريبي" marker.
- [x] Caution line for `daif`, `very_daif`, `mawdu`, `unknown`. Rename the `unknown` label to "غير مذكورة". About a third of the index is `unknown`, so this caution will be common; keep it quiet.
- [x] Before showing "مُحقَّق من القاعدة", confirm in `../islam` that every path that stores an assistant message runs `retrieval/citations.py`, including older history. Where that cannot be shown, use "نصٌّ من القاعدة".
- [x] Remove `ExportModal` from here and the other four callers (see Task 8).

**Check:** a test for the caution rule across all six grades and Quran; the same card renders in a chat answer and a note.

## Task 4: Backend: resolve a reference, list athar

**Files:** `../islam/api/search.py`, `../islam/retrieval/retrieve.py`, new `src/app/api/ref/route.ts`.

Quick insert, the reader and the palette need lookup by reference. `by_id`, `by_hadith` and `by_book` already exist but have no HTTP route.

- [ ] `GET /search/resolve?ref=kind:id` for `quran:2:255`, `hadith:bukhari:1`, `tafsir:<book>:2:255`, `sunnah:<book_id>:<chunk>`. A miss is 404. Confirm the `books` and `sunnah` id shapes against real payloads first.
- [ ] Paged athar listing and a real count from Qdrant. Do not hardcode the prototype's 110,984.
- [ ] Next relay: session check plus `identityHeaders()`, like `/api/search`.
- [ ] Add reference results to the palette.

**Check:** backend tests for each kind and a miss; the relay returns 401 signed out.

## Task 5: Chat

**Files:** `src/components/chat.tsx`, `src/app/[uuid]/page.tsx`.

- [ ] Fix first, then restyle: the first answer is lost after `router.push` when `ApiKeyGate` is shown; Enter during a stream starts a second run; a model is selected by id alone.
- [ ] Greeting, suggestion chips, thread and composer as in the prototype.
- [ ] Slash menu `/quran`, `/hadith`, `/بحث` and the quick preview (`/quran 65 2`), using `/api/ref`.
- [ ] Model menu with the variant selector; send and stop.
- [ ] Reword the footer so it promises only what Task 3 confirmed.

**Check:** `chat-events` tests pass; manually: first message with and without a key, stop mid-stream, reload shows the same cards.

## Task 6: Library and reader

**Files:** `src/app/{quran,hadith,themes}/**`, `src/components/{verse-card,hadith-card}.tsx`.

- [ ] Restyle the existing server pages: surah list, hadith books with a grade key and the athar group, theme rows.
- [ ] Detail pages become the reader: ref, grade and caution, scripture, the real tafsir/sharh fields, "مذكور في" via the existing `NoteBacklinks`.
- [ ] A reader for refs with no local page (athar, other books) at `/ref/[ref]`, fed by Task 4.
- [ ] Card links: open Bukhari and Muslim locally by number. The seed floors or drops some hadith numbers, so fix the seed before relying on number lookup.
- [ ] Fix while here: themes pass `hadith.id` where `hadith.hadithId` is needed; the hadith page shows nothing when `matn` is empty.

**Check:** one ayah, one Bukhari hadith and one athar each open from a chat card.

## Task 7: Notes and trash

**Files:** `src/components/notebook/*`, `src/app/notes/**`, new `src/app/notes/trash/page.tsx`, `src/lib/notes.ts`, `src/db/schema.ts`, `src/app/api/notes/**`.

- [ ] Fix first: `keepalive: true` makes every save over 64KB fail (use it only for the `pagehide` flush, and handle large notes there); a failed save throws away the pending change (merge it back and retry).
- [ ] Slash menu offers only the citation commands. Turn off the formatting toolbar, side menu and table handles.
- [ ] Keep the default block types in the schema so existing notes load unchanged. They are no longer offered, not deleted.
- [ ] Paste as plain text. Check the `pasteHandler` API in the installed 0.57.0.
- [ ] Refuse a duplicate ref in one note. Add "remove from note" on the card.
- [ ] Selecting six or more characters shows "ابحث عن دليل", which opens the picker with that query.
- [ ] Header with "إدراج مرجع" and "حذف"; title and sheet as in the prototype.
- [ ] Trash: add nullable `notes.deleted_at`. `DELETE` sets it; add restore and delete forever. Filter deleted notes in all five files that query `notes` (three API routes, two pages). The backend does not query these tables.

**Check:** API tests: a trashed note is absent from list, search and backlinks, and restore brings back its citations; open a note made with headings and `[[links]]` before the change and confirm nothing is lost; save a note over 64KB.

## Task 8: "اسأل الإمام" panel, account, cleanup

**Files:** new `src/components/notebook/ask-panel.tsx`, `src/app/settings/**`, `src/app/auth/[path]/page.tsx`, `../islam` search.

- [ ] Panel: steps, hybrid search on Quran and hadith, then a proposal (fixed lead sentence plus citation cards) with accept and reject. No LLM needed.
- [ ] Keep the proposal in component state until accepted, so autosave cannot store it.
- [ ] Search always returns something, so add a minimum score **in the backend**: the reranker has two score scales (Jev, and the local fallback) and the client cannot tell which was used. Calibrate each on queries with and without an answer. No hit above it means "no source found".
- [ ] Account and providers pages as in the prototype, using the existing Better Auth and provider APIs. The prototype's handle is `users.username`.
- [ ] Restyle the auth screens with the new tokens.
- [ ] Delete image export (route, modal, templates) and the dead search code (`quran-search-engine.ts`, unused packages).
- [ ] Update `README.md`, `CLAUDE.md` and `AGENTS.md`.

**Check:** a nonsense query produces "no source"; reject leaves the stored note byte-identical; `grep -r "export-image" src` is empty.

---

## Risks

- **Scripture rendering** is the one place a visual change can corrupt meaning. Task 1's font comparison needs a human reader.
- **Score threshold** may not separate good from bad hits. If so, ship the panel as "search results to review" without the lead sentence.
- **BlockNote restyling** has limits. Judge it at the start of Task 7 against the prototype's note view.
