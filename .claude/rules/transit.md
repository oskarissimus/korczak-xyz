---
name: transit
description: Metro Watch at /apps/transit/ - the two WTP feeds, the line/station tables the whole app turns on, the one extractor, the two notification kinds, and the raw archive.
paths:
  - "**/utils/transit/**"
  - "**/components/Transit/**"
  - "**/hooks/useTransitFeed.ts"
  - "**/hooks/useTransitSegments.ts"
  - "**/hooks/useTransitSettings.ts"
  - "**/styles/transit.css"
  - "**/pages/**/apps/transit.astro"
  - "**/pages/**/apps/transit/**"
  - "functions/src/transit/**"
  - "**/assets/icons/transit.svg"
---

## Metro Watch

At `/apps/transit/` — four tabs (Now, My route, Alerts, Raw) over Warszawski Transport Publiczny's
two RSS feeds, with web push when something happens on the stretch of metro the reader actually
rides. Signed-in only, for Event Watch's reason: the watching happens on a server and the
notifications have to know where to go.

Same two halves as Event Watch, same argument. `korczak-xyz/src/utils/transit/` and
`src/components/Transit/` are the client; `functions/src/transit/` is a second scheduled Cloud
Function that collects, reads and sends. `functions/tsconfig.json` compiles the first of those into
the deploy bundle by path, so the collector and the app answer *"does this touch my route?"* with
one function rather than two that agree until the first bug fix.

### It may import from `../events/`, and only that

`transit/portable.test.ts` is `events/portable.test.ts` with one allowance: a module here may
import from `../events/`. That is not a loophole, it is the same rule applied twice — everything in
that directory is proven portable by its own copy of the test, so importing from it cannot smuggle
in a DOM global or a Firestore client. It is how `foldText` and `slugKey` are shared rather than
written again, which this repo's own reasoning says would stay identical only until the first fix.

### The directory's own `tsconfig.json` is part of that portability

`src/utils/transit/tsconfig.json` extends nothing, and that is its entire job. Vite resolves a
tsconfig by walking **up** from the file it is transforming, so without one here the walk reaches
`korczak-xyz/tsconfig.json` and its `extends: "astro/tsconfigs/strict"` — resolvable only where the
site's `node_modules` are installed, which on the runner that installs `functions/package.json`
alone they are not. The directory shipped without that file and `functions/src/transit/*.test.ts`
died with `Failed to load tsconfig 'astro/tsconfigs/strict': Tsconfig not found`, naming a source
file that had nothing wrong with it.

The cost was not a red build, it was a deploy: the tests run **before** `firebase deploy` in
`firebase-deploy.yml`, so the same commit's Firestore rules never reached the project and the app
came up reading `transitItems` it had no permission to see — `Missing or insufficient permissions.`
on a screen whose backend looked fine. Event Watch escaped it only by accident: `functions/` imports
*types* from `../events/` at runtime, and a type import is erased before anything is transformed.

Both `portable.test.ts` files now assert the file exists and extends nothing, so this is caught in
the directory that caused it rather than in a runner that installs half the repo.

### The title is the gate, and it is what makes this nearly free

**Every item in both feeds is headlined with WTP's own list of affected lines** — `Utrudnienia w
komunikacji: 189, 401, 402`, `Zmiany w komunikacji: M1`, `Utrudnienia w komunikacji: 742, M1`. That
list is the cheapest filter this app has, and `linesInTitle` is the whole of it: whether an item is
worth a language model is decided from a string the feed gave away for free, so a fortnight of bus
roadworks costs nothing at all. The metro is two lines out of some three hundred and produces
roughly eight communiqués a month.

Read from the **title only**. A metro communiqué's body names the replacement bus lines, and a
body-wide scan would pull those in as affected lines; the headline is the operator's own statement
of what the item is about.

The token guard (`^[A-Z]?[A-Z0-9-]{1,5}$`) is what stops prose after a colon reading as a fleet of
lines. Without it, `Komunikat: zmiana organizacji ruchu na Woli` matches everything.

### `lines.ts` is world knowledge, and the order is the data structure

The station tables are the one piece of hard-coded fact in the app, and they have to be: *"trains do
not stop at Rondo ONZ"* is only a fact about somebody's commute once you know Rondo ONZ lies
**between** Rondo Daszyńskiego and Świętokrzyska, and no amount of reading the prose supplies the
order of a line. So a station is an index, a watched stretch is an interval, and the question is an
overlap test.

**This is a fact about the world on the day it was written, and the world changes.** M2 is still
being extended westward. When a station opens, adding it to the array is the whole change — the
matcher, the extractor's prompt and the segment editor all read this file. `lines.test.ts` holds
the properties that keep it honest: every name folds to itself, no two stations on a line share a
comparison key, Świętokrzyska is the only interchange, and the seeded legs still resolve.

`ALIASES` is deliberately short and every entry is one WTP actually writes (`rondo ONZ`, `pl.
Wilsona`, `Nowy Świat - Uniwersytet`). **A wrong alias is worse than a missing one** — the rule
`CITY_ALIASES` keeps for the events app, sharper here: a missing alias costs one unrecognised name,
which `impactOf` resolves upward into an alert you did get, where an alias pointing at the wrong
station puts a closure on the wrong half of the line and produces confident silence.

### Absence of evidence is resolved upward, never downward

The rule the whole app is arranged around, and the one thing not to "simplify".

`impactOf` returns `route` — the loud kind — for a metro communiqué it cannot read: one still in the
extraction queue, one the model failed on, or one naming a station this build cannot place. It is
**not** filed as line-level and it is **not** dropped, because an unreadable notice about M1 is not
a notice about somebody else's line; it is one whose stations are unknown.

Get this backwards and the day the extractor breaks is the day the app stops mentioning that the
metro is shut, while continuing to look perfectly healthy. That is this app's version of the
silently empty feed Event Watch is arranged to prevent, and it is worse, because a missed opera is
a missed opera and a missed closure is standing on a platform.

The cost is bounded and worth naming: a handful of over-priority alerts on a line the reader rides,
on the days the model is down. `ImpactVerdict.certain` travels with the verdict so the card and the
push body say which kind of answer this is — the banner says *"Nie udało się odczytać, które
stacje są zamknięte"* rather than shouting about nothing, because a loud alert that turns out to know
nothing teaches the reader that the loud kind is unreliable.

Four states, and the card draws all four, because **"no station is closed" and "nobody has looked"
must never blur together**: `closedStops` absent is unread, `closedStops: []` is read and nothing
closed, `extractHash !== contentHash` is read and since edited, and `!hasProse` is *there was
nothing to read* — the state the next section is about, and the one whose absence made this app
confidently wrong for a fortnight.

### The feed publishes headlines, not communiqués

The failure that made the fourth state necessary, and it had been running since the app shipped.

On 12 Sep 2026 the M1 was suspended between Słodowiec and Dworzec Gdański and ran as two loops. The
card for it said **No station closed**, with no unread badge and no stale badge — a current reading,
confidently wrong. Nothing in the chain had a bug. WTP's RSS item, in full, both in `<description>`
and in `<content:encoded>`:

```
ZAKOŃCZONO: Utrudnienia w kursowaniu pociągów metra na linii M1.
```

That is the article's own H1, restated, and it is **every item in both feeds** — 45 consecutive rows
of the live corpus, metro and bus alike, carry one sentence of exactly that shape. The prose naming
stations, the stretch, the replacement buses and the reason is only ever on the web page. So the
extractor was asked "which stations does this close" about a sentence naming none, answered
correctly, and `readingUpdate` stored `closedStops: []` — which `impactOf` reads as **read and
nothing closed**, `certain: true`, filed at line level.

Note what this defeated. The escalate-when-unread rule one section up fires on `closedStops ===
undefined`; here the item *was* read, with a matching `extractHash`, so every guarantee that
section describes was satisfied and the app still produced a quiet all-clear. The rule was right and
its precondition was false: it assumes the absence of a reading is the only way to have no
knowledge. **The station tables, the range expansion and the interval overlap — the whole apparatus
this app is — had never once been shown prose containing a station name.**

Two fixes, deliberately independent, because only one of them is ours to keep.

**`hasProse` (`normalize.ts`) is the half that needs no network.** A body shorter than
`MIN_PROSE_CHARS` is never read at all: `needsExtracting` refuses it, no `extractHash` is written,
`closedStops` stays absent, and `impactOf` escalates.

**And it overrides a reading that is already stored**, which is the half that had to be got right
twice. Gating only *new* readings leaves the corpus exactly as it was — every metro item read before
this existed carries a confident `closedStops: []` taken from a headline, with a current
`extractHash` beside it — so the 12 Sep card would have gone on saying **No station closed** for the
rest of its life, and the fix would have looked like it worked while changing nothing on screen. So
`impactOf` tests `hasProse` **before** it reads `closedStops`, `NoticeCard` draws no stop list,
reason or times for such an item, and `extractedCount` does not count it as read. Done in the
verdict rather than by a migration: it is then true of every row the moment it ships, and stays true
of a row an older build writes tomorrow. The threshold is 140 and it is measured rather
than chosen — the longest headline-only body in the corpus is 75 characters, and the 12 Sep article
states which stretch is shut within its first 164. The accepted cost is stated where the constant
is: a genuinely terse notice (*"Nie kursują pociągi metra M1 na odcinku Centrum – Wilanowska."*, 61
characters, and complete) is escalated rather than read. That is a loud alert about something real;
what it replaces was silence about something real.

**`article.ts` is the half that fetches the prose**, storing it as `TransitItem.article`, which
`proseOf` prefers over the feed's `body`. It asks **three doors**, in this order:

1. **The alerts mirror** — `alerts.ts`, over `WTP_ALERTS_URL`. `WarsawGTFS` scrapes those same two
   WTP pages into a CC0 GTFS-Realtime alerts feed and publishes a JSON rendering beside the
   protobuf: one row per communiqué, carrying the **full plain-text body**, keyed by **WTP's own
   post id** — `A/CHANGE/176745` is the number already in our guid, so the join is exact rather than
   a title match. Fetched **once per run** and indexed, which is cheaper than the per-item fetches
   it replaces and gentler on a volunteer's server.
2. **WordPress's REST route** (`wpRestUrlFor`: the guid says `post_type=impediment&p=176873`
   outright, so `/wp-json/wp/v2/…` is derivable and `content.rendered` is the body without chrome).
3. **The HTML page.**

Doors 2 and 3 are public endpoints of WTP's own site, asked once each with the same identifying
agent, and **both are challenged from this collector's egress** — measured 13 and 14 Sep 2026. They
are kept behind door 1 rather than deleted, because door 1 is one person's server and a door that
is shut today is the one that still works the day that server stops. The point was never to get
past anything: **this WAF rules per path** — both RSS feeds are served while the article routes are
not — which is what made the direct doors worth measuring rather than assuming.

Everything failing is an ordinary outcome, and the stored error names what each door said, because
*not in the mirror, then challenged twice* and *challenged, then the markup moved* send the reader
to different places.

Two things the mirror cannot do, and they are the price of it:

- **It carries live alerts only** — nine on a Sunday evening. A communiqué whose disruption has
  already ended is not in it and there is no backfill, so the 12 Sep M1 closure stays unreadable
  for good. What it covers is the case the app exists for: the metro is broken *now*. Once a body
  is stored, `mergeItem` carries it forward and the reading outlives the alert.
- **It is one volunteer's server.** `ArticleOutcome.alertCount` is on the record for that reason:
  zero has two meanings — a quiet hour and a mirror that has stopped — and without the count the
  second is invisible, since every item simply goes on being escalated, which is safe and says
  nothing about why. It reuses `articleText` from `sources/html.ts` — the same
function, for the same reason, as the newsroom reader that found the theatre's sale date in a body
its teaser never mentioned. Four things about it:

- **`contentHashOf` hashes `proseOf`, so the article is inside the hash.** That is the only way a
  developing closure gets re-read: WTP rewrites the page as a shutdown grows while the RSS row
  stays the sentence it always was. A digest over the feed's own text would freeze the first
  reading in place. An item with no article hashes exactly as it did before the field existed, so
  the deploy re-reads and re-alerts nothing.
- **`feedHashOf` is a second digest over the feed's text alone**, and it exists for `mergeItem`. The
  stored article survives only while the RSS row it was fetched against is unchanged; the
  `ZAKOŃCZONO:` prefix *is* such a change, so it drops the article and the latch together and the
  page is fetched again on the same run. **The text is not the whole of that revision** — WTP's
  metro headlines are a template, so this digest is the same string for every M1 incident there has
  ever been, and `articleStampOf` carries `publishedAt` beside it for the reason *A revision is what
  it says and when it was published* sets out below. Carried forward unconditionally it would be a description
  of a live closure sitting under a headline saying it is over, with `contentHash` covering it and
  calling it current. `mergeItem` is also the only place that knows both halves, which is why the
  hash is recomputed there rather than taken from `parseWtpFeed`.
- **One fetch per feed revision, and nothing on a timer.** `articleFetchedFor` is stamped on every
  attempt, so a page that will not load is not asked for every ten minutes across the whole 45-day
  retention. The single exception is a *failed* fetch on a notice less than two hours old
  (`RETRY_FAILURE_MS`): the failure this source has is a WAF challenge, which is a property of the
  moment rather than of the page, and one 403 during the morning the M1 is cut would otherwise
  freeze that closure into "no details" for its whole life. What the rule gives up is an edit
  confined to the article body while the RSS row stays identical. Re-reading live items every run
  is the obvious alternative and it is **not** safe to add without a measurement first: since
  `contentHash` covers the article, anything on that page that changes between fetches — a rendered
  *stan na:* timestamp would do it — mints a fresh `alertIdFor` and a fresh push, every ten
  minutes, for as long as the incident lasts.
- **This half can be taken away from us, and as of 13 Sep 2026 it has been.** wtp.waw.pl is behind
  the same AWS WAF the feed fetch documents, and the first production run reported every article
  page challenged: `HTTP 202`, two kilobytes of Javascript, no content — the shape `wtp.ts`'s header
  describes, from an egress where both *feeds* are served normally. So `articleError` records it,
  `hasProse` stays false, and the app shouts about metro items it cannot read instead of clearing
  them. **Losing the fetch costs precision; it must never cost the guarantee** — which is the whole
  reason the two halves are separate and why `needsExtracting` refuses a headline rather than
  trusting that the article arrived. Nothing here should learn to solve a challenge;
  `functions/README.md` has what to do about the collector's egress.

  That run also bought the one mechanism worth naming here: the failure first came back as
  `no <article> element in the page`, because `response.ok` is **true for a 202** and this file
  checked only `ok`. It read the challenge as a page and reported a redesign. `wafChallenge` is now
  shared out of `wtp.ts` so one host's one failure mode is stated once, and `ARTICLE_VERSION` is the
  `EXTRACTOR_VERSION`-shaped lever that re-asks for every page when **our reading of them** changes
  rather than the page — without it, the three items latched on that wrong verdict would have kept
  it until WTP happened to edit their feed rows.

The card draws the fourth state in its own words (*"WTP published no details here"*), never as "not
read yet": nothing is queued and nothing is coming, and a badge promising otherwise is a badge that
will be believed. `TransitFeed.noProseCount` is its own line under the coverage count for the same
reason — a stopped extractor is a model to go and look at, a corpus of headlines is WTP, and one
number moving for either reason would say neither.

`muted` is deliberately **not** read in `impactOf`. A verdict is a statement about the world; muting
is a statement about what should ring, and it belongs to `notices.ts`. Folded in, the feed would
disagree with itself — a card saying the route is clear while the stop list on the same card named a
station in the middle of it. A route match on a muted leg falls back to *line* level rather than to
nothing: muting a leg is not the same as not watching the line.

### A leg is an interval, and the way home is two of them

`SEED_SEGMENTS` is Rondo Daszyńskiego → Świętokrzyska on M2 and Świętokrzyska → Imielin on M1. Two
rows rather than one because it is two rides with a change at Świętokrzyska, and that is not a
modelling nicety: it is the difference between being told about a closure at Rondo ONZ (first leg)
and one at Wilanowska (second). A segment cannot span two lines, and `normalizeSegment` refuses a
pair that does not lie on one — a stretch from Rondo Daszyńskiego to Imielin is not a journey.

The editor shows **every station in a leg**, not just its endpoints. The interval *is* the rule, and
a row showing only its ends would leave the reader guessing whether Rondo ONZ counts, which is
exactly the question this app exists to answer without guessing.

Seeded rather than assumed: `withMissingSeeds` is keyed by id and never edits an existing row, so a
deleted seed stays deleted and a rewritten one keeps the reader's version.

### The revision is in the alert id, and that is a feature

`alertIdFor` is `${slugKey(guid)}|${kind}|${revisionOf(item)}` — three parts where Event Watch's
notice id has two. WTP **edits a live communiqué** as a closure develops, and *"the closure now
reaches Imielin too"* is news about an article you were already told about. Keyed on the guid alone
that update is latched away by the alert already claimed for the original text.

The hash is over the **source prose**, never over the extractor's output (`contentHashOf`, folded,
so a whitespace edit in the CMS costs nothing). A model that phrased its summary differently on a
re-read must not be able to ring the phone.

The same hash is `needsExtracting`: unchanged text, no second model call. That is what keeps this
app's bill near nothing.

#### A revision is what it says *and* when it was published

The half added on 17 Sep 2026, and the failure that bought it is the sharpest this app has had,
because nothing anywhere was stale, wrong or broken.

At 21:14 a fresh M1 closure was published under `?post_type=impediment&p=177253` — **the post id of
the previous evening's incident**. WTP does not always open a new post; it takes the existing one,
moves its date and its permalink (`/2026/09/17/…-m1-23/`) and publishes it again. The RSS row was
what an M1 row always is:

```
<title>Utrudnienia w komunikacji: M1</title>
<description>Utrudnienia w kursowaniu pociągów metra linii M1</description>
<pubDate>Thu, 17 Sep 2026 19:14:51 +0000</pubDate>
```

Same guid, so the same document and `created: 0`. Same title and body, so `feedHashOf` matched and
`mergeItem` kept the article fetched the night before. The same article, so `contentHashOf` came
back `a1da30c3d79c7ed1` — the digest the alert sent at 20:47 the previous evening was claimed
against. `create()` raised ALREADY_EXISTS, `claim` returned, `delivered: 0`. The card was on screen,
read to the station, and the phone never rang; a competing app, which deduplicates on nothing,
pushed five minutes later.

**Every guard was correct and every input it compared was identical.** The one field that moved was
`pubDate`, and neither digest reads it — `contentHashOf` deliberately not, so a re-read cannot ring
the phone; `feedHashOf` deliberately not, so an article can be told from the row it was fetched
against. Both are right about their own question. Neither was asked this one.

So `revisionOf` is `contentHash`, plus the publication date **where `republishedAt` says there was a
second publication** — `publishedAt` more than `REPUBLISH_MARGIN_MS` after our own `firstSeenAt`. A
communiqué normally reaches us minutes after it is published, so that is undefined for all but a
couple of rows in a corpus, and `articleStampOf` appends the same thing for the same reason: a
re-published row drops its stored article exactly as an edited one does, so the prose on the card is
about the notice the card is about.

Three things about that shape are load-bearing:

- **It is appended conditionally, and that is not tidiness.** Both strings are compared against one
  already stored. A component added unconditionally would invalidate every `articleFetchedFor` and
  every alert id at once — the deploy would drop the corpus's articles, re-fetch them into a WAF,
  and re-announce a fortnight of metro history as uncertain route alerts. Measured before it was
  written: **2 of 184 rows in the live corpus have a `publishedAt` more than an hour after their
  `firstSeenAt`**, one of them this M1 row. The fix therefore fires exactly one alert on deploy, and
  it is tonight's closure.
- **`mergeItem` stamps against the *stored* `firstSeenAt`.** `parseWtpFeed` writes `firstSeenAt:
  now` on everything it parses, having no way to know when this app first met a row — so
  `articleStampOf(incoming)` on its own can only ever answer "published before we saw it" and the
  date would silently never reach the latch. Every later caller is handed the merged record and has
  the real one.
- **The margin is for two clocks, not for two publications.** WTP's server stamps `pubDate` and this
  collector stamps `firstSeenAt`; a few minutes of skew is ordinary, a re-publication is hours or
  days. Five minutes costs nothing and stops a fast clock reading as news.

What it does not do: a genuine edit **confined to the article body**, with the RSS row and its date
both unchanged, is still invisible — that gap is `needsArticle`'s and is written up there.

`contentHashOf` is FNV-1a rather than a crypto digest, deliberately: `createHash` is a Node builtin
and would push the module out of the browser bundle, taking the Raw tab's "this reading is out of
date" badge with it. Two independently seeded passes, because one 32-bit pass collides often enough
to matter when a collision is a missed alert.

### How this source fails, and why an empty feed is an error

**wtp.waw.pl is behind AWS WAF, and a challenged request returns `HTTP 202` with a body of zero
bytes.** `response.ok` calls that a success; an RSS parser reads it as a feed with no items; the app
would report that nothing is wrong with the metro on precisely the days it cannot see. Verified
against the live site while this was written — from a datacentre address, every plain request came
back exactly that way.

So `notAFeed` treats a non-feed body as an **error**, never as an empty feed, on three independent
checks (the `x-amzn-waf-action` header, a body too small, a body containing no `<rss`/`<feed`), and
`FeedFetch` records the status, the byte count and the first 500 bytes of what did arrive. Three
consecutive failures send a push saying the app cannot see. `functions/README.md` has what to do if
that starts firing; nothing in this repository should learn to solve a WAF challenge.

**The size floor must never catch a whole feed.** On 14 Oct 2026 the impediment feed had no live
disruption and WTP served the bare channel — `<rss><channel>` with a title, a link, an empty
description and no `<item>`, **199 bytes** — one under `MIN_FEED_BYTES`. Three runs of that sent
*"Nie można odczytać komunikatów WTP"* on the quietest afternoon there is. So a complete RSS document
(`<rss`, a `<channel`, and the closing `</rss>`) is accepted before the floor is consulted; the floor
is still what catches a stub page or a body cut off mid-way.

**A slow feed is not a missing one.** On 16 Oct 2026, from 11:45 Warsaw time, the impediment feed
connected and then sat: every request aborted at exactly the 25s the fetch then allowed, run after
run, while the planned-changes feed on the same host answered in about a second. Three runs later
the same *"Nie można odczytać"* push went out. So the two feeds are now fetched concurrently (one
hanging no longer delays the other), a request gets 60s, and a request that got **no answer at all**
— a timeout, a reset — is asked once more after five seconds. An answer that is not a feed (a
challenge, an HTTP error, a body that is not RSS) is never retried: asking again gets the same
answer and makes this collector a heavier client of a site already refusing it.

Note the consequence for `recordFetch`: unlike Event Watch's `recordHealth`, **zero items is not
treated as a failure here**. A WTP feed genuinely can hold nothing new, and the failure this source
actually has is precise and named — adding a vaguer signal beside it would only make the precise one
harder to read.

**The fixtures are reconstructions, not captures**, and `functions/src/transit/fixtures/README.md`
says so at length. Titles, links and dates are real (read off the public timeline of the community
bot that reads these same two feeds); the prose is representative. They prove the parser reads the
envelope and that the WAF-shaped failures are caught. They cannot do what the Teatr Wielki fixture
does — notice the day the markup changes. Replace them with a real capture at the first opportunity.

### The extractor runs in exactly one place

`functions/src/transit/extract.ts`, `gemini-2.5-flash-lite` on Vertex AI over Application Default
Credentials — no API key, for the reasons `classify.ts` sets out. What crosses into
`src/utils/transit/` is the *result*, as ordinary fields.

Four things about the prompt are load-bearing:

- **The station list is in it, per line.** Without it the model returns whatever the prose called a
  place — `odcinek Centrum – Wilanowska` as one string, `stacje na Ursynowie` — and nothing places
  any of that. With it, the instruction is an expansion over a fixed vocabulary.
- **Stretches must be expanded, and WTP states them both ways round.** Polish notices give a closure
  as a stretch at least as often as they list stations, and a stretch this app cannot expand is a
  closure it cannot put on a route. The trap is that the *named* stations mean opposite things in
  the two phrasings, so the prompt spells out both rather than leaving one to be inferred:

  - *"nie kursują na odcinku Centrum – Wilanowska"* names the **closed** stretch — both endpoints
    closed, expanded station by station.
  - *"pociągi kursują w dwóch pętlach: Kabaty – Politechnika, Młociny – Dw. Gdański"* names the
    stretches still **running** — both endpoints *open*, and the closure is the gap between them.

  The second one cost a wrong answer on 16 Sep 2026, which is why it is now written out with its
  worked result. An incident at Centrum split M1 into those two loops and the reading came back
  `Centrum, Świętokrzyska, Ratusz Arsenał, Dworzec Gdański` — three right, and Dworzec Gdański
  wrong, it being the terminus of a loop that was still carrying passengers. The prompt had only
  the closed-stretch rule, so the model had to invert it unaided and got one endpoint of the two
  right. Note the direction of the error: over-reporting a closure is the safe way to be wrong
  here, and it is still a card naming a station you could have used, which is what teaches a reader
  to discount the loud kind. `EXTRACTOR_VERSION` is at **2** for the fix.

  **And since 28 Oct 2026 the running-stretch phrasing is not the model's to read at all.** That
  evening *"w pętlach: Bemowo <-> Księcia Janusza oraz Rondo Daszyńskiego <-> Bródno"* came back as
  fifteen closed stations — the gap (Młynów, Płocka) plus the whole second loop, `Kondratowicza`
  spelt `Kondratowytcz`. The unknown name made the verdict uncertain, so the push said *"Nie udało
  się odczytać, które stacje są zamknięte"*, while the card drew the placed names and showed the
  reader's whole M2 leg as shut. `closedFromRunningStretches` (`extract.ts`) now computes that
  answer from the station table — a list of intervals is not a comprehension task — and
  `readingUpdate` takes it over the model's whenever the sentence pairs off cleanly on one line.
  Recognised: *"w (dwóch) pętlach: A – B, C – D"*, *"na trasie skróconej: A – B"* and, since 2 Dec
  2026, *"kursują na trasach A – B i C – D"*. Anything it cannot pair exactly is left to the model.
  `EXTRACTOR_VERSION` is at **3** for it.

  The third phrasing was the second false push of this kind: *"M2 kursują na trasach Bemowo – Dw.
  Wileński i Targówek Mieszkaniowy – Bródno"* closes Szwedzka alone, and the model returned Płocka
  through Stadion Narodowy, so readers with a central M2 route were told their stations were shut.
  Only the plural *trasach*, and only after *kursuj…* with no *nie*: the same notice then says
  *"Uruchomiono autobusową linię Za Metro na trasie: Dw. Wileński 04 – …"*, a bus route. That one
  item was corrected in Firestore by hand rather than by bumping the version, since a corpus-wide
  re-read can move old items between route and line level.

  Re-reading on a version bump cannot re-alert — `alertIdFor` keys on `contentHash`, the prose,
  which a second reading does not touch. A *corrected* reading that moves an item between route and
  line level does mint one new alert id, which is right: what it says about the commute changed.
- **`closedStops` is free strings, not a schema enum**, though all 38 names would fit in one. An
  enum forces every answer onto a name this build knows — turning *"a station I have never heard
  of"* into *"the nearest one I was offered"*, silently. The unknown name is what tells `impactOf`
  it cannot clear the item, and that signal is worth more than the tidiness.
- **Dates are guarded on drift.** A model asked for a date it was not given will occasionally supply
  one; a closure six months either side of its own announcement is an invention, and storing it puts
  a card on screen claiming a disruption that ended before it began. The item's own `pubDate` is in
  the prompt because the prose gives times without dates (*"od godz. 20:00"*).

The answers stay in **Polish**. Station names are Polish, the reason is a phrase lifted from the
source, and `Centrum – Wilanowska · awaria taboru` reads the same in both locales. Translating it
would put a second reading between the reader and the operator's own words, which is what the Raw
tab exists to let them check.

`EXTRACTED_LINES` is a **deploy-time** decision, not a per-account one: the corpus is shared, so what
gets read is a shared cost. What each reader configures is the route. Widening it to the trams is
one edit plus a station table per line, and it multiplies the model spend by the lines added.

The order in `runTransitCollection` is `fetch → archive → upsert → article → extract → notify`, and
the last two are in that order for the reason Event Watch classifies before notifying: `impactOf`
escalates an *unread* metro item, so notifying first would send an uncertain high-priority alert
about every communiqué seconds before reading it — and the latch would then stop the correct,
quieter alert ever being sent. `article` is before `extract` for the same argument one step earlier:
the feed carries headlines, so without it the extractor has nothing it is allowed to read and every
metro item stays loud-and-uncertain for ever. The archive is written **before** the upsert because
it exists to answer "what did the feed say" on the run where something went wrong, and a run that
dies during the upsert is such a run.

The extractor is shown the corpus, not only this run's fetch. A feed holds twenty items, so a
communiqué that failed yesterday has scrolled off it and would never be retried — reading the metro
items back out of Firestore is what makes the queue drain rather than accumulate.

### The raw archive, and why it keeps what it could not read

`transitRaw` holds every item of both feeds exactly as it arrived, parsed or not, keyed by the same
id as the `TransitItem` it produced — so an edited communiqué overwrites its own row rather than
accumulating one per fetch. An archive that kept only what was understood could not answer the
question it exists for.

This is the tab that makes the rest of the app arguable rather than only obeyable: a card says *"no
stops at Politechnika, Pole Mokotowskie, Racławicka"* on the authority of a model reading four
sentences of Polish, and the only way to check that is to read the four sentences.

`RETAIN_DAYS` is 45 against a 14-day feed window, so nothing the app can draw is missing its source.
The sweep is capped per run, so the first one after a long gap cannot eat the run's budget.

### The push body is the closed stations on the route, and nothing else

`bodyFor` in `functions/src/transit/notify.ts`. The title already says the line and whether it is
the route; the body answers the one remaining question — *which of my stations are shut* — as
`Zamknięte: Centrum, Politechnika`, drawn from `verdict.stops`, the overlap `impactOf` computed
with the reader's legs rather than every station the communiqué named. It used to append the
model's summary, WTP's reason and the start time, and on a lock screen that buried the answer
under three facts the card already carries; the owner asked for it short (29 Sep 2026). The other
three bodies are one fixed sentence each: the whole line, the uncertain reading, and a line-level
alert, which says the route's stations are open.

**Every body opens with the hour and minute, Warsaw time** (`05:23 · Zamknięte: …`), asked for on
2 Oct 2026 because iOS only says *"1h ago"*. A closure is stamped with WTP's `pubDate`. An ending
has no stamp of its own — WTP rewrites the live post and leaves its date alone — so it carries the
time of the run that saw the rewrite, at most one schedule late (`eventTimeOf`).

### An ending is news, and it is certain

WTP closes an incident by rewriting the live post: the description becomes *"Zakończone
utrudnienia w kursowaniu pociągów metra linia M2"* (older wording: *"ZAKOŃCZONO: …"*), and the
article strikes the closure through under *"Trwa przywracanie podstawowej organizacji ruchu."*
`isEnded` reads that off the start of the feed's own text. Before it existed, the 2 Oct 2026 M2
ending reached `impactOf` as a fresh revision whose article was that one 77-character sentence, so
`hasProse` escalated it and the phone said *"Nie udało się odczytać, które stacje są zamknięte"*
about a line that had just reopened.

**An ending has an alert id of its own** (`~end` after the revision), because the revision alone
cannot be trusted to move. On 28 Oct 2026 the row turned to *ZAKOŃCZONO*, the article was fetched
again and came back word for word what it had been during the closure, so `contentHash` — and with
it the alert id — was the one the closure had already claimed, and *"koniec utrudnień"* was latched
away unsent. The ending only rings within `ENDED_FRESH_MS` (2 h) of `TransitItem.endedSeenAt`, which
`mergeItem` stamps on the run that first sees the row say it is over; a row already over before the
stamp existed never gets one, which is what stops the deploy announcing a fortnight of old endings.

So `isEnded` is checked **before** `hasProse`: the verdict carries `ended: true`, is `certain`
(the claim is that it is over, which is WTP's own word), and is filed where the closure was —
from the stored `closedStops`, which for an ended item mean "were closed" — or at route level when
there is no placed reading, as everything unknown is. The banner is `✅ M2 · koniec utrudnień`; the
card shows an *Over* chip and the stops as *Were closed*, with no unread or stale badge. The
extractor still reads an ended article: for a closure first seen already over, the struck-through
text is the only thing that says where it was.

### Two schedules, and why not one

`collectTransit` runs **every 10 minutes**; `collectEvents` runs every six hours. An opera season
moves on a scale of days; *"is the metro broken right now"* is worth nothing if the answer is five
hours old. Both WTP feeds are read every run — the planned-changes feed does not need that
freshness, but reading it costs one more request against a feed returning the same twenty items, and
a second schedule would be a second thing to reason about for nothing.

`maxPerRun` is 6, twice Event Watch's. The metro-only filter has already cut this to two lines the
reader rides, so what is left is genuinely about their commute — and collapsing six of those into a
summary would throw away the station names that are the whole content.

### What is shared with Event Watch, and what deliberately is not

- **`pushSubs` is shared, and every row in it says which app may push to it.** A second collection
  would be a second copy of the same rows going stale independently, and the stale one would be
  pushing at an endpoint Apple stopped honouring months ago. But sharing the collection is not
  sharing the endpoints: an iPhone with both apps installed holds one subscription per app, because
  iOS gives each installed app its own storage container and its own registration, and it puts the
  owning app's name and icon on whatever is delivered there. Shipped without the claim, this app's
  collector delivered metro closures to Event Watch and Event Watch's collector announced a
  fortnight of opera under **Metro Watch**'s name, which is how it was noticed. `useWebPush` is
  called here with `app: 'transit'`, `loadAccount` filters with `subsForApp`, and `events.md` has
  the rest — including why a row with no claim at all still belongs to both.
- **`PushPanel` is shared**, extracted out of `EventsAlerts` for this. Every state it names is a fact
  about the *platform* — iOS refusing push outside an installed app, a denied permission — so the two
  apps are literally in the same state at the same moment, and two panels wording that differently
  would be two answers to one question. Its strings stay in `Events/translations.ts`: one mechanism,
  one wording.
- **`armedAt` is not shared**, and `useWebPush` grew a `stampArmedAt` option so it cannot be. It
  means "nothing already in *this app's* corpus may fire", and the two apps are switched on at
  different moments over different corpora. Left shared, pressing *Turn on notifications* here would
  arm Event Watch too and the next run would announce a fortnight of opera to somebody who asked
  about the metro. The transport app stamps its own, in `useTransitSettings`, and **only once push
  is actually `ready`** — a press that ends in a denied permission has armed nothing, and a corpus
  marked armed with no subscription behind it silently consumes the whole backlog the first time a
  device does subscribe. It is no longer its own option: `useWebPush` derives it from `app`, since
  the reason this app does not stamp Event Watch's `armedAt` is precisely that it is not Event
  Watch.
- **`transit.css` imports `events.css`** rather than copying it. The two apps are the same kind of
  thing and two stylesheets describing one visual language would drift at the first change to
  either. What is genuinely this app's own is short: the line badges, the station chips, one border.
  The line colours are the one place in this app colour does work, and it never does it alone — the
  badge always contains the line's name in text, which is `charts.md`'s rule in miniature.

### Deploying it

`firestore.rules` gained `transitItems/`, `transitRaw/` and `transitFeeds/` — top-level collections
are outside the `users/{uid}` wildcard, so an app that reads nothing usually means the rules have
not gone out. `firebase-deploy.yml` gained `korczak-xyz/src/utils/transit/**` to its path filter,
because `functions/tsconfig.json` compiles that directory in.

No new secret and no Terraform change: `collectTransit` uses the same VAPID pair and reaches Vertex
AI as the function's own service account, exactly as the classifier does. **No `firestore.indexes.json`
change either** — every query here is a range plus an order on the same field, which the automatic
single-field indexes cover.
