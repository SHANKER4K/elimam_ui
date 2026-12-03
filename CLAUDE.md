# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

SHK Islam: an Arabic, RTL Quran/hadith research app with AI chat, search and notes. `README.md` covers features and first-time setup; `DESIGN.md` is the design system (palette, type, motion) to follow for UI work.

@AGENTS.md

## Corrections to AGENTS.md / README.md

- The backend is not at `../backend/`. In this checkout it is `../islam/` (repo `SHANKER4K/islam`, with its own `CLAUDE.md`). Read `../backend/` as `../islam/` everywhere.
- `src/lib/search.ts` no longer exists. `src/lib/quran-search-engine.ts` and `src/lib/embed.ts` (used only by `db:seed-embeddings`) are leftovers from in-app search.
- `db:seed` skips tables that are already filled. It never touches `search_vector`, and sets `textSimple` (via `ArabicServices.removeTashkeel`) for ayahs only. `hadiths.text_simple` is filled by regex in `db:migrate-search`.
- Nothing in this repo creates the `search_vector` columns that `db:migrate-search` indexes, so that script fails on a database that lacks them. No Python file in `../islam/` mentions `search_vector`.
- `.gitignore` has `*.sql`, so generated migrations are not committed: `drizzle/` holds only `meta/` snapshots and `relations.ts`. `db:migrate` can't rebuild a database from a fresh clone, and a new migration needs `git add -f`.

## Tests

```bash
bun test src/lib/notes.test.ts      # one file
bun test -t "buildFiltersPayload"   # tests whose name matches
```

Tests import from `bun:test` and sit next to the module in `src/lib/`. `tsconfig.json` excludes them, so `typecheck` does not cover them.

## How a request flows

Data reaches the UI by two separate routes:

- **Postgres through Drizzle, inside Next.js:** Quran, hadith and theme pages (`src/lib/{quran,hadith,themes}.ts`), notes (`src/app/api/notes/`), the chat model list (`src/lib/chat-models.ts`) and Better Auth (`src/lib/auth.ts`).
- **Relay to FastAPI:** search (`/api/search`), chat (`/api/chat`), and keys, messages, sessions and provider connections (`/api/backend/[...path]`, limited to an allowlist). Each relay checks the Better Auth session, then signs the user id with `identityHeaders()` (`src/lib/identity.ts`), whose HMAC formula must match `../islam/identity.py`. Never forward a client-supplied user id or API key.

`src/proxy.ts` only matches `/`, single-segment paths and `/settings/*`, never `/api/*`, so each API route has to check the session itself. The search, chat, backend and notes routes do; `/api/hadith` and `/api/export-image` do not. The `/search` and `/favorites` pages have no check of their own and rely on the proxy.

`/api/backend` and `/api/search` use `API_URL`, falling back to `NEXT_PUBLIC_API_URL`; `/api/chat` reads only `NEXT_PUBLIC_API_URL`.

## Features that span files

- **Chat:** `/` and `/[uuid]` render `src/components/chat.tsx`. The session UUID is created in the browser on first send and used as the AG-UI `threadId`. History lives on the server, so only the new message is sent. `src/lib/chat-events.ts` is a pure fold of AG-UI events into the transcript. Tool-card text comes from event `metadata`, produced by the backend's `api/tool_presenter.py`.
- **Citations and notes:** assistant text carries `<quran>`, `<hadith>`, `<tafsir>`, `<book>`, `<athar>`, `<sunnah>` tags parsed by `src/lib/citation.ts`. Notes key citations as `kind:corpusId` (`src/lib/notes.ts`). Backend corpus book keys (`bukhari`) differ from local Postgres slugs (`sahih-al-bukhari`). Saving a note rebuilds `note_citations` and `note_links` from the document in one transaction.
- **Hadith grades:** write `grade_canonical` (defaults to `unknown`; vocabulary in `src/lib/grade.ts`). The legacy `grade` column stays for the backend.

## Vendored code

`src/components/ai-elements/`, `src/components/auth/` and `src/hooks/use-mobile.ts` are copied from registries and excluded from lint. `LLM.txt` is the Better Auth UI docs index.

---

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.
