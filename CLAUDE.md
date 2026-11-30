# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Layout

The Astro site is `korczak-xyz/`; all npm commands run from there. `resume/` is a separate
subproject.

## Where it runs

Two vendors in the serving path, one each side (Sentry is a third vendor but sits outside it —
see *Error reporting* below). **Cloudflare** serves the site: `korczak-xyz/wrangler.jsonc` declares a
Worker that is nothing but its own static assets, and the build is a plain `astro build` with no
adapter — no SSR, no API routes, nothing running per request. **GCP** (`korczak-xyz-501720`) is the
backend: Firestore, two gen-2 Cloud Functions in `europe-central2`, Cloud Scheduler, Secret
Manager, a weekly Cloud Batch job that builds the audio guide's pins, the private Cloud Run service
`skin-weights` (SkinTokens skin weights for the RPG's rig, reached only through the RPG gateway —
`.claude/rules/rpg.md`), and the project layer in
`terraform/`. The browser talks to Firestore directly, so those
two halves meet in the client and not on a server.

This was Netlify until August 2026, behind Cloudflare's proxy — which meant two CDNs in the path,
one of them earning the hop by serving 370 static files. `_headers` and `_redirects` are the same
file format on Cloudflare, so nothing about the cache tiers or the redirects moved.

That site was deleted on 30 Aug 2026 and the account is empty, so there is no origin behind any of
this and no rollback to it. Everything below is the whole serving path.

**`www` is a zone Single Redirect** (`http_request_dynamic_redirect` phase, rule *"www -> apex"*):
host equals `www.korczak.xyz` → 301 to `https://korczak.xyz`, path concatenated, query preserved.
It terminates at the edge, so it needs no origin and keeps working even if the Worker is broken.

It is a dashboard object rather than a repo file, and that is forced: Cloudflare rejects a deploy
whose `_redirects` source is absolute (*"Only relative URLs are allowed"*), so unlike `_headers`,
that file cannot match on hostname. **This is the one piece of the serving path not in git** — if
`www` ever stops redirecting, look in Rules → Redirect Rules, not here.

### The zone's records

```
korczak.xyz      AAAA   100::           proxied   <- Cloudflare-managed, the Worker's custom domain
www.korczak.xyz  CNAME  korczak.xyz     proxied   <- exists only to be proxied; the redirect fires first
media            (R2 custom domain)     proxied   <- the songbook's videos, bucket korczak-xyz-media
everyrpg.korczak.xyz  AAAA   100::           proxied   <- Cloudflare-managed, the korczak-xyz-rpg Worker
dresden          A      34.66.172.112   proxied   <- unrelated to this site
korczak.xyz      MX     route{1,2,3}.mx.cloudflare.net   <- Email Routing's own, locked: contact@ -> Gmail
korczak.xyz      TXT    v=spf1 include:_spf.mx.cloudflare.net ~all   _dmarc p=reject   <- receives, sends nothing
mail.korczak.xyz SPF + DKIM for Firebase Auth's mail   <- terraform/cloudflare/mail.tf
```

`100::` is the IPv6 discard prefix, and it is not a placeholder to be tidied away: a Worker custom
domain has no origin server, so Cloudflare points the record at an address that can never answer
and routes the request to the Worker before that matters. The same is true of `www` — the CNAME
target is irrelevant because the Single Redirect returns before any origin is consulted. **Neither
record is a thing to "fix" if it looks wrong.**

### everyrpg.korczak.xyz: the game's production, from releases

The game is *Every RPG* in both locales, and its production host is everyrpg.korczak.xyz (owner, 9 Nov
2026: the name and the host should match). It was *Wanderer* / *Wędrowiec* at rpg.korczak.xyz for
its first day; the internal names — Worker `korczak-xyz-rpg`, project `korczak-rpg`, `env.rpg`,
mode `rpg`, `src-rpg/` — kept the short form, since none of them is seen by a player.

korczak.xyz follows `main`. **everyrpg.korczak.xyz moves only when a GitHub release is published**
(`.github/workflows/rpg-release.yml`; a pre-release does not deploy). Shipping is one button: Actions →
*RPG release* → *Run workflow* with the tag left empty makes a release named
`YYYY-MM-DD-HHMM-<hash>` (UTC, the navbar's short hash) from main and deploys it; naming an existing
tag redeploys it. It is a second Worker, `env.rpg` in `korczak-xyz/wrangler.jsonc`, serving **the game
and nothing else of korczak.xyz** (owner, Nov 2026: "clean experience bez całego narzutu"): a
second Astro source tree, `korczak-xyz/src-rpg/` (see its README), over the same components — the
game at `/` with no navbar or window around it, plus a game-only sign-in and keys page, in both
locales. `npm run build:rpg` builds it in mode `rpg`, which reads `.env.rpg` *instead of*
`.env.production`, and `scripts/rpg-release.mjs` fails the release if any other page reaches
dist/. Rolling back is running that workflow by hand
with an older tag. Its Sentry environment is `rpg`.

**For now it also follows `main`** (owner, 9 Nov 2026, until the game's setup is done): the same
workflow runs on every push to main and deploys that commit — backend and front — without making a
release, so the release list stays the list of real releases. Deleting `branches: [main]` from its
`push:` trigger returns it to releases only. While that line is there, a push to main reaches both
hosts, and everyrpg.korczak.xyz is polled the same way as below, from the build stamp at the
bottom of every page:

```
curl -sS https://everyrpg.korczak.xyz/ | grep -o 'data-commit="[0-9a-f]*"'
```

The stamp (`src-rpg/components/BuildStamp.astro`) is the commit and the build time in the viewer's
zone, the game's equivalent of the navbar's status bar.

**The game's production has a GCP project of its own, `korczak-rpg`** — its own Firestore,
accounts, asset bucket (`korczak-rpg-rpg`) and copies of the three game functions (`rpgDemo`,
`rpgApi`, `rpgJob`), so nothing played on everyrpg.korczak.xyz is shared with korczak.xyz. Its layer is
`terraform/rpg/`, applied by `rpg-terraform.yml` as the site's deployer (Owner on `korczak-rpg`, the
one grant made by hand, with the billing link). The release workflow's `backend` job deploys the
rules and the three functions there as `github-deployer@korczak-rpg`, through a Workload Identity
pool that trusts only the `rpg-production` environment — no push to main can reach it. The one
thing still shared is `skin-weights`, which stays in `korczak-xyz-501720` with an invoker grant
for the game project's runtime account.

**`terraform/cloudflare/`** is the Cloudflare counterpart of `terraform/`: the songbook's R2 bucket
and its `media` domain so far, applied by `.github/workflows/cloudflare.yml` with the same
`CLOUDFLARE_API_TOKEN` wrangler deploys with. The plan to move the zone's DNS and the `www`
redirect in there too is in its README.

## Error reporting

**Sentry**, org `oskar-korczak`, EU region (`de.sentry.io`) — a third vendor alongside Cloudflare
and GCP, added Sep 2026. Two projects, because the two halves have nothing to say about each
other: no page load waits on a collector, and a 3am scheduled failure has no business in the
project you open to ask whether the typing trainer is broken.

| Project | Covers | Configured in |
|---|---|---|
| `korczak-xyz` | every page, and the service worker | `korczak-xyz/src/lib/sentry.ts`, `src/sw/sentry.js` |
| `korczak-xyz-functions` | the four Cloud Functions | `functions/src/sentry.ts` |

**Errors only, deliberately.** No performance tracing and no Session Replay, on either side. The
reasoning is at the top of `src/lib/sentry.ts` and is worth reading before switching either on —
the short version is that every span this site could produce would be a client-only span, and
Replay records the DOM of apps that hold somebody's actual life (the sleep log, the shopping
list). The bundle is 31KB gzipped as configured (27KB on SDK v10); Replay would roughly triple it.

The one exception is **Sentry Logs**, enabled Sep 2026 for `recordMeasurement` in
`src/lib/sentry.ts`: an explicit, structured record of how long something took, sent only where a
caller asks, with numbers and categories and nothing identifying. The audio guide is its only user
so far (the pins, each narration, the first GPS fix — see `.claude/rules/audio-guide.md`,
*Every wait is measured*). Nothing else writes a Sentry log; `log.*` still means breadcrumbs.

The site's own structured logging feeds this rather than sitting beside it. `log.*` in
`src/lib/logger.ts` is unchanged and so are its 165 call sites, but `debug`/`info`/`warn` are now
Sentry breadcrumbs and `error` is a Sentry event. The localStorage ring buffer and the
`users/{uid}/logs` Firestore batches it used to write are gone, along with `src/lib/logSink.ts`.
The batches two accounts had already accumulated — 5,415 documents, ~22 MB — were bulk-deleted on
20 Sep 2026 (`gcloud firestore bulk-delete --collection-ids=logs`), once Sentry had been live for a
day. The collection no longer exists under either account.

The service worker reports by POSTing an envelope by hand (`src/sw/sentry.js`), not through the
SDK. That is not a shortcut — `dist/sw.js` is a classic script assembled by concatenation, which
is the safest thing to hand iOS, and importing an npm package would make it a module and put a
bundler in the middle of `generate-sw.mjs`.

**A headless browser reports nothing.** `navigator.webdriver` drops every event and log on the
page side (`automated()` in `src/lib/sentry.ts`), and the service worker files anything off
korczak.xyz as `preview`. Until Oct 2026 a coding session's own Playwright check on localhost
landed in Sentry like a real crash, and was half of what was open there.

**Releases are the commit hash** — the same `git rev-parse --short HEAD` the navbar's status bar
prints, so an issue and the hash on the page name the same deploy.

**Source maps need `SENTRY_AUTH_TOKEN`, and it takes two things, not one.** The repository secret
(set 20 Sep 2026 — an org token named *GitHub Actions - korczak-xyz source maps*, scope `org:ci`,
which is source-map upload, release creation and code mappings and nothing else), **and** the
`env:` block on the site's Build step in `node.js.yml` that hands it to the build. A secret is not
an environment variable until a step asks for it, so with the secret alone the token exists, the
build goes green, and every Sentry frame is still a line in a minified chunk — which is exactly
what happened for a day between the two.

Without it the build is exactly what it was, minus readable stack traces: `astro.config.mjs` only
adds the upload plugin when the token is present, so a fork and a local build are unaffected. It
is the one Sentry credential that can do damage, so unlike the DSNs — which are public by design
and live in the source — it never reaches the bundle. Rotating it is a new token in Sentry plus
`gh secret set SENTRY_AUTH_TOKEN`; nothing in the repo names its value.

## An example from the game is checked against the quest's data

When explaining how a game engine behaves (the RPG above all) with an example — "Elara stays in the
square because…", "the next beat puts her in…" — **verify that example against the real quest in
Firestore before giving it**, not against what the code suggests should have happened. The game's
state lives in `users/{uid}/rpgSaves/{worldId}` (the quest in progress: beats, `lastLines`,
`history`, `mood`), `users/{uid}/rpgWorlds/{worldId}` (the atlas — every place and every person
with `at` and `line` — and the chronicle) and `users/{uid}/rpgState/current` (which world is
current per language); the payloads are JSON strings (see `.claude/rules/rpg.md`, *On the
account*). Quote the fields that back the example. An example reasoned from the code alone is a
guess, and say so if the data cannot be read.

## Short links

**korczak.xyz/s/{code}** is the site's own link shortener, for any app (first user: the gift draw).
`public/_redirects` rewrites `/s/*` (a 200, the address bar keeps the short link) to the bare page
`src/pages/link.astro`, which reads `shortLinks/{code}` with one unauthenticated Firestore REST
`get` and `location.replace`s itself with the stored path. No server, same as everything else.

To give an app short links: `useShortLink(url, uid)` (`src/hooks/useShortLink.ts`) for a signed-in,
approved account; `shorten`/`unshorten` in `src/utils/shortLinks/store.ts` underneath. One link per
owner and path, found again rather than minted twice. Codes are 6 characters from an alphabet with
no 0/o/1/l/i. The target is a **path on this site only** — enforced in `firestore.rules` (the short
links block) and again by the page — so it is never an open redirect.

## Solitaire Game

The solitaire game is at `/apps/solitaire/`. A JavaScript debug interface is available at
`window.solitaire` when the game is loaded — see the `solitaire-debug` skill.

## Where the rest of this lives

The per-app documentation is in `.claude/rules/`, loaded automatically when you work on files
that app owns. Each file is the design rationale and the failure contracts for one app — the
things the code cannot explain about itself. Read the relevant one before changing behaviour
there; they exist because most of what is in them was learnt by breaking something.

| File | Covers |
|---|---|
| `.claude/rules/accounts.md` | Who may use the site: sign-up, the approval every account waits for, the panel at `/apps/admin/`, the two rules files that enforce it |
| `.claude/rules/typing.md` | The typing trainer: progress sync by lineage, Firestore client health, the localStorage budget, frontend logging |
| `.claude/rules/flashcards.md` | The guitar flashcards: both decks, the shared SM-2 scheduler, the mixed sitting, the neck cards and the chord cards |
| `.claude/rules/baby-sleep.md` | The baby sleep log: entries, routines, stats, the climate tab, targets, sharing |
| `.claude/rules/events.md` | Event Watch: the corpus, the one matcher in two runtimes, web push, the classifier, Terraform |
| `.claude/rules/transit.md` | Metro Watch: the two WTP feeds, the station tables, the extractor, the two alert kinds, the raw archive |
| `.claude/rules/shopping.md` | The shopping list: minted ids and the name match, `done` as a field, the chips, the one household grant |
| `.claude/rules/pwa.md` | The installable apps: manifests, the service worker and its tiers, the safe area, fonts |
| `.claude/rules/charts.md` | Every chart: why no series is read by colour alone, the shared marks, the pointer readout |
| `.claude/rules/songbook.md` | The songbook: chord lines aligned in characters, and the synthetic-bold trap |
| `.claude/rules/seo.md` | What the site tells crawlers: canonical URLs, hreflang, noindex, the sitemap, the trailing slash |
| `.claude/rules/sloper.md` | The video generation wizard: the wizard as one island, the four API keys, the streaming scene parser, the canvas pass, the FFmpeg function |
| `.claude/rules/backseat.md` | The annoying passenger simulator and the roaster built on it: the ride loop, the prompt that is the app, what a camera frame costs, the two voice engines, and the warning that stays on screen |
| `.claude/rules/account-keys.md` | The account page and the one API key store every app reads: the seed from the apps' old copies, what each provider says about spend and balance, where each app's provider choice lives |
| `.claude/rules/audio-guide.md` | The audio guide: the map and its pins, the Go backend in `audio-guide-function/`, the sources every narration is grounded in, the keys the reader brings, what a tap costs, the iOS audio unlock, the narration language |
| `.claude/rules/rpg.md` | The RPG at `/apps/rpg/`: quests written one beat at a time after each decision, the branching the game draws, the chronicle later quests remember, the blocks a model builds places from, `parseBeat` as the boundary, the developer console under `~` with the stream, errors, tokens and cost, the demo on the owner's keys with its dollar caps, every generated asset kept in the `-rpg` bucket and never paid for twice |
| `.claude/rules/trucker.md` | Senior Truck Driver at `/apps/trucker/`: IT work as watching a self-driving truck, the scripted event table, the engine/renderer split, the balance the tests pin |
| `.claude/rules/gift-draw.md` | The gift draw (Secret Santa) at `/apps/gift-draw/`: the cycle drawn at creation, participants with no account, the rules that alone keep each assignment secret |
| `.claude/rules/style.md` | The style guide for every UI change: app windows on the gray panel face via `app-face`, the muted-ink token, contrast minimums, and why an app's own background rule loses in production |

If you are working somewhere these globs do not reach and something here seems to have a reason
behind it, read the matching file before assuming there is not one.

## The section is `/apps/`, and was `/games/`

Everything under it used to live at `/games/`. Most of it is not a game — the typing trainer, the
guitar flashcards, the tuner, the baby sleep log, the pregnancy calendar, the anesthesia quiz — and
the heading was picking the wrong word for six of nine things. The three that really are games
(solitaire, minesweeper, pipes) lose nothing by sitting under one that does not claim to describe
them.

The move is the paths and the label, nothing else. Local storage keys, Firestore collections and
every card id are untouched, because none of them ever carried the section name; so nobody's
progress, schedule or sleep log noticed. Inside the games the word stays the word — `gameState`,
`New Game`, `solitaire.newGame` are about a game and are still right.

`public/_redirects` 301s `/games/*` to `/apps/:splat` in both locales. The four old
fretboard/transpose rules are listed **before** that catch-all, because first match wins and
`/games/fretboard` has to reach the flashcards rather than an `/apps/fretboard` that does not
exist; each of those four is also written a second time under `/apps/`, for the bookmark that
comes back through the catch-all.

The cost is the one the flashcards merge already paid, and it is worth knowing before renaming a
route again: **an installed app's `start_url` now 301s out of its own scope**, so iOS opens the
tuner, the flashcards and the sleep log in Safari rather than in the app. There is no way to hand
an existing install a new identity — deleting the icon and installing once from the new URL is the
whole fix. The songbook and the site app are unaffected, their paths not having moved.

## Nothing moves when something loads (no layout shift)

The owner has had to point out layout shift more than once (the latest, 23 Nov 2026: the diesel row
appearing in the RPG's ⋯ sheet a moment after it opened and pushing every row under it down). So it is
a check on every UI change, not something to wait to be told about:

- **Anything that arrives late gets its place up front.** A row, a badge, a price, a count, a picture
  or a panel that depends on a fetch, the account, the keys or a snapshot is rendered as a placeholder
  of the same size from the first frame (the last known value from localStorage where there is one,
  else "…"), and the real value replaces it in place. Do not render `cond && <Row/>` where `cond`
  becomes true after a request: reserve the row while the answer is still coming. Pictures get a fixed
  box (`width`/`height` or `aspect-ratio`). Fonts are self-hosted and already loaded with the page.
- **Look for it before pushing.** When a change touches what a screen shows while things load, open it
  in Playwright with the network slowed or the late call delayed, and compare a screenshot taken
  before the data arrives with one after: nothing that was already on screen may have moved. The
  RPG's home screen and its sheet behind ⋯ are the places it has happened; `MenuSkeleton.astro` must
  keep drawing the same boxes as the island.
- **In a review, say so.** A diff that adds UI shown conditionally on async state is reviewed for
  layout shift as for any other bug, and the fix is the reserved space, not a delay or a fade.

## App windows are gray, and text contrasts (style guide)

The owner has had to point this out more than once too (30 Nov 2026: the gift draw shipped as pale
text on teal). An app's window uses the Win95 panel face — gray background, black ink — by putting
`app-face` on its `.window-content` (or `<PageContent face="app">`); secondary text uses
`--retro-ink-muted`, never `--retro-dark-gray`, which is a bevel shade at 2:1. Check the result from
a production build, where stylesheet order differs from dev. The full rules are in
`.claude/rules/style.md`.

## Localization (i18n)

The site supports English (default) and Polish. All user-facing strings should be localized —
see the `i18n` skill for how.

## Workflow

When work is finished, commit and push directly to `main`. Don't create feature branches
or pull requests for routine work unless I explicitly ask for one.

Claude Code on the web doesn't honour this on its own: each cloud session is assigned a
generated `claude/<slug>` branch in its **system prompt**, which outranks this file. There is no
setting to turn that off — the session form's branch picker only chooses what you start *from*,
and the "Allow unrestricted branch pushes" toggle applies to Routines, not interactive sessions.
So `.claude/hooks/session-start.sh` restates the rule as a `SessionStart` hook, whose
`additionalContext` lands ahead of the first prompt where the session actually reads it. In cloud
sessions only, it also checks out `main` when the assigned branch is still untouched — a clean
tree sitting exactly on `origin/main`. A branch that already carries work is left alone, so the
hook is safe on resume. This is a workaround for injected prompt text, not a supported switch; if
web sessions start ignoring `main` again, that prompt likely changed.

### End every push with the hash and the time

After pushing, the **last line of the reply** is the short commit hash and the push time. Nothing
after it. That line is what I read: I am watching the navbar's status bar for the deploy to land,
and it prints exactly `git rev-parse --short HEAD` next to a timestamp, so the reply has to give me
the two strings I am about to compare against. Burying them in a paragraph, or writing "pushed to
main" without them, means opening a terminal to find out what I am waiting for.

Format, one line, at the very end:

```
`4a1ccf8` · pushed 06:54 UTC / 08:54 Warsaw · 11 Aug 2026
```

- **Short hash**, from `git rev-parse --short HEAD` — the same command `Navbar.astro` runs at build
  time, so it is character-for-character what the status bar links to.
- **Both clocks.** The navbar renders its timestamp with `toLocaleString` in the *viewer's* zone,
  which for me is Europe/Warsaw (`+0200` in summer, `+0100` in winter) while this container runs in
  UTC. Giving only one of them leaves me doing the arithmetic on a phone.
- Several pushes in one reply: one line each, in order, oldest first.

One thing that line does **not** promise: **the navbar timestamp is the build time, not the commit
time.** It is `new Date()` evaluated while GitHub Actions builds, so it lands a minute or two after
the push and will never match to the minute. The *hash* is the thing that matches exactly — compare
on that.

### Don't make me poll for the deploy — read it off the site

GitHub Actions builds, tests and deploys every push to `main` — the `build` job in
`.github/workflows/node.js.yml` ends in a `wrangler deploy` to Cloudflare. So the push is not the
end of the job, and the answer to "has it landed yet" is a request away rather than something to
hand back to me:

```
curl -sS https://korczak.xyz/ | grep -o 'commit/[0-9a-f]\{7,\}' | head -1
```

That is the deployed commit, straight from the status bar's own markup — the same string the navbar
links to, so it settles the question exactly. `data-timestamp="..."` on the same page carries the
build time. The HTML is served `max-age=0, must-revalidate` (`korczak-xyz/public/_headers`), and
Cloudflare edge-caches it now — responses say `cf-cache-status: HIT` where under Netlify they said
`DYNAMIC`. **That HIT is a revalidated one, not a stale one**: `must-revalidate` makes the edge
check the Worker before answering, so the poll is still exact. Measured on the cutover deploy, the
new hash came back on the very first request, 0s after `wrangler deploy` returned. Poll every
15–30s; a deploy takes a couple of minutes — the tests run before it.

**Wait for it before signing off**, unless I have said not to. Report the hash as *live* only once
the site has actually served it, and say plainly if it has not landed yet rather than implying it
has. If it has not flipped after ~10 minutes, say so and stop polling — that is a failed build, and
I would rather hear it than watch a phone.

**Every commit deploys, so always poll.** This used to have an exception worth checking for:
Netlify's base directory was `korczak-xyz/` and its monorepo default skipped any build whose commit
changed nothing under it, so a commit touching only root-level files never deployed and the status
bar kept an older hash. Actions has no such rule and the deploy step is unconditional on `main`, so
the hash on the site is always `HEAD` — including after a commit that only edits this file. There
is no longer a case where polling is the wrong thing to do.
