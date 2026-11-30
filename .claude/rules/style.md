---
name: style
description: The site's visual rules for app windows - the gray panel face with black ink, the muted-ink token, contrast minimums, and why an app's own background rule is not enough.
paths:
  - "korczak-xyz/src/styles/**"
  - "korczak-xyz/src/components/**"
  - "korczak-xyz/src/pages/**"
  - "korczak-xyz/src/layouts/**"
---

## Style guide: app windows are gray, and text has to be readable

Owner, 30 Nov 2026, after seeing it more than once: *"tło w okienku powinno być szare i fonty
kontrastujące"*. The gift draw shipped as white and pale-gray text on teal. Every new app and every
UI change is checked against this file.

### Two kinds of window

- **A page** (blog post, about, courses, the apps index, 404): `.window-content` as it is —
  teal, white text, yellow/cyan/green headings, the rainbow title. That palette is built for teal
  and only for teal.
- **An app or a form** (anything under `/apps/` with controls, sign-in, account, admin): the
  **Win95 panel face** — `--retro-gray` background, `--retro-black` text. Put **`app-face`** on the
  window's content div: `<div class="window-content app-face foo-content">`, or
  `<PageContent face="app">` for the pages built on `PageContent`.

**Always use `app-face`, never only your own `.foo-content { background: gray }`.** The two have
the same specificity, so which wins depends on the order the bundler emits the stylesheets — and
that order differs between `astro dev` and the production build. The gift draw was gray locally
and teal on korczak.xyz. `.window-content.app-face` (two classes) wins either way, and it also
resets the site's teal-only heading and link colours to black and navy inside the window (at the
specificity of a bare `h1`/`a`, so an app's own class on a heading still wins).

Exceptions, deliberately not `app-face`: game surfaces that paint the whole window themselves
(solitaire's felt, the trucker's road, pipes' black), and the tuner, whose readout is an
instrument display in green/yellow/cyan on teal.

### Ink on the panel face

| Use | Token | On `#c0c0c0` |
|---|---|---|
| Text, headings, labels | `--retro-black` | 12.6:1 |
| Secondary text: hints, notes, counts, meta | `--retro-ink-muted` (`#404040`) | 6.4:1 |
| Links | `--retro-navy` | 8.6:1 |
| Errors | `--retro-red` on gray is 2.9:1, so error text is also **bold** or sits on white | |

**`--retro-dark-gray` (`#808080`) is a bevel shade, not an ink.** On the gray face it is 2:1 and
reads as disabled text. Use it for `border`, outset/inset shading and genuinely disabled controls
only — never for text somebody is meant to read. The minimum for any text is **4.5:1** (WCAG AA);
check a new colour pair before using it.

Never white, yellow, cyan or magenta text on the gray face or on white. Those are the page palette.

### Before pushing a UI change

Open the page from a **production build** (`npm run build && npx astro preview`), not only
`astro dev` — the stylesheet order bug above does not reproduce in dev — and look at it on a phone
width and a desktop width. Layout shift is checked at the same time (CLAUDE.md, *Nothing moves
when something loads*).
