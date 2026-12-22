# Elimam — Design System

A documented Arabic research workspace: warm neutrals, one blue accent, and grades that are impossible to miss. The text is the product.

The reference for layout and interaction is [`docs/design/elimam-prototype.html`](docs/design/elimam-prototype.html). The tokens live in `src/app/globals.css`; this file says how to use them.

## Colour

Components use the shadcn variables. Light in `:root`, dark in `.dark` (next-themes, default `system`).

| Variable | Light | Dark | Use |
|---|---|---|---|
| `--background`, `--card`, `--popover` | `#ffffff` | `#191817` | page and raised surfaces |
| `--muted`, `--secondary`, `--sidebar` | `#f6f5f4` | `#211f1d` | panels, sidebar |
| `--surface-sunk` | `#efedea` | `#2a2724` | wells |
| `--foreground` | `rgba(0,0,0,.95)` | `rgba(255,255,255,.92)` | text |
| `--muted-foreground` | `#615d59` | `#a8a29a` | secondary text |
| `--primary`, `--ring` | `#0075de` | `#5aa9f5` | actions and verification only |
| `--accent` | black 5% | white 6% | **hover surface**, not the brand colour |
| `--border`, `--input` | black 10% | white 12% | lines |
| `--destructive` | `#b42318` | `#f3908d` | delete, errors |

- Blue means "you can act on this" or "this was checked". Never decoration.
- Small blue text on a grey panel uses `--sidebar-primary` (`#0062bd` light); `--primary` is only 4.2:1 there.
- The prototype's `--meta` grey (`#a39e98`, 2.7:1 on white) is for placeholders and decoration only. Informational text uses `--muted-foreground`.

## Grades

Each grade has a `--grade-<name>-bg` / `--grade-<name>-fg` pair: `sahih`, `hasan`, `daif`, `very_daif`, `mawdu`, `unknown`. `very_daif` shares the `mawdu` colours.

- Always show the Arabic label. Colour is never the only signal.
- `daif`, `very_daif`, `mawdu` and `unknown` also carry a caution (`--caution-bg`, `--caution-border`, `--caution-fg`).
- The Quran is never graded.

## Type

| Tier | Face | Utility | Use |
|---|---|---|---|
| Interface | Tajawal 400/500/700 | `font-sans`, `font-arabic` | everything, titles in 700 |
| Quotes | Amiri 400/700 | `font-quote` | hadith, athar, tafsir, blockquotes |
| Quran | Amiri Quran | `font-quran` | ayat only |

- Sizes: 12, 13, 14, 16, 20, 26, 32, and 18, 22, 28 for scripture. **12px is the floor**: Arabic with tashkeel is unreadable below it.
- Line height: 1.3 tight, 1.45 headings, 1.7 body, 2.05 scripture (`leading-scripture`).
- No letter-spacing on Arabic text; it breaks the joining.
- Amiri Quran contains every character in the stored Quran text. Change this face only after someone who reads Arabic well has checked every mark.
- Image export still uses KFGQPC (`public/fonts/`) until that feature is removed.

## Layout and shape

- RTL first. Use logical properties (`ms-`, `pe-`, `start`). `components.json` has `rtl: true`, so `shadcn add` writes logical classes, and `DirectionProvider` in `layout.tsx` tells Radix menus and tabs the direction. Physical `side="left"`/`"right"` on popovers is intentional.
- Spacing: 4, 8, 12, 16, 20, 24, 32, 48.
- Radius: 4 (`rounded-sm`), 8 (`rounded-lg`), 12 (`rounded-xl`), pill.
- One column measure, `--measure` (780px); running prose `--prose` (68ch). Sidebar 272px.
- The sidebar starts closed. Hovering its button shows it over the page; clicking pins it beside the page.
- Below 768px the sidebar is a drawer behind a 48px top bar.
- Elevation is faint. A border usually does the job.

## Screens

- The sidebar lists new chat, Themes and notes. Quran, hadith and search pages are opened from ⌘K, which asks the Imam first unless the query is a page name.
- One failure card for every page: `src/components/error-card.tsx`, a red message with a button that fixes it.
- A citation in a published article is labelled "نصٌّ نقله الكاتب": a writer can edit the tag, so it must not claim to come from the database.
- The Imam never writes in a note directly. His text arrives as green and red blocks, each accepted or rejected.
- Better Auth screens take their Arabic from `src/lib/auth/arabic.ts`.

## Motion

150ms for state changes, 200ms for panels, `cubic-bezier(0.2, 0, 0, 1)`. Honour `prefers-reduced-motion`.
