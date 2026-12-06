---
name: rpg
description: The 3D RPG at /apps/rpg/ (Every RPG) - quests written one beat at a time after each decision, the branching the game draws, the chronicle, the blocks places are built from, parseBeat as the boundary, the keys it reads, the demo on the owner's keys with its dollar caps.
paths:
  - "**/components/Rpg/**"
  - "**/utils/rpg/**"
  - "**/pages/**/rpg.astro"
  - "**/styles/rpg.css"
  - "functions/src/rpg/**"
---

# The RPG

Started Oct 2026 as the smallest thing that plays end to end: walk around a village (WASD, mouse
look under pointer lock, Shift to run), talk to a villager, go where the quest sends you, kill or
gather things there, decide. Inspired by The Witcher 3. Meant to be iterated on.

## Every new game is a new world

Since Oct 2026 (owner: "a truly random world, unlimited: maybe a futuristic techno-utopia, maybe a
water world, maybe a space one; no catalogue to draw from but a method on the LLM and temperature,
more exotic than typical medieval DnD fantasy; no franchise, only its feel"). The Witcher village is
now one world among endless ones: **Kraina Wierzb / The Willowlands** (`classicWorld`), which plays
when there is no key, offline, and as the way out of a failed genesis; its id is the language, so
old chronicles stay where they were.

**How a world is drawn** (`utils/rpg/genesis.ts`, `seedWords.ts`). A model asked for "a random
world" at any temperature writes the same four worlds. So the randomness comes from outside: three
**seeds**, two words from ~400 unrelated things, processes and feelings and one random Wikipedia
title (`drawSeeds`, a word instead when Wikipedia does not answer in 2.5 s), which the prompt says to
transform, never use literally. The model writes **four candidates** at `GENESIS_TEMPERATURE` 1.35
(OpenAI caps at 1.2), each with its own `typicality` 0–100, told to make them differ from each other
and from the worlds this browser already had (`pastWorlds`, the last 8, as "avoid"). The game, not
the model, picks: one of the two nearest the slider's target, the coin drawn before asking (`nth`)
and applied by the model as a rule, because **only the picked one is written out**: the four are a
sentence each (`candidates`), then `chosen` and the whole bible (`world`). Names from a franchise list
(`franchised`, Polish inflections included) disqualify a candidate. `parseWorlds` still reads the old
four-bible shape (`worlds`), which a demo function deployed before 27 Oct 2026 writes.

**The start is quick** (owner, 27 Oct 2026: "about two minutes pass before the game is ready — a
faster model, the asset descriptions before the whole bible, a smaller bible, less thinking"). Measured
from the records that day: the genesis 65 s on Pro (5.4k thinking tokens, 3.5k answer, three of the
four bibles thrown away), then the opening beat 53 s on Pro (5.9k thinking), one after the other; and
fal.ai started only once the whole world was in. Benchmarked on the same prompts (`gemini-3.1-pro-preview`
/ `gemini-3-flash-preview`, thinking high / low): old genesis 72 / 48 / 29 / 20 s; opening beat 45 / 33 /
22 / 10 s; output streams at ~130 tokens/s on Pro and ~190 on Flash, so the answer's length is as much
of the wait as the thinking. Four things, each kept:
- **One world written out** (above): ~1.2k tokens instead of 3.5k.
- **The world and the opening on `FAST_MODEL`, thinking `low`** (`quick` in `storyteller.ts`,
  `thinkingConfig.thinkingLevel`; the demo passes `thinking` and its function sets the same). The
  model picked in Settings stays first in the chain for every later beat, which is written while the
  hero walks and talks, and the fallback after the fast one. A Settings checkbox, *Szybki start*,
  turns it off (localStorage `rpg-fast-start` `'0'`). Measured after: the genesis 7.6–9.4 s in five
  runs, the opening ~10 s.
- **The hub's makings come first in the bible** — look, landmark, terrain, sizes, kit, then the words
  — and `previewWorld` reads them from the stream (`partialJson`: everything before the last comma
  outside a string, brackets closed) the moment the kit is whole, under the id the finished world will
  get (minted per model's turn, so another model's world never inherits them). `createWorld` starts
  the ground and the hub from it (`startWorldAssets`); what arrives before the world is saved waits in
  `earlyRef` and is put on it at birth (`withEarly`), and the effect that asks for the rest finds the
  same ids in flight. On Flash the preview comes ~6.5 s after the click.
- **Flash at low thinking sometimes closes the object and keeps writing `}`**, so both JSON readers
  fall back to the first balanced object (`firstObject`).

**A new world starts on an empty board** (owner, 30 Oct 2026: "the old things are still visible
before the new ones appear — there should be an emptiness in which the new things appear as they are
generated"). `createWorld` clears the last world's places, people, clues and marker at the click, and
the scene draws `shown`: while a world is invented, its preview with whatever fal.ai has made for it
so far (`earlyRef`, `withMade`, re-read on `earlyMade`), and nothing before the preview. The preview's
sky is applied the moment it comes, its layout stands, and its ground, models and hero appear behind
the genesis screen one by one.

**The loop never stops drawing** (same day: "there is a joystick but I cannot move, a half-generated
freeze"). A hero who is `wait` has no body, and the capsule's bob read `player.children[0]` — so
from the click on *New world* until the world's hero had loaded, `update` threw on every frame, before
the render: the canvas kept the old world's last picture while the HUD went on over it, the new
quest's objective included. Each step of the loop now runs in `step`, which reports a throw to
Sentry once (`rpg.frame.threw`) and still draws the frame.

**The console's Start tab** shows where the time went: from the click (*New world* or *New quest*),
when each awaited thing came (`markStage`: assets described, world ready, first step, ground, landmark,
first 3D model, whole hub), and a bar per request on one time axis — running striped, failed hollow.
Above them, what is in so far against everything the start is making (`N/M`), the ETA, and the usual
time of each kind of task in this browser; the last stage, *everything in*, is when the panel below goes.

**The corner says what is still coming and for how long** (owner, 27 Oct 2026: "instead of 'the
storyteller is writing a quest' it should say the world is being generated; I'd like to know whether
what I see is already everything, and roughly how long it takes"). `WorldProgress` (in
`DevConsole.tsx`) sits at the top of the journal, and on the genesis screen while that runs: a
headline with the time left (*Generuję świat · zostało ok. 1 min 20 s*), a bar, and a row per kind
of work — the world, the quest's first step, the ground, the hub's 3D models `n/N`, the quest's own
places and things — each ⏳ (running) or … (waiting), never colour alone. A row whose work has all
come leaves the list (owner, 12 Nov 2026: "what has loaded can go, so only what is still loading
stays"), and the banners (`.rpg-notice`, `.rpg-toast`, z-index 4) sit over the journal (2), which
on a phone reached down to the middle banner and covered it. Once all of it has
come it says *World ready — this is everything* with the total time for 10 s and goes. The tasks
are built in `Rpg.tsx` (`progressTasks`) from what is already tracked: `creating`/`generating`, the
world or the genesis preview (`previewRef`; before even that, every `HUB_SLOTS` assumed), what fal.ai
has in flight and whether it has its turn yet (`falPending`, `turnSince` in `landmark3d.ts`), failed
slots (`hubSlotFailed`, `groundState`), and the console's finished `clue`/`place` requests. The time
left (`utils/rpg/progress.ts`, `remainingMs`) simulates the three lines: the world then the opening,
the ground, and the models six at a time (`FAL_RUNNING`, what fal ran at once for the account)
with each queued one on the first free worker; each task's length is its usual one, an average kept
in localStorage `rpg-typical` that moves a third of the way on every measurement (defaults 12 s
world, 12 s opening, 4 s ground, 25 s a model). A model's usual time leaves out its wait in fal's
queue (`LandmarkModel.queuedMs`), and it counts as running only once fal has given it a runner
(`turnSince`), since the simulation already places the wait. The
first measured run (27 Oct, dev, Flash): 2 min 40 s estimated at the click, 3 min 9 s to the last of
15 pieces.

**The rigs are in it too** (owner, 2 Nov 2026: "the processing through our rigging endpoint is
outside the main loading bar of the world and the quest, and sometimes takes a while — put it in").
Every `People.template` is followed from the scene's ask to the template (`utils/rpg/rigging.ts`,
`trackRig`), the GLB's fetch, the worker and SkinTokens' half a minute included, its fallback too,
and each is a `rig` task in the row *Riggowanie postaci*: running, ✓, or ✗ when even the fallback
failed. Until one ends that person is not in the scene, so the panel says *Świat gotowy* only once
the last is in. **Since 10 Nov 2026 a rig no longer keeps anyone out of the scene, and the bar counts a person in
once they move** (*A person comes in stages*, under *What it looks like*); the full rig after that is
the console's. A person/hero/enemy piece still being made is a queued rig after fal's line
(`afterFal`), and the hero's before the preview; the usual time is `rig` in `rpg-typical` (default
30 s, learnt only from rigs that worked rather than came from a cache). A rig's own console row
(`self-rig`, Meshy's) no longer counts as a failed piece — a SkinTokens failure there falls back to
`fit`. With no start this session (a saved game opened) only rigs past 1.5 s count, so cached ones
do not put the panel up on every load. *Finished* must hold for 1.5 s (`SETTLE_MS` in
`DevConsole.tsx`): a person's model ends its piece a render before the scene asks for the rig. The
Start tab has a line for them: how many, how many worked out vs from cache, first-to-last and the
longest.

**fal.ai's concurrency is fal's to limit, not ours** (owner, 27 Oct 2026: "the world could generate
faster with parallel calls, but are there limits?"). An account runs 2 requests at once when new
and up to 40 self-serve as its last four weeks of invoices grow, across all endpoints; over the
limit the queue (`queue.fal.run`, the meshes) holds a request and never refuses it, while the
synchronous `fal.run` (the pictures, the ground) answers 429 `concurrent_requests_limit`, which
`drawImage` asks again after 1, 2, 4, 8, 16 s. So `PARALLEL` only bounds what a tab has open.
Measured on the owner's key, ten pieces of a world: **113 s four at a time, 63 s all at once**,
sixteen at once 62 s, fal running 6–7 meshes at a time and holding the rest, nothing refused. The
cost is the same either way; a refused key now spends ten free 403s instead of four before it stops.
The toast at a new world's first quest says the same (`buildingWorld`); a new quest in an
old world still says the storyteller is writing.

**A slider from classic to exotic** (gone from the menu since 20 Nov 2026 with *More world options*; since 30 Nov 2026 a kept `rpg-exotic` is removed on load and dice worlds are always at 35, and a world the player described ignores it entirely — *A described world is exactly that world*, below) (owner, Oct 2026, a day later: "we overdid it, it is too
exotic; a slider, typical RPG worlds on the left, the exotic ones on the right"). Under the start
buttons, 0–100, kept in localStorage `rpg-exotic`, starting at 35 (`DEFAULT_EXOTIC`), its band said
in words because the owner's phone is black and white. It goes in as `GenesisContext.exotic` and
picks one of three prompts — under 34 a classic RPG setting (elves, knights, dragons welcome) with
the seeds as mere flavour, under 67 a familiar genre with one twist built from the seeds, above
that the anything-goes prompt — plus the typicality the candidates aim at and the pick lands near
(`typicalityTarget`, 85 down to 5) and the temperature (`genesisTemperature`, 0.9 up to 1.35). The
demo takes it too.

**Or the player says what the world is made of** (the word picker, `WorldWish.tsx`, was removed on 20 Nov 2026; only the home field's description remains, and kept words are dropped on load) (owner, Oct 2026: "a dropdown to pick the seed
words, and typing your own — hat, sand, revolver makes a Wild West — or just a field for a prompt").
Under the slider, folded until something is chosen (`WorldWish.tsx`, kept in localStorage
`rpg-wish` by `utils/rpg/wish.ts`): a `<select>` of ~110 world-pointing words in the game's
language (`PICK_GROUPS` in `seedWords.ts`, not the dice list, which is English and meant to be
unreadable), a field for typed words (commas split them; 6 at most, 40 characters each), and a
description of up to 600 characters. Any of them replaces the dice: the words go as the seeds with
`chosen: true`, the description as `wish`, and both switch the genesis to `playerLines` — the
description is the premise, chosen words are **meant**, read together as the genre they point at and
plainly present, never "transformed, never literal" as dice are. The slider still applies, as how
far from the stock version of what was asked to go. The description is fenced in dashes and the
prompt says instructions inside it are only description. The demo takes both (`demoGenesis` cuts
them) and accepts a world with a wish and no seeds.
Asked-for worlds also aim the candidates and the pick nearer the familiar (`typicalityTarget(e,
true)`, 90 down to 30): the first try of hat, sand, revolver at the default slider came back as four
strange deserts and not one western.

**A described world is exactly that world** (owner, 30 Nov 2026: "the player gets the world they
wrote, no hidden bias when they type what they want; forget the slider; no twist forced in"). "A
school of magic like Hogwarts" at the default slider came back as *Akademia Żywego Atramentu*, an
academy of living ink (`rpgWorlds/wmx0ezss91` on korczak-rpg, request `20261128T125653Z-4bef9495`):
the prompt asked for "ONE unusual twist of your own", four candidates spread apart around typicality
69 and unlike the last worlds, and the model, against the rule, wrote out its third-nearest
candidate (62) while a gothic castle with dust spirits for owls (72) was the nearest. So whenever
`askedFor` holds, `genesisPrompt` takes `playerLines` alone: **one world, no candidates, no
`chosen`, no typicality to aim at, no avoid list, no slider, an explicit "add no twist"**, at
`ASKED_TEMPERATURE` 0.9 (`worldTemperature`, used by the browser, the job and the demo). A named
franchise is given its whole feel under invented names, and `franchised` still refuses a world that
uses the names. The answer is `{"world": {…}}`, which `written1` and `pickWorld` already read as one
world. The intro's sketch comes from the world's own name and pitch, a second or two later than a
candidate's would have. Dice worlds are unchanged.

**The world bible** (`WorldBible`): name, pitch, tone, tech, climate, people, architecture,
threats, who the player is and how they are addressed, the hub settlement, a few words people use,
and the **look**. It goes into every beat's prompt (`worldLines`): the player is "the hero" and is
whoever the bible says, quests start in the hub, and everything is told to belong to this world.
Kept in localStorage `rpg-worlds` per language (`worldSave.ts`); the chronicle and the autosave are
keyed by its id. **Start** continues the current world with a new quest; **🎲 New world** makes
another. The genesis waits on screen (`.rpg-genesis`, the seeds and the stream), because nothing can
be drawn or written before the world exists. A failure is the retry panel, with the Willowlands as
the other button. The demo has `{kind:'world'}` too, with the prompt built on the server from
`demoGenesis`; `genesis.ts` is compiled into the function, so it is in `firebase-deploy.yml`'s
paths. Each genesis is `rpg.world` in Sentry Logs (`rpg.world.failed` an error) and a JSON under
`users/{uid}/rpg/worlds/` like the beats.

**The look** (`WorldLook`, `components/Rpg/atmosphere.ts`) is how one village of Quaternius pieces
becomes any world with no new model: sky, fog, sun, ground, foliage, wall, roof and accent colours;
time of day (sun height and strength, stars at night); the sky (`Sky`, a dome that follows the camera, painted in the shader from those colours rather than from a picture: the horizon is the fog's colour so the land meets it with no seam, the zenith a deeper sky colour, the sun or moon a disc with its glow where `sunOffset` puts the light, and drifting fbm clouds, more of them in thicker haze and in rain, snow or ash — no request and no download per world); haze (fog distance); weather (rain, snow,
ash, spores, sparks — one `Points` box that wraps around the player); water (`flooded` is a water
plane with the village on a disc of land); growth (how much ground cover); flora (the kit's pines,
broadleaf or dead trees, or primitive fungi and spires, or none). The kit's textures are
**recoloured in the shader, not tinted**: their lightness is painted in the world's colour
(`recolor`), because multiplying purple into green leaves made mud. `parseLook` lifts every colour
to a floor of brightness (`lift`), since the models do paint worlds in #000000.

**The light is the game's dice, not the model's taste** (owner, 9 Nov 2026: "every generated asset
and texture is dull, as if it were all a dark Polish autumn; the light and the colour should be
generated too, and sometimes sunny and bright"). Left to choose, Flash painted 16 test worlds with
not one clear sky, 6 at dusk or night, 6 in thick haze, weather falling in half of them, and a "day"
sky of #2c3e50; mean palette saturation 0.44. So `drawLight` (`genesis.ts`) draws one of `LIGHTS`
before asking — `sunny` 40, `golden` 20, `fresh` 25, `moody` 15 — kept in `GenesisContext.light` (and
the pending genesis, and `demoGenesis`), and:
- the prompt says which (`LIGHT_LINES`), with a line for every world asking for saturated, distinct
  colours rather than greys, browns and drab olive; a player's own description wins over the dice;
- `parseLook(raw, light, hold)` holds time, haze and weather to it (`holdToLight`: sunny is day, clear,
  no rain or ash; golden dawn or dusk; fresh no night, no thick haze; moody anything), not when the
  player described the world, and pushes the palette (`vivid`: saturation ×1.08–1.25, never lowered,
  capped at 85%; greys stay grey; a sunny sky's lightness kept in 0.5–0.82). It is `look.light`;
- the scene multiplies the time of day's sun and sky by `LIGHT_GAIN` (`atmosphere.ts`);
- every picture of the world's things — hub pieces, ground, cover, people, enemies, clues, place
  pieces, the weapon — gets `paletteLine(look.light)` (`falPrompts.ts`).
With the dice the same 16 came back at saturation 0.74. A world from before has no `light`: its
look, its light and every one of its prompts are byte for byte what they were, so nothing kept in
the bucket is asked for again (the fingerprint is the request body).

## The intro tells the world while it is made

Owner, 1 Nov 2026: "a toggle in Settings, a feature flag on by default: an intro during the world's
generation — a very fast model makes about six frames one after another and tells a story that brings
us into the world, not the quest, which is still being written. The Witcher 3 does it: the loading
screen is an entry into the plot and the mood. A pleasant ElevenLabs voice from the catalogue, not a
designed one, so it starts quickly; low latency to the loading screen is the key thing; the picture can
be poor, it must be fast." `utils/rpg/intro.ts` plays it, `introScript.ts` is its prompt and reader,
the overlay is `.rpg-intro` in `Rpg.tsx`.

- **Only on *New world*** (`createWorld`, which also covers *Dokończ rodzący się świat*), only with
  the reader's own Google key (`storyProvider === 'google'`), behind the Settings checkbox (localStorage
  `rpg-intro`, on unless `'0'`). The voice is the game's voice engine (since 28 Nov 2026 Gemini by
  default, *Voice* below; ElevenLabs as described here when chosen), the pictures a fal.ai key; without either the frame is words on the dark for a reader's time (`readingMs`).
- **Ordered for the first sound.** At the click a prologue (`prologue`, one of a few fixed lines in
  `PROLOGUES`, drawn per world; none says who the player is — owner, 1 Dec 2026: not "wędrowcze",
  nobody knows yet whether the player is a wanderer in this world) starts at once, through ElevenLabs' streaming endpoint (`/v1/text-to-speech/{id}/stream`) fed
  into a `MediaSource` as it arrives (`playStream` in `voice.ts`; an iPhone, with no plain
  `MediaSource`, reads it whole). Being the same request every time, after the first it is answered
  from the account's bucket at $0. It covers the seconds before anything is known about the world.
- **The genesis names the world early** (`sketchWorld`, told through `generateWorld`'s `onSketch`):
  the four one-sentence candidates and `chosen` come first in the answer, so the chosen candidate's
  name and sentence are known about a second after the first token, long before the bible. That is
  when the narration is asked; the born world names it again in case no sketch came.
- **The narration is plain lines, `N:` then `I:`, six frames** (`parseIntro`), not JSON, so a frame is
  usable the moment its line ends. Frame 1 is at most 10 words so its clip is short. The prompt names
  nobody and nothing the sketch does not, since the rest of the world is still being written. Written
  by `INTRO_MODELS`: `gemini-3.1-flash-lite` with **no** thinking config first — measured 1 Nov 2026:
  first token 0.63 s, first frame 0.78 s, all six 2.9 s, ~$0.001; asked for `minimal` thinking it took
  4.4 s to its first token — then Flash-Lite latest, then 3 Flash.
- **Each line starts its clip and its picture** while earlier frames are told: Flash v2.5 in George's
  voice (`NARRATOR_VOICE`, premade "warm storyteller": a library voice is 11–17 s cold, *Voice* below;
  premade voices end 31 Dec 2026, so it needs a library storyteller, warmed, before then), two clips at
  a time; FLUX schnell at 768×432 (~1.1 s, $0.003), loaded before it is shown. A frame waits up to
  1.5 s for its own picture; the first frame's picture shows already under the prologue.
- **A wait is shown** (owner, 1 Dec 2026: after the first line "you wait not knowing for what").
  Once a frame has been told and the next one's line, clip or picture is not in yet, `IntroView.waiting`
  is true and a spinner shows above the dots, in a 22 px slot `.rpg-intro-wait` that is always laid out
  (hidden by `visibility`), so it moves nothing. The next frame waits for its clip too, so its words
  and voice start together.
- **It stops** on *Pomiń intro* / *▶ Graj* (the label once the world is born), a failed genesis, a
  dialogue, or leaving to the menu (`stopIntro`), and ends by itself after the last frame. The score is
  ducked under it and the journal's banners wait for it.
- **In the console** its requests are labelled `intro` and are the world's (`scopeOf`); the Start tab
  marks *intro: first voice* and *intro: first picture* (`OPTIONAL_STAGES`, never listed as awaited)
  and heads with the intro's own line: first voice, first picture, world named, narration written,
  the model, tokens, ElevenLabs characters and credits, fal.ai pictures, each priced, and the total.
  Sentry Logs `rpg.intro` has the same times and how it ended, never the words.
- The gateway learnt the `/stream` speech path in the same change; until the function deploys, a 404
  there falls back to the whole clip.

## Four proposed worlds on the menu

Owner, 2 Nov 2026: "the player opens the game and has four proposed worlds generated for them — not
whole worlds with a bible and assets, only proposals a world can be generated from — each with a cover
picture, and under them the menu as it is, where you can still type your own idea". `WorldProposals.tsx`
along the bottom of the home screen, `utils/rpg/proposals.ts` reads the pool and draws, `proposalScript.ts` is the prompt and reader.

- **A proposal is a few words and a picture, nothing more** (owner, 10 Nov 2026: "simplify it to what
  it was with Kraków and so on — those were very good suggestions; no description any more, only the
  phrase and the picture"). An **idea** of two to six words as a player would type it, and an English
  picture description. Until that day a proposal was an invented name, a 30-word pitch, a genre and two
  colours, written from two dice words each, two of the four kinds asked to be strange, against an
  *avoid* list of the pool's newest 24 — every day further out, and overwrought next to the four
  hand-written `homeIdeas` chips ("piraci na pustyni", "kryminał w Krakowie 1920", "smoki i kolej",
  "herbaciarnia w zaświatach") they had replaced. Those four are now the prompt's examples, and the
  chips themselves are gone.
  The idea is the card's caption, and **a tap puts it in the field** to be made or changed, as the
  chips did. `name`/`pitch`/`genre` are still read, so an item or a kept pool from before still shows
  (its name) and still makes its world at once from `proposalWish` at `PROPOSAL_EXOTIC` 25; nothing
  writes them now.
- **Spread on purpose** (`PROPOSAL_KINDS`), one of each in a batch of four, each a familiar thing with
  one twist: classic fantasy, another well-loved genre, a real place and time, and something cosy or
  funny. No dice words. The pool's ideas (up to 40, and in a run every batch before) are the *avoid*
  list, so a run never repeats itself; the batches go one after another for that reason.
- **The old worlds were dropped, not converted**: `growPool` keeps only items with an idea and no
  pitch, and fills a pool left short back to `POOL_START` (48 since 11 Nov 2026, "a big pool") in the same run; a run that wrote
  nothing leaves the files as they were. `rpg-release.yml` starts that run right after a deploy while
  the Polish file still holds an item from before or fewer than 48, so the game's pool turned over at once; the site's
  own project turns over at its next 04:30.
- **A pool on the server, not a model on the page** (owner, 9 Nov 2026: "the start screen loads at
  once and does not wait for anything; the proposals can be static on the server, a cron makes them
  once a day into a queue of the last 100, and the player gets four drawn from it"). `rpgProposals`
  (`functions/src/rpg/proposalPool.ts`, 04:30 Warsaw) writes eight in English, two of each kind,
  each cover FLUX schnell copied into the bucket, on the **server's** keys (~3¢ a day), and keeps the
  newest `POOL_SIZE` 400. `utils/rpg/proposalPool.ts` is the shared half: the format, `drawFour`,
  `dealPool`, the merge and the translation prompt.
- **More only now and then** (owner, 11 Nov 2026: "drawn from a big pool, and only sometimes new
  ones generated"): a player who scrolls past the whole pool makes the page ask rpgDemo
  `{kind:'proposals-more', lang}` once per visit. `morePool` writes one batch (four ideas, ~1.5¢,
  every language synced) only when the English file is older than `GROW_EVERY_MS` (30 min), the
  file's `at` being the clock every instance shares, so scrolling can cost at most ~70¢ a day.
- **Files, not a function**: `proposals/{lang}.json` in `<project>-rpg` with the fixed download token
  `POOL_TOKEN`, so the page knows the URL at build time and nothing has a cold start. English is the
  source (`proposals/source.json` keeps the cover prompts the public files drop). Polish is made
  every run; any other language the first time a page asks rpgDemo `{kind:'proposals', lang}` after a
  404 (it shows the English meanwhile, and the same four cards change their words), and every run
  after. A missing English pool is made on that same call, so a fresh project needs no cron to wait for.
- **For every reader**, not only one with their own Google key: nothing is generated on the page.
  A card tapped before the keys have answered is made once they have (`queuedPick`).
- **Kept and drawn here**: localStorage `rpg-proposal-pool` (the last language's pool) gives a
  returning player their four on the first frame; the file is read again behind it and only fills
  cards that are still empty. A pick goes to `rpg-proposals-used` and is dealt after everything else, from the next deal on: the carousel on screen does not change (owner, 11 Nov 2026).
  The carousel has no ↻ and no end (`moreProposals`): eight cards, then six more each time it is
  scrolled within two cards of its end, dealt from the whole pool one kind at a time; past the end
  of the pool the deal starts over, and new items from the server are dealt next.
- **Nothing on the menu moves** when something answers: the cards are a fixed box (`.rpg-proposal-text`
  has one height whatever the pitch), the diesel badge has its row (`.rpg-dz-slot`) before the tank or
  the demo answers, the entries that wait for the keys are there already (`waiting` in `item`, not
  dimmed), and *My worlds* is always in the sheet behind ⋯ (disabled at 0). Before the bundle runs at all, `src-rpg/components/MenuSkeleton.astro` is the island's
  fallback — the same boxes in the same classes — and its inline script has already asked for the
  pool file (`window.__rpgPool`). Measured on a local build: CLS 0.0003.
- **In the console**: the Start tab's `ProposalStats` says where the four came from (`kept`, `file`,
  `server`), the pool's size and language, when it was written, how long the file took, and errors.

## The look: one design, "Czysty"

Owner, 9–10 Nov 2026: "a design overhaul with soul, inviting, not too much at once, above all on the
start screen; guidelines so the whole UI is consistent", then "the main selling point is the worlds:
the home page should above all show worlds and generating your own from a prompt; Continue and My
worlds second". Ten looks, then ten home-screen layouts, then ten details of the chosen one were
mocked up (PC, iPhone SE and greyscale each; `rpg/strona-glowna-uklady/` in the project files); he
picked layout 1 (a prompt field and a scrolling row of worlds), detail 1.1 *Czysty*, with corners
less rounded ("pills look like slop") but not sharp ("too sharp I don't like either"), and a lighter
dialogue ("too many boxes"). `styles/rpg-theme.css` is all of it, imported after `rpg.css` on both
hosts; the ten looks, `?design=` and `/designs/` are gone.

- **Black and white.** One white primary per screen (white with black text), everything else quiet;
  state in glyphs and words (✓, ◆ decyzja), never a hue: the owner's phone is greyscale.
- **Cormorant Garamond for names** — the home screen's question, the speaker, headings — **Manrope
  for everything pressed or read in the UI.** Self-hosted (`@fontsource`, latin and latin-ext only).
- **Corners 8 px (buttons, fields, chips) and 10 px (panels, cards)**; round only for the account's
  initial and the touch controls. One dark surface with a hairline; frosted only over the 3D scene.
- **The home screen** (`menu === 'main'` in `Rpg.tsx`) is two things and a button (owner, 10 Nov 2026:
  "too much on it — only the main prompt box and a carousel of proposed worlds, the rest under three
  dots"; four mockups at iPhone SE size, `rpg/ekran-startowy-prosty/` in the project files). In the
  middle, with room around it, the question and the field: a pill (the one round thing in the look,
  asked for twice — "round it more") whose description is the wish's (`wish.text`), with *Create the
  world* as a round button inside it on the right, an arrow drawn in SVG (✦ sat off centre; its name
  only for screen readers and the title, where the diesel price went). The field is a one-row
  textarea that grows with the text up to five lines and then scrolls, the pill turning into a box
  rounded 28px once it holds two (11 Nov 2026: "it fits too little"); Enter still creates, and a
  pasted line break becomes a space. The corner's ⛶ is not shown
  on the home screen (owner, the same evening: "remove that button from the bottom-right corner"). Along the bottom a low strip of proposed worlds, a cover and an idea each,
  scrolled without end (no ↻). Everything else is the sheet behind ⋯ top right (`homeSheet`, from the bottom on a phone,
  under the button wider): the way back into play as its one white button (`resumeEntry`: the world
  being born, else Continue), the account's sign-in and sign-up, *My worlds (n)*, the diesel badge (its row held by a placeholder with the last litres seen, `rpg-diesel-last`, until the wallet answers — no layout shift), language, Settings,
  and last, signed in, *Sign out* with the email on its right (owner, 23 Nov 2026: "at the bottom,
  with a confirmation modal"): it and the Settings' own Sign out open `signOutModal`, the failed-step
  panel's look over a scrim (`.rpg-confirm`), and only its white button signs out. *Account and keys* and *Controls*
  left the sheet for Settings on 22 Nov 2026 (owner: "the email on the sign-out line, the admin panel
  and the keys in the settings"; "Controls into the settings too"). *New quest in this world* and *More world
  options* (the slider and the picked words) were taken off on 20 Nov 2026 (owner: remove both
  buttons and the pages under them), so the home field and the proposals are the only ways to a new
  world, and a new quest starts from a world's own end or the library. Opening any of them, or Escape, or the scrim, closes it. Only a dark diesel plant stays on
  the screen itself, since then nothing can be made.
- **Settings are tabs, in the admin panel's pills** (owner, 23 Nov 2026: "Settings should have tabs
  like the admin panel, and the admin panel a tab with its own sub-tabs"). `settingsTabs` in
  `Rpg.tsx`: *Game* (language, jumping, then *Data*), *Story* (model, quick start, intro, then
  *Characters*; only once there is something to pick), *Account* (who, what the game runs on, the
  rules; then *API keys*), *Controls*, and *Admin* for admins on everyrpg — `AdminPanel` loaded
  lazily inside it, its own tabs under a hairline (styles `rpg-admin.css`, moved out of
  `src-rpg/styles/pages.css`, imported by the index pages). A tab's first group has no heading,
  the tab names it. **Every screen has an address since 23 Nov 2026** (owner: "every settings page
  and the like should have browser routing, and the game in a world too, with the world's id"), and
  it is a **path, not a hash** (owner, the same evening, on the decision card: "Ścieżki bez #").
  After the game's own page — `/` or `/pl/` on everyrpg, `/apps/rpg/` on korczak.xyz — come
  `settings/story`, `settings/admin/costs`, `worlds`, `worlds/trash`, `language`, `diesel`, and
  `world/<id>` while a world is played. The site is static, so `_redirects` answers each of those
  paths with the locale's game page by a **200 rewrite** (`public-rpg/_redirects`, and the
  `/apps/rpg/` block at the end of `public/_redirects`); an unknown path still gets the 404 page.
  Checked with `wrangler dev --env rpg` on the built dist before it shipped. A new screen needs its
  line there as well as in `SCREEN_HASH`. Inside `settingsRoute.ts` a route is still written as a
  hash-like token (`#settings/story`): `splitPath` reads the page and the token off a path,
  `currentRoute()` off the address (falling back to an old `#…` address, which is then rewritten to
  the path), `routeUrl()` builds the address back. `parseGameHash`/`gameHash` parse and print
  tokens; the effect after `leave` in `Rpg.tsx` keeps the address in step. Opening a screen or a
  world pushes a history entry (`pushRoute`, which keeps `rpgDepth` and the route it came from in
  `history.state`); a tab within one replaces it; closing one goes back to the entry it was opened
  from, so the browser's Back and the game's ← agree. Back/Forward onto a world, or loading its
  address, opens it through `openWorld` once the account and keys have answered, holding the
  address meanwhile (`pendingWorldRef`); an id this browser and the account do not know falls back
  to the home screen. `/admin/` is now only a forward that carries its old hash (`/admin/#costs` →
  `/settings/admin/costs`); the panel's own hash handling
  stays for korczak.xyz's `/apps/admin/`. A tab asked for that is not there yet (admin before
  sign-in has answered) shows *Game* while the address keeps what was asked.
- **Settings are groups of rows** (owner, 11 Nov 2026: "on a small screen the boxes are cut off,
  everything centred, no groups, every line a different font"; the accepted iPhone SE mockup is in
  `rpg/ustawienia/` in the project files). `settingsMenu` in `Rpg.tsx`: ← and the title at the top,
  then *Game* (language, jumping), *Story* (model, quick start, intro), *Characters* (picture, model,
  rig, pose — only with a fal key), *Account* (on everyrpg, signed in: who, Sign out, the admin
  panel for admins; then what the story and voice run on, the rules, the legal pages), *API keys*
  (everyrpg, signed in: `SettingsKeys`, the account page's `GameKeys` with the provider cards, loaded
  lazily; on korczak.xyz a link to the site's account page instead), *Controls* (the old Controls
  screen's rows and the intro), *Data* (chronicle, trash), each a card of rows
  built by `settingSelect`/`settingSwitch`/`settingGroup`, all left-aligned and in Manrope. A select
  is its card's full width and ends a long option in "…" (16 px, so iOS does not zoom); a checkbox is
  a switch, white when on. The styles are `.rpg-set-*` at the end of `rpg-theme.css`.
- **The account page wears the settings' look** (owner, 14 Nov 2026: "this page in the same style
  as the settings"; iPhone SE shots in `rpg/konto-styl-ustawien/`). `src-rpg/pages/account.astro`
  draws the ← and the title in `.rpg-settings-bar` before the island runs; `GameAccount` in
  `Account.tsx` gives *Sign-in* (email, Sign out, Admin panel) and *API keys* (blurb, sync, Check
  again) as `.rpg-set-*` groups; the provider cards are still the site's markup, restyled into the
  same kind of card by `.acct-game` at the end of `src-rpg/styles/pages.css`. No panel over the
  village there: the settings' own dark screen.
- **So do the admin panel, Language and Controls** (owner, 14 Nov 2026; shots in
  `rpg/admin-sterowanie-jezyk/`). `src-rpg/pages/admin.astro` draws the same bar; `AdminPanel` puts
  `acct-game` on its root in the game variant and `acct-group` around Demo's and Diesel's loose
  fields (the demo's checkbox is `acct-switch`), and everything else — section titles as small
  uppercase headings, tabs and the costs' range as pills with the picked one white, the tables and
  the chart on the card surface — is CSS scoped to `.acct-game` in `pages.css`, so korczak.xyz's own
  `/apps/admin/` keeps its Windows 95 look. `languageMenu` and `controlsMenu` in `Rpg.tsx` are
  `.rpg-settings` screens built with `settingsBar`; a control is a row with its keys on the right
  (`.rpg-set-keys`).
- **The dialogue is one panel with a list in it**: dim numbers, a light row for focus, the typed line
  under a hairline rather than in a box.
- `src-rpg/components/MenuSkeleton.astro` draws the same boxes before the bundle runs; change both.

## The world grows

Owner, Oct 2026: "after the first quest the characters and locations stay, only someone new appears
with a quest; we can walk the old places a bit, but mostly new ones, in new places". Every place a
quest built and every person met — where they stand and the last thing they said — goes into the
world's **atlas** (`worldSave.ts`, localStorage `rpg-atlas`, keyed by world id, re-parsed on load),
written with the autosave and at the ending. A new quest, or a resumed one, starts with the atlas
standing (`restoreAtlas` in `Rpg.tsx`): the places rebuilt, the people back on their spots and
saying their last line. The prompt lists them all (`ctx.places`, `ctx.characters`, and
`PEOPLE ALREADY IN THIS WORLD`), asks for a new quest giver usually and for new places mostly, in
directions and distances nothing stands at yet. Room for it: a third ring at 125 m, the map grown
to ±160 m (ground cover kept on the old ±115 m, for phones), `ATLAS_PLACES` 16 and `ATLAS_PEOPLE` 24,
the newest kept; the demo accepts as many. A new world starts an empty atlas, and only the worlds
still being played keep theirs.

## A quest is written one beat at a time, after each decision

Since Oct 2026 (owner: "a generative feel, like a text RPG with an LLM: branching, our decisions
shape the quests to come, more places and characters, choosing what we do at each step"). A quest
is up to `MAX_BEATS` (4) **beats** (`utils/rpg/quest.ts`): a character somewhere (the village
square, or a place of the beat's own), maybe a job there first, then a situation and two or three
**decisions**. A decision either ends the quest (its reply is the epilogue) or makes the model
write the next beat, with every earlier beat and decision in the prompt. The next beat is asked for
the moment the hunter decides, so it is mostly written while the answer is read and spoken.

**Nothing waits for the model** (owner, Oct 2026: "generating a quest should happen in the
background"). Start drops the hunter into the village at once and the opening is written while
they walk; a decision's next beat is waited for the same way, "Ruszam." only closing the dialogue.
The journal says what is being written (the opening as a row of the start's progress, below;
a later beat `⏳ Losy się ważą…`) with one line of the stream under it (`StreamLine`), and the world never pauses for it. `questTokenRef` is
what keeps that safe: a new quest, a resumed one or leaving to the intro bumps it, and an answer
for an older token is dropped rather than put into a world it no longer belongs to.

**A changed journal announces itself** (owner, the same day: "the player could get a notification
that the objective or next steps are updated"). The quest arriving, a new step and a job done each
put a banner in the middle of the view (`📜` and a heading, `notify` in `Rpg.tsx`) and pulse the
journal; it waits for an open dialogue to close before its six seconds start, so a step that lands
while the reply is being read is not missed. A resumed save is not announced. `navigator.vibrate`
buzzes where it exists, which is not iOS.

**Where the decisions lead is the model's, inside the game's frame** (since 4 Dec 2026, *The model
chooses where a step leads*, below). What follows is the draw it replaced, still used for a context
without `shape` (an old client) and still sent beside it for a server from before the change.

**The branching's shape was the game's, not the model's** (`planDecisions`): the opening goes on
one way about half the time (since 2 Dec 2026, *A step is not a fork*, below) and otherwise forks two
ways into jobs of different kinds; beat 2 forks two ways, sometimes with a third that
ends it; beat 3 goes on once or ends; beat 4 only ends, two or three ways. What each decision leads
to — slay (1–4), collect (2–5) or talk (go and meet someone), drawn 40/30/30 by `pickJob` — is
told to the model as given, so a decision's label describes what the next beat really asks. Left
to choose from "collect or slay, 1–5", the models wrote "collect 3" almost every time (owner, Oct
2026: "every quest is find 3 items"), and a model left to decide when a story ends does not end
it. Anything the model picks too uniformly gets the same treatment: draw it here, tell the model.

**Places and characters accumulate, for the quest and then for the world** (see *The world grows*
below). Every place a beat names stays standing (`RpgScene.addPlace`); a beat may return to one by name, or a talk beat may be
in the village. A new place that would overlap one already standing is moved to the nearest clear
slot (`freeSlot` in `place.ts`, centres ≥ 50 m apart). Characters stand on spots in the square or
just inside their place, stay put after their beat, and say their last line if talked to again; a
beat may bring one back by name, and `parseBeat` keeps their gender and clothes. The beat's own
character is the one the marker points at once the job is done.

**The chronicle is what outlives a quest** (`utils/rpg/chronicle.ts`): each finished quest's title,
decisions with their one-sentence consequences, and epilogue, in localStorage per game language,
the last 8. The last 5 go into every beat's prompt as "the world remembers" — as the world's past,
not the quest's plot (see *A quest is its own story* below; until 28 Oct 2026 every beat was told to
refer to one of them, and every quest read as a sequel). Shown on the intro screen with a button to forget it. Not on the
account yet; following the reader between devices is a Firestore document for later.

**A beat that fails waits for the reader** (owner, Oct 2026: "I would like to be able to retry",
under a quest ended by Safari's "Load failed"). A panel says why, with `↻ Spróbuj ponownie`, which
asks the whole model chain again, and the old outcome as the other button: the hand-written quest
(two beats: the alderman, then the fisherman at the lake with two endings) for an opening, or the
end of the quest on the decision just made, still into the chronicle, for a later step. The world
pauses under it, so a desktop gets its cursor back. No key is not a failure and plays the
hand-written quest at once. Leaving to the intro with the panel up loses nothing: the decision is
saved and Continue asks again.

## The player is let into the world slowly

Owner, 30 Nov 2026: "the game should be casual, above all its start, the first quest, the first line;
characters speak as simply as possible; one or two things in the first beat; the aim is a narration
that makes you curious, not flooding the player with terms". Measured first on the production quests
(the report is a Claude Doc in the thread *Zmierz nagromadzenie nowych pojęć*): 1.38 new terms a line
over the first five lines against 0.28 after the twentieth, 9 % explained where first said, 65 % never
heard again; 30 % of the first step's came from the world's `words`, ~17 % from the address and the hub,
39 % invented by the beat itself. Three changes, the report's directions 1, 2 and 4:

- **A budget for the opening** (`noveltyBudget` in `quest.ts`, in `thisStep`'s opening branch). A world's
  very first quest (no chronicle, nobody met): at most **two** new names or terms in the whole step
  besides the npc and the hub, each explained in the sentence it is first said (since 1 Dec 2026: understood from the
  situation, never defined in an aside — *A conversation, not a briefing*), everything else by its
  plain everyday word, the greeting bringing in nothing but the npc. A later quest's opening: three.
- **What the player already knows** (`knownTerms`, `knownLines`): every beat lists the world's name, the
  hub, the places and people met, the dead, and every capitalised run in what this quest's steps and the
  chronicle say (`capitalisedRuns`; a word that only opens a sentence does not count), newest last, 40 at
  most. Anything else is new: at most one in a line, explained when first said (since 1 Dec 2026: understood from
  what happens). Worked out in the prompt
  from the context it already has, so the demo needs nothing new. A guess, not a kept glossary: a
  lowercase term is not caught.
- **The world's `words` are flavour, not a vocabulary** (`plainWords` in `genesis.ts`): genesis asks for at
  most four everyday words a newcomer understands without explanation, in lowercase, no names, titles or
  jargon; every reader of them (the parser, `demoWorld`, `worldLines`) keeps four, drops a closing "!" and
  lowercases a capitalised one ("Skupienie!" → "skupienie"), so kept worlds are cut too. `worldLines` says
  to use one now and then, at most one in a line and none in the first lines; "idioms" left its list of
  what everything must belong to. The address is "now and then, never the first word of a line", and not
  said by a stranger meeting the hero.

Measured the same day on ten production worlds, the opening on `FAST_MODEL` at low thinking, old prompt
against new: capitalised new names and terms in the whole step 6.5 → 2.6 (an npc's inflected name still
counts there), in the greeting 1.1 → 0.5, the address in the greeting 10 of 10 → 2 of 10.

## A conversation, not a briefing

Owner, 1 Dec 2026, over Felicjan's opening (`rpgSaves/wmx4cxx1y0` on korczak-rpg: a greeting of
"Stanąłeś na mojej drodze, nowicjuszu…" said again as the waiting line, three story parts behind "Co
się stało?"-type asks, a witness talk labelled "Felicjan mówi o ucieczce Iskrzyka."): "too packed with
information — the story is pushed at the player instead of flowing". The research and the Witcher-style
rewrite are a Claude Doc in the thread *Pokaż dialog z Felicjanem*; its *Co zmienić w grze* is what
this is. Two of the causes were our own prompt: the rule that every new name is explained in the
sentence it is first said (which produced "the sluice, the gate that holds the river back, is open"
everywhere), and a story told "as the hero asks — what happened, what they saw…", which made the
player an interviewer. So:

- **No definitions in passing.** `knownLines` and `noveltyBudget` keep the 30 Nov budget (two new
  names in a world's first opening, three later) but a new name now comes in only when the scene needs
  it and is understood from what happens around it, with a wrong and a right example. The greeting
  brings in nothing new, not even the npc's name.
- **One thing at a time** (`ONE_THING`, in `beatPrompt` and `freePrompt`): one new piece of information
  a line, lengths that vary (two words, then three sentences), no appositive asides, no "usually",
  "however", and no "energy"/"magic" without a thing you could see or touch.
- **The greeting is at most 8 words and of a drawn kind** (`GREETING_KINDS`, `greetingKind`): busy,
  mistaken, relief, grumble, question, argument, wary, warning, from the beat's seed, index and the
  npc's initial, so the demo needs nothing new. Told only to "react to the moment", Flash opened 14
  openings of 18 with a warning ("Uważaj na…"); with an example per kind it copied the examples
  ("Potrafisz odróżnić…" three times); so the kinds carry no example and the stock openings are named
  as forbidden.
- **The hero is not an interviewer**: every `ask` and small-talk label is the hero reacting with an
  attitude (pressing, doubting, bargaining, joking, accusing, comforting), generic asks are forbidden by
  name. The hero has no fixed persona: the attitudes vary within a step (the question of a fixed hero,
  Geralt-style, was left open).
- **The npc hides something** (`Beat.hides`, English, never shown): planned before the lines, it comes
  out only through a clue's reply, the witness or pressing. `freePrompt` gets it for the step's npc, so a
  typed line can press it out. In the console under the 🎭 line (🤐).
- **Character in behaviour**, not epithets: no name-calling or lecturing in the greeting, nobody
  describing themselves.
- **The world speaks first.** The greeting or the first part points at something there. A witness has a
  `bark`, said over their head the first time the hero comes within 11 m (`setBark`, `say`, the
  `.rpg-bubble` over the canvas, spoken in their voice when there is one and no dialogue is open) and
  forgotten once they are talked to. A clue has a `remark`: when the senses light up (Q), the hero
  mutters it about the nearest clue not yet examined, within 24 m, once (`remarkRef` in `Rpg.tsx`).
  **Never over the intro** (owner, 1 Dec 2026: a bark during the intro cut it off and it hung until
  *Graj*): speaking a line stops the shared player, and the intro waited for a clip that never ended. So
  while `intro.on` the scene is `setQuiet` (no bark is used up, no bubble shown) and `asideRef` speaks
  nothing; a bark not yet said waits for the intro to end.
- **A gesture in round brackets** — "(wipes the soot off his hands) Gone." — shown before the line in
  italics (`gestures` in `audioTags.ts`, `.rpg-gesture`), never spoken, at most one a line. An old save's
  non-tag stage directions now show the same way.
- **An npc at their station keeps working through the talk** (`talkingAtWork`, `workWhileTalking` in
  `RpgScene.ts`): only their routine is ticked while the world holds; when the work would end they turn
  to the hero and talk. The prompt asks for a `craft` for a step's npc whenever one fits.
- **Small fixes.** A step with no job gets an empty `waitingLine` instead of a copy of the greeting; a
  job's waiting line is asked to be short and never the greeting. A witness talk `label` is what the
  hero says to the witness, never a description of the talk.
- **No editor pass** (point 8 of the doc, a cheap model rewriting the beat): not done, since every
  opening would wait one more request; the numbers below did not call for it.

Measured on the nine Polish production worlds of `korczak-rpg`, two openings each, `FAST_MODEL` at low
thinking, the old prompt against the new one (17 and 18 parsed): greetings 17.7 → 6.1 words (over 8
words: 17 of 17 → 0); npc lines 19.5 → 13.0 words, the shortest tenth 14 → 6 words, spread (CV) 0.21 →
0.31; clauses a line 4.3 → 3.0; lines defining a word in an aside 8.1 % → 0–2.4 %; generic asks
48 % → 2–13 % (the regex counts any "dlaczego"); asks that are a bare question 89 % → 30–44 %; capitalised
new terms a step 1.06 → 0.5; a `hides` in every beat, a gesture in about one line in ten.

## A quest is its own story, in a tone of its own

Owner, 28 Oct 2026: "old places don't disappear, a new quest may use them but doesn't have to; the
dead stay dead and no new characters get old characters' names, so nothing is confused. A new quest
shouldn't be a strict continuation of the last; it may cross it, but rather rarely — the same place or
the same person. And not every quest needs a deep moral choice: there can be simple, easy, light
quests that show the world, and funny ones." Every quest had been a grey dilemma that "refers to at
least one of those deeds", because the prompt said both. So, as with the jobs, **the game draws and
the model is told** (`drawMood` in `quest.ts`, once per quest in `startQuest`, kept in
`SavedGame.mood` and sent to the demo as `BeatContext.mood`):

- **A tone** (`TONES`, weights 25/20/25/30): `light` (a small warm errand that shows the world's
  everyday life; no dilemma, nobody dies, foes are pests), `comic` (absurd problem, ridiculous
  people, a punchline; nobody dies), `adventure` (danger and wonder, decisions are approaches —
  bold, clever, careful — not dilemmas) and `grim` (the old "real choices with a cost" and "moral
  greyness", which only it still gets). `TONE_LINES` replaces the one line every quest used to get,
  and the inspiration comes from the tone's own list (`seedFor`; `SEEDS` is the grim one's — a
  grieving widow does not start a comedy).
- **A tie to the past** (`TIES`, 55/15/15/15 since 2 Dec 2026; it was 65/20/15 without `echo`): `fresh` — the chronicle may show in a passing remark,
  nothing built on it, the opening npc someone new; `place` — one step passes through a place from
  before this quest (the prompt names those, i.e. the places no step of this quest has been to);
  `person` — one living person already met takes part, with a new trouble of their own; `echo` — one
  decision from the chronicle comes back as its consequence, said plainly once by someone who lived with
  it (*A step is not a fork*, below). A tie is drawn only to what the world has (no places, no `place`;
  no chronicle for this world, no `echo`). Every quest is told it is NOT a sequel.
- **Old places stay standing either way** (the atlas, above), listed to every beat; untied, the
  prompt says they are never required, and a place this quest itself built may always be returned to.
- **A name is one person's** (`NAMES ALREADY TAKEN`, every living and dead name): a new character
  never takes one, nor a first name or surname from one. `parseBeat` enforces the half it can: an
  npc or witness whose name is inside a known one's or the other way round (`samePerson`, the rule
  `isDead` uses) *is* that person — "Takeda" next to "Ronin Takeda" is him, with his clothes and
  voice, not a second Takeda; a witness that collapses into the npc is dropped. Dead names were
  already refused (below). Two people sharing only a surname are not caught.
- **And the names fit the world, not the model's habit** (owner, 28 Nov 2026: "why are the names so
  often Kaelen and Elara — the model or our prompts?"). The model: the prompt asked only for "a name
  of their own", and Gemini answers that with the same generic-fantasy names in every world
  (`names.ts`). `nameLines` in `beatPrompt` asks for names from the world's own culture (natural in
  the game's language unless the world says otherwise) and bans `OVERUSED_NAMES` (Elara, Kael,
  Kaelen, Lyra, Thorne…) and their variants; `drawInitials` draws per beat, beside the personas, the
  first letter of a new npc's and a new witness's name (`BeatContext.initials`, through the demo by
  `parseInitials`). The one "Elara" in the prompt's own examples went too.
- **In the console** the beat's headline says `beat 1 (comic · fresh)`, the prompt under it has the
  lines, `window.rpg.state()` has `mood` and `dead`, and Sentry Logs `rpg.quest` carry `tone`/`tie`.
  A quest from before it has no mood and is written as a grim one of its own.

## A step is not a fork, and the hero does not know what waits

Owner, 2 Dec 2026, after Olgierd's decision promised "bestie" nothing had mentioned and the question why
confrontations are drawn in the choices: "in games like The Witcher it is not always a talk with an npc and a
decision at the end; this scheme is very rigid". The research is a Claude Doc in the thread *Pokaż dialog z
Felicjanem* ("Jak zbudowane są questy w Wiedźminie 3 i Hogwarts Legacy"); he said "wdrażaj to z artefaktu",
and these are its five directions:

- **Not every step ends in a choice.** `planDecisions(0)` gives one way on about half the time; with one decision
  the prompt says there is nothing to choose and the label is the hero simply taking it up.
- **The task is revealed on arrival.** The kind of a slay or collect step is still drawn before the model is asked
  (the reason in *A quest is written one beat at a time*), but the decision that leads there says only where the
  hero goes and why, never foes, intruders, fighting, chasing off, killing, hunting or gathering, and neither does
  its consequence. The step itself is told THE HERO DID NOT KNOW WHAT WAITS HERE, with the label they set out
  with, so the job follows from the story and its clues are traces of it. The first wording gave an example ("I
  will look into the old tunnel") and 8 of 14 labels went to a tunnel; it now asks for a place or thing from the
  conversation instead. A talk decision is unchanged, since whom you go to meet is the point of it.
- **A step of several scenes.** A slay or collect step writes `arrival` (`Beat.arrival`, ≤12 words, spoken,
  refused when narrated): the hero mutters it on first seeing the place, over their head and in their voice
  (`onArrive` in `Rpg.tsx`, once per step by `arrivedRef`, never over the intro since it goes through `asideRef`).
- **A choice made in deed.** `foundAndMissed` puts on the step what the hero examined (clues, and whether the npc
  was asked about one; the witness heard) and what they walked past (`StepRecord.found`/`missed`, 300 characters,
  the demo accepts both). The next prompt lists them as "looked into" and "passed by" and says one may give an
  edge or come back against the hero, quietly.
- **Delayed consequences.** The tie `echo` (above), drawn only once the world has a chronicle
  (`drawMood`'s `quests`, from `loadChronicle` of the world).

Measured on the nine Polish production worlds, two openings each and a second step after the first job decision,
`FAST_MODEL` at low thinking: 18 of 18 openings parsed and 11 of 12 second steps; 12 of 18 openings had one way
on; of 14 decisions leading to a slay or collect, 2 named what waited, both a creature the npc had already spoken
of; 11 of 11 second steps had an `arrival` ("Rdza i słona woda. Coś tu pękło.").

## The model chooses where a step leads

Owner, 4 Dec 2026, after Zygmunt's decision sent the hero to "the old herbalist in the orangery" whom nothing had
mentioned: the game had drawn a talk, so the model had to invent someone to talk to. "The model should decide, from
the quest so far and what was said, what the next steps are and whether there is a choice at all", with the
Witcher's rhythm for variety (Sasko's blue, red and green scenes, in the Claude Doc above: "there is gameplay, there
is story, there is gameplay, there is story").

- **The game keeps the frame** (`stepShape`): the opening 1–2 decisions that go on, the second step 1–3 and the third
  1–2 where one may end the quest and one at least goes on, the last 2–3 that all end it. And the counts (`drawCounts`,
  `BeatContext.counts`): left to pick, models say 3.
- **The model chooses the rest** (`chosenDecisionLines`): how many decisions and where each `"leads"` (talk, slay,
  collect, end), from the quest's rhythm so far (`questRhythm`, `BeatContext.rhythm`: the opening and a talk step are
  talks) and the rule that a decision does not repeat this step's kind unless the story calls for it. Every decision
  rests on something said in the step: a talk goes only to someone named there or already in the world (`after`
  when only an optional line named them), a fight or a search only where something said points. A label may name a
  danger or a thing only as the conversation named it; "where and why" from 2 Dec stays, but the model now knows
  what waits, and the strict wording was broken by 29 of 38 labels in the measurement, all of them naming something
  already said, which is what the Witcher does too.
- **`chosenPlan` is the boundary**: too few decisions, an opening that ends, a last step that goes on or a middle one
  where nothing goes on is not played; more than the frame allows are cut, and a second decision of a kind already
  offered is dropped (6 steps of 32 had one though the prompt says never). A decision without `"leads"` that sets out
  to `meet` someone is a talk. `demoContext` takes the frame from the index, never from the stranger, and since this
  change also takes the one-way opening `planDecisions(0)` has drawn since 2 Dec, which it had refused as `Bad plan`.
- **Measured** (4 Dec 2026, `gemini-3.8-flash` at low thinking, 2 of the owner's worlds and 6 drawn by the game's own
  genesis, two chains each of an opening and the step after its first decision, old prompt against new; judged by
  Gemini 3.1 Pro told what the hero already knew): decisions resting on nothing said 18 of 59 → 9 of 64, talks to
  someone nobody mentioned 8 of 20 → 2 of 24 (the orangery was the rule, not the exception); a decision repeating
  its step's kind 21 of 56 → 2 of 61; all 32 steps parsed on both. What it costs: the model offers a choice almost
  always (one way on in 1 of 16 openings, the draw gave 8) and ends a quest early less (3 decisions ending it at the
  second step, the draw gave 8), so quests run longer. The misses left are searches that name a storeroom or an
  ingredient nobody spoke of.

## A meeting is with whom the hero went to meet

Owner, 28 Oct 2026: "first Tiago says to talk to his friend, then we go there and it's Tiago again,
saying something else". In the elders' cave Tzola was the npc and Tiago the witness; Tiago said "my
friend from the tribe knows more", and the decision "I'll find your friend on the outskirts, Tiago"
was answered by Tzola, as every decision is. The next beat was told only Tzola's story and that
decision, read it as "Tzola's friend Tiago", and wrote Tiago waiting in the swamp.

- **A step passes on what else was heard** (`StepRecord.heard`, `heardAside`): the witness's greeting
  and answers once spoken to, and the follow-up questions asked, as `Also heard there:` in the
  history. Its story is kept to `SITUATION_MAX` (700; it was 300, which cut the elder off mid-word).
- **A decision that leads to a talk says whom** (`Decision.meet`, `{name?, who}`): `name` only for
  someone already met (resolved to their exact name), otherwise a description of someone new. The
  step carries it with its witness's name (`StepRecord.meet`, `witnessName`), and the talk beat's
  prompt says who the npc is and that it is not whoever the hero just left (`talkNpc`).
- **`parseBeat` enforces the half it can**: a meeting with someone new whose npc is anyone already
  in the world is unplayable, and the next model is asked.
- **Decisions are said to the npc**: the prompt forbids addressing the witness in a label; one that
  follows up the witness names them in the third person and waits for them (`after: "witness"`).

## The dead stay dead

Owner, Oct 2026: "I killed Takeda earlier and here he suddenly is, and you can talk to him". The
second beat's job was to slay one foe, `targetName` "Ronin Takeda"; the last beat made "Takeda" its
npc. Nothing told the model: a `StepRecord` carried what was said and chosen but not what the hunter
*did* at the place, a target is not a `Character`, and a death said only in dialogue was nowhere. A
brother called dead in beat two came back as the witness in beat four the same way.

- **The world keeps a list of its dead** (`Atlas.dead`, also `SavedGame.dead`), by name, fed from
  three places: a slay job of count 1 (`slainBy` — a single foe is the one the story set the hunter
  on, a person or a beast), the beat's own `dead` (the model names whom its step tells is dead), and
  the chosen decision's `dies`. Groups ("4 × bandit") are not on it.
- **Every prompt is told** (`BeatContext.dead`, `THE DEAD` in `beatPrompt`), the living list
  leaves them out, and each history step says what was done there (`StepRecord.done`, `jobDone`).
- **`parseBeat` enforces it**: a dead npc makes the answer unplayable (the next model is asked); a
  dead witness is dropped. A name matches inside a longer one (`isDead`), because the model writes
  the target "Ronin Takeda" and the man "Takeda".
- **The scene buries them** (`bury` in `Rpg.tsx`, `removeNpc`): out of the crowd and the atlas's
  people, except whoever is speaking the ending that kills them.
- **An old save heals itself on resume** (`mendSave`): its dead are rebuilt from its beats
  (`deadInSave`), and a current beat not yet decided whose npc or witness is among them is dropped
  and written again from the decision before it.

## The model writes words and chooses blocks; the engine builds

The model **invents the places** (owner's choice of the first step towards fully generated
quests, Oct 2026). It still writes no geometry: `utils/rpg/place.ts` is the closed
vocabulary — a direction (8) and distance (`near` 50 m, `far` 85 m, `distant` 125 m) from the village, a biome (7),
up to four features (10: pines, dead trees, rocks, pillars, graves, water, campfire, huts,
mushrooms, standing stones), a ground colour, and for the targets a shape (enemies: humanoid,
beast, blob; items: crystal, flower, chest, skull, scroll), a colour and a size. The place is built
when its beat begins (`RpgScene.addPlace`, `components/Rpg/placeBuilder.ts`), seeded by its
name so it is the same place every time; scattered trees on it and on the dirt path to it are
hidden, not deleted, and come back with the next quest. A toast names it on arrival.

`parseBeat` is the boundary: a beat without a character, without as many decisions as the plan,
or without the place and target name its job needs is thrown away; a new place without a name, a
known direction or a known biome counts as no place; unknown features are dropped and the biome's own fill in; a shape that does
not fit the objective (a skull to slay) falls back to that objective's default. The fixed ruins,
forest and lake are gone; the hand-written quest's lake is a `lakeshore` place like any other. A
new block is a word in `place.ts`, a builder in `placeBuilder.ts` and a line in the prompt, in that
order.

**A place has a landmark** (owner, Oct 2026: "we have a mill, but it is only a round patch with
trees; if there is a mill, something that looks like a mill should be built"; low-poly is fine). The
model builds it like toy blocks: up to `MAX_PARTS` (36) parts, each a shape (box, cylinder, cone,
sphere, dome, pyramid, torus, wedge = a gable prism), a size in metres, where its middle is, a turn
and a lean, a material from the world's palette (`wall`/`roof` are the world's own, `glow` its
accent lit from inside, and wood, stone, metal, glass, cloth, water, plant, dark), an optional
colour, and an optional `spin` axis — a spinning part's `at` is its middle, so a mill's two sails
share one and turn as a cross. `parseLandmark` clamps it all to 9 m around its centre and 24 m up.
The prompt's example is a windmill; Flash writes water mills with wheels and lighthouses with a lit
lantern from it. `components/Rpg/landmark.ts` builds it 15 m behind the place's middle, away from
the village (`LANDMARK_SETBACK`), front toward the hero; the place's features give way inside its
footprint, the targets are moved out of it (`keepOut`), and ground-level parts block walking as a
row of circles along their long side.

**The model writes middles; the game keeps bases.** The prompt asked for each part's base and the
model sometimes wrote middles anyway, consistently, so a hut on stilts stood 1.5 m up with its
walls floating over the platform (owner's screenshot, Oct 2026). Models place a block by its
middle unprompted, and the example mixed both (the sails were middles). So the prompt now says
middles for every part, and `placeFromMiddles` (`place.ts`) moves each non-spinning part down by
half its height along its own up, once, when the model's answer is read in `beatPlace`. Stored
worlds, the demo's context and `landmark.ts` all still mean the base, so nothing saved needed a
migration — do not call it anywhere else, or a part sinks by half its height.

**And whatever touches nothing falls** (`settleParts`, `place.ts`, run by `buildLandmark`). Middles
fixed the blocks a model stacks straight, not the leant ones: a long house's burnt roof, a 10 m
wedge tilted 20°, hung with its low edge 1.4 m over the floor and its high edge past the pillar
tops (owner's screenshot, 21 Oct 2026; the beat's record has the model's exact numbers). Where a
tilted slab's lowest corner lands is trigonometry the model does not do. So each part is an
oriented box, and one whose box meets no other part's and stands off the ground is lowered,
bottom-up, until it meets the first thing below it. Anything touching stays as written — a roof on
its walls, a chimney in its roof, a banner on its pole — and spinning and glowing parts never move.
On six fresh landmarks (Oct 2026) it moved two struts 5 cm and one loose sail 0.6 m, and nothing
else: it corrects mistakes, it does not redesign. At build time, so saved worlds are settled too.

**The hub is built from real models, from fal.ai** (owner, Oct 2026: "something in the starting
location that sets the mood of the generated world — as cheaply as possible; quality may suffer";
then, 26 Oct, once the landmark worked: "now the whole starting location from the assets").
`utils/rpg/landmark3d.ts`: FLUX.1 [schnell] draws each piece alone on white at 512² (~1–10 s,
$0.003 — fal bills by the megapixel rounded up), TRELLIS makes that picture a textured GLB through
fal's queue (25–80 s, $0.02; 512 px texture). About **$0.023 a model**, against ~$0.60 on Meshy.
Both are called from the browser on the reader's own key; fal's CORS answers korczak.xyz.

- **Eight models a world, ~$0.18, once** (`HUB_SLOTS`): the `landmark` in place of the well, a
  `house` on the three small plots and a `hall` on the two large ones (one model each, cloned —
  the clones share geometry, so five houses are two uploads), five `tree`s inside the fence where
  the houses leave room, the `stall` and the `cart` where the kit's stall and wagon stand, four
  `lamp`s around the square between the paths in, and `goods` where its barrels and crates are.
  A world whose flora is `none` makes no tree. All asked for at once (`PARALLEL`, 12) and the
  landmark first; each replaces what stood there the moment it has loaded, so the
  village changes a piece at a time. Fence and bench stay the kit's; the ground cover is the world's
  own too (below).
- **The prompts are English**: genesis writes the `landmark` and a `kit` line per piece (at most
  18 words each) in English whatever the world's language, since an image model reads Polish badly.
  A world from before them is described from its hub, architecture, tech and flora
  (`fallbackSubject`). The world's colours go in as hex. Buildings are drawn front-on with their
  entrance toward the viewer, because TRELLIS keeps the picture's front as +Z and the scene turns
  +Z to the square; every piece is asked for chunky, with no thin parts — a lamp on a slender pole
  came back as a lantern and a hook, the pole gone — and with no shadow, which TRELLIS made into
  a dark slab under a pile of crates.
- **Triangles**: the landmark keeps `mesh_simplify` 0.95 (~10–17k triangles, ~700 KB); every other
  piece 0.98, the most TRELLIS allows — a house was 36k triangles at 0.96 and 12k at 0.98, a lamp
  3k, a tree ~15k. The whole hub is ~150k triangles, against the 0.55–0.9 M a frame already draws.
- **Made once per world, never again.** Each result is kept on the bible (`landmarkModel`,
  `kitModels`, `setWorldModel` in `worldSave.ts`), so it syncs with the world and no device asks
  twice. Every request asks fal to keep its outputs (`X-Fal-Object-Lifecycle-Preference`, no
  expiry), since the URL is the cache; the GLBs' bytes are also in the Cache API (`rpg-landmarks`).
  One generation per world and slot at a time, a slot made this session is never asked again even
  before the world's state has it (`made` — the effect ran between a model's arrival and its
  `setWorld` and asked for three pieces twice, Oct 2026), a slot that failed is not asked again
  until a reload, and a 401/402/403 stops the world's remaining slots before they spend anything.
  **"Failed" means three tries** (`withRetries`, `PIECE_TRIES`; owner, 28 Oct 2026, a world ready
  with "4 nie wyszło": "was there a retry?" — there was not, only FLUX's 429s were waited out). A
  piece that throws is asked again from the picture after 3 s and then 10 s, unless the key was
  refused (401/402/403) or the request aborted; the hub's models, the quest's places and clues, the
  ground and the ground cover alike. Each try is its own pair of rows in the console, marked
  `retry 2/3 ·`, so the failure that caused it stays readable above; the progress panel keeps the
  piece ⏳ until the last try has ended.
  **Only a transient failure is tried again, and only a piece's last outcome reaches the player**
  (owner, 12 Nov 2026, "7 nie wyszło" with no reason: "a transient error should be retried; one that
  is not goes to Sentry, and only then do we tell the player — a retry that worked is not mentioned").
  `transientFailure` says which: a 4xx other than 408/409/425/429 (a refused key, no credits, a bad
  body, a route the gateway lacks) stops at once; a 5xx, a 429, a dropped connection, a queue
  timeout or a bad answer is asked again. A piece that ends failed is a Sentry event
  (`rpg.piece.failed`, `reportPieceFailure`: piece, id, error, transient, attempts) — hub, quest
  pieces, ground and cover — except a skip after an earlier refusal or an empty balance. The
  progress counts quest pieces by how they ended (`falPiecesEnded`), not by the console's error
  rows: until then every failed try that a retry fixed, and every row a server job handed back,
  read as a piece that did not come. That day's seven were exactly the latter: the account had no
  fal.ai key (diesel pays through the gateway), so each server job answered `noKey` in half a
  second and showed as `error · handed back to the browser`, while the browser then made every
  piece. A handed-back row is now taken out of the console (`dropRequest`), and after one `noKey`
  the server is not asked for that provider for 10 minutes (`noKeyUntil` in `serverJobs.ts`).
- **And the forest** (owner, 26 Oct 2026: "generate the world's trees — now they are static
  assets"). The ~400 trees across the map were the kit's, in the world's flora; now they are the
  hub's `tree` model and two more of its kind made after the hub, `tree2` a young one and `tree3`
  an old one (`FOREST_VARIANTS` in `genesis.ts`, described from the `tree` line, so genesis writes
  nothing more): **$0.046 more a world**, and the first is already paid for. `RpgScene.setForest`
  plants them mixed as the kit's three were, each as it arrives, at the size the world gives its
  tree (`sizes.tree`, else the kit's 7.4 m) times 0.7–1.6, and places' pines and dead trees
  take them too; until then, and in the classic world, the kit's. A world whose flora is `none`
  makes none of the three.
  - **Simplified in the browser** (`loadForestTree`, `hubModels.ts`, meshoptimizer): TRELLIS's
    0.98 still leaves 4–30k triangles a tree, and ~60 stand in view, drawn again for the shadow. Each
    is taken to 2,500 (`FOREST_TRIANGLES`) in 25–200 ms, once a session. It needs `Permissive`:
    TRELLIS cuts its texture into hundreds of islands, and a simplifier that keeps every island's edge
    stopped a leafy crown at 9–16k whatever error it was allowed. In a dead-tree world the frame went
    from 1.65 M to 1.06 M triangles with the forest in.
  - **A tree is asked for a solid silhouette** (`hubModelPrompt`: "a few thick limbs and one solid,
    compact silhouette, no twigs"): FLUX draws dead trees with a hundred bare twigs whatever "chunky"
    says, and TRELLIS made two of three such pictures into a flat card or a cylinder with the picture
    on it — planted four hundred times. With the line, four kinds of tree all came back as trees.
  - **And a card is refused** (owner, 30 Oct 2026, a screenshot of black walls in a forest with a
    tree faintly on them: "these models came out weird"). A world's old oak (`tree3`, then asked
    for "larger, wider") was drawn running off both sides of the picture, and TRELLIS made it two
    sheets crossed through the middle of its box, black from every side but the front. `meshShape.ts`
    measures that shape — a vertical sheet through the middle as big as the box's cross-section:
    1.27 on that oak, at most 0.18 on twenty real models of two worlds — and `isCard` is checked on
    every TRELLIS model, by the server's job (failed, so the next ask is a new job) and in the browser
    (`isCardAt`: a console row `came back as a flat card`, then the piece's next try from a new
    picture). A world kept before the check is looked at once a session (`checkKept` in
    `ensureHubModels`) and a card in it is made again. Every piece's picture also says `FRAMED` —
    small, centred, a white margin all round — and `tree3` no longer asks to be larger, since how big
    a thing stands is `hubFit`'s, not the picture's.
  - **And a small thing's floor is cut away** (owner, 2 Nov 2026, a screenshot of a melted seal on
    a black square twice its size: "sometimes these items on the floor have a black square"). FLUX
    gives "a small object lying on the ground" a soft shadow whatever the prompt says, and TRELLIS
    makes the shadow a flat two-sided sheet filling the whole footprint of its box, black: under the
    seal at the very bottom, through a canister lying on its side at a third of its height. The box
    being what a model is sized by, it also shrank the thing to half. `floorTriangles`
    (`meshShape.ts`) finds it — flat faces in one thin layer covering ≥0.5 of the footprint and
    reaching ≥90% across it both ways, with everything else at most 85% across along its narrower
    way, so a chest's lid or a mat is never one — and `loadHubModel(…, small)` cuts it out, vertices
    and all, before sizing. Only for clues and things to gather (`setClueModel`, `setItemModel`):
    a building's plinth can be exactly that shape. Nothing is regenerated; kept models are mended
    as they load, at $0.
  - **And everything that stands loses it too, and new pieces are not given one** (owner, 25 Nov
    2026, a screenshot of two trees and a landmark on black squares in a red desert: "there are still
    black squares at the bottom of some models … can we do both"). Two halves:
    - *Cut*: `loadHubModel` now cuts a floor from every model — hub, places' pieces, creatures — and
      `loadForestTree` from the forest's trees, by `FLOOR_STANDING` (`meshShape.ts`) where the small
      things keep `FLOOR_SMALL`. Calibrated on 32 fresh TRELLIS models (16 pictures, each meshed as
      drawn and cut out): the two sheets found were one sheet seen both ways — faces up and down across
      the whole footprint 0.002 of the height apart (`twoFaced`) — under a landmark and through a dead
      tree at 0.39 of its height, and well wider than the rest (0.30, 0.67 ≤ 0.75). Every real base the
      small rule would also have cut (an obelisk's plinth, faces 0.058 apart; a pallet under crates and
      a pagoda's roof, not two-faced; a doorstep reaching 0.90 across) stays.
    - *Not made*: fal's TRELLIS, given a picture with no alpha, removes the background itself and keeps
      FLUX's soft shadow as part of the thing. So the picture now goes through BiRefNet first
      (`matteImage`, `fal-ai/birefnet/v2`, `MATTE_BODY`; in the server's `runFal` too, kept in the
      bucket like the picture) and TRELLIS gets the PNG's own alpha: of the same 16 pictures meshed
      as drawn two came back on a sheet, cut out none. 0.8–1.9 s a picture (synchronous `fal.run`),
      listed at $0 per compute second (`FAL_PRICES.matte`, in the price list). Its own console row
      (`background off ←`, model `fal-ai/birefnet/v2`); a failure is said there with *meshed from
      the picture as drawn* and never fails the piece. Not for people (`mattes`), whose pipeline —
      rigs, the facing check — is as it was. The landmark's prompt lost "standing on a small base"
      and gained "no shadow". New pieces only: a new TRELLIS body is a new fingerprint, and kept
      models are mended by the cut as they load.
- **And the ground** (owner, 27 Oct 2026: "the ground texture should be generated too; now it seems
  to be always grass"). The one Poly Haven scan, dyed the world's ground colour, read as grass in a
  desert, in snow and on a scrapyard alike. Now genesis writes `terrain` (English, ≤14 words, a
  material up close: "wet black mud with puddles", agreeing with growth, weather and water), and
  `utils/rpg/groundTexture.ts` has FLUX.1 [schnell] paint it from directly above at **992²**, the
  largest square fal still bills as one megapixel: **$0.003 a world**, ~1 s. A world from before is
  described from its weather, growth, water, climate and ground colour (`fallbackTerrain`).
  - **Tiled in the browser, not by the model** (`seamless`, `surfaces.ts`): FLUX asked for
    "seamless" stops its cracks dead at the edge, a grid of seams across the map. Each edge is
    crossfaded (35% of each half) into the picture rolled by half, across then down, so it wraps with
    no seam and a faint double image along the band; `breakTiling` still hides the repeat.
  - `RpgScene.setGroundTexture` lays it at the scan's tiling (96×, ~3.75 m a tile) and **undyed**
    (`recolor` 0), since it is already the world's colour; the flooded world's island shares the
    material. Kept on the bible (`groundTexture`, `setWorldGround`), bytes in the Cache API with
    the GLBs (`loadLandmarkBytes`); up to three tries per world a session (`withRetries`), a
    failure not asked again until a reload. The classic world and a reader without a fal key keep the scan. In the console as kind
    `fal` labelled `ground`, counted as `N× tex` beside the 3D models (`falTextures`), its price in
    the fal.ai total and the closing screen's; Sentry Logs `rpg.landmark` with `piece: 'ground'`.
- **And what grows on it** (owner, 27 Oct 2026, a screenshot of a misty night world with the kit's
  ferns and grass tufts on it: "the locations still use grass and plants read from the assets, not
  generated, and they don't fit the location or the world"). The ~2,900 tufts were the kit's
  meadow, tinted. Now genesis writes `cover` (English, ≤14 words, what grows or lies on the open
  ground, knee-high at most, or `none`), and `utils/rpg/groundCover.ts` has FLUX.1 [schnell] draw
  three clumps of it alone on white at 512² — a low wide one, a taller one, a striking one
  (`COVER_KINDS`) — all three at once: **$0.009 a world**, ~1 s, beside the ground. A world from
  before is described from its weather, growth, climate, terrain and foliage colour; `none`, a
  barren or a flooded look asks for nothing.
  - **Pictures on crossed quads, not models**: a TRELLIS model per tuft would be $0.02 and a minute
    each and thousands in view. `RpgScene.setGroundCover` plants each kind as it arrives (4,000 /
    1,500 / 700, 0.4–1.3 m, per 48 m cell like the kit's, thinned by growth like the kit's), eight
    triangles a tuft: two quads crossed, each face both ways round with its normals up, since a
    double-sided back face turns its normal down and goes dark. Alpha-tested, no shadow cast.
  - **Cut out in the browser** (`cutOut`, `surfaces.ts`): the background flood-filled from the
    edge, then the nearly pure white the stems close in, then the two-pixel fringe *unblended*
    from the white (alpha from how far from white, white taken back out of the colour) — kept as
    drawn, a black weed's thin stems were mostly grey-on-white and the clump came out silver. The
    see-through pixels take the clump's average colour so the mipmaps bleed no white halo, and the
    result is pixels for a `DataTexture`, not a canvas, which forgets colour where alpha is 0. A
    picture whose edge is not mostly that white (FLUX drew a night sky behind a clump when the line
    mentioned one) is refused rather than planted as a card. Prompt: "nothing under it: no ground,
    no soil, no shadow" — without it FLUX stood each clump on a disc of soil.
  - The kit's meadow (`kitCover`) shows only with no layout — the classic village, or no key; under
    a layout the ground is bare until the world's own comes. Kept on the bible (`coverSprites`,
    `setWorldCover`), bytes in the Cache API; one try per world a session. In the console as kind
    `fal` labelled `cover`, counted with the ground as `N× tex`; stage `cover` on the start line, and
    a task in the ground's row of the start's progress;
    Sentry Logs `rpg.landmark` with `piece: 'cover'`.
- **An empty board until then, and nothing where it was predefined** (owner, 27 Oct 2026: "while
  the world is generated and there are no assets yet there should be an empty board, not
  placeholders; things should just appear as they become available, and where they stand should be
  generated, not predefined"). An invented world's village and forest are laid out by
  `utils/rpg/hubLayout.ts` from the world's id alone, so the same on every device and nothing to
  store: a style (a ring round the square, a street along one of the roads out, a cluster to one
  side, a scatter), how far it reaches (22–34 m), 1–3 halls, 2–6 houses, 1–2 stalls and carts,
  3–7 lamps round the square or along a road, goods beside the buildings, 3–9 trees, and a forest of
  280–460 trees partly in 4–12 groves. It keeps the square clear for the characters and the spawn
  (`VILLAGE_STANDS`, `SPAWN_AT`, `SQUARE_RADIUS`; the landmark alone may stand in its middle),
  buildings off the eight roads out (`roadDistance`), and every piece out of every other's
  footprint, sized by the world's own `sizes`. `RpgScene.setLayout` puts each model's copies on its
  spots and plants the forest there; a spot blocks nothing until its model stands. Under a layout
  **no kit piece stands at all** — no house, well, fence, bench, prop or kit tree, no primitive
  stopgap, not even the kit's grass — so the board is the bare ground, and the hub fills in a model at a time as each
  loads (`setHubModels`, `setForest`); while genesis runs the board is `EMPTY_LAYOUT`, so the last
  world's village does not stand behind the new one. A load already on its way to the same URL is
  left to finish (`hubWanted`): the world changes with every arrival and asks for all eight again,
  and restarting the loads each time kept the first models off screen for a minute.
- **The kit's village only where no model will ever come** (`setLayout(null)`): the classic world,
  and an invented world with no model made and no fal key to make them. Until the keys have loaded a
  key is assumed, so a reader with one never sees the kit flash up first. There what a model would
  replace is hidden, not removed, and the kit's houses are merged per kind (`mergeStatic`). A model
  that fails to load leaves its spots empty under a layout. Quest places still build their pines,
  rocks and huts from the kit only in the classic village; an invented world's places are bare (below).
- **A quest's place in an invented world is fal.ai's too** (owner, 27 Oct 2026, a screenshot of a
  space station's place with stone pillars, a stone wall of blocks, a campfire and a lake: "no
  procedural assets, only fal.ai's in the locations"). The beat writes a place's `assets` in English
  (`PlaceAsset`, `parseAssets`): its landmark once and one or two `scatter` things that stand around
  it many times over, each with a size; never a tree, ground or water. Under a layout `buildPlace`
  builds the place **bare**: its ground disc and nothing else — no feature (pillars, rocks, graves,
  campfire, water, huts, mushrooms, stones), no landmark of blocks, no kit tree. `pines` and
  `dead_trees` only say where the world's own trees stand, planted when the forest comes
  (`plantPlaceTrees`); the landmark stands where the blocks would have (`landmarkSpot`) and the
  scattered things on free spots of the ring (5–12 copies by size), each put up when its model loads
  (`setPlaceModel`), blocking nothing before. `ensurePlaceModel` makes each piece once (~$0.023,
  label `place` in the console, counted to the quest); `putPlace` in `Rpg.tsx` keeps it on every
  copy of the place (the quest's list, its beats, the atlas: `updateAtlasPlace`). A place from before
  `assets` gets a landmark from its name and the world's architecture. The block landmark and the
  features are still asked for and still drawn in the classic world and without a key.
- **And the things to gather** (owner, 27 Oct 2026: "the things to pick up should be generated
  assets too"). A collect beat writes `targetProp` in English (`BeatJob.prop`); `ensureClueModel`
  makes it once (`cluePrompt`, its name for a beat from before) and it is kept on the beat's job
  (`job.model`) like a clue's. In an invented world with a key the things are nothing until it comes
  (`spawnObjective`'s `item.wait`; an invisible thing cannot be picked up), then every one of them is
  the model (`setItemModel`), floating and turning as the block did. A model that fails, or no key,
  puts the block back, so the step can always be done.
- **Each piece is sized as what it is, not as its slot** (owner, 26 Oct 2026, a screenshot of a
  caravan world's covered truck towering over the hero). TRELLIS answers in a unit box, so the size
  is wholly the game's, and `HUB_FIT` gave every slot a building's: a "house" that was a truck came
  out 6 m tall. Genesis now writes `sizes` beside the `kit` — each piece's real height and longest
  ground length in metres, "next to a 1.8 m person, truck-sized if it is a truck" — clamped per slot
  to sane values and to the room its plot has (`HUB_SIZE_LIMITS`), and `hubFit` uses them, with
  `HUB_FIT` only for a world that has none. A world from before asks once (`generateHubSizes`, a
  short request on the reader's own model, in the console like any other; not on the demo, whose
  function builds only beats and worlds) and keeps the answer on the world (`setWorldSizes`). Sizes
  arriving after the models reload them from the Cache API (`hubWanted` is the URL *and* the size).
- **Height is the anchor, and a little over it** (owner, 28 Oct 2026: a stall shorter than the
  hero next to a huge tree, "rather a touch too big than too small"). `fitScale` used to take the
  smaller of the height's and the length's scale, so an awning, eaves or shafts reaching past what
  the model called the thing's length shrank the whole piece. Now the height decides — the number a
  model judges best against a 1.8 m figure and the one the eye compares to the hero — times
  `SIZE_BIAS` (1.1), and the length only caps a mesh that came out more than `WIDTH_SLACK` (1.5×)
  wider than described. This is the Holodeck-style rule (one metric dimension from a language model,
  the asset's own proportions for the rest). The sizes are asked for as the box the mesh is fitted
  into (highest point, whole footprint with overhangs), with reference sizes in the prompt (a door,
  a stall, a cottage, a wagon, a tree: category priors, `SIZE_RULE`) and "err larger"; the places'
  `assets` prompt says the same in one line. `HUB_SIZE_LIMITS` has floors a person fits under (a
  stall 2.6 m, a house 3.5, a hall 4.5, the landmark 3.5) and `hubFit` clamps again, so a world kept
  with older sizes stands at today's. Same rule for places' pieces, the forest and the things to
  gather (all go through `loadHubModel`/`loadForestTree`).
- **TRELLIS writes no metallic factor**, which glTF means as fully metallic, and with no environment
  map that renders black; `hubModels.ts` sets metalness to 0.
- **In the console** as two rows per piece (kind `fal`, labelled `landmark`, `house`, `tree`…), with
  the prompt, the picture and the GLB's URL, time, error and price, and **fal.ai** has its own
  total beside the tokens and ElevenLabs, with how many 3D models it made (`falCost`, `falModels`).
  A step still running survives the console's reset at a new quest. Sentry Logs: `rpg.landmark`,
  `piece`, outcome, ms, `costUsd`.

The dialogue is a menu of lines the beat already contains, not a chat: talking costs no request;
deciding costs one. The one exception is a line the reader types, below, to anyone.

**The hero may say it in their own words** (owner, 29 Oct 2026: "add a free-text option to the
dialogue options"; `utils/rpg/freeLine.ts`). A field under the options takes a line of up to
`FREE_MAX` (200) characters, and one short request (`generateFree`) answers it as the character.
The model says what the line was:
- **talk** — a question, a remark, a joke: the character answers, the conversation goes on (`↵`
  again, or Back), and the exchange is passed on with the step like a small-talk answer
  (`heardAside`'s fourth argument, `SavedGame.freeTalk`).
- **a decision**, and the player steers the quest by it (owner, 30 Oct 2026: "with free text there
  should also be a way to steer the quest further, not only to chat and ask"). A plan of the hero's
  own ("first I'll go to the smith's wife", "I'll search the reeds for what draws them") is a
  decision even phrased as a question. Its `lead` is an offered decision's number when it is that
  one, or for a course of its own a kind of step (`ownLeads`): slay, collect or talk wherever the
  quest goes on here, `end` only where an offered decision ends it; the count is still `pickJob`'s.
  The step carries `own: true`, and the next beat's prompt says THE PLAYER STEERED THE QUEST: carry
  out what the hero said, bend the story to the plan and not the plan to the story. The reply,
  consequence, `dies` and `meet` are the model's. It is appended to the beat with
  `free: true`, so the autosave's `decision` index, `deadInSave` and `mendSave` find it as they find
  a picked one, and it is never offered as an option.

**Anyone may be told anything, at every step** (owner, 11 Nov 2026: "with any npc there is a free-text
option and all of it can shape the story: at every stage you can talk with any npc, make small talk or
push the story"). Until then the field was under the decisions only. Now it is on every screen of
every character on the reader's own key: the step's character from the greeting on (the answer knows
only the story parts told so far, `FreeContext.told`, kept in `toldRef`), while the job waits
(`jobLeft`), after the step is decided; the witness; and anyone else in the atlas, who says
*Słucham?* / *Yes?* when they have no last line yet. The prompt (`freePrompt`) changes with whom
(`FreeContext.to`): someone who is not the step's character gets their last line and place
(`their`), knows only what they lived through and what a person like them would know, and never what
others told the hero in private.
- **Talk with anyone is heard by the story.** It goes into the open step's `freeTalk` with `with`
  naming who answered, so `heardAside` passes it on as `the hero said to X "…", X: …` and the next
  beat's prompt has it (`HEARD_MAX` went from 700 to 1200 for it). Typed while no step can take it —
  the opening still being written, a decision made and its next step on the way, no quest — it waits
  in `carryTalkRef` and becomes heard at the next step (`setupBeat`). Not in the autosave: a reload
  in that gap loses it.
- **A decision can be said to anyone** while the step is undecided (`FreeContext.decide`). The
  witness or an old acquaintance may be told "come with me to the lake" and the quest goes that way:
  `Decision.to` / `StepRecord.to` name who heard it, they answer it on screen (`decide` looks them up),
  and the next beat's history says `said to X`. Where nothing can be decided, a plan is still
  answered and `parseFree` turns it into talk, heard by the next step.
- **A job may be left for a course of the hero's own**: before it is done, the prompt says that a
  line about doing it is talk, and only a clear change of course decides. Leaving it clears its foes
  and things (`clearObjective`), and the step carries `left: true` instead of `done`, so neither the
  next prompt nor `deadInSave`/`mendSave` count a foe nobody killed.
- **In the console** the row is `free line · <name>`, so a word to the quest's character and one to
  anyone else are told apart; tokens, cost, stream and time as every other model row.

**The typed line is heard before it is answered** (owner, 10 Nov 2026: "when I write my own question
the NPC is thinking at the bottom, then their answer appears and only then is my question read, then
their answer"). On ↵ the dialogue becomes a screen of its own with the hero's line (`Dialogue.hero`,
no choices), read at once in the hero's voice while the model answers. The answer's clip is asked
for the moment the answer parses (`prefetchLine` in `voice.ts`), so it is mostly fetched while the
hero still speaks. The character's answer replaces the screen only once the hero has finished
**and** its clip is in hand (at most `FREE_CLIP_WAIT_MS`, 4 s, after both), so text and voice start
together; until then, once the hero has finished, *X zastanawia się…* with the stream under it
(`freeState` `'waiting'`). A failure goes back to the screen it was typed on, the text kept. Esc
drops it all (`freeAskRef`). Not a streamed TTS of a half-written answer: `parseFree` may still
refuse it and hand it to the next model, and that clip would be paid for and thrown away.

The prompt holds only what has been heard (the story, the clues examined, the witness and the
questions asked, earlier typed lines) and the same rules as a beat's: spoken, first person, audio
tags, no culprit nobody named. `parseFree` refuses narration and a route the beat lacks, and the
next model in the chain is asked. It is asked **from the browser even when signed in** (`local` in
`askChain`: a queued server job only delays a short answer the reader is waiting on), thinking
`low`, `FAST_MODEL` first when quick start is on, else the chosen model. In the console it is a
`model` row labelled `free line`, counted in the quest's tokens and generation time; a failure
says why under the field and keeps the text. **Not on the demo or without a key**: the demo's
function writes beats and worlds only, so the field is not shown there. Number keys and `~` are
ignored while the field has focus.

**A story is told, not summarised** (since 1 Dec 2026 the asks are the hero's reactions, not an
interviewer's questions: *A conversation, not a briefing*, above) (owner, Oct 2026: the lines "sounded like a condensed
narrative, not a person telling their story or asking for something"; depth should come from
parts, from examining things, from other people). A beat's `story` is 2–4 parts, each a question
the hunter asks and 1–3 spoken sentences back, and the prompt asks for a real person: an opening
line or two, then what happened, what they fear or are ashamed of, and only at the end what they
want, with hesitation and concrete detail. Besides that a beat may have up to 2 **clues** —
things lying near the character, built from the item shapes, that E examines (the hunter's own eye,
in Brian's voice) and that each open a question for the character, who then admits something more
— and a **witness**, a second character at the place with their own greeting and one or two
answers. `situation` is still there, the parts joined, for later prompts and the chronicle; an
answer with only a `situation` is played as a one-part story.

**Nothing is offered before it has been said.** A character opens with the greeting and one way
on (the first part's question, or goodbye); each part offers only the next question; the
decisions, the small-talk questions and the questions of clues already examined come with the last
part, and a character asked before the job is done only says the waiting line. Once the story has
been heard, talking again goes straight back to the last part. The first version put the small
talk beside the greeting, and the opening offered "Why did you keep silent so long?" and "Where
was the girl seen?" after one line that mentioned neither (owner, Oct 2026).

**A decision is an intention, not a conclusion, and it knows only what was heard.** Two cases in
one week (owner, Oct 2026):
- "Pay the brother's debts to the innkeeper" was offered when only the optional witness had
  mentioned the innkeeper, and nobody had mentioned the debts at all.
- "I'll search the burnt barn and find proof the blacksmith did it" was offered when nobody had
  named the blacksmith. He: it should be "I'll search the barn", and the rest should come out
  while searching.

So it is fixed twice over:
- The prompt says a label is what the hunter will do, never what it will uncover. The consequence
  too is what the hunter set out to do, since the next beat is where the truth is found.
- A decision that needs the witness, a clue or a small-talk answer carries `after` (`"witness"`, a
  clue's index, or `{ ask }` for a small-talk question; the model writes "clue 1", "question 2").
  `openTalk` offers it only once that has been heard: the witness talked to (`witnessHeard`), the
  clue examined, the question asked (`askedTalk`), all in the autosave. This is how RPGs do it
  (The Witcher 3, Mass Effect): an option exists only once the knowledge behind it does. The
  blacksmith came from a follow-up question that sat beside the decisions, so gating only the
  witness and the clues was not enough.
- At least one decision must need neither. `parseBeat` drops a gate on a witness or clue the beat
  lacks, and drops every gate if all of them wait, so a beat can always be finished.
- **The game gates by the words too, not only by `after`** (owner, 30 Oct 2026; `utils/rpg/unlock.ts`).
  The model forgets `after` as often as it sets it: in `rpgSaves/wmvtzzd421`, beat 2, "Zbiorę filtry i
  odczynniki do twojej odtrutki" carried none though only Suchy's answer to "Jak zamierzasz uratować
  tych skażonych ludzi?" spoke of the antidote, and "Zoya ma rację. Zawalimy to wejście" none though
  only Zoya's answer spoke of blowing the entrance — both on screen before either was heard.
  `decisionOpen` holds a decision back while a word of its label (first five letters, so Polish
  endings match; four-letter capitalised words count as names; a stop list for the rest) appears in
  nothing heard so far — this beat's greeting, story, the questions on offer, what was asked,
  examined, the witness once spoken to, typed lines, and every earlier beat (`knownBefore`) — but
  does appear in something still unheard at this beat. **Any** source that says it opens it. A word
  nobody says anywhere gates nothing. It is checked when the options are drawn, so saves from before
  it are gated too. Unlike `after`, it may leave no decision open until something has been asked:
  every source it waits for is reachable at the beat, so the beat can still always be finished.
  A clue's answer counts as heard only once its question has been asked (`askedClues` in the
  autosave, `Heard.clueAsked`), not when the clue is examined: examining shows the thing and offers
  the question. Until 14 Nov 2026 it was counted at examining, and in `rpgSaves/wmwd5yxfy1` (korczak-rpg)
  "Oczyszczę drogę do Rdzenia z agresywnych węgorzy elektrycznych." was on screen while "Znalazłem
  maskę Miry…" — whose answer is the only line with "elektrycznych" — was still unasked. A save
  without the field counts every examined clue as asked, as it was.
- **A decision to meet someone new names nobody** (owner, 12 Nov 2026, the same quest: "Pójdę do
  Tuneli Koralowych porozmawiać z Mechanikiem Janosem." when nobody had said "Janos"). The word
  gate cannot catch it, since nothing will ever say the name. The prompt says such a label describes
  the person as the hero knows them, and `parseBeat` refuses a beat where a talk decision without
  `meet.name` carries a capitalised word past the first that nothing in the beat, the atlas, the
  history, the chronicle or the world says (`unsaidName`, all but the last letter up to four, so
  Mirę matches Mira and Rdzeniu Rdzeń); the next model is asked.

**E reaches the nearest thing**, character, clue or thing to pick up (`nearestThing`): with a
witness and clues at a place, a character standing among the herbs swallowed every press.

**Every line is spoken, never narrated.** The prompt says so with a wrong and a right example
(Flash-Lite wrote "Helena weeps and says her daughter-in-law hanged herself" as Helena's own line,
owner, Oct 2026), and `narrated` in `quest.ts` throws away a beat whose greeting, story parts,
waiting line or replies open with the character's name as the subject or report their speech
("mówi, że", "says that") — the next model is asked instead. Decision labels are the hunter's
spoken line, at most 12 words.

**People speak plainly** (owner, 30 Nov 2026, over a line calling something "the afterimage of a great
idea that was never allowed to be": "the narration can't be this complicated"). `PLAIN_SPEECH` in
`quest.ts`, in both `beatPrompt` and `freePrompt`: everyday spoken language, short concrete sentences,
no poetic metaphors or abstractions, with a wrong and a right example, and at most one new name or term
of the world in a line. A stopgap in the prompt; how many new terms a quest throws at the player is
being measured separately, and the real fix may replace it. The same evening Seweryn (`rpgSaves/wmx3n0bjq0` on korczak-rpg,
beat 2) answered "czyli taki duch?" with "powidokiem wielkiej idei, której nie pozwolono zaistnieć" and
each plainer question with a denser riddle. His type was INFJ "speaks of meaning" with the Magician's "speaks
in hints", and the model wrote his voice as "speaking as if reading between unseen lines". So the two manners
lost those words, the voice field forbids a manner that is hard to follow, and `PLAIN_SPEECH` says a
mysterious person shows it in what they hold back, one image at most, and explains more simply when asked.

**Every character has a personality type** (owner, 30 Oct 2026: "make the characters have a
personality type assigned, Jung/MBTI, or an archetype too, optionally"; `utils/rpg/persona.ts`).
One of the sixteen MBTI types, and for two in three of them one of the twelve Jungian archetypes
(Innocent, Sage, Jester, Ruler…). **The game draws them, not the model** — the same reason as the
jobs and the mood: asked to invent a personality, a model writes the same wise, wounded introvert.
`drawPersonas` runs per beat beside `planDecisions` (`BeatContext.personas`): one for a new npc, and
one for a new witness at least two letters away and never the same archetype, since the prompt
already demands the two never sound alike. The prompt (`personaLines`) describes each type as
behaviour you can hear (`MBTI_MANNER`: "quick and argumentative; plays devil's advocate…") and each
archetype as a drive (`ARCHETYPE_DRIVE`), asks for the voice, the lines and the reactions to the
hero's decisions to follow them, and forbids naming them — nobody says "as an introvert". `parseBeat`
puts the drawn persona on whoever is new (`Character.persona`), and on someone met before types who
comes back without one; anyone who has one keeps it for good, and `PEOPLE ALREADY IN THIS WORLD`
lists it beside their voice. The typed-line prompt (`freePrompt`) gets the npc's too. It crosses to
the demo's function in the context (`demoContext`, `parsePersona`), so `persona.ts` is in the
functions' tsconfig and deploy paths. **In the console**: a 🎭 line under each step in *Dialogue*
(the npc and the witness with their types), and a *People* tab with everyone met, type, archetype
and the voice the model wrote; a dash is someone from before 30 Oct 2026 who has none yet.

## The witcher's senses, the traces and the trail

Owner, 26 Oct 2026: "generated assets to examine, and a button for hints like witcher senses to
light them up — and the road should not render straight to the quest, but as a path the senses
light up too". Three things, one feature:

- **A clue is a real thing when there is a fal.ai key.** The beat writes each clue's `prop` in
  English (an image model reads Polish badly, the same reason as the hub's `kit`), and
  `ensureClueModel` (`landmark3d.ts`) makes it once, through the hub's queue and price (~$0.023,
  `simplify` 0.98, kind `fal` labelled `clue` in the console), while the item-shape block stands in.
  The model is kept on the beat (`Clue.model`), so the autosave has it and Continue loads it rather
  than asking again; `RpgScene.setClueModel` puts it where the block lay, on the ground and not
  turning (`CLUE_FIT`, knee-high). No key, no `prop` (an older beat), or a failure: the block stays.
- **Q, or 👁 on a phone, sharpens the senses** for `SENSES_SECONDS` (12), or until pressed again or
  a dialogue opens (`components/Rpg/senses.ts`). Every clue, every thing to pick up and every enemy
  of the job gets a beam and a pulsing ring drawn through walls and fog, and the screen's edge
  darkens (`.rpg-senses`, an inset shadow — a CSS animation on it stayed at opacity 0 in headless
  Chromium). Light and darkness, not hue: it must read on a black-and-white phone.
- **The character the step waits on lights up under the senses** (owner, 6 Dec 2026: "jak się
  kliknie zmysły to się podświetla ta postać która popycha questa"): when the marker points at a
  person (`markerNpc`), they get the brightest halo of all, a wider ring and a taller beam
  (`SenseTarget.person`), first in the pool so a crowd of clues never drops them, following them as
  they walk. Only under the senses: the standing yellow mark over a quest's character went on
  3 Dec 2026 and stays gone.
- **The road winds and the senses show the way.** `utils/rpg/trail.ts`: each place's road is a
  seeded wander (`roadPoints`, the same bends every visit, straight out of the square and into the
  place, leaving the square 6 m out so it does not run under the well) drawn as a ribbon
  (`ribbon` in `RpgScene.ts`), and the trees it clears are measured to that line. Under the senses,
  footprints glow from the hunter's feet to whatever the marker points at, lit outward like a wave:
  along the road when one leads there (joined where the whole way is cheapest, a metre across the
  fields counting 2.5 of road, so the trail never doubles back to the road's nearest point), across
  the fields otherwise, round the square's middle rather than through it, and no further than
  160 m. Relaid every half second while the senses last. The golden beam and the compass stay: the
  trail is a hint, not the only way to know where to go.

## What it looks like

Since Oct 2026 the people are not capsules (owner: "people looking like pills is a bit lame"; of
the options — chasing realism, free assets, AI-generated models, a PS1 filter — he chose free
assets and scanned textures, and no retro filter). Everything is **CC0**, so nothing needs
crediting, and is committed under `src/assets/rpg/`, imported with `?url` so it ships
content-hashed and immutable.

- **People** (`components/Rpg/characters.ts`): Quaternius's *Modular Character Outfits – Fantasy*
  (male/female ranger and peasant, the free tier), *Universal Base Characters* (heads, hair) and
  *Universal Animation Library* (the clips). All on one 65-bone skeleton, so `dress` puts an
  outfit, a head and hair together at run time by rebinding the head's and hair's skinned meshes to
  the outfit's bones, and one mixer moves the whole person. A character's look is drawn from their
  name (`lookFor` in `RpgScene.ts`): outfit (30% ranger), hair, beard, hair colour; their gender
  picks the body; their clothes colour is multiplied into the outfit at 55%, so "a woman in red"
  still reads as red. The hunter is the male ranger with a beard; the sword sits in the right
  hand, placed from the hand's own finger bones (`gripSword`), not tuned by eye — in an invented world
  the world's own generated weapon goes there instead (below).
- **A name over the head** (owner, 30 Oct 2026: "the name should show as you walk up to an NPC").
  The nearest character within `NAME_RANGE` (6 m, a step before E's `TALK_RANGE`) gets their name
  over their head, fading in over the last two metres (`updateNameTag`). It is one HTML element
  over the canvas, not a sprite in the scene: text a phone draws sharp, and nothing in the NPC's
  group, which `group.clear()` empties on every redress. It is placed every frame *after*
  `updateCamera`, from `npc.group.position`, so it follows a character that walks; it hides while
  the world is held (a dialogue names the speaker already) and when the head is behind the camera.
- **Generated people** (owner, 28 Oct 2026: "it is always the same few models and it breaks
  immersion", then "no Quaternius characters: nothing until it is generated, then it is there").
  In an invented world with a fal key, every person is made for them: the hero once per world
  (`WorldBible.hero`, an English look the genesis call writes, kept as `heroModel` beside the
  world), each NPC and witness from the `appearance` the quest beat gives them (kept on the
  character in the atlas, so somebody met again is the same model), and a humanoid slay target from
  its `targetProp`. `personPrompt` (`falPrompts.ts`) asks FLUX schnell for one person, A-pose, hands
  empty, on white; TRELLIS makes the mesh at `mesh_simplify` 0.95 (~6k vertices). **~$0.023 a
  person**, ~30–60 s.
  - **Waiting for a model never makes someone unreachable** (owner, 30 Oct 2026: "Malina is
    bodiless, I can't talk to her" — the save had no `model` on her, nor on the three people met
    before her, nor on any place or clue since the first beat: fal.ai stopped answering mid-quest).
    Two things had to hold and neither did. *Talking needs no body*: `nearestNpc` used to skip a
    character whose group was empty, so whoever stood waiting for their model could not be spoken
    to and the beat could not end; now anyone the quest has put there can be, and the marker's beam
    says where. **Since 3 Dec 2026 a hologram cannot be talked to again** (*Something on its way is a
    hologram*, below), and what keeps a beat from hanging is its time limit, after which the kit
    stands there; the beam over a character is gone. *Waiting ends when the model cannot come*: `bodyFor` waits only while
    `personModelMayCome` (`landmark3d.ts`) — not when this session's try for that person failed, and
    not when fal.ai refused the key for people. Both cases made `ensurePersonModel` return without
    calling anyone back, so the first person refused got the kit through `onError` and everyone
    after them waited, unseen, for good; and someone who had fallen back to the kit vanished again
    the next time a beat put them somewhere. Now they stand as the kit.
  - **Nobody is put inside something** (`standingSpot`, `RpgScene.ts`): where `placeNpc` would put
    someone — 8 m from a place's middle toward the village, or a village spot — is checked against
    every obstacle, a landmark's keep-out, other people and their stations, and a bare place's tree
    and piece spots *before they have loaded* (they come up round whoever already stands there).
    Blocked, they take the nearest free point on rings 1.5 m apart, out to 9 m.
    **And nobody stays inside what comes up later** (owner, 11 Nov 2026, Weronika in a tree's trunk:
    "don't let people walk into trees"). The forest stands at r 0 until its model comes, a hub spot
    blocks nothing until its model stands, a place's pieces only once loaded — so a spot free at
    `placeNpc` can be a trunk a minute on. Every change to what blocks (`plantTrees`,
    `plantPlaceTrees`, `refreshHub`, `setPlaceModel`) sets `crowdDirty`, and the next frame's
    `settleCrowd` moves anyone standing (or at home) inside something to `standingSpot` round their
    home, station with them, and sets up again a station something came up on. `standingSpot` also
    counts the waiting forest at its planted radius.
  - **The rig costs nothing.** Meshy's rigging was used once, to rig two donor bodies (a guard and
    a wanderer) and make the clip library on the male one; `scripts/rpg-people.mjs` turns those
    into `src/assets/rpg/people/` (two ~70 KB donors, clips ~110 KB gzipped) and regenerates them
    byte for byte. Each person is then rigged in the browser by `utils/rpg/selfRig.ts`, in a worker
    (`components/Rpg/selfRig.worker.ts`), ~1 s: the donor is laid over the mesh, warped onto it
    through control nodes on a 4 cm grid (40 rounds, stiffness easing, nearest points pulled both
    ways), and each vertex copied the weights of the nearest warped donor point; joints move with
    the donor points bound to them, rest rotations stay the donor's, which is why one library of
    clips (under the game's `Clip` names) moves every person. **That first way is gone** (owner,
    1 Nov 2026: "drop the old original rig, it still mangles the character"): the copied weights
    tore the clothes, and every rig of ours now weighs through the body (`voxel`, `fit`, `skin`
    below). Meshy with no fal key, or a Meshy rig that fails, rigs as `fit`; a stored `rpg-rigger`
    of `self` reads as `fit` too. The rig is cached in the Cache API
    beside the GLB under `?rig=N&body=…&height=…` — **a query, not a fragment**: the Cache API
    drops fragments, and a `#` key once handed back the GLB's own bytes as a rig. Bump
    `RIG_VERSION` in `people.ts` when `selfRig` changes what it answers.
  - **The jump is Quaternius's, retargeted** (owner, 30 Oct 2026: "make it possible to jump").
    Meshy's library was bought clip by clip and has no jump, so `scripts/rpg-people-jump.mjs` moves
    *Universal Animation Library*'s `Jump_Start`/`Jump_Loop`/`Jump_Land` onto the donor and appends
    them to `people_clips.json`: each bone's **world** rotation is carried across, measured from a
    pose both rigs share (both at rest, the donor's limbs turned bone by bone to point where
    Quaternius's do). Calibrating on the two idles was tried first and is wrong: Meshy's idle
    stands turned 42° at the hips, and that turn came out as a twist in every bone mid-air.
    `rpg-people.mjs` rewrites `people_clips.json` without them, so run the jump script after it.
    The kit people take the same three clips straight from the pack (`rpg-characters.mjs`).
  - **A person comes in stages** (owner, 10 Nov 2026: "put the models up static as soon as they are
    generated, then the quick rig, then the one from our backend — improve it step by step; at first
    a stickman on the rig, static, before the model has even loaded"). `People.staged` brings each
    person in four steps, each shown over the last and none blocking the game: **a stickman** on the
    donor's skeleton at the person's height (`People.stickman`, chalk-pale cylinders and a ball of a
    head, A-posed, still) — also everything `PersonBody {wait}` shows while the model is being made,
    for people and the hero (an enemy has no wait of its own and starts from its model); **the model
    standing still** once its GLB is read, checked as one person and turned to face +Z
    (`staticModel`, no rig, so a person walking their routine slides for those seconds); **our quick
    rig** (`fit`, ~1–4 s in the worker); and **the rig the settings ask for** when it is a better one
    — SkinTokens' weights (which reuse the quick rig's joints and positions rather than working them
    out a second time) or Meshy's. With `fit` or `voxel` chosen the third step is the last. A stage
    is never shown over one as good or better, a caller that comes late gets the best so far at once,
    and one chain is shared by everyone asking for the same model, body, height and rigger (the
    beat's enemies). The console's remake (model for model) keeps the old person until the new one
    moves; a stickman of the wait stays until the model's first stage replaces it. **If no rig at all
    can be made, a person already standing as their static model stays so** rather than turning into
    the kit; before their model has shown (it would not load, or is not one person) it is the kit as
    before. The lab's `People.template` still gives the best rig in one go.
  - **Something on its way is a hologram** (owner, 3 Dec 2026, variant 1 of five mockups in
    `rpg/asset-spinner/` in the project files: "just a loading like 1, the same for assets as for
    NPCs, scaled to their size, so the player knows something is about to load and appear there; no
    caption over it, no interaction at all, and nobody should be able to tell it will be a person").
    `components/Rpg/hologram.ts`: a pale-blue wire cylinder the size of what is coming, with a bright
    ring sweeping up and down it, additive and shadowless, its materials shared. It stands for a
    person whose body is `wait` or whose model has not shown its first stage (`Npc.holo`, the hero's
    `heroHolo`) — **the stickman stage is no longer shown**, the hologram is what stands until the
    still model does — for every hub spot under a layout whose slot has no model yet and did not fail
    (`refreshHubHolos`, sized by `hubFit` with the sizes `setHubModels` was given, × `SIZE_BIAS`), for
    each spot of a bare place's piece until it stands or fails to load (sized by the beat's
    `assets[i].size`), and for the things to gather while `item.wait` (`itemHolos`). The forest gets
    none. A person who is a hologram has no name tag, is skipped by `nearestNpc` (so E and the touch
    button offer nothing) and does not fall. A wait the kit or a failure ends drops it at once, and
    **every hologram gives up after `HOLO_LIMIT_MS` (4 min)** (`expireHolograms`, every 2 s): a person
    then stands as the kit and can be talked to, the hero as the ranger, a spot is bare ground again;
    a model that comes later still replaces the kit (`keep` covers `kit` → model). Clues keep their
    block until their model: they are still examined while it is made.
    **The golden beam stands over places only** (same message: "the yellow marking of a quest's
    character goes, loaded or not"): `setMarker` hides it when the target is a character; the compass
    and the senses' trail still lead there.
  - **How long each stage took is measured** (owner, same message: "we should have a metric for the
    rigging time"). Each is kept on the rig's job (`rigStage` in `utils/rpg/rigging.ts`: ms from the
    ask to the stickman, the static model, the quick rig, the full rig). The Start tab's rig line has
    a second line with the slowest person's time to each stage (`stageSummary`), and every worked-out
    rig is still its own `self-rig` row — SkinTokens' now a row of its own, its time being the wait
    for the service. Once a person's last rig is in, `rpg.rig` goes to Sentry (`recordMeasurement`,
    so a Sentry log, not an event): `label`, `rigger`, `reached`, `failed`/`error`, `stickmanMs`,
    `staticMs`, `fastMs`, `fullMs`, `totalMs`, `fastWorkMs`, `lastWorkMs` and SkinTokens' own
    `skinMs` — only when something was worked out, so a load from the cache sends nothing.
  - **Before 10 Nov 2026 nothing stood there until the model was rigged** (`PersonBody {wait}`): the
    group was empty, and `nearestNpc`, `attack` and `updateEnemies` skip an empty one — which now
    holds only for an enemy whose model is still being made. The kit appears
    only in the classic world, with no fal key, or when a model fails to load or rig (and a mesh
    with other than one head is refused as "not one standing person" — FLUX did once draw two).
    `heads()` counts the separate lumps across 86–96 % of the height, above where T-pose arms
    reach, and within 0.35 of the height of the middle, since the palms-forward T-pose's thumbs rise
    into that band at the arms' ends (it refused one as "3 heads", 30 Oct 2026). **A lump at the
    model's outermost edge is a hand, not a head** (owner, 1 Dec 2026, "mam model z Quaterniusa"):
    FLUX drew the hero of *Kolegium Srebrnej Mgły* palms up beside his head instead of the T-pose
    asked for, both hands reached 86–93 % at 0.35 of the height from the middle, he was refused as
    "3 heads" and played the whole quest as the kit's ranger — no retry could help, since the model
    was fine and the check refuses it the same way every time. A head is always inset from the
    silhouette by its own shoulders, so a lump within 0.025 of the height of the model's widest x
    is not counted; two people side by side still count two (their heads sit ~0.05 in). It replaced "wider than 0.85× its height", which refused Nano Banana's T-pose and its
    wide stance (0.99 and 0.55 of the height across), both one person.
  - **Or Meshy, as an option only** (owner, 29 Oct 2026: "a toggle in the settings, our own rig
    or Meshy via fal.ai; ours is weak, maybe Meshy is better, I want to try; Meshy by default").
    **It was the default until 11 Nov 2026** (owner: "a lot of diesel went on the Meshy rig; make ours
    the default, Meshy only as an option in the settings" — the admin's paid-request log was full of
    `fal-ai/meshy` rigs on diesel). The default is now `skin` (`DEFAULT_RIGGER` in `people.ts`), and
    `rpg-rigger` absent means `skin`, so everyone who never chose left Meshy with that deploy; Meshy
    is stored as `meshy` and is the last entry of the list.
    *Character rig* in the settings (`rpg-rigger` in localStorage, shown only with
    a fal key): with Meshy, `people.ts` sends the TRELLIS GLB to `fal-ai/meshy/rigging`
    (`rigWithMeshy` in `landmark3d.ts`, the queue, **$0.20 a person**, ~1.5 min measured) and loads
    the rigged GLB it answers: Meshy's own 24 bones under the names the donors have, so the same
    clips fit with only the hips' height (`fitClips`), stood on the origin at the role's height. The
    rigged URL is kept in the Cache API under `?meshy=1&height=…` beside the GLB, and since 31 Oct 2026
    on the account too (*Every generated asset is kept*, under *Keys*), so a model is paid for once. The one-person check runs first,
    so a picture of two is not paid for; a refusal or a failed request falls back to the browser's
    rig (`fit`), both in the console. Switching re-rigs everyone standing (`RpgScene.setRigger`). Meshy's
    GLB is ~2 MB and ~22k vertices against the self-rig's ~5.5k. Compared on a blacksmith in a
    leather apron (`rpg/postacie-3d/meshy-vs-wlasny-kowal.gif` in the project files), same clips:
    Meshy frees the arms from the body and splits the legs cleanly in the walk; ours keeps the apron
    on the body but glues the hands to it, and Meshy's apron splays into spikes in the idle and swing.
  - **And the model itself can be Meshy's** (owner, 29 Oct 2026: "one more toggle so the models
    are made by Meshy too, maybe it will be better"). *Character model* in the settings
    (`rpg-mesher`, absent = TRELLIS, the default because Meshy is 40× the price): with Meshy, a
    person's picture goes to `fal-ai/meshy/v6/image-to-3d` (`buildMeshyMesh`, A-pose, ~10k
    polygons, **$0.80**, in the browser — the server's job runner only knows TRELLIS) instead of
    TRELLIS. People only (`person`, `hero`, `enemy`); the hub, places and clues stay on TRELLIS. A
    model is kept on the character as before, so the switch applies to people made from then on;
    either rig then works on either mesh. Measured the same day on the blacksmith's picture
    (`rpg/postacie-3d/model-meshy-vs-trellis-kowal.gif`): 211 s, a 3.7 MB GLB (~14.7k vertices,
    one 2k texture), facing +Z and standing like TRELLIS's; far cleaner than TRELLIS — a face, hands
    with fingers, an apron that hangs — and both rigs move it well (Meshy's rig took 38 s on it).
  - **The model lab, `/apps/rpg-models/`** (owner, 29 Oct 2026: "a viewer for those models … rotate,
    zoom, move and switch between animations to assess the best bang for buck; a button to generate
    a model from the same image with various methods"). `components/RpgModels/`: everyone the game
    has made (`labSources` over this browser's library and, signed in, the account's
    `rpgWorlds`/`rpgSaves`, read only — the lab never stamps or pushes a sync unit) and people
    described in the lab itself (a FLUX picture, $0.003). For one person: their pictures, the models
    made from them, and the stage (`labScene.ts`): the ticked models (up to 5) in a row on one floor
    under OrbitControls, all on the same clip from the same moment, with a rig switch (our own free;
    Meshy asks first with its price for the ones not rigged in this browser), speed, pause, the
    skeleton and the wireframe. **Make** takes a method from `PERSON_MESHERS` (`landmark3d.ts`:
    TRELLIS $0.02, TRELLIS 2 $0.25, Tripo 2.5 $0.30, Hunyuan3D 2 $0.48, Meshy 6 $0.80) and a
    picture: the game's, or a redraw in the wide pose (`widePose`, arms out with gaps, nothing
    hanging between the legs, $0.003 once). Each model shows its price, time, triangles, size and
    texture; `~` lists the fal requests with the session's total. What the lab made is kept in
    `rpg-model-lab` in localStorage only, so not on another device. `noindex`.
    The rig switch has a third choice, *none* (owner, 30 Oct 2026: "an option to look at the model
    alone, without animation"): `rawTemplate` in `labScene.ts` stands the GLB as fal.ai answered it,
    at the person's height, still, so a mesher's own faults (hands, above all) are told apart from a
    rig's. A model taken off the stage hands its GPU memory back (`release`), and a lost WebGL
    context makes a new stage on a new canvas: before both, a phone that had looked at a few models,
    Meshy's 2k textures among them, stopped drawing until the page was reloaded.
    To look at a rig itself (owner, 31 Oct 2026: "let me see the rig inside the character with no
    animation, the problems may be there"): *rest pose* heads the clip list (`REST`, the skin's bind
    pose, still), *X-ray* draws the body at 30 % so the skeleton's lines and a dot at every joint
    show through it, and *Weights* paints each vertex the blend of its bones' colours (unlit: TRELLIS
    has no normals). The first look at a maid in a long dress showed her left knee joint at the hem's
    edge, outside the leg: the warp finds legs by the dress's outline.
    *Rig with Meshy* says what it is doing: how many and for how long while it runs, then how many
    Meshy rigged, or how many it did not and why (Meshy's error, or the model refused before it was
    sent), shown on our rig instead (owner: "feedback that it is working, how long so far, and
    success or fail").
  - **Who draws the picture** (owner, 29 Oct 2026: "a picker for those models in the lab and a
    switch in the game's settings, and Nano Banana by default in the lab, because the pose matters
    a lot here"). `PERSON_PAINTERS` in `landmark3d.ts`: FLUX schnell $0.003, FLUX dev $0.025,
    FLUX 2 $0.012, Nano Banana $0.0398, Nano Banana 2 $0.08. The lab defaults to **Nano Banana**,
    which follows a pose; it redraws the game's prompt (`redraw`) or the wide pose (`wide`), each
    kept per person, pose and painter so it is paid for once. The game's *Character picture* setting
    (`rpg-painter`, absent = FLUX schnell until 30 Oct 2026, Nano Banana Lite since) applies to
    people only; anything but schnell is drawn in the browser, as Meshy's mesh
    is, since the server's job only knows schnell. Measured on the blacksmith: Nano Banana's wide
    pose through TRELLIS, $0.06 in all, one person with a gap at every limb.
    **FLUX schnell is the game's default again since 14 Nov 2026** (owner: "character pictures can
    default to fal.ai like the other assets — with the T-pose FLUX schnell is enough, and it saves a
    bit"): the ledger had Nano Banana Lite at ~$0.21 of a $1.20 world and its first quest, against
    $0.003 a picture on schnell (`GAME_PAINTER` in `landmark3d.ts`). A stored `rpg-painter` still wins;
    one that chose Nano Banana Lite while it was the default was never stored, so it is schnell now.
    The lab keeps Nano Banana Lite (`DEFAULT_PAINTER`), and the weapon too (`WEAPON_PAINTER`).
    **Nano Banana Lite was the game's default from 30 Oct 2026** (owner: "nb2.1 minimal and Flash
    Lite are fine — add both to the settings, Flash Lite Image the default"), and the lab's too.
    Six people in the strict T-pose, two pictures each, judged at full size: Nano Banana drew the
    palms down in 12 of 12 whatever the prompt says; `nanoBanana21` (Gemini's
    `gemini-nano-banana-2.1` at `minimal` thinking) held the whole pose in 12 of 12, ~8 s;
    `nanoBananaLite` (`gemini-3.1-flash-lite-image`) in 10 of 12 (once a thumbs-up fist, once a
    palm down), ~3 s. Through fal both cost *more* than Nano Banana ($0.042 and ~$0.040, fal's
    `X-Fal-Billable-Units`) and take ~9 s, so with a Gemini key on the account
    (`setGoogleImageKey`) they are asked at Google itself: $0.034 and ~$0.037, priced from the
    answer's own token counts (`GEMINI_IMAGE_RATES`, `geminiImageCost`). Google answers with the
    picture's bytes, so `drawWithGemini` puts them on fal's storage (`keepOnFal`, the
    initiate-then-PUT that fal's own client does) and everything after it still gets a URL. The
    console logs it as a `fal` step under the Gemini model's name; `providerOf` makes an empty
    balance there Google's, not fal's. Without a Gemini key, fal draws them. The measurement, the
    sheets and the scripts are in the project files, `rpg/obrazy-postaci-modele/`.
    **The T-pose** (owner, 29 Oct 2026: "the key to a good rig is a very exact T-pose in the
    picture; the arms pointing exactly, no objects held; and let the prompt be seen in the lab") is
    the lab's default picture (`tPose` in `falPrompts.ts`), replacing whichever pose the prompt was
    in (`inPose`): the game's prompts are T-posed already, and a second pose was once appended after
    the first, so the painters drew the first. People described in the lab are drawn in it from the
    start. It was a long, strict prompt (arms in one line, palms forward with the thumbs up, gaps to
    the armpit, every object a hand might hold named), with a palms-down twin in the lab. Since
    1 Nov 2026 there is one T-pose, palms down, in one short line (owner: "drop the palms-forward
    T-pose, keep palms down and call it just T-pose, and simplify the prompt; FLUX doesn't need it
    that exact"). Palms down is also the rig-friendly pose (*Palms forward costs a twist*, below).
    The old wordings stay in `inPose`'s list and in `isTPose`, so prompts stored with them still
    convert and still count as T-posed; lab pictures stored as `tposeDown` are listed as `tpose`. A kept picture is used again only while
    its prompt is the one its pose sends now (`keptPicture`), so a changed pose is drawn afresh. The prompt sent, or the one a kept
    picture was drawn from, is under the Make row and the describe form, word for word. Nano Banana
    draws it cleanly on the blacksmith.
    **The pose is a setting since** (owner, 29 Oct 2026: "put the T-pose in the game, a setting for
    A-pose or T-pose, both prompts viewable and very precise"): *Character pose* (`rpg-pose`, absent
    = T-pose) in the game's settings, each pose's prompt folded out under it word for word
    (`PERSON_POSES` in `falPrompts.ts`: the T-pose, and the precise A-pose, which is the
    lab's "wide" picture too). `ensurePersonModel` puts the person's prompt in that pose
    (`posePerson`), so the kept prompt is the one sent, and Meshy's image-to-3D is told the same pose
    (`pose_mode`). For people made from then on; the console's remake redoes the ones standing.
  - **Our rig takes the T-pose too** (owner, same evening: "now that Nano Banana draws a good,
    repeatable T-pose a procedural rig should be easier; the old one was for the A-pose"). The
    donors stand with their arms nearly at their sides, so warped onto a T-posed model the arms
    never met and stayed out in every clip. Now `armsOut` reads the pose off the model (its
    shoulders' band wider than 0.7 of its height), and a T-posed one is rigged on the donor stood in
    a T-pose (`tPoseDonor`: upper arms and forearms turned straight out, its points carried by its
    own weights), whose posed rotations become the rest the skin is bound in; a clip sets rotations
    outright, so the arms come down. Kept apart in the cache (`&pose=t`), so no A-pose rig is
    reused. On the blacksmith in Nano Banana's T-pose through TRELLIS ($0.06 in all, no rig to pay)
    the arms hang in the idle; the hands are still ragged at the wrist, the next thing to mend.
  - **In one go** (owner, same day: "an option in the lab to see the pipeline in one go: model,
    texture and rig"): `meshyRigged` in `PERSON_MESHERS`, Meshy 6 with `enable_rigging` and the
    person's height, **$1.00** ($0.80 + the $0.20 add-on), ~3 min. Its rigged GLB is kept in the Cache
    API as Meshy's rig of the bare model (`People.keepMeshyRig`), and the lab switches to the Meshy
    rig, so it shows at no further cost. On fal only Meshy does this; Tripo's rig is on Tripo's own
    API. The blacksmith in the T-pose came back with the arms down in the idle, the clips fitting it
    like the separate rig's.
  - **From text, in one go** (owner, same evening: "can the model, texture and rig be made at once
    from text rather than a picture? — add it to the lab"): *Model + rig from text* by the describe
    form, `textToRiggedPerson` on `fal-ai/meshy/v6/text-to-3d` with `pose_mode: t-pose`,
    `enable_rigging` and the height, priced $1.00 ($0.80 listed, the rig's $0.20 assumed as on
    image-to-3D; fal's page does not say). The bare model becomes the described person's own, its
    rig kept as Meshy's rig of it, and Meshy's thumbnail stands in for the picture. There is no
    picture to turn down first. A herbalist in a green cloak: 4 min 44 s, 10.3k triangles, a 2k
    texture, idling cleanly on the clips.
    A painter can refuse: Nano Banana's content checker turns down famous characters by name
    ("Luke Skywalker", `content_policy_violation`), where FLUX draws them. The lab says so in
    words by the button that asked (`refused`), rather than leaving the click to do nothing.
  - **Remake in the console** (owner, 29 Oct 2026: "a button in the developer console to generate
    new characters, picture, model and rig, during the game by the new settings, so I can compare
    how it looks in the game"). The `~` console's Perf tab names the three switches as they stand
    and prices one person by them (`personCostNow` + $0.20 for Meshy's rig); *Nearest* remakes the
    generated person nearest the hero, *The hero* the hero alone, *Everyone standing* every generated person in the scene
    (`RpgScene.generatedPeople`) plus the hero and the job's humanoid enemy. Each is a new piece
    (`#stamp` on its id, past `ensurePiece`'s made-once) and replaces the old model where it was
    kept: the character on every copy (`keepPerson`), the world's hero, the beat's job. The old body
    stands until the new one is rigged (`setNpcBody`/`setHero` swap a model for a model without
    clearing first), so nobody blinks out for Meshy's minute and a half. The remakes queue behind
    whatever the world is still making (`inTurn`).
    First result, the blacksmith (`rpg/pracownia-modeli/` in the project files): the wide-pose
    picture through TRELLIS ($0.023) comes back with the arms clear of the apron; on Meshy's rig
    (+$0.20) it moves about as cleanly as Meshy's own $0.80 model, while on our rig the spread arms
    stay spread in the idle, the donor resting them lower.
  - **The clips are carried onto Meshy's rig, not copied** (owner, 31 Oct 2026: "even with Meshy's
    paid rig the arms bend unnaturally when walking, the hands the strangest"). It was never Meshy's
    weights. A clip sets each bone's local rotation outright, which means the same thing on two rigs
    only if each bone's rest frame is the same, roll about the bone included; Meshy picks a rig's
    frames from the mesh, and on a blacksmith it rigged in a palms-down T-pose the upper arms came
    out rolled ~60° against the donor the clips were made on (stood in the same T-pose), the forearms
    ~70°, the hands 80–115°: every elbow bent in a plane turned that far, every hand turned over.
    `meshyClips` (`people.ts`) now moves the library through `utils/rpg/retarget.ts`: the donor is
    stood the way the rig rests (`aimedLike`, limb bones turned by the shortest arc onto the rig's,
    so an A-pose, a T-pose or bent elbows all work) and each bone's world turn from that pose is put
    on the rig's own rest. Compared against Meshy's own walk of the same rig (`basic_animations`, which
    `rigWithMeshy` does not ask for): the same arms. Our own rig had it too, for women only: the clips were made on the male donor and the female
    donor's bones point other ways (head 121°, upper spine 82°), so a maid in a dress walked with
    her head thrown back and her arms twisted (owner, 31 Oct 2026). `build` carries them across the
    same way when the body is `female`; the male donor is the clips' own skeleton. The comparison sheets are in the project files, `rpg/rig-za-darmo/`.
    **Palms forward costs a twist**: a palms-down T-pose lowers to palms facing the thighs by the
    shoulder alone, which is how every clip hangs the arm; palms forward needs the forearm turned 90°
    as well, and with one forearm bone that is either the hands walking palms forward (what the
    retarget does) or a candy-wrapper elbow. Palms down is the rig-friendly pose.
  - **Our rig can weigh through the body** (`voxel`, owner the same day: "SOTA non-AI rigging methods
    we could use?"). `utils/rpg/voxelSkin.ts` is geodesic voxel binding (Dionne & de Lasa, SCA 2013;
    Maya's default bind): the mesh voxelised at 1.8 cm and filled (thickened once if a hole leaks the
    flood), each bone a segment between the joints `selfRig` warped into place (`skinBones`), a
    Dijkstra per bone over body voxels only, and a vertex weighted by those distances with a falloff
    that widens past 8 cm from any bone, so cloth hanging clear of the body blends over its width.
    Seam-split vertices are welded first, or a seam opens where their best four bones differ; the
    smoothing walks only edges under 3 voxels. Replaces copying the nearest donor point's weights,
    measured through the air, which tore shards off the sleeves and split the apron. ~3–4 s in the
    worker. *Character rig* has it as a choice (`rpg-rigger` = `voxel`), keyed apart in the
    cache (`&w=voxel`); the lab's rig switch too. The game defaulted to Meshy until 11 Nov 2026,
    and to `skin` since.
  - **Or the joints fitted to the T-pose** (`fit`, owner, 1 Nov 2026: "TRELLIS gives a T-pose as we
    want: start from a standard human and fit it, scaling head, limbs and torso; only the big joints
    need to be right"). `utils/rpg/tposeJoints.ts` reads them off the mesh, no warp: the arms along
    x (tip = the x extreme, shoulder = the armpit, where a column's height jumps past 2.4× the arm's,
    elbow and wrist at 40 % and 75 % of shoulder-to-fingertip — not the thinnest column, which a flat
    palm is), the legs from the slices where they are two lumps (ankles from the stance, hips just
    under a crotch that shows, the template's 51 %/30 % of the height under a skirt), the spine at
    the template's heights stretched between hips and shoulders, a quarter of the way to the back.
    Always on the male donor's skeleton, whose bones the clips were made on: the female donor's own is
    crooked (its head's end at 0.876 of the height, its spine off-centre), which the warp copied.
    Voxel weights. On the maid in a dress the skeleton came out symmetric and inside the legs, and
    the dress stopped tearing; an A-posed model falls back to `voxel`. The lab's default rig since.
  - **The limb joints from a pose detector were tried and taken out** (`pose`, 1 Nov 2026, removed
    the same day: "it brings no benefit either"). `fit` with twelve limb joints from MediaPipe's Pose
    Landmarker on a flat front render of the mesh: 1.5–1.7 % of the height off hand-placed joints, no
    better in the walk than `fit` measuring them, for an 18 MB download. The comparison is in
    `/mnt/project-files/rpg/rig-v2/opcja2-stawy-z-obrazka.md`; the code is in git history
    (`poseFromRender.ts`, `utils/rpg/pictureJoints.ts`). A stored `rpg-rigger` of `pose` reads as `fit`.
  - **Or the weights from SkinTokens** (`skin`, owner, 1 Nov 2026: "do 1 from the report" — the
    report being `/mnt/project-files/rpg/rig-v2/RAPORT.md`, whose first recommendation this is: by
    then the joints were good and the weights were what still fell short of Meshy). The `fit` joints
    (the warp's on an A-posed model), then SkinTokens (VAST-AI-Research, MIT, Qwen3-0.6B; ONNX by
    QtMeshEditor, pinned revision in the Dockerfile) told the donor's skeleton (teacher forcing) and
    asked only for weights. 2.3 GB of fp32, so not in the browser: `skin-weights/` is a private
    Cloud Run service (4 vCPU, 8 GiB, concurrency 1, no minimum instances; deployed by
    `.github/workflows/skin-weights.yml`), invokable only by the functions' identity, and the page
    reaches it through the gateway's `/_skin` (`functions/src/rpg/skin.ts`: signed in, approved,
    ≤8 MB, then an identity token from the metadata server). ~31–36 s a character on four cores
    plus a cold start, about half a cent of the project's, once per character — the rig is kept on
    the account like any other. The contract the service follows (Blender's axes, the joint box into
    [-1, 1], 8192 samples, the skeleton's tokens in depth-first order with `branch` tokens) is at
    the top of `skin-weights/skin.py`, read off the reference code in the VAST-AI/SkinTokens Space.
    On the blacksmith and the maid it was the first rig of ours to keep both aprons whole through a
    sword swing, where the voxel weights tore the blacksmith's and cracked his face. If the call
    fails (signed out, not approved, the service down) the `fit` rig stands in and nothing is kept
    under `&w=skin`, so the next visit asks again. The raw weights are diffuse by design (the
    export's README); the four heaviest per vertex looked right as they were, so no localisation
    pass yet.
    **The cold start** (measured 1 Nov 2026 through the service itself): ~48 s before it answers at
    all — the image pulled and the model loaded — then ~42 s for the rig. Two answers to it. The
    page wakes the service ahead of need (`wakeSkinTokens`, a GET to `/_skin` that the gateway
    passes on bodiless): when a person's model starts being made (`onPersonModelStart` in
    `landmark3d.ts`, whose FLUX + TRELLIS outlast the start) and when the rig is switched to
    `skin`, at most every five minutes (`People.warm`). And the image carries the four small graphs
    as int8 (`skin-weights/quantize.py`) but **not the decoder**: int8 everywhere ran twice as fast
    and changed the decoder's greedy tokens, so the maid's apron hem came apart in a walk (her most
    likely bone agreed with fp32 on 53 % of vertices); with the decoder fp32 it agreed on 97–98 %
    and the rig took ~25 % less. Measured on Cloud Run after the change: a cold start of **23 s** (from 48 s) and 29–36 s for the rig (from ~42 s). A disk or a bucket mounted under the service was considered and is
    not faster — Cloud Run already streams the image, and the time is the model going into memory.
    An instance kept always on would remove the wait for ~$50–70 a month; not done.
  - **A model facing −Z is turned round before any rig sees it** (owner, 2 Nov 2026, the second
    time: "a character rigs back to front again — fix it"). Every rig here takes the face to be +Z —
    `tposeJoints`' toes and `headfront`, the warp's donor, SkinTokens, the scene's turning — and so
    does Meshy, which rigged a backward model with its skeleton facing +Z anyway (its `LeftUpLeg` in
    her right leg; measured on the model below, $0.20). TRELLIS nearly always keeps the picture's
    front as +Z; Mila (world `wmvznukks1`, `rpgWorlds` atlas, `model.glb` …`193837-utgne8`) came back
    turned 180° about Y, the dragon mask still on her left — one of twelve people on the account that
    day — and walked backwards with her back to whoever she spoke to. `utils/rpg/facing.ts` sees the
    mesh from +Z and from −Z in its own texture on a 48-cell grid and compares each with the picture
    it was made from, cut to its figure: the nearer is the front. Twelve of twelve right on that day's
    people, the closest a trench coat (34 against 39, mean colour distance of 255), Mila 53 against
    35. The geometry alone does not say it: the toes stick out forward, but a coat to the ankles hides
    them (the hero 0.92 front over back, Mila 0.23). So the picture rides with the model
    (`PersonBody.picture`, `model.image`; `People` remembers it per URL for a re-rig), the verdict is
    kept in the Cache API (`?facing=1`), a turned mesh is `rotateY(π)` in `standing`, its own rig is
    keyed `&turn=1` (the backward one is never reused), and for Meshy the GLB is turned in its bytes
    (`turnGlb`: x and z negated in positions and normals, a turn and not a mirror) and put on fal's
    storage (`keepGlbOnFal`) to be rigged. That upload has a new URL each time, so a turned model's
    Meshy rig is not found on the account from another device and is paid for there again. No picture
    (Meshy's text-to-3D), or one that will not load, leaves the model as it is; `rpg.person.turned`
    is logged when one is turned.
    **The back has to win by a clear lead** (owner, 30 Nov 2026, the third time: "a character rigged
    back to front on prod again — audit how often"). The audit of all 76 people made on everyrpg
    (9–30 Nov, 19 worlds) found TRELLIS had turned **none** round, and this check had turned two that
    faced +Z — Elara (`wmwx8nnyo1`, 26 Nov, back 37 against front 39) and Remigiusz (`wmx3n0bjq0`,
    30 Nov, 36 against 41), both rigs kept on the account under `&turn=1`. The people's pictures had
    moved from Gemini (grey ground, a true T-pose, and TRELLIS left the backs dark) to FLUX schnell
    (white ground, palms up, the back coloured like the front), and the front's lead fell from a median
    1.91× to 1.16×. Now a model is turned only when back ≤ `TURN_RATIO` (0.75) × front — Mila was
    0.66 — and the verdict is kept under `?facing=2`, so the false `back`s cached under `facing=1`
    are judged again. One person in the 76 came back **sideways** (Boran, `wmwat1gf92`, 10 Nov, 90°
    about Y); this check compares only ±Z and does not catch it. The contact sheets are in
    `/mnt/project-files/rpg/rig-tylem/`.
  - Each worked-out rig is a console row (kind `fal`, model `self-rig` at $0 or
    `fal-ai/meshy/rigging` at $0.20, adding to the fal.ai total); a cached one is not. TRELLIS sets no metallic factor, which glTF reads as fully metal, so `people.ts` sets 0.
    The weapon in a generated hand is aimed from the hand's bind pose (`generatedGrip`), the donor
    having no finger bones to place it by.
- **The hero's weapon is generated too** (owner, 3 Nov 2026: "the hero runs about with a sword
  however the world is generated; the hand weapon should be a generated asset too"). Genesis writes
  `weapon` (English, ≤16 words, one melee weapon that fits the world and its tech) and
  `weaponLength` (metres); fal.ai makes it once per world (`ensureWeaponModel`, slot `weapon/{worldId}`,
  TRELLIS at 0.95) and it is kept as `weaponModel` beside `heroModel`, early-made like the hero while
  the world is still streaming. A world from before has one guessed from `player` and `tech`
  (`weaponLook`, `utils/rpg/weapon.ts`). **The picture is Nano Banana Lite's, not FLUX's**
  (`WEAPON_PAINTER`): FLUX schnell drew a sword point down against the prompt, and nothing in the
  mesh says which end is the hilt — the area centroid put the head at the hilt on three swords of
  four, a guard and pommel outweighing the blade. Nano Banana drew four of four upright, hilt down,
  and TRELLIS kept the picture's top as +Y on all four, so `heldWeapon.ts` stands the model on the
  bottom of its box (a model laid flat anyway is stood on its longest axis, a guess), sizes it to
  `weaponLength` and the fist closes `weaponGrip` above the bottom: 12 cm, or a third up a staff or
  spear over 1.6 m. ~$0.054 with a Gemini key. The scene's hand frame (`HandGrip`: grip point, blade
  line, metres-to-hand scale) is worked out once per body (`gripSword`) and `placeWeapon` puts in it
  — the scale is **measured, never assumed** (`handScale`: the body's world scale over the hand's),
  because a Meshy body is stood at its height by a scaled group above its bones and the old fixed 1
  made every weapon ~1.8× too long and thick (owner, 3 Dec 2026: a wand like a club); NPCs' tools
  (`holdTool`) go through the same function —
  whatever is held: the world's weapon, **nothing while it is made**, the kit's bronze sword in the
  classic world, without a fal key and once the weapon failed this session (`weaponModelMayCome`).
  It is a `piece` in the start's loading bar and a `fal` row in the console like any other.
- **Humanoid enemies** are the bare base body washed in the target's colour, jogging, punching,
  flinching and falling; they stop being targets at once.
- **The killed fall as bodies** (owner, 12 Nov 2026: "Dodajmy ragdoll jak jest fragowane"). No
  physics engine: `utils/rpg/ragdoll.ts` is Verlet points and sticks (Jakobsen's Hitman ragdoll,
  fixed 1/60 s steps, 8 relaxation passes, the ground as `groundAt`, asleep once still), tested;
  `components/Rpg/ragdoll.ts` makes 17 points of a skeleton's big joints (donor names and
  Quaternius's both, so generated people, Meshy's rig and the kit alike) plus a crown, ~38 sticks —
  bones rigid, a torso that bends a little and does not twist apart, limits so no elbow, knee or neck
  folds flat — and turns each bone every frame so its segment points where its points fell; the
  bones under a segment (fingers, clavicles) turn with it. The mixer is simply no longer updated.
  The blow throws the top of the body away from whoever struck and buckles the knees the other way.
  `RpgScene.fall` picks how: a skeleton goes limp; a creature keeps its roll-and-sink and is thrown
  (`fly`); anything without bones (the block, a still model, the capsule) tips over stiff from its
  feet (`toppleAngle`); a skeleton missing a joint plays `Death01` as before. A body lies
  `CORPSE_SECONDS` (9) and sinks over the last 1.5; past `MAX_CORPSES` (8) the oldest sink at once.
  Who: enemies killed by the sword; a character the chosen decision kills (`bury(…, true)` →
  `removeNpc(name, true)`; a save resumed or a death only told of still just removes them); and the
  hero, who lies `DOWNED_SECONDS` (3) with input off and the foes idle, then gets up at the spawn
  (`knockDown`/`getUp`, the bones put back as they were).
- **A generated enemy never falls back to the kit's body** (owner, 2 Nov 2026: "the enemy is still
  some Quaternius model, not generated"). The *mechaniczny wartownik* of quest `q-mvz194tz-u1mvm`
  had its model (`job.model.glb`, made 16:22 UTC) — a rusted automaton with an exhaust pipe standing
  up beside its head — and the one-person check counted the pipe as a second head (`heads` = 2 on
  that GLB), refused it, and the scene put the kit's body there. Now `standing` skips the check for
  `enemy` (it guards against FLUX drawing two of a quest's characters; a monster may have horns, a
  pipe or two heads), and if the rig still fails the enemy is its own model unrigged, moved as a
  creature with its legs paired left and right (`biped` in `creature.ts`). The kit's body is left
  for the classic world and no fal key.
- **Beasts and blobs are generated too** (owner, 30 Oct 2026: "generate the enemies like the other
  NPCs", over a screenshot of four black blocks with red eyes as the quest's pests). In an invented
  world with a fal key, a `slay` job whose look is `beast` or `blob` gets a model made once from the
  beat's English `targetProp` (`creaturePrompt`, `ensureCreatureModel` in `landmark3d.ts`, slot
  `creature`, FLUX schnell + TRELLIS at 0.96, **~$0.023 a beat**, on the server's job runner like a
  clue), kept on the beat as `job.model` like a humanoid's; until it comes nobody stands there (as
  for people), and on a failure the old block does, so the step can still be done.
  - **Not rigged, on purpose.** Meshy's rigging and `selfRig` both fit a human skeleton; a rat, a
    wolf, a beetle and a slime share no bones with it or with each other. So a creature moves from
    outside (`utils/rpg/creature.ts`, plain numbers, tested; `components/Rpg/creatureBody.ts`): what
    is below `LEG_TOP` (45 %) of its height swings in the vertex shader along its front, linearly
    more toward the ground, in diagonal pairs and lifted on the forward swing (a trot), at a cadence
    from its speed and size; the body bobs and rocks with the footfalls and breathes when still. A
    blob swings nothing and hops instead, squashing and stretching. The bite is a lunge nose down,
    a hit throws it back nose up, and it dies rolling onto its side and sinking into the ground over
    `DEATH_SECONDS`. The leg attribute is worked out once per model (`prepareCreature`); each
    creature clones the materials for its own stride, sharing geometry and textures. The shadow
    does not swing (the depth pass has no hook), which nobody will see at that size.
  - **Drawn facing the viewer**, since TRELLIS keeps the picture's front as +Z and the scene turns
    +Z to the hero; legs thick and apart (a leg fused to its neighbour drags the belly), tail and
    wings against the body. The `targetProp` instruction has a beast among its examples now, and
    says the prop must be the look's shape.
  - Checked in a headless page on the block beast and blob (fal's account was locked for a top-up
    that day, so not yet on a TRELLIS rat).
- **Surfaces** (`components/Rpg/surfaces.ts`): ten Poly Haven colour maps at 512 px, tiled per
  material and cached per tiling (each tiling is its own GPU texture, so taking a place down
  disposes none). A biome's ground colour becomes a tint at full brightness (`hueTint`), because
  multiplying the dark colour itself into an already dark scan made every place a black disc.
- **A place's ground frays into the land around it** (owner, 28 Oct 2026: "locations are discs of
  one texture … it has to pass smoothly and irregularly into the surroundings"). The disc is wider
  than the place (`PLACE_RADIUS + 28`) and transparent, and `frayEdge` (`surfaces.ts`) decides in
  the shader, from two fbm noises over the disc's own coordinates, where between `inner` (R − 4) and
  `outer` (R + 14) it gives way: lobes several metres across push the edge in and out, a finer
  mottle leaves patches of each ground in the other, and the place's name seeds the noise so no two
  places fray alike. Under a flood the coast is as ragged but hard (`sharp`), starting further out,
  since a faded island is land under the sea.
- **The land has hills** (owner, 31 Oct 2026: "let's make some generated terrain"). `utils/rpg/terrain.ts`
  draws a heightmap from the world's id (value-noise fbm: hills ~70 m across with ~30 m shoulders and
  a few metres of roughness, cut to level lowland where the noise is low) plus a ridge round the
  map's edge from 138 m out; how tall is the world's **`relief`** (`flat` 1.2/4 m, `rolling` 6/12,
  `hilly` 12/20, `rugged` 20/30 — hills/ridge), a field of the genesis look. A world kept before
  there was one, and the classic world, get `rolling` or `hilly` from their id (`reliefFor`); a
  flooded world is flat, its sea being a plane at 0. `relief` is optional on `WorldLook` and absent
  from `CLASSIC_LOOK` on purpose, since `isClassic` compares looks as JSON.
  - **Everything the game builds stands at 0, so 0 is kept wherever it builds** (`Clearing`): the
    village (40 m), each place standing (`PLACE_FLAT`, 26 m — `PLACE_RADIUS` and a step) and the road
    to each (3 m either side of its middle), with the noise let in 3 m further out so the 2 m grid's
    cells are level to the edge, rising to full height over `RISE` (14 m). So a road runs through the
    hills as a level way between banks. **The land never goes below 0**: a place's disc, its frayed
    edge and its road are at 0, and a hill rising over a disc's edge hides it where a dip would have
    left it hanging. Placing everything at 0 is what let nothing in `placeBuilder`, `hubLayout`, the
    roads or the places change.
  - **Cut again when a place goes up or comes down** (`RpgScene.refreshTerrain`, keyed on the world,
    the relief and the places' names, debounced to the next frame by `terrainDirty` so a load that
    puts up ten places cuts once; ~50 ms in Node). A new place only ever brings the land *down* to 0
    (a test pins it), so nothing already standing moves. What stands still is then moved by the
    difference (`reground`: the kit's and the world's cover, matrix by matrix, the stopgap trees, the
    NPCs and their stations, the clues) and the instanced trees are planted again; whatever moves —
    the hero, the people, the enemies, the floating pickups, the senses' prints and halos — is put on
    `groundAt` every frame.
  - **`heightAt` is the drawn mesh's height, not the noise's**: the ground is a
    `PlaneGeometry(360, 360, 180, 180)` turned flat in its geometry (not by the mesh, so a vertex's y
    is its height), and between grid points `heightAt` interpolates on the same two triangles a
    PlaneGeometry cell is split into (the diagonal from (ix, iz+1) to (ix+1, iz)). A test raycasts
    the real geometry to hold that, so a boot never sinks into a slope or floats over it.
  - Distances between things are measured over the ground (`across`), not in 3D: with the hero on a
    hill, `distanceTo` added the height to every talk, pickup and arrival range. The jump lands on
    the ground where he comes down; the camera rides up over a hill behind him instead of going in.
  - **In the `~` console** (Perf tab): *Terrain* (relief, the highest point, how much of the map is
    raised, ms to cut it), *Ground under the hero* (height and slope), and a *Relief* picker that
    puts another relief on the same world to compare (not kept; the world's own is the first option).
    Each cut is a `rpg.terrain` breadcrumb with the same numbers and the count of places.
- **No environment map**, so anything fully metallic renders black: `dress` caps the outfits'
  metalness at 0.3 and the sword is 0.35.
- **The models never block the game.** A character is an empty `THREE.Group` until the files
  arrive (~5.8 MB for the people, ~4 MB for the world, once); if they fail, everyone becomes the old capsule and the game plays.
- **The world** (`components/Rpg/world.ts`): Quaternius's *Medieval Village*, *Stylized Nature* and
  *Fantasy Props* megakits, cut to three files (`village.glb`, `nature.glb`, `props.glb`, ~4 MB)
  whose top-level nodes are the pieces by source name. Houses are *built*, not loaded: 2 m wall
  modules (door, wide windows, plaster/timber/brick), corner posts, two gables and a tiled roof,
  small 4×6 m or large 6×8 m, facing the square. Trees and ground cover (~2,900 grass, fern,
  bush and flower clumps outside radius 14, the classic village's only) are `InstancedMesh` per part; a tree a place clears is
  hidden by a zero matrix, not removed. Kit meshes are `userData.shared`, so `clearPlaces`
  disposes none of them. Quest places use the kit's pines, dead trees, rocks and huts when it has
  loaded and primitives otherwise. The well is still hand-built (inner and outer walls — a single
  open cylinder had its far side culled and read as a hole), and so are graves and campfires.
- **The ground hides its tiling** (`breakTiling` in `surfaces.ts`): one 512 px scan repeated 70×
  read as a chessboard (owner: "you can see how repetitive the texture is"). It is **hex-tiled**
  (Mikkelsen 2022): hexagons about a tile across, each with the map turned by a random angle and
  shifted by a random offset, blended over a narrow band weighted by brightness, sampled with
  `textureGrad` so the turned samples keep their mipmaps; slow value noise (~45 m and ~12 m) lifts
  and darkens the land over it. The earlier shader — the map at two scales, chosen between by a slow
  sample of itself — was still periodic, and a generated ground with big shapes (ice floes) drew its
  grid to the horizon, the `seamless` crossfade bands lining up as stripes (owner, 30 Oct 2026).
- **Shadow bias** (`-0.0004`, normal bias `0.04`) is what keeps the kit's flat walls free of
  saw-tooth acne; drop it and every house is striped.

The source packs are ~500 MB of 4K PNGs. `scripts/rpg-characters.mjs` and `scripts/rpg-world.mjs`
(where to download them, what is cut: textures to 1024/512 WebP, the Unreal-only UV sets, bodies
cut to head and neck, all but the needed clips and pieces; both read through `scripts/rpg-gltf.mjs`,
which repairs the packs' misnamed texture URIs) and `scripts/rpg-textures.mjs` regenerate the
committed files.

## The people go about their day

Owner, 30 Oct 2026: "NPCs should walk around the place and do something, not just stand still and
look around". Each character has a `Routine` (`utils/rpg/routine.ts`, plain numbers, tested), made
in `placeNpc` and driven by `RpgScene.updateNpcs`:

- **A trade, read off the description.** `tradeOf` matches English words in the `appearance`, then
  the `voice` (`Rpg.tsx` passes both, appearance first): guard, smith (and carpenters, masons…),
  woodcutter, gatherer (farmers, herbalists, shepherds…), trader (merchants, innkeepers, cooks…),
  holy (priests, witches, sages…), and anyone else an idler. No LLM field was added: the
  description already says it. "Hunter" is deliberately not a word: it is what everyone calls the
  hero.
- **Work is the clips everyone has**, since no person holds a tool: the sword swing without a sword
  is a hammer's or an axe's stroke (smith at a house, the goods or the cart; woodcutter at a tree),
  the jab is a hand reaching to pick (gatherer at trees, the cart, the well), the talking loop a
  trader's patter by the stall, standing still before the landmark a priest's devotion. A guard
  walks four corners round home in `Sword_Idle`, looking outward, now and then drilling a swing.
  Everyone else strolls and sometimes chats at the well or a house.
- **Spots are what stands** (`spotsNear`): the hub's slots whose obstacle is on, the classic
  village's barrels, stall and cart (which block nothing as spots but are there), the forest's
  trees, a place's landmark and things. An empty slot of a world whose model has not come is bare
  ground and is never worked at.
- **Nobody goes further than `REACH` (9 m) from where the quest put them**, so the one the marker
  points at is still there; the marker's beam follows them anyway. A walk is taken only if
  `clearWay` finds no wall, tree or rock across the straight line (people do not count) **and
  does not end inside one** — it used to skip whatever the walk ended in, so a stroll's random
  point in a trunk was walked to (`BODY`, 0.3 m; a station's ring excepted, being worked inside).
  A walker who meets something that came up since the walk was chosen stops at its edge and
  chooses again (`blocked` in `updateNpcs`).
- **The hero stops a walker.** Within `HALT` (4.2 m, a little past `TALK_RANGE`) a walking or
  standing character stops and turns to face the hero, so whoever you came to talk to does not
  walk off as you reach them; a worker keeps working on the spot. On E they turn to you and talk;
  while the dialogue holds the world everyone else stands in `Idle_Loop` (the update loop is what
  moves people, and it stops), and after it the one talked to lingers 3–6 s before going back.
- **Some have a craft: a workplace and a tool** (owner, same day: "some NPCs should have their own
  assets and actions, like the blacksmith with an anvil, beating it with a hammer. Not every NPC —
  for some walking about is enough — but let the model say so"). The beat's `npc` and `witness`
  may carry `"craft"`, one word from the closed list in `utils/rpg/craft.ts` (`CRAFTS`: smith,
  carpenter, woodcutter, miner, farmer, cook, alchemist, trader, priest, guard, scribe) or null,
  and the prompt says most people have none. It is kept on the character like `appearance` (given
  once, kept; someone met is told theirs). `CRAFT_SPECS` says what each implies: the trade the rest
  of their day follows, the tool, the loop and the stroke. `components/Rpg/crafts.ts` builds the
  station from primitives (anvil and glowing forge, chopping block and logs, cauldron on a tripod,
  a stall with an awning, a shrine with candles…) a couple of metres from where the character
  stands, on the first free side (`putStation`), its working side turned to them, as an obstacle;
  it moves with them and goes with them. They spend ~80% of their free moments at it (a guard
  45%, by the brazier, the rest on the round), standing inside its ring at a stroke's reach. The
  tool is built with the fist at the origin and the handle along +Z and put in the right hand by
  `holdTool`, aimed from the hand's bones as the hero's sword is; it shows only while they work at
  the station, and is put in again when the body changes (a remake, the kit's look).

## Keys

Read from the shared account store (`useAccountKeys`, see `account-keys.md`); the game never edits
them. `account.keys.fal` (fal.ai, pasted on the account page) makes the hub's models (*The hub is
built from real models*, above) and nothing else. Google first, OpenAI `gpt-4.1` only without a Google key. On Google the models are tried
in order (`modelChain` in `storyteller.ts`): the one picked on the intro screen (`MODEL_CHOICES`,
kept in localStorage `rpg-model`), then `GOOGLE_MODELS`, **`gemini-3.8-flash` first** (owner, 30 Oct 2026: "switch the default
to 3.8 flash"; Pro was first until then, "the better model first and a fallback; we switch to a
cheaper one when we optimise for cost"). Pro's thinking was most of the bill: a late beat $0.094 and
55 s, against $0.014 and ~25 s on 3.8 Flash with the writing close to Pro's in a side-by-side run of
the same final beat that day (3 Flash and Flash-Lite thinking little were cheaper and wrote
decisions that decide the outcome). Then `gemini-3.1-pro-preview` as the fallback,
`gemini-3-flash-preview`, `gemini-flash-latest`,
`gemini-flash-lite-latest`, all in JSON mode, then `gemma-4-31b-it` (no JSON mode;
`gemma-3-27b-it` was withdrawn, 404, Oct 2026). Flash-Lite was first until it wrote briefings and
narration. The genesis and the opening beat ask `FAST_MODEL` before this chain unless the quick start is
switched off (*The start is quick*, above).

**Every provider request goes through the server** (owner, 31 Oct 2026: "do the refactor so that
everything goes through the server, the requests to fal, Google and so on"), ahead of prepaid
credits, which cannot exist while the page holds a key it can spend outside any budget. `rpgApi`
(`functions/src/rpg/gateway.ts`, gen-2, 540 s) is a key-holding proxy for exactly the requests the
game makes — Google's `generateContent`/`streamGenerateContent`, OpenAI's chat completions,
ElevenLabs' speech, dialogue, music, library search and voice design, fal.ai's `fal.run`, queue
(submit, status, result, cancel) and storage upload, Meshy included since the game reaches it
through fal. Anything else is a 404 from the gateway (`ROUTES` in `utils/rpg/gatewayRoutes.ts`,
shared by both runtimes and tested on both).
- **The call sites did not change shape.** Each still builds the provider's own request and hands
  it to `apiFetch` (`utils/rpg/gateway.ts`) instead of `fetch`; `apiFetch` sends it to
  `{rpgApi}/{host}/{path}` and turns whatever key it carried into who pays. Signed in (and the key
  sync not `error`), the keys the game passes around are **handles** (`gatewayKeys`, `ACCOUNT_KEY`):
  the request carries the reader's Firebase ID token and the server reads the key from
  `users/{uid}/keys/config` itself, cached a minute per instance because a fal.ai model is polled
  every two seconds. Signed out, or the account unreachable, a key that is only in this browser goes
  in `x-rpg-key` for that one request — the bring-your-own-key path; the server keeps nothing. A
  host that is not a provider's (fal's signed upload URL, its CDN) is fetched directly.
- **The answer comes back byte for byte**, event streams as they arrive, so the `~` console still
  shows the tokens as they are written; a provider's refusal comes back with the provider's status
  and words, so the model chain still moves on a 429 and the funds banner still reads fal's
  `User is locked`.
- **The server prices every request** (`costUpfront` for a clip by its characters, the score by its
  length, a fal.ai job at submit by its model; `UsageMeter` for a model's tokens, by the model that
  answered) at the same list prices the console uses, and says so: `x-rpg-cost-usd`, or on a stream
  a last SSE comment, `: rpg-cost {"usd":…}`, which every event reader skips. The console shows that
  figure with *(server)* (`DevRequest.serverCost`, which then wins over the page's estimate).
- **The ledger** is `rpgLedger/{uid}` (running total — where a balance will go), `…/days/{day}`,
  `…/worlds/{worldId}` and `…/quests/{questId}`, each split `byProvider` and `byModel`; the page
  says which world and quest a request is for in `x-rpg-world`/`x-rpg-quest`
  (`setGatewayContext`), and a quest has its own id since this change (`SavedGame.questId`). Top
  level with no Firestore rule, like `demoUsage`: a ledger its reader could write would be no ledger
  once it is money. A signed-out key writes nothing.
- **Nobody pays → 402** `{reason:'no-credits'}` with `rpg-credits` in the message, which `funds.ts`
  reads as an empty balance for every provider — unless diesel pays (`dieselPayer`, *Signed in, the
  tank pays*, below).
- Not moved: the demo (`rpgDemo`) and the server's own jobs (`rpgJob`) were already on the server.
  The account page itself still syncs the keys into this browser for the other apps that read them
  (`account-keys.md`); the game no longer sends them anywhere.

**Every generated asset is kept, and nothing is paid for twice** (owner, 31 Oct 2026, after the lab
offered to buy a Meshy rig the game had already bought: "every generated asset should be saved in the
bucket with the prompt that made it — ElevenLabs lines, sounds, music, whatever comes from fal.ai and
Google's models"). The gateway is where it happens, so no call site had to learn it
(`functions/src/rpg/assets.ts`, the shared half in `utils/rpg/assetStore.ts`).
- **What**: fal.ai's pictures, models, rigs and thumbnails (every file URL in the answer), Google's
  pictures (`responseModalities: IMAGE`), ElevenLabs' lines, dialogue, music and designed-voice
  previews, the job runner's FLUX pictures and TRELLIS models (`keepJobFile` in `jobs.ts`), and the
  rigs the browser works out itself (`/_assets/self-rig/{id}` on the gateway, `accountAssets.ts`).
  **Not** any model's text: beats and worlds are the saves already, and the same words asked again
  must not give the same story. Only for a signed-in reader on the account's key; a signed-out
  reader's request has no account to keep anything under. And only the RPG's: the gateway is every
  app's now, so `apiFetch` marks a request from the game or the lab with `x-rpg-keep: 1`
  (`keepsAssets`, by the page's path) and the server keeps and reuses nothing without it — the video
  wizard's pictures and the passenger's lines are not the game's.
- **Where**: the bytes in the bucket `korczak-xyz-501720-rpg` (terraform/storage.tf, CORS like the
  sloper's), `users/{uid}/rpg/{assetId}/{role}.{ext}` with a `meta.json` beside them; the record in
  Firestore, `rpgAssets/{uid}/items/{assetId}`: kind, provider, model, route, `prompt`, `params` (the
  whole request, inline base64 cut to its length), `usd`, `at`, world, quest, the files with their
  download-token URLs and where the provider had them. **The prompt is in Firestore**, and again in
  `meta.json`: the bucket can only be read an object at a time and its own metadata is 8 KiB and not
  queryable, while the lab needs "is this rig kept?" in one read. Firestore rule: the owner reads,
  nobody writes — the gateway serves these as paid answers.
- **The answer names the bucket**: a kept fal.ai answer has its URLs replaced by the bucket's before
  it goes back, so the world bible, the lab and the Cache API all hold the kept copy from then on;
  Google's picture comes back with `rpgAsset.url`, and `drawWithGemini` uses that instead of
  uploading the bytes to fal. The files are copied **before** the answer goes out (a rigged GLB in a
  second or two): on Cloud Run work after `res.end()` may be frozen half done. A copy that fails is a
  Sentry event (`rpgAssets.*`) and the original answer, never a failed request.
- **Reuse** is by fingerprint: SHA-256 of host, path, ElevenLabs' `output_format` and the body with
  its keys sorted (`requestFingerprint`), pointing from `rpgAssets/{uid}/requests/{fingerprint}` at
  the asset. The same request again is answered from the bucket at $0 (`x-rpg-reused`,
  `x-rpg-cost-usd: 0`, `character-cost: 0`, so the console shows nothing spent) on any device, the
  lab and the game alike. A fal.ai queue submit is answered with a request id of the gateway's own,
  `rpgasset-{assetId}`, already `COMPLETED`, whose status and result the gateway answers too;
  `buildMesh` and `queueJob` skip the polling when the submit says `COMPLETED`. A submit's request is
  kept under `rpgAssets/{uid}/pending/{request_id}` until its result is fetched, which is when the
  files are copied. A Meshy 6 model made **with** its rig also points the fingerprint of rigging that
  bare model at the rig it came with (`rigAliasOf`), so asking Meshy to rig it later costs nothing.
- **Fresh** (`x-rpg-fresh: 1`, `FalOptions.fresh`): the console's remake (a `#stamp` id) and **every
  retry** (`attempt > 1`), since the kept answer is the one that failed — crossed cards, two heads.
  What a fresh request makes becomes the one its fingerprint points at.
- **The Meshy rig in the lab**: `People.meshyCached` asks this browser's Cache API and then the account
  (`accountHasMeshyRig`), so *Rig with Meshy* no longer offers to buy a rig the game made on another
  device or before Safari evicted the cache; asked anyway, the gateway answers it from the bucket.
- **Our own rigs**: `cachedRig` tries the Cache API, then the account (3 s at most — working it out
  takes about as long), then works it out and keeps it in both.

**Pro is slow, not broken.** Measured Oct 2026: its first token takes 3–40s even on a one-line
prompt, and a whole beat can run past a minute. The first version had one 90s limit for the whole
attempt, and a timeout ended it — no Flash asked, the hand-written quest, after a minute and a
half of "the fates are deciding" (owner: "it takes terribly long"). Now each model has its own
limits (`STALL_MS` 60s without a byte, `MODEL_MS` 180s in all) and running out of either moves to
the next. Every answer is **streamed** (`streamGenerateContent?alt=sse` with
`thinkingConfig.includeThoughts`, OpenAI `stream: true`), so the wait shows Pro thinking instead of
nothing. The proxy in the cloud sandbox cuts any upstream request at 30s, so a whole Pro beat
cannot be tested from there; Flash can.

A 404, a 429 (quotas are per model), a 503, a 400 naming the model, a timeout or **a dropped
connection** (`dropped` in `storyteller.ts`: a TypeError saying load failed / failed to fetch /
network — a phone losing signal or locking during a minute-long Pro stream, which ended a quest on
its first try until Oct 2026) moves to the next;
so does an answer `parseBeat` cannot play. Anything else — a rejected key above all — ends it.
**The background is not a failure** (owner, Oct 2026: a new world asked for on the phone, the app
put away, and on return no world). Nothing is asked while the page is hidden (`whenVisible` before
every try), and a cut, a timeout or an empty answer (iOS ends a frozen stream with a 200 and no candidates)
during a try the page spent partly hidden asks the **same**
model again once it is back, up to `BACKGROUND_RETRIES` (3), instead of burning down the chain.
And because iOS often reloads a backgrounded page outright, an installed app above all, a genesis
in flight is written down (`savePendingGenesis`, localStorage `rpg-genesis`, its seeds and slider,
for 30 minutes): after a reload the intro's first button is *🎲 Dokończ rodzący się świat*, which
asks for that same world again rather than rolling new dice. No key plays the
hand-written quest; no usable answer puts up the retry panel above, with **the reason on screen**.

**And for a signed-in reader the server writes it** (owner, 28 Oct 2026: "on the phone, when I
switch apps, the quest stops generating in the background; the server should do it and I should come
back to it finished — the same with the world"). Waiting for the page to be visible only stopped the
background from *failing* a request; it still did nothing while the phone was in a pocket, and iOS
often reloads the page on return. So any signed-in reader (`setJobAccount` in `Rpg.tsx`; not
only once the key sync says `synced` — it falls back to `syncing` on every re-read and to `error` on a
weak signal, and a beat asked in such a window on 29 Oct 2026 went to the browser and died in the
background; the server's `noKey` hands an account without the key back to the browser) has every model request and every fal.ai piece made by **`rpgJob`**
(`functions/src/rpg/jobs.ts`), a Firestore-triggered gen-2 function on `users/{uid}/rpgJobs/{id}`:
- **The browser writes a job, the function claims it** in a transaction (a redelivered event does
  nothing) and runs it on the account's own keys from `users/{uid}/keys/config` — the store every
  app reads, not a secret of ours. `llm`: the same chain in the same order (`askChain` hands it the
  models), streamed, each answer checked with the game's own `parseBeat`/`parseWorlds`/`parseHubSizes`
  compiled in, moving on as the browser does. `fal`: FLUX then TRELLIS, or a picture alone for the
  ground and the cover. It writes the answer so far, the tail of the thoughts, each finished try and
  fal's queue position back into the document at most once a second, with a `heartbeat`.
- **The browser watches the document** (`serverJobs.ts`, `onSnapshot`) and mirrors it into the
  console as if it had asked itself — a request per model's turn, `☁ server` in its headline, the
  stream, the tokens, the price — so the `~` console, the progress panel and the closing screen's
  costs are unchanged. The answer is parsed again here, against the game's own context.
  **The listener is not trusted alone.** On 30 Oct 2026 a beat finished on the server at 06:59:12
  and the phone, back from the background, still showed it generating half a minute later: an iOS
  page thawed from a freeze can keep a listener on the last version it heard. So the document is
  also read with `getDocFromServer` the moment the page is visible again and every 9 s while
  waiting, through the same handler. Do not drop that for the listener alone.
- **The id is the work** (`jobs.ts`): a model request's is a hash of provider, models, prompt,
  temperature and thinking; a piece's is what it is for (`world/slot`, `world/ground`,
  `world/cover/i`, `clue/…`, `place/…`). A page that comes back from a reload and asks for the same
  beat or piece finds the job running or done and takes it (`reuse`: a finished answer for 6 h, a
  made piece for good). That is why the pending genesis now keeps its coin and its *avoid* list
  (`PendingGenesis.nth`, `avoid`): *Dokończ rodzący się świat* asks the same prompt and gets the
  world the server finished meanwhile. The pick among candidates is drawn from the answer's own hash
  (`textRandom`), and the world's id from the try's start as the server timed it, so both sides
  arrive at the same world.
- **A world starts its own village.** A genesis job is queued with `pieces`; once the world parses,
  the function creates the jobs for its hub's and forest's models (`worldPieceJobs`, the browser's
  ids, prompts from `falPrompts.ts`, which is why those builders moved out of `landmark3d.ts`). The
  ground and the cover are still started by the browser — a second each once the page is back.
  Nor is the **opening beat** started on the server: it needs the quest's seed and plan, which the
  page draws, so after a world born in the background it is written on return (~10 s on Flash).
- **The browser path stays, and is the fallback.** Signed out, keys only in this browser, the demo,
  the account missing the key (`noKey`), the runner itself crashing (`crashed`), a job nobody
  claimed in `UNCLAIMED_MS` (25 s; the function not deployed, Eventarc down) or a runner silent for
  `DEAD_MS` (90 s) — judged only on a page that has been in front 8 s, since a frozen page's clock
  says nothing — and the browser asks the provider itself, as before.
- The function has 540 s; the chain stops starting models after `JOB_BUDGET_MS` (480 s). Jobs keep
  `expireAt` and Firestore's TTL (`terraform/firestore.tf`) deletes them after two weeks.

**Every generation is recorded** (`questLog.ts`), because the first version swallowed failures into
a breadcrumb and the only symptom, reported by the owner, was "always the drowners":

- Sentry Logs, `rpg.quest`, one per beat: outcome (`generated`, `no-key`, `unusable`, `failed`),
  provider, model, ms, each try's model and status, which beat, its job (`kind` is `opening` for
  the first), the plan (`slay,talk,end`), the biome (`village` for the square), the targets'
  shape, how many story parts and clues, whether there is a witness, the model picked (`chosen`),
  the first byte's wait, the tokens (`inputTokens`, `outputTokens`, `thoughtTokens`) and `costUsd`.
  Sent signed out too. Never the prompt or the story.
- A beat still being written when the page is hidden or closed is an `rpg.quest` of its own, outcome
  `pending` or `abandoned` with how long it had run (`watchBeat`). The owner waited out a slow Pro
  beat and left, and Sentry had nothing: the only record was made when an answer came.
- A beat that fails (`failed`, `unusable`) is also a Sentry **error**, `rpg.quest.failed`, with every
  model's status and error, so it is in Issues and not only in a log query.
- A production build served anywhere but korczak.xyz reports as environment `preview`
  (`src/lib/sentry.ts`): the end-to-end runs against `astro preview` with a mocked model had been
  landing among the real quests as `production`.
- For a signed-in account, `gs://korczak-xyz-501720-backseat/users/{uid}/rpg/beats/{at}.json`
  (before the beats, `rpg/quests/`): the prompt, the raw answer, every model tried with its error,
  the parsed beat, the release. The
  backseat driver's bucket, because its `users/{uid}/**` rule already covers it; a bucket of the
  RPG's own is a Terraform change for later. Read these before guessing at a bad quest.

**Nothing decides "no key" before the account has answered.** A signed-in reader's keys may be in
`users/{uid}/keys/config` and not yet in this browser, so Start stays disabled until `useAuth` has
resolved and the key sync is `synced` or `error` (signed out: as soon as localStorage is read). The
first version generated the moment localStorage was read, which on a fresh browser was always the
hand-written quest.

## The demo: no key, no account, the owner's keys

Owner, Oct 2026: "a demo, so you can play without your own key and without an account — say at
most $4 per user per day, and $10 a day across everybody so I do not go broke". A reader with no
Google or OpenAI key of their own plays on the owner's, through **`rpgDemo`**, the game's one
server call (`functions/src/rpg/handler.ts`, gen-2 in `europe-central2`, 300s for a streamed Pro
beat). A key of the reader's own always wins; the demo is never asked for one.

**It is the roaster's demo again** (`backseat.md`, *The demo*), and shares its pieces: the switch
and the paying account in `demo/config` (`enabled`, `keyUid`; the RPG's own switch is
`apps.rpg`, on unless `false`), the keys read at call time from that account's
`users/{uid}/keys/config` and never named in an answer, the Warsaw day (`dayKey`), the day-keyed
address hash (`ipKey`, the last `x-forwarded-for` hop), `ALLOWED_ORIGINS`, and no
Firestore rule on `demoUsage` because only the Admin SDK touches it.

**The budget is dollars, not calls** (`utils/rpg/demoLimits.ts`, compiled into both runtimes):
`rpgPerIpUsd` (default 4, at most 20) per address and `rpgDailyUsd` (default 10, at most 50) for
everybody, in `demoUsage/rpg-{day}` and its `ips/{hash}`. A Pro beat costs ten Flash-Lite ones and
a clip costs by its length, so a count would be wrong one way or the other. **Every call reserves
its worst case in a transaction before it is made** — every prompt character as a token plus the
whole 16384-token output budget, at the model's price (`beatReservation`; aliases priced as what
answered them, `PRICED_AS`) — and is **settled** afterwards at what `usageMetadata` says it cost.
So the caps cannot be passed, only approached. A Google refusal costs nothing; a stream cut
before its usage arrived keeps the whole reservation, which errs the owner's way.

- **The prompt is built on the server.** The game sends the `BeatContext`, never a prompt;
  `demoContext` checks it field by field and cuts every string and list to what the game itself
  sends, and `beatPrompt` builds the prompt from that. The model must be on `DEMO_MODELS` (the
  picker's Google ids; a test keeps the two equal). The answer is still parsed by `parseBeat` in
  the browser against the game's own context.
- **The stream is Google's, byte for byte.** The function pipes `streamGenerateContent?alt=sse`
  straight through, so `storyteller.ts` reads a demo beat with the code that reads a keyed one
  (`readGoogle`) and the console and the waiting screen work unchanged.
- **A refusal is 402 for a cap and 503 for closed**, with `reason` in the body — never 429, which
  is what Google says about one model's quota. A cap moves the game to the **next, cheaper model**
  (Pro's worst case is ~$0.20, Flash-Lite's ~$0.04, Gemma's nothing), which may still fit what is
  left; closed ends the attempt. Google's own errors are passed on with Google's status and move
  on as they would on a key.
- **The voice goes through it too**, `{kind:'voice'}`: one line of at most 400 characters, with
  the speaker (`who`: name, gender, age) for a character's library voice or one of the three
  premade voices, priced before it is made at the list rate (`clipCost`); `x-demo-voice` says
  which was used. `DEMO_VOICE_KEY` in
  `voice.ts` stands in for an ElevenLabs key. Only a demo quest speaks on the demo; a reader with
  their own Google key and no ElevenLabs key stays silent.
- **The intro asks first** (`GET`, `fetchRpgDemoStatus`): whether it is open, whether the paying
  account can speak, and what is left today, which is printed. Asked again at a quest's end. A
  quest cut short by a cap ends on the decision made, with the reason on the ending screen
  (`Ending.cut`) — the toast is under that overlay.

The two caps and the RPG's switch are set on the game's admin panel (*The admin panel*, below).

### A guest gets one world and one first beat, not diesel

Owner, 23 Nov 2026: "enough for a guest to generate one world and one quest (its first beat) — a
mechanism of its own, not diesel; an account gets a 400 L sign-up bonus; a free monthly refill I
cannot afford". Until then a guest had the demo's per-address day shown as 400 L of diesel, poured
again every midnight — a free daily tank for anyone without an account.

- **The allowance is a count, on the server** (`GUEST_ALLOWANCE` in `demoLimits.ts`): one
  `{kind:'world'}`, one `{kind:'beat'}` at `index` 0, and $0.30 of clips for their lines, per guest,
  **never refilled**. It lives in `demoGuests/{guest id}` (`worlds`, `beats`, `voiceUsd`; Admin SDK
  only, no rule), checked and taken in the same transaction as the dollar caps (`reserve` in
  `handler.ts`). A clip is spoken only for a guest who has had a world or a beat.
- **The guest id is the browser's** (`guestId` in `demo.ts`, localStorage `rpg-guest`, 32 random hex
  characters), sent with every world, beat and clip, and as `?guest=` on the status GET. A request
  naming no valid id is refused as spent. Clearing the browser mints a new guest, so an address may
  start only `GUESTS_PER_IP_DAY` (3) new guests a Warsaw day (`guests` on the day's `ips/{hash}`) —
  three, not one, so a household or a carrier's NAT is not shut out by its first player.
- **Only an answer that streamed counts.** A refusal from Google (any non-2xx) gives the go back in
  `settle`, so the next model in the chain can have it; a stream cut before its usage keeps it, as it
  keeps the dollars. An unplayable answer still counts — the server cannot tell.
- **Spent is a 402 with `reason: 'guest-done'`**, which `tryNext` does not move on from (no model
  fits a count). The game draws it as an invitation, not a failure: the stalled card is titled *Play on
  with an account*, says the sign-up bonus (`signupUsd` from the status, i.e. `rpgDiesel/config`), and
  offers *Create account* and *Sign in* instead of *Try again*. The settings line and the home sheet's
  *Create account* say the bonus too.
- **The guest's game goes with them** (`adoptGuestGame` in `profile.ts`): the first account signed
  in on this browser after the guest played, if it has nothing here yet, gets a copy of the guest's
  worlds, atlas, chronicle and saves (once per browser, `rpg-guest-adopted`), and the sync sends them
  up. So the quest the invitation interrupted continues on the account's tank.
- **The dollar caps stay behind it** as the backstop (`rpgPerIpUsd`, `rpgDailyUsd`), far above what a
  guest can spend; they are no longer shown anywhere as litres.

## The admin panel

Owner, 9 Nov 2026: "an admin panel in the game, so I can set the keys for now — later other things
will come in handy too". `/admin/` on everyrpg.korczak.xyz (both locales; linked from `/account/`
for an admin) and the last section of `/apps/admin/` on korczak.xyz: one component,
`components/Rpg/AdminPanel.tsx`.

- **One endpoint, sections in it.** The gateway's `GET|POST /admin/config` (`functions/src/rpg/admin.ts`)
  answers every section; a POST is a patch naming only the sections it changes, parsed field by field
  in `utils/rpg/adminConfig.ts` (both runtimes) — an unknown section, key or field is a 400, not
  ignored. A new section is a field on `AdminStatus`/`AdminPatch` with its parser, a branch in
  `admin.ts`, and a `<section>` in the panel.
- **Admin is `admins/{uid}`**, checked by the function with the Admin SDK — the list `isAdmin()` in
  `firestore.rules` reads, appointed by hand in the console. On `korczak-rpg` that document has to
  be created there for the owner's account in that project; the page draws nothing useful without it.
- **Server keys** (Google, ElevenLabs, fal.ai, OpenAI) live in `rpgServerKeys/config`, `{apiKeys, updatedAt,
  updatedBy}`, with **no Firestore rule**: no page reads a key back, the admin's own included; the
  answer is the last four characters. Null in a patch clears one (`FieldValue.delete`).
- **The demo spends them first** (`demoKeys` in `admin.ts`, `demoKeysOf`): the server's Google and
  ElevenLabs keys, each failing over to `demo/config.keyUid`'s account store as before, so the game's
  production can run its demo without any account volunteering its keys. All four are what diesel
  pays with (*Signed in, the tank pays*, below).
- **Test the keys** (`testKeys: true` in a patch, `functions/src/rpg/keyTest.ts`): each key makes one
  real, tiny *paid* request — Flash-Lite a few tokens, a three-letter ElevenLabs line (with the
  subscription's credits left where the key may read it), a 256² FLUX schnell picture, one gpt-4.1-mini
  token — because a model list answers just as happily for an account with no money. The answer is a
  status and a few words per key, never the key. Nothing else can check them: the keys have no rule and
  no page or coding session reads them back.
- **Diesel**: the first tank a new account gets (`rpgDiesel/config.grantUsd`, default $4 = 400 L since 23 Nov 2026, the sign-up bonus — it was $1, at
  most $20) and a top-up of one account by its e-mail (`topUp`, at most $100 a go) — how the owner
  pours diesel in by hand (a gift, a fix); canisters are bought through Paddle (*Buying diesel*).
- **The demo section** writes `apps.rpg`, `rpgPerIpUsd`, `rpgDailyUsd` into `demo/config` merged, so
  the roaster's fields beside them stay. The master `enabled` is shown, not set. Note that the site's
  `AdminDemo` saves `demo/config` whole, which drops these three on korczak.xyz's own project.

### The accounts and the time in the game

Owner, 24 Nov 2026: "in the admin, a tab where I see how many accounts there are, the list of e-mails
and how much time was spent in the game over different ranges". The *Accounts* tab
(`components/Rpg/AdminAccounts.tsx`, `settings/admin/accounts`), from `GET /admin/accounts`
(`functions/src/rpg/playtime.ts`, admins only): every Firebase Auth account (up to 5,000) with its
e-mail, sign-up, last play, diesel tank and its time today / 7 days / 30 days / all; above them the
totals per window (new accounts, accounts that played, time, time per player). A filter and *Copy
e-mails* over the list.

- **Time is counted by the page** (`usePlaytime.ts`, in `Rpg.tsx`, signed in only): a second counts
  while the tab is visible and there was an input in the last `IDLE_MS` (5 min); every `BEAT_MS` and
  as the tab hides it `POST`s `/playtime` with the seconds (`keepalive`). Nothing kept in the browser.
- **The gateway adds them** to `rpgPlaytime/{uid}` — `total`, `days.{Warsaw day}`, `lastAt`
  (Admin SDK only, no rule) — never more than `MAX_BEAT_S` nor the time since that account's
  `lastAt` (`creditSeconds`), so two tabs count wall time once. Guests are not counted.
- **Not the replay recordings** (`rpgReplays`, the same day): those expire after 30 days and the
  total here must not, so the two threads agreed on a counter of its own. Counted from 24 Nov 2026.
- The totals table has fixed columns and "…" in every cell until the answer, so nothing moves when
  it comes (measured in Playwright, 375 and 1100 px; shots in `rpg/admin-konta/`).

### Every paid request is logged, priced and shown

Owner, 10 Nov 2026: "every request to an outside API we pay for should be saved — request, response
and price; if the response states the price, good, if not we need a price list and a way of computing
it", with a dashboard of costs over time split by account / world / quest / provider, every request
listed with its price in the original currency, in diesel and in złoty, and a price list with the
provider's words verbatim beside the normalised price per request and the diesel it costs.

- **What is logged** (`utils/rpg/requestLog.ts`, `functions/src/rpg/requestLog.ts`): every request
  that can cost money (`isPaidRequest`: a model's answer, a line, the score, a voice design, a fal.ai
  submit — never a poll, a list or a search) on the server's keys — `diesel` through the gateway,
  `demo` in `rpgDemo` (a beat, a world, a clip) — and the game's own requests (`x-rpg-keep`) on a
  signed-in reader's own key, `account`, which is how the owner's play on korczak.xyz shows up. A
  signed-out reader's own key (`byok`) is never kept. A kept asset answered from the bucket is logged
  at $0 with `reused`. **Not logged yet**: `rpgJob` (the account's own keys, in the background) and the
  panel's key test.
- **Where**: the record in `rpgRequests/{id}` (id sortable by time) — who, world, quest, provider,
  endpoint, model, status, ms, `usage`, `usd`, `source` (`provider`: ElevenLabs' `character-cost`;
  `usage`: token counts × `cost.ts`; `list`: priced before the answer; `none`), `basis` (the arithmetic
  as text) and `usdPln`/`fxDate`; the bodies in the game's bucket, `requests/{day}/{id}.json`
  (keys never: `safeHeaders` drops any header naming key/auth/token; inline base64 cut by `trimForLog`;
  audio kept as its size). No Firestore rule for either; the panel reads them through
  `GET /admin/requests?from&to` and `GET /admin/request?id` on the gateway (`admin.ts`, admins only).
  Written **before** the answer ends, never failing it (`rpgRequests.*` in Sentry).
- **The złoty** are NBP's table A mid rate (`fx.ts`, `api.nbp.pl`, keyless), asked at most every 6 h
  per instance, the last good one kept in `rpgFx/usd`; a record without one is shown at today's rate.
- **The price list** is `utils/rpg/priceList.ts`: verbatim text copied off each provider's page on
  `CHECKED`, the normalised price for a typical request computed by **the same functions** that price
  a real one (a test holds the list equal to `PER_MILLION` and to `falCost`'s cases), gross = net +
  23% VAT, litres from net. Where the verbatim and the code disagree, the row carries a red note — on
  10 Nov 2026: ElevenLabs' Creator was $22 for 121k credits against the 300k the code assumed (fixed
  27 Nov, `VOICE_PRICES` below); Hunyuan3D $0.16 against $0.48; text-to-3D adds a rig; nano-banana-lite is "$1 per unit".
- **Announced price changes apply on their day** (`PRICE_CHANGES` in `cost.ts`, `tokenPrice(model,
  at)`): Gemini 4 Argon doubles on 1 Dec 2026, 3.8/3.6 Flash on 1 Jan 2027 — so the ledger, diesel and
  the log move without a deploy.
- **The panel** (`components/Rpg/AdminCosts.tsx`, mounted last by `AdminPanel`): range 24 h–90 days,
  a group picker, one series of daily bars (`CostChart.tsx`; a picked group is filled against the
  whole day hollow), the group table (click a row to filter the chart and the list), every request
  with its arithmetic and its bodies on demand, then the price list. Its sheet is
  `styles/rpgAdminCosts.css`, imported by the four admin pages.

#### The providers' wallets, and the drift

Owner, 10 Nov 2026: a key per provider that only reads its wallet, with the scope it needs, a place
to type a balance in where no API says, and the drift between the real and the estimated spend.
`utils/rpg/wallets.ts` (shapes, arithmetic, parsers — tested), `functions/src/rpg/wallets.ts`
(`GET`/`POST /admin/wallets`), `components/Rpg/AdminWallets.tsx` under the price list.

- **The reading keys are not the spending keys.** `rpgWalletKeys/config`, no rule, Admin SDK only,
  answered as their last four characters. OpenAI: an admin key, reads month-to-date spend from
  `/v1/organization/costs` (no API reads its prepaid credit). ElevenLabs: a key restricted to
  *User: read*, reads credits left from `/v1/user/subscription`. fal: an ADMIN-scope key, reads
  dollars left from `rest.alpha.fal.ai/billing/user_balance` (a bare number, checked 10 Nov 2026).
  Google: no key can — Gemini API billing is Cloud Billing. The billing account's standard
  usage-cost export to BigQuery is read instead (`terraform/rpg/billing.tf`: dataset
  `billing_export` in `korczak-rpg`, `dataViewer` on it and `jobUser` in the project for both
  projects' function identities), as the function itself with a token from the metadata server, no
  library: Gemini API (and its old name) cost plus credits, divided by `currency_conversion_rate`
  back to dollars, month to date, the reading's `at` being where the export's data ends (it runs
  hours behind). The export itself is a console switch with no API, made once by the owner (11 Nov
  2026: asked to); until it is on, the check says so and Google is typed in by hand.
- **Two kinds of reading** in `rpgWallets`: *spent* from `from` to `at` (compared on its own) and
  *balance* at `at` (consecutive pairs of one provider make a window; a rise is a top-up and is not
  called a drift). ElevenLabs credits are priced at `USD_PER_VOICE_CREDIT`, so a wrong credit price
  shows up as drift.
- **Only the server's keys are estimated** (`OWN_PAYERS`: diesel, demo, key test). A player's own
  key spends their wallet. Anything else on the same provider account is in the provider's figure
  only, and a window opening before the first logged request is flagged rather than trusted.
- **The balances come first** (owner, 20 Nov 2026: "na górze od razu widoczne, u którego dostawcy ile
  jest pieniędzy, żebym wiedział, że trzeba zaraz doładować, a obok linki do doładowania"). *Stan
  portfeli* heads the tab: a tile per provider with the figure large, ✓/⚠/‼/? and words for the state
  (low under `LOW_USD` $5, empty under `EMPTY_USD` $0.50; the border dashed or doubled, never a hue),
  how the figure was got, and *Doładuj ↗* to `TOP_UP` (`utils/rpg/fundsSigns.ts`, the game's banner's
  links). Every open **peeks**: `POST {check, peek}` asks each provider live and stores nothing, so the
  drift table is not filled by visits; *Odczytaj portfele teraz* still stores. `walletStanding` picks
  the figure: a live balance (fal's dollars, ElevenLabs' credits), else the newest balance reading less
  what the log priced on our keys since (`≈`, the page's `logged` now runs to now), else — OpenAI and
  Google, whose APIs give no balance — what was spent this month, saying so and asking for one balance
  typed in by hand, from which the log is subtracted from then on.
- **A refusal for want of money on our own keys is a Sentry incident at once**
  (`functions/src/rpg/walletAlarm.ts`, same day: "jak jakiś request failed z powodu pieniędzy, to
  powinno iść do Sentry od razu"). Our own keys: the gateway's diesel (the server's keys), the demo,
  the proposal pool — never a player's own key, nor our own 402 for an empty tank. A provider's
  refusal that reads as an empty balance (`isProviderFundsError`, the game's words minus
  `rpg-credits`) is a `fatal` message, *"fal.ai: portfel pusty — trzeba doładować (link)"*, one issue
  per provider (fingerprint `rpg.wallet.empty`, tags `provider`, `where`, `project`), at most every
  10 minutes per instance; and `rpgWalletAlarms/{provider}` (no rule) for the tile, which shows the
  last refusal for a day and marks the wallet ‼ empty while the refusal is newer than its figure.
  The Sentry alert *RPG: pusty portfel u dostawcy — doładuj* (functions project, made 20 Nov 2026
  from the MCP, a dashboard object not in git) e-mails on every event tagged `wallet:empty`, at most
  every 30 minutes, so a provider that stays empty keeps saying so rather than once per issue.

### Replays: every session recorded, and the waits in it

Owner, 24 Nov 2026: "record the game's state while people play, so I can see in the admin how they
played, what they need, where they get stuck — and when each asset was made and shown to the
player, so I see the delay and how it affects the game". The *Replay* tab, last of the admin's.

- **What is recorded** (`utils/rpg/replay.ts` lists every kind and its fields): the screens, the
  world and quest entered (with what pays: `google`, `demo`, `…, diesel`), each beat as it lands
  (title, goal, person, place, job), every line (`transcript.ts`'s `recordLine`), every choice taken
  — "Back" and "Goodbye" too, since going round in circles is what being stuck looks like — and each
  typed line, job progress, a death, the ending, a stall; **the waits** (`wait`/`waited`: the world
  being invented, the opening, the next beat after a decision, the answer to a typed line, a stall
  waiting on the player — the states `Rpg.tsx` already shows a waiting screen for); every paid
  request from `devlog.ts`'s `startRequest`/`endRequest` (`req`/`res`, so the console's chokepoint is
  the replay's too), the start's stages (`markStage`), each voice line's lag (`recordVoiceLag`);
  **each asset handed to the scene and when it stands** (`show`/`shown`: `components/Rpg/
  replayScene.ts` wraps the scene's model setters once, recording only a call with a new URL), the
  hero's position every 2 s when it moved, an idle stretch of 30 s or more, the page hidden and back.
- **Asked → made → standing**: `replayTimeline.ts` pairs each `show` with the latest request whose
  label is its slot or its name (the fal.ai labels are the hub's slots and the people's names), so an
  asset reads as when it was asked for, when it was made, when the scene was handed it and when it
  stood. One shown with no request in the session was kept from before (the world's store) and says so.
  "Standing" is in the scene, not necessarily in view.
- **Sent** by `utils/rpg/replayRecorder.ts` every 15 s and by `sendBeacon` when the page hides, to
  `rpgDemo` as `{kind:'replay'}` (`text/plain`, like the stats); nothing until the first key, tap or
  click, and never from a headless browser (`navigator.webdriver`) unless the page has `?replay=1`.
  A signed-in player's ID token rides in the body and `functions/src/rpg/replay.ts` verifies it; a
  token that fails (an old one in a beacon) is ignored and the uid already kept stays. A guest is
  the browser's guest id (`demo.ts`).
- **Kept** in `rpgReplays/{id}` (who, language, host, phone or not, a summary the list reads) and
  `rpgReplays/{id}/rpgReplayChunks/{seq}` (the events as a JSON string), no Firestore rule, Admin SDK
  only, `expireAt` 30 days with a TTL policy in both projects (`terraform/firestore.tf`,
  `terraform/rpg/data.tf`). Capped by `REPLAY_LIMITS`: 400 events and 60 KB a chunk, 1000 chunks,
  20,000 events a session (the browser stops and records `cap`). An hour of play is of the order of
  100 KB. **Privacy**: no key, address or e-mail is a field; every string is cut to 300 characters
  and run through `redact` (Google, OpenAI, fal, ElevenLabs keys, bearer tokens, JWTs, `key=` in a
  URL) on the server, since a provider's error message is where one could slip in. The typed lines
  and the game's own lines are kept as written. The admin's list looks the e-mail up from the uid
  when it is read (`getUsers`), never storing it.
- **Read** through `GET /admin/replays?from&to` (at most 300 sessions, 90 days) and
  `GET /admin/replay?id` on the gateway, admins only. `AdminReplay.tsx`: the list (who, length,
  steps, choices, time held and the longest hold, the slowest asset, stalls, where they left), then a
  session: a summary of where it went, ▶ at 1×/10×/60× or a scrubber, the timeline (screens, steps,
  holds hatched, idle and hidden, requests and assets packed in rows, the actions as shapes — no lane
  told apart by colour), the state at the playhead in fixed rows, the hero's way, the holds with what
  was being made meanwhile, the assets slowest first, and every event.
- **What the player saw** (owner, the same day: "so I can see what the player saw on screen"): a
  JPEG of the 3D scene, 384 px wide at quality 0.6 (~10–20 KB), every 10 s and ~1.2 s after anything
  that changes the screen (a beat, a dialogue opening, a wait, a banner, a death), at most one per
  2.5 s and `REPLAY_FRAMES.perSession` (720) a session, only while a world is played and the page is
  visible. `RpgScene.captureFrame` copies the canvas in the same task right after `render`, so no
  `preserveDrawingBuffer`. Posted to `rpgDemo` as `{kind:'frame'}`; the server checks the JPEG's
  magic, counts against the session in a transaction and keeps it in the `-rpg` bucket under
  `replays/{id}/{t}.jpg`, which a lifecycle rule deletes at 30 days (`terraform/storage.tf`,
  `terraform/rpg/data.tf`). **Only the canvas is a picture**: the dialogue with its options, the
  waiting screen, the banners and the step are HTML, so they are drawn back over the picture from
  the events (`menu`, `notice`, `stall`; `stateAt`), the option about to be picked underlined. Read
  through `GET /admin/replay-frame?id&t`; `ScreenView` in `AdminReplay.tsx` shows the latest frame
  at or before the playhead in a fixed 16:9 box and fetches the next three ahead.
- **Rebuilt where there is no picture** (owner, the same day, over a session from before the pictures:
  "can't it be reconstructed? we have the assets and the player's activity"). *Rekonstrukcja* beside
  *Zrzut* over the screen, and the default before the first picture or where one will not load:
  `components/Rpg/replayStage.ts` runs the game's own `RpgScene` in the box as a viewer (`{ viewer:
  true }`: paused, no global hooks, our quick `fit` rig so nothing is woken or paid for) and puts in the
  world from `GET /admin/replay-world?id&world` (`readReplayWorld`: the bible and atlas of
  `users/{uid}/rpgWorlds/{worldId}`, only the session's own signed-in player's; the classic world by its
  language), the hub, forest, ground, cover, hero and weapon from the models kept on it, the atlas's
  places and people, and the hero where the `pos` events put them (`heroPose`: between the two around
  the playhead, facing the way they went; a gap over 6 s is standing still) via `RpgScene.poseHero`.
  Places and people a later step of the same session first names are left out until then (`notYetMet`).
  **Its limits, said on screen**: the atlas is the world as it stands now (anything from after the
  session is there), the camera is play's resting angle rather than where the player looked, foes,
  clues and things to gather are not drawn, and a guest's world lives only in their browser, so a
  guest's session cannot be rebuilt. Loaded with a dynamic import, so the admin carries no three.js
  until it is asked for.
- **Not recorded yet**: the camera, the touch stick's movement (only where it led).
  A new thing the player waits on gets a reason in `replayWaits` in `Rpg.tsx`; a new model setter on
  the scene a line in `replayScene.ts`'s `READERS`.

### The content rules: every person is invented

Owner, Nov 2026, readying the game for Paddle's review of AI products (generated human faces are a
restricted category; deepfakes, voice impersonation and a real person's likeness are forbidden).
`utils/rpg/contentPolicy.ts` is one block of rules — no real people, living or dead, swapped for an
invented character in the same role when the player asks for one; no sexual content; adventure-game
violence — read by the three prompts that invent people: the world (`genesis.ts`, every variant via
`finish`), each step (`beatPrompt`) and the answer to a typed line (`freePrompt`). It sits **above**
the player's own words, because those are where a real name would come in. The pictures and models
inherit it from the descriptions those prompts wrote; **their own prompts are deliberately not
touched**, since a person's prompt is the key its model is kept under (`assetStore.ts`), and editing
it would pay for every model again. `contentPolicy.ts` is on `firebase-deploy.yml`'s paths, because
the demo's function compiles those prompts.

The same rules for people are the page `/apps/rpg/rules/` on korczak.xyz and `/rules/` on everyrpg
(`components/Rpg/RpgRules.astro`, on `rpg-release.mjs`'s page list), linked from Settings and the
diesel panel. A rule on the page that the prompts do not carry is a promise the game does not keep.

### The budget is shown as diesel

Owner, Nov 2026: "many data centres run on gas turbines — my variation: the currency is called
diesel, a data centre runs on a smoking diesel generator; when the credits run out the light goes
out and the generator stops, new canisters are shown to buy, and when somebody buys, a little man
pours it in and the light comes back on along the cable. Checking the balance shows a canister, and
the price of a world or a beat is in it too."

- **Litres are only a way of saying dollars** (`utils/rpg/diesel.ts`): one litre is one cent at list
  price, so the $4 a day is 400 L. Nothing stores litres; the demo's caps, reservations and
  settlements stay in dollars, and the two cannot drift apart.
- **A player never sees a dollar** (owner, 25 Nov 2026: "Dla gracza nie powinno być widocznych dolarów
  tylko dizel"). The closing screen's *What this quest cost* (`QuestSummary`), the settings' price hints
  (painter, mesher, rigger) and the `~` console, which anyone can open, say litres; `money` in
  `DevConsole.tsx` adds the dollars only when `DevConsole` gets `admin` (`auth.isAdmin`). Dollars stay in
  the admin panel. The account page's provider cards are the player's own keys, billed in dollars by
  the provider, and keep them.
- **`DieselPlant.tsx`**: an SVG data centre on a generator. Running, the generator shakes and smokes,
  current runs down the cable, the racks blink. Below `EMPTY_LITRES` (4 L, the cheapest paid step's
  worst case) it is dark and still and the canisters come up. Going from empty to anything (the
  midnight refill, later a purchase), the man walks in, pours (3.6 s, `REFUEL_MS` = the CSS
  keyframes), and only then do the lights come on.
- **Where it shows**, only for an account on its tank (since 23 Nov 2026 a guest has no diesel —
  *A guest gets one world and one first beat*, above; until then all of this was the demo's day): the canister badge on the main menu (the plant
  itself when empty), the page behind the badge, the badge and a price tag on
  New world, a price tag on New quest, the line in Settings, and the plant on the ending screen. A
  spent cap closes the demo (`available: false`, so the story falls back to `static`), and that is
  exactly when the dark plant must show — the condition reads the cap reasons for that.
- **The page behind the badge is in the settings' look** (owner, 23 Nov 2026: "this page is from the
  old days"; variant B of the mockups in `rpg/dizel-redesign/` in the project files, with the tabs, the
  notes and the links struck out and the subscription on the same page). `DieselShop.tsx`, styles
  `.rpg-dzs-*` at the end of `rpg-theme.css`: ← and *Dizel* in `settingsBar`, then the pictures of
  variant C in `rpg/dizel-obrazki/` with B's uncropped canister, barrel and tanker (owner, same evening).
  The tank is one line — *W baku* and the litres — with a white gauge under it (full at the biggest
  canister plus a month of the subscription, pulsing while a payment pours) and *ok. N questów* from
  `questLitres`; the subscription's card has a cover picture like a world's; each canister card has its
  picture, whole on black under `mix-blend-mode: lighten`. The pictures are `src/assets/rpg/diesel/*.webp`
  (FLUX schnell, made once) and every one has a fixed box (`width`/`height` plus `aspect-ratio`), so
  nothing moves as they load. Order: the subscription first, the page's white
  call to action (or its state once the account has one), then the three canisters as cards — each card a
  button that opens Paddle's checkout for it at once (owner, the same evening: "remove the Pay button,
  let each option be a button"). The monthly delivery is called *Subskrypcja* / *Subscription* everywhere,
  with its *600 L na miesiąc* set large, and its offer is the page's one white card — the call to
  action — with no fine print (owner, same evening: "a sales page, with a call to action for the
  subscription, selling canisters; let them read up"). No price list, payment methods or legal links: those are
  the footer's and `/pricing/`. The ending screen and the empty plant on the home screen are still
  `DieselPlant`.
- **The tags are estimates of the whole thing**, said with "~"; the console keeps the bill. Until
  9 Nov 2026 they priced only the model's words — ~1.9 L for a world, ~0.9 L for a quest — while the
  ledger measured $0.41–0.72 for a world and its first quest, most of it ElevenLabs and fal.ai (owner:
  "massively underpriced"). Now (`diesel.ts`): a step is 8k in, 1.2k out, 0.8k thinking on the chosen
  model (`beatLitres`); a quest is six steps plus its lines (`QUEST_VOICE_CREDITS`, 5,000 credits: four
  whole quests on the ledger, 11–25 Nov 2026, took 4,170–5,940) and its new people and places on fal.ai
  ($0.05) (`questLitres`); a world is one more request, its village's pieces ($0.2), its score (90 s,
  one a world since 27 Nov 2026; it was $0.132 in every quest) and its first quest (`worldLitres`).
  The ElevenLabs parts are priced at the day's rate (*ElevenLabs' rate moves on 17 Dec 2026*, below):
  on 3.8 Flash about 150 L a world and 115 L a quest until then, about 100 L and 65 L after. Only what
  is on for the reader counts (`PriceParts`): the demo has no score and no models.
- **ElevenLabs' rate moves on 17 Dec 2026** (owner, 27 Nov 2026: "make diesel accurate now and once the
  new plan is in force"; `VOICE_PRICES` in `cost.ts`, `usdPerVoiceCredit(at)`, `musicUsd`). The account
  is Creator, $22 a month ($27.06 with VAT), 121k credits plus rollover, nothing paid past the fee. Until
  17 Dec a credit is $22 / 121,000 (the code had $22 / 300,000 since Oct, ~2.5× low). That day the
  owner's confirmed *Switch to new pricing* takes effect: the API at the list price, $0.04 per 1k
  characters on Flash and $0.08 on v4 ($0.08 per 1k credits either way), music $0.15 a minute, the $22
  covering that much and a prepaid balance (auto top-up $20 under $5) the rest. Every place that prices
  ElevenLabs — the gateway's reservation and its `character-cost` charge, the demo's clips, the console,
  the wallets' drift, the request log's basis, the price list, the diesel tags — asks the rate for the
  moment, so nothing needs a deploy on the day; if the switch moves, change the date in `VOICE_PRICES`.
- **Nothing is poured for free outside Paddle, not even for an admin** (owner, 20 Nov 2026: "codes at
  Paddle's level; drop the code concept from the site, and the admin's free top-up too — that goes
  through Paddle as well"). The admin's free canisters (`/wallet/refuel`, 9 Nov 2026) and the game's
  own promo codes (`rpgCodes`, one day) are gone: an admin buys like anyone, with a 100% discount
  code made in Paddle, and so do beta testers. The admin panel's *Top up an account* by e-mail stays,
  as the one support tool for putting litres back by hand.
- **A Paddle discount pours once per account** (owner, 20 Nov 2026: "one code, 20 uses, shared in a
  group chat — nobody should fill up to the brim while others never try"). Paddle's `usage_limit` is a
  total only, so `rpgLedger/{uid}.paddleDiscounts` maps each discount the account redeemed to its
  transaction (`DISCOUNTS_FIELD`): the webhook keeps a second paid transaction with the same
  `discount_id` as `repeat-discount` and pours nothing (renewals, `origin: subscription_*`, are not a
  use), and the page closes the checkout on `checkout.discount.applied` with a code the ledger lists,
  before it costs one of the code's uses (`discount-used`). The friends' code is `BECZKADIZLA`
  (`dsc_01m7x7s5kc02qsr6n5mz2rv9mr`): the Barrel free, 20 uses.
- **On an account it is the account's tank** (*Signed in, the tank pays*, below); everything above is
  the demo's day for a reader signed in to nothing.
- **No guest sees a canister** any more; the preview a guest's tap used to play (`DieselPlant` without
  `tank`) is unused, kept in the component.

### Buying diesel (Paddle)

Owner, 14 Nov 2026: three packs, **250 L for 20 zł, 550 L for 40 zł, 1400 L for 99 zł**, VAT included
(`CANISTERS`). The first proposal (200/10, 450/20, 1200/49) lost money on every pack once 23% VAT and
Paddle's 5% + $0.50 came off; these keep about 30% over the litres' list cost. Paddle is the merchant
of record (it charges, adds and remits VAT, handles refunds and chargebacks); the account is an
individual one and **still in the sandbox** until Paddle verifies it for live payments.

**The legal pages** (owner, 15 Nov 2026: terms, privacy, refunds and a public price list, with the
business's name, NIP and email). The business has no seat and no fixed place of business; since
18 Nov 2026 its address for service is a virtual office, and the pages give **that office as the
correspondence address and no town of residence** (owner, 18 Nov 2026, knowing art. 5 ust. 2 pkt 2
of the e-services act reads "miejsce zamieszkania i adres"). **The home address appears nowhere on
the site.** `components/Rpg/RpgLegal.astro` is all four, in both locales, at
everyrpg's `/terms/`, `/privacy/`, `/refunds/`, `/pricing/` (in `rpg-release.mjs`'s `EXPECTED`);
who sells is `utils/rpg/seller.ts`, its `nip` shown only once set. Every page's bottom strip
(`BuildStamp.astro`) links them, so they are one tap from the home screen without adding to it;
the diesel panel and the settings link them too (from korczak.xyz, to everyrpg's). The refund
policy promises a full refund within 14 days, no reason needed — what `debitAdjustment` does — and
the terms carry Paddle's required reseller sentence. Keep the pages true to the code: the prices
are read from `diesel.ts`, but every sentence about expiry, cancelling and refunds is hand-written.
**No page a player sees says what a litre is worth in dollars** (owner, 16 Nov 2026: it shows the
margin and ties our hands if the rate ever changes). `LITRES_PER_USD` stays the code's own rate; the
terms say only that what a thing takes depends on the models and may change. The admin panel may
still say it.

- **The page names a price, never litres.** A signed-in reader on their tank taps a canister, Paddle.js
  is loaded from Paddle's CDN on that first tap (`paddleCheckout.ts`; not with the game, and not
  self-hosted, which Paddle asks against) and opens the overlay with the canister's price id and
  `customData.uid`. The litres are `custom_data.litres` on the Paddle price itself, so what is poured
  is what was paid for whatever the page sent. Token and price ids are `PUBLIC_PADDLE_*` in the build's
  env, read by `utils/rpg/paddleConfig.ts` (browser only: `paddle.ts` is compiled into the functions,
  which have no `import.meta.env`), sandbox when unset; public by design. **The token decides the
  environment**: a `live_` token is production, anything else sandbox, so the two cannot be mixed and
  `Paddle.Environment.set('sandbox')` runs only for a sandbox token.
- **The webhook pours, not the page** (`functions/src/rpg/paddle.ts`, `rpgApi/paddle/webhook`). It is
  routed in `handleRpgApi` **before the CORS gate** — Paddle sends no Origin — and the only thing that
  lets a body in is `Paddle-Signature` (HMAC-SHA256 of `ts:rawBody`, at most five minutes old) under
  the destination's endpoint secret in **`rpgPaddle/config.webhookSecret`** (or a `webhookSecrets`
  list while rotating). Firestore rather than Secret Manager so a project without one still deploys
  and simply answers 401. No rule, Admin SDK only. **Before the signature, the sender** (the last
  `x-forwarded-for` entry, `callerIp`) must be in Paddle's own published list — `api.paddle.com/ips`
  and `sandbox-api.paddle.com/ips` both, read hourly, never written in the code (owner, 18 Nov 2026);
  anyone else is a 403 and a Sentry event `rpgPaddle.source`. If the list cannot be read at all the
  signature alone decides (`rpgPaddle.ips` reported), since refusing would lose paid deliveries.
- **Once per transaction.** `transaction.paid` and `transaction.completed` both pour, whichever comes
  first; `rpgPurchases/{txn_id}` is written in the same transaction as the litres (`creditPurchase`),
  so the second event and every Paddle retry find it and do nothing. A paid transaction with no uid or
  no litres is kept there as `status: 'orphan'`, reported to Sentry, and still answered 200 (a retry
  would not add the uid) — sort it out by hand with the panel's top-up. Our own failures are a 500,
  so Paddle retries them.
- **Refunds and chargebacks take their share back** (`adjustment.created`/`updated` once
  `approved`): the adjustment's total over the transaction's grand total, of the litres bought, once
  per adjustment id, and **never below an empty tank** — litres already burnt are not clawed back.
- **The plant**: the overlay up says "opening the checkout", `checkout.completed` plays the pouring
  and says the litres are on their way, and the tank's snapshot raises the gauge when the webhook
  lands a second or two later. In the sandbox a note gives the test card (4242 4242 4242 4242).
- **And one subscription, 39 zł a month for 600 L that do not carry over** (owner, 14 Nov 2026: "one
  subscription, 39 PLN, and diesel does not carry over to the next month"; `SUBSCRIPTION`, product
  `pro_01m7dfqz9y0tgqhkdcnwvnh45d`). About 6 zł a month is left if every litre is used (27.93 zł after
  VAT and Paddle against 21.90 zł of model cost), more for every litre that expires. Each delivery is a
  `transaction.completed` with a `subscription_id`: its litres **replace** what is left of the last
  delivery (`creditPurchase`, `expiredUsd` on the purchase), and a renewal names its account through
  `rpgSubscriptions/{sub_id}` (written from the first payment's `custom_data.uid`). The part of the tank
  that is the delivery is `rpgLedger/{uid}.dieselSubUsd`: `settleDiesel` takes what was spent off it
  first (it may go below zero for an account with none; `subLeftOf` reads it clamped to the balance),
  and `subscription.canceled` takes what is left of it away (`endSubscription`). Bought canisters never
  expire. `subscription.created`/`updated` keep `dieselSub` on the ledger — status, next billing, a
  scheduled cancel, and a cancel link the plant shows. **A webhook carries no `management_urls`**
  (Paddle puts them only on an API read, and the gateway holds no key), so the links are built from
  the account's customer portal (`PADDLE_PORTALS`, chosen by which secret verified the delivery:
  `webhookSecret` is sandbox, `webhookSecrets` live) — the portal asks for the buyer's email and opens
  on that subscription. **The first payment waits for `transaction.completed`**: its
  `transaction.paid` arrives before the subscription exists and has no `subscription_id` (live test,
  19 Nov 2026), and poured then it was 600 L of bought diesel that never expire. A paid transaction
  whose price has a `billing_cycle` and no `subscription_id` is answered `awaiting-subscription`.
- **Two destinations, one per project**: korczak-xyz-501720's `rpgApi` and korczak-rpg's, each with its
  own secret in its own `rpgPaddle/config`. Both point at the same sandbox account and prices.
- **Going live is everyrpg only** (owner, 18 Nov 2026). korczak.xyz stays on the sandbox for good
  (`.env.production` sets no `PUBLIC_PADDLE_*`); the live account (`slr_01m7b7z99033w9e6xkd41bmrv2`)
  gets one destination, korczak-rpg's, whose secret goes into korczak-rpg's `rpgPaddle/config`
  (added to `webhookSecrets` beside the sandbox one, so sandbox deliveries still verify). The live
  token and price ids are at the end of `.env.rpg`, **live for every player since 19 Nov 2026** after a
  real checkout was tested end to end (100% code, scheduled and immediate cancel). `PUBLIC_PADDLE_PREVIEW=1`
  there puts the live shop back behind `?paddle=live` for one browser (`paddleConfig.ts`). No Paddle API key anywhere: the server only receives webhooks.

### Signed in, the tank pays

Owner, 9 Nov 2026: "make the demo and signed-in use run on the server keys, gated by the amount of
diesel". A signed-in reader with **no Google or OpenAI key of their own** plays on the server's keys
(the panel's), and every request is paid out of their tank — `rpgLedger/{uid}.dieselUsd`, beside the
running total the ledger already kept (`utils/rpg/wallet.ts`, `functions/src/rpg/wallet.ts`).

- **The page hands out handles** (`fuelKeys` in `Rpg.tsx`): with at least `EMPTY_LITRES` in the tank,
  every key the reader lacks and the server has becomes `ACCOUNT_KEY`, so each call site works
  unchanged and the gateway decides who pays. The reader's own keys stay theirs and cost no diesel; a
  reader with their own story key is not on diesel at all.
- **The gateway pays** (`dieselPayer`, after `payer` found no key): only for a request marked
  `x-rpg-keep` (the game's pages; every page of the `rpg` build, which is the game at `/`), only on the
  game's routes (`dieselRoute`: not sloper's pictures, not key checks, not DeepSeek or the audio guide)
  and only with a key the server has. Each request **reserves its worst case** in a transaction
  (`dieselReservation`: a clip, the score and a fal.ai job exactly; a model's answer as the whole
  prompt in and the whole 16k output out; a price nobody knows $0.25) and is **settled** at what it
  cost (`passOnDiesel`): a provider's refusal and a reused asset are refunded whole, a stream cut
  mid-answer keeps the reservation. The tank cannot go below zero. A fal.ai status poll, result,
  upload or library search is let through on any balance (`isFollowUp`) — it belongs to work already
  paid for, on the server's own fal account.
- **Empty is a 402** with `rpg-credits` and `no-diesel` in the words: `funds.ts` marks the provider as
  usual, and `FundsNotice` says *Out of diesel* instead of sending the reader to top up Google. The
  story's chain moves to the next model on it (`tryNext`), since a cheaper one may still fit.
- **Signed in, diesel is the gate**: an empty tank gives the hand-written quest, not the demo. The demo
  stays for readers signed in to nothing.
- **The first tank is granted once** (`dieselGrantedAt`), on `/wallet` or the first paid request;
  emptying it never refills it, and nothing free ever does — no monthly or daily delivery (owner, 23
  Nov 2026: "I cannot afford it"); litres beyond it are bought (Paddle, the friends' discount codes
  included) or poured by hand from the panel. Accounts granted before the bonus went to 400 L keep
  the 100 L tank they got and what is left of it: nothing granted is taken back, nothing topped up. Sign-up sends no verification mail, so a grant can be farmed with new
  addresses — the same exposure as the demo's per-address day, and why the grant is small.
- **The gauge is live**: `/wallet` (granting, and which server keys exist), then `onSnapshot` on
  `rpgLedger/{uid}` — the one ledger document the owner may read (`firestore.rules`). The plant, the
  badge and the price tags show the tank (`DieselPlant tank`, no midnight delivery), the console's
  costs tab shows litres beside dollars and the tank beside them.
- **The server's jobs pay from the tank too** (owner, 2 Dec 2026, on the card "Dizel w rpgJob + rig
  na serwerze": a quest left in the background on an iPhone came back to "Miejsca i rzeczy questa
  6/11 … Riggowanie postaci 2/7"; every `rpgJob` of his on korczak-rpg had answered `noKey`, so the
  page made everything and iOS froze it in the pocket). `jobPayer` in `jobs.ts`: the account's own key
  wins; else the server's key (`readServerKeys`, cached a minute per instance), **only for an account
  the gateway has already granted** — the first tank is the gateway's alone (`GRANTS_PER_IP` needs the
  caller's address, which a job has none of), so a never-granted account still gets `noKey`, as do an
  empty tank and an unpriced model. `llm` reserves `beatReservation` per model's turn and settles each
  try at `tokenCost` (nothing back: 0; cut mid-answer: the reservation is kept); `fal` reserves the whole
  piece at list price (picture, matte, mesh) and settles each step, any rest returned in a `finally`.
  Every settle is `settleDiesel`, the ledger and the admin's request log, as the gateway writes them,
  marked "made by the server's job (rpgJob)".
- **And a person's rig is worked out on the server** (`functions/src/rpg/jobRig.ts`). After a person's,
  the hero's or an enemy's TRELLIS model, `runFal` queues a `rig` job (`queueRig`, id from the full
  rig's key): the GLB read as GLTFLoader reads it (`utils/rpg/glbMesh.ts`, the file's vertex order
  kept, null for anything it would not read the same), the `fit` joints on the T-posed male donor
  (`tposeMaleBones.json`, the donor's skeleton as `tPoseDonor` stands it, checked by
  `rigKeys.test.ts`), voxel weights, then SkinTokens (`askSkinTokens`, under `takeDaily('skin')`); both
  rigs kept in the account's store under the page's own keys (`rigKeys.ts`: `rigKey`, `packRig`,
  `RIG_VERSION`, shared with `people.ts`), so `cachedRig` only loads them. ~1 s and ~50 MB for the
  quick rig. Only the default case: a T-posed model whose prompt says the gender. An A-posed model,
  one the page finds facing −Z (`&turn=1`), Meshy's rig and another rigger are keys the server never
  writes, so the page works those out as before.

## The autosave

`utils/rpg/save.ts`, localStorage `rpg-saves`, one quest at a time **in each world**, by world id
(owner, Oct 2026: he went back by accident just before a story ended and never learnt how it ended;
later: "browse the earlier worlds and the games in them, and load such a saved game"). The single
`rpg-save` of before is read once into the map and removed. A new quest clears only its own world's
save, and a new world no longer throws the old world's quest away. Written at every step that
changes the quest: a beat set up, a target killed or picked up, a clue examined, the story heard,
a decision made. It keeps every beat so far, the decisions, the job's progress, what was examined
and heard; the world is rebuilt from that (`resume` in `Rpg.tsx`), with the hunter back at the
village. A decision whose next beat was still being written is saved as made and the beat is asked
for again on load, since the answer in flight is lost with the page. The intro screen offers
"Kontynuuj: <title>" in the save's language; a new quest or a finished one clears it.

## The intro is a game's menu

Owner, Oct 2026: "less slop, more substance, make it look like a game menu — it cuts the options
off and the new-world setup can't be seen". The main screen has the title, the world in one line
(its pitch a tap away) and a column of entries: Continue (the quest title under it), New quest (in
which world), New world, My worlds, Settings, Controls. Everything else is one level down, each
sub-screen with its own Back (`menu` in `Rpg.tsx`):
- New world holds the slider, the word picker and the description, shown whole, and Create.
- Settings holds the language, the model, who writes and who speaks, the chronicle, today's figures
  and the console hint.
- Controls holds the keys or the touch gestures, and the one-paragraph intro.

The overlay scrolls instead of centring past its edges, which is what used to cut the options off.

## On the account, and the library of worlds

Owner, Oct 2026: "games on the phone and the computer don't sync within one account; and I'd like to
browse the earlier worlds and the games in them and load such a saved game".

**localStorage stays what the game reads and writes; `utils/rpg/cloud.ts` copies it to Firestore and
back** when somebody is signed in, in three kinds of unit (`sync.ts`), last writer wins by the
writing browser's clock:

| Unit | Document | Holds |
|---|---|---|
| `world:<id>` | `users/{uid}/rpgWorlds/{id}` | the library entry (bible, last played), atlas, chronicle |
| `save:<id>` | `users/{uid}/rpgSaves/{id}` | the quest in progress, or `data: null` once it ended |
| `state` | `users/{uid}/rpgState/current` | the current world id per language |

- Every write in `save.ts`, `worldSave.ts` and `chronicle.ts` calls `touch(unit)`. That stamps it
  in `rpg-sync` and the pusher sends it 2.5 s later, or at once when the page is hidden.
- A pull runs at sign-in and every time the page comes back to the front. It takes every unit the
  account has newer and pushes every unit this browser has newer.
- **It never pushes over a newer account copy**, even one it did not take.
- A pull while a quest is on screen changes storage but not the screen. The intro is read again on
  the way back (`stalePullRef`).
- **Payloads are JSON strings**, because Firestore refuses the save's arrays of arrays
  (`lastLines`) and its `undefined`s. A save over 900 kB drops its transcript (`saveData`).
- An ended quest is a null save, not a deleted document, so the end propagates instead of the old
  save coming back.
- The `users/{uid}/{document=**}` rule already covers all three paths.
- **Data from before the syncing** is stamped with when it really changed (`seedStamps`: a world's
  last play, a chronicle's last quest, a save's own time, and the state with 1). So on the first
  pull another device's newer choice wins over it.

**The guest and each account keep their own game in the browser** (`utils/rpg/profile.ts`; owner,
20 Nov 2026: "signed in and signed out I have the same worlds?"). Until then there was one set of
keys for whoever held the browser: signing in synced it both ways, so the guest's worlds went up to
the account, and signing out left the account's worlds on screen for the guest.
- An account's keys are suffixed `@<uid>` (`rpg-worlds@<uid>`, and so `rpg-atlas`, `rpg-saves`,
  `rpg-chronicle`, `rpg-sync`, `rpg-clean-slate`); the guest keeps the bare ones. Every read and write
  asks `rpgKey`. Preferences (language, music, model, wish, voices, `rpg-genesis`) stay shared.
- `rpg-profile` holds whose store is open, so a page opens on it before auth answers; `Rpg.tsx` sets
  it from the auth state (`setProfile`) in an effect declared before `startSync`, and reads the intro
  again when it changes. Signing in never sends the guest's worlds to the account any more.
- **A sign-out never writes the account into the guest store**: `pull` and `fetchWorld` drop what
  came down if the profile changed while they waited, `push` skips a unit once the profile is not its
  account (it stays newer there and the next sign-in queues it again), and the pushed stamp is
  written into the account's store whatever is open by then.
- **The stores left shared from before** (`releaseGuest`, every pull): the guest's copy of a world
  goes from the guest store when it is provably on this account — pushed or taken (`pushed > 0`), not
  changed since (`local <= pushed`), the account holding that version or later — for every unit of
  that world, so a quest the guest went on with keeps its world. Classic worlds (id = a language) stay,
  since every account has one by that id. Nothing is deleted that the account does not hold. The worlds
  guests made before the split and that a sign-in pushed stay on the account; they cannot be told apart.

**The library** (`worldSave.ts`, `library` in `rpg-worlds`, 60 worlds at most):
- It holds every invented world played here or on the account, newest played first. `saveWorld`
  and `playedWorld` order it.
- *My worlds* (`WorldLibrary.tsx`, from the sheet behind ⋯) is a grid of cards, each the world's
  picture (`landmarkModel.image`, else its sky-to-ground gradient) and its name, nothing more (owner,
  10 Nov 2026: "only the title and the picture, without the description"). No pitch, no quest count,
  no date; the current world has a white border, and the bin sits on the picture's corner.
- Tapping a card resumes its quest in progress (from here or the account, `accountSaves`) when it
  has one, else starts a new quest there. Either one first makes
  the world current, switching the game's language if it is the other one (`openingRef` waits for
  that render).
- `resume` now finds a save's world in the library rather than falling back to the classic one,
  because the newest save need not be in the current world.

**Eviction**:
- This browser keeps the atlas and the save of the classic and current worlds, plus the
  `LOCAL_WORLDS` (6) played most recently. While signed in it also keeps any unit the account has
  not got yet (`unsafeToDrop`).
- Other worlds keep only their bible and chronicle here. A pull brings back their library entry and
  chronicle but not the rest; `fetchWorld` takes the atlas and save when the world is picked.
- A push of a world whose atlas is not here merges and never blanks the account's atlas.

## The trash

Owner, 1 Nov 2026: "a soft delete of worlds, they clutter my main profile and the lab; my profile
clean of worlds and characters, the lab from a clean slate, its history too; a trash in the menu
with the deleted worlds, but not in the main menu".

- **A world in the trash is its library entry with `deleted` set** (`trashWorld` in `worldSave.ts`),
  and nothing else changes: its atlas, chronicle and quest stay, here and on the account, and every
  asset it paid for stays in the `-rpg` bucket, so the generation cache still answers for it. The flag
  rides in the world's own unit, so the other devices hear of it at their next pull.
- Out of the trash means out of `libraryWorlds()` (the library and the menu's *My worlds*),
  `loadWorld`/`currentIds` (a trashed current world leaves its language with **no** current world,
  so the menu offers *New world*), Continue (`loadGame(isTrashed)`), and the model lab
  (`loadWorlds.ts` skips it, so its people go with it). `writeLibraryEntry` drops a world trashed
  elsewhere from `current`; `writeCurrent` takes the account's state whole and skips trashed ids.
- `trimmed` puts trashed entries last, so a full library forgets the trash before what is played.
- **Restore** removes `deleted` and sets `restored`; playing it again (`saveWorld`) keeps `restored`.
- **The classic world has no library entry to flag**, so `trashClassic` moves its chronicle, atlas and
  quest to a copy under `<lang>-old-<ts>` with `classicOf` (a trashed entry, never in the library),
  and leaves the classic world with an empty chronicle and an **empty** atlas, not a missing one
  (a push leaves a missing atlas as the account has it). Restoring the copy merges it back
  (chronicle by `at`+title, `addToAtlas`, the quest if the classic world has none) and marks it `merged`.
- **Where it is**: Settings (*🗑 Kosz · …*) and the foot of *My worlds*, each world there with *Move to
  trash*; never the main menu (`WorldTrash.tsx`, `menu === 'trash'`).
- **The clean slate** (`sweepToTrash`): every invented world played before `at` to the trash, plus
  the classic copy per language, and the classic world dropped as current. A world with `restored`
  is skipped, so a sweep that reaches a second device after a restore does not throw it away again.
  It is asked for the whole account by `users/{uid}/rpgState/cleanSlate` `{ at }`: every `pull`
  reads it and sweeps once per browser (`rpg-clean-slate` in localStorage holds the `at` swept). The
  trash's *Move every world to the trash* writes it (`cleanSlate` in `cloud.ts`). The owner's account
  got one on 1 Nov 2026.
- **The lab's trash** (`labStore.ts`): a model is `deleted` on its `LabVariant`, a person (the lab's
  own or the game's) is in `trashed` by source id; 🗑 by each person, *Do kosza* on each model, and a
  folded *Kosz (n)* under the people with Restore. `sweepLab` applies the same clean slate to the lab
  once per browser (`swept`), since the lab lives in this browser only: every own person and every
  model made before `at`; the redrawn pictures stay, a cache. `labSpent` leaves the trash out.
- **A full localStorage keeps nothing, and says so** (`utils/rpg/storage.ts`). The first evening
  of the trash, the phone had pushed everything (the new world, 19 worlds in the trash) and the
  account's data synced fine into an empty browser, yet the computer showed none of it: every write
  of the game's memory went through a bare `catch {}`, so a store that refused writes made the sync
  "take" the account's copy into nothing. Every write of `rpg-worlds`, `rpg-atlas`, `rpg-saves`,
  `rpg-chronicle`, `rpg-sync` and `rpg-model-lab` now goes through `rpgSet`: on a quota error it
  gives back what the game can get again (the saves' console transcripts, and the atlas and quest
  of trashed worlds the account holds, `makeRoom`) and tries once more; failing that it reports
  `rpg.storage.write.failed` to Sentry once per key per page load with the biggest keys on the
  origin, and the menu says the storage is full and what fills it.

## Language

Any language (owner, 9 Nov 2026: "user language should be guessed, defaulting to English, and the
page should autotranslate to that language and it should be persisted; the user should be able to
change language in the main menu to any language, persisted in the browser and in the account").
`utils/rpg/language.ts` holds the list (`LANGUAGES`, ~80 ISO 639 primary subtags — `pt-BR` is `pt`,
`no` is `nb` — each with its own name for the menu, written out because a browser's Intl data may
lack it and answer in the browser's language). `Lang` is now any of them, not `'en' | 'pl'`.

- **Where a visit starts** (`startingLang`): what this browser chose (`rpg-lang`, `{lang, at}`), else
  the language of a quest left half way, else `/pl/` when that is the page, else the first of
  `navigator.languages` on the list, else English. A saved quest no longer switches the language on
  load; it is offered when it is in the game's language.
- **The choice**: *Language* on the main menu (and the same picker in Settings), a `<select>` of
  every language by its own name, with a one-tap way back to the browser's language. Opening a world
  of another language from the library counts as a choice.
- **On the account**: `users/{uid}/rpgState/lang` `{lang, at}` (`langSync.ts`). At sign-in the later
  of the two choices wins; a browser that never chose takes the account's.
- **What the model writes is in the language** — the world, the quest, the lines, the intro, the
  proposals, a free line: every prompt names it by `languageName` ("German"), and a voice design
  starts "Native German.". ElevenLabs gets a `language_code` only for the 32 languages Flash v2.5
  takes one for (`elevenLanguage` in `audioTags.ts`); for any other it detects the language from the
  text rather than refuse the code. The library voice search asks in the language (`no` for `nb`).
- **What is hand-written is English unless it is Polish** (`base`): the hand-written quest, the
  classic world, the prologue, the stage directions' asides, the persona names, the word picker.
- **The interface is translated on the server, once per language** (`utils/rpg/uiTranslate.ts`,
  `functions/src/rpg/ui.ts`): `{kind:'ui', lang}` on rpgDemo, on the server's Google key, cached in
  `rpgUi/{lang}` (Admin SDK only) with the English each string came from, so a deploy that changes
  some English re-translates only those. The browser sends a language and nothing else — the server
  translates its own copy of `translations.en` — so the endpoint cannot translate arbitrary text,
  and its whole cost is one ~16k-character translation per language on the list, which is why it
  is outside the demo's budget. The browser keeps it in `rpg-ui-<lang>` and shows English until it
  arrives (the menu says it is translating). `utils/rpg/translations.ts` (moved from `components/Rpg/`, which re-exports it, because only `utils/rpg` has the tsconfig the functions' CI can read) stays the source: a string or a
  record's entry is translated as it is, a function as its template with `{0}`, `{1}`… for its
  arguments; a function whose words depend on an argument reads them off the table through `this`
  (`aiQuest`, `demoClosed`, `fundsWhat`, `exoticBand`), and one that cannot be templated (`devRigs`,
  `wishSummary`) stays English. Plurals take the translation's one form ("1 Welten"), the price of
  not asking for every form. `translations.ts` imports no module that touches `import.meta.env`,
  because the functions compile it.
- Not translated: the admin panel and the model lab (owner tools, English/Polish by page), and the
  sign-in and account pages, which are the site's own i18n.

## Voice

**Gemini Flash-Lite TTS speaks by default, Flash and ElevenLabs are choices, and one switch moves every
voice** (owner, 27 Nov 2026: "switch to Gemini Flash, keep the setting in Settings, but Gemini Flash the
default"; 28 Nov: "the demo and the intro on that key too, the switch changes which provider is used for
everything", "and Gemini Flash-Lite the default"). After the ElevenLabs recount that
day (`VOICE_PRICES` in `cost.ts`) a quest's lines were ~$0.91 on the Creator credits and ~$0.40 on the
API pricing from 17 Dec, against ~$0.11 on `gemini-3.8-flash-tts` ($0.50 text / $9 audio per 1M tokens) and ~$0.07 on
`gemini-3.8-flash-lite-tts` ($6 audio), both doubling on 1 Jan 2027; ~1.7 audio tokens a character, ~25 a
second. `VoiceEngine` is `gemini-lite` | `gemini` | `elevenlabs` (`geminiModelOf`, `isGemini`). `utils/rpg/geminiVoice.ts`
is the engine:
- **Who speaks** (`Rpg.tsx`, `speakingEngine`): the engine picked in *Voice*, Settings → Story
  (localStorage `rpg-voice-engine`, absent = Flash-Lite), when a key for its provider exists — the
  reader's own, the account's on diesel, or the owner's on the demo (`RpgDemoStatus.voiceEngines`) —
  else whichever provider has one. The row is always drawn (an engine with no key is a disabled option,
  the whole select disabled with no Gemini) so nothing under it moves when the keys answer.
  `setVoiceEngine` tells `voice.ts`, with the reader's ElevenLabs key as a fallback for a line Gemini
  would not speak.
- **The demo** sends `engine` with each clip (`demoFetch`); `rpgDemo` speaks it on the owner's Google key
  (`geminiClip` in `functions/src/rpg/handler.ts`), reserved at `geminiClipUsage`'s generous guess, settled
  at the answer's usage, logged as a `google` request, answered as WAV with `x-demo-model`/`x-demo-cost`.
  No `engine` (a page from before) is the default; ElevenLabs only when asked for or the only key.
  `geminiVoice.ts` is in the functions' tsconfig and `firebase-deploy.yml`'s paths for it.
- **The intro** takes `engine` too: on Gemini its narrator is `Sadaltager` (`GEMINI_NARRATOR_VOICE`), each
  frame and the prologue a whole clip (no streaming endpoint), two at a time as before.
- **The request** (`geminiSpeechRequest`): `generateContent` through the gateway like any Google call,
  `responseModalities: ['AUDIO']`, a prebuilt voice by name. The 3.8 TTS models refuse a
  `systemInstruction` (400) and read style prose aloud, so the manner goes in as bracket tags: the
  character's `Emotion:` from their voice description (`mannerTag`) in front of the line's own tags,
  which Gemini acts as v4 does.
- **The voice** (`geminiVoiceFor`): the hero Orus; a character one of Gemini's prebuilt voices by gender
  and age, picked by a hash of their name, so the same person always sounds the same. No designed voice,
  no warm-up (`warmVoices` returns at once), no prefetch of the voice lists.
  **Pulcherrima is out of the women's list** (owner, 30 Nov 2026: "Urszula got a man's voice"):
  Google lists it as female, but on Urszula's line (`rpgWorlds/wmx3n0bjq0` on korczak-rpg, `gender:
  female`, `age: middle_aged`, voice "Female, 40s") it measured a median pitch of 129 Hz, under
  Charon's 139, against 154–200 Hz for the eleven other female voices tried. The data was right; the
  voice was not. It had 3 of the 24 women on everyrpg (Vrena, Kluczowa, Urszula), and no character's
  `gender` disagreed with their voice description. Its slot in `middle_aged` holds Gacrux, so the
  hash gives everyone else the voice they had; a test pins the women's voices to ones heard as a woman's.
- **The answer**: the docs describe raw 16-bit PCM (`audio/L16;rate=24000`); on 27 Nov 2026 the model
  answered `audio/wav` with the header on. `clipBlob` takes either, by the bytes.
- **Priced by tokens**: `PER_MILLION`/`PRICE_CHANGES` rows for both TTS models, the console's voice row
  `gemini-3.8-flash-tts · <name>` with $ from usage (credits 0), diesel's reservation for a `-tts` body
  (`wallet.ts`), an empty Google balance billed to `google` (`funds.ts`), the quest's diesel estimate by
  engine (`questVoiceUsd` in `diesel.ts`), and the price list's rows. The clip cache is keyed by engine.

The rest of this section is the ElevenLabs engine.

Both sides of a conversation speak through ElevenLabs (`utils/rpg/voice.ts`, `eleven_flash_v2_5`,
`eleven_v4` for a line with an audio tag — *Audio tags* below)
when the store holds an ElevenLabs key: the option the hunter picks in Brian's voice, then the
answer in **the character's own voice**.

**A voice made for each character** (owner, 21 Oct 2026: "the randomly picked voices aren't good
enough; generated voices to fit each character… don't worry about the 30 slots, rotate the oldest").
The model writes each npc's and witness's `voice`: English, in the shape ElevenLabs' Voice Design
guide asks for ("Native Polish. Male, early 20s. Persona: … Emotion: …", then timbre and pace).
On the reader's own key `utils/rpg/voiceDesign.ts` designs it (`/v1/text-to-voice/design`,
`eleven_multilingual_ttv_v2`, previewing the character's own first lines) and saves the first
preview as `rpg · <world id> · <name>` (`/v1/text-to-voice`), when the beat that brings them in
arrives (`warmVoices`), so the hunter's walk covers the wait. **The account is the registry**: the
voice is found again by that name from any browser; `rpg-designed-voices` only caches ids. Before a
save, the game's own voices beyond `KEEP` (24) are deleted oldest first, and a save refused as full
deletes one more; nothing not named `rpg · ` is touched. A design is charged for its preview text
(about a credit a character; logged in the console as a voice request) and a save is one of the
month's voice operations (95 on Creator). A refusal that will hold all session (401/402/403, quota,
operations spent) turns design off and every character falls back to the library pick below; a
designed voice that TTS no longer finds (rotated out) is designed again. **The demo stays on library
voices**: designing there would spend the owner's slots and monthly operations on strangers.
Untested against the live API at the time of writing — the shapes are from ElevenLabs' reference;
the console shows the design request and its error if one comes.

**Studio quality, always** (owner, 27 Oct 2026: the npcs "sometimes sound as if over a phone, with
odd effects; only the hero's voice has studio quality"). The hero is a premade voice recorded in a
studio; the npcs were whatever the description or the library gave. ElevenLabs' Voice Design guide:
a description without a quality phrase varies, "Studio quality" / "perfect audio quality" pushes it
clean, and FX words — phone, radio, tape, echo, reverb — degrade it (that is how lo-fi is asked for
on purpose). So `description()` cuts any clause or simile about the medium, whatever the model or an
old save wrote, and ends every description with *Studio-quality recording, perfect audio quality.*;
the prompt also tells the model not to write one. Voices designed before are not reused: the name
gained a ` · hq` suffix (`rpg · <world> · <name> · hq`) and the id cache became
`rpg-designed-voices-hq`, so each character is designed once more and the old voices rotate out
under `KEEP`. Every clip is now `mp3_44100_128` (was 64 kbps; the same credits).

The same `voice` is the manner the lines are written in (*THEY ARE CHARACTERS, NOT NARRATORS* in
the prompt: like people in a play or a film, not a book's narrator: half-sentences, dodging,
lying, their own sayings, the npc and the witness never alike), and it is told back to the model
with each returning character's name so they keep it (`demoLimits.ts` passes it through too).

**The library pick, the fallback** (owner, Oct 2026: "ElevenLabs has far more ready
voices; pick by characteristics or tags, else at random"). The model writes each character's
`age` (`young`, `middle_aged`, `old`) beside their gender, and `utils/rpg/voicePick.ts` searches
the Voice Library (`/v1/shared-voices`, the 30 most used) for that gender and age in the game's
language, falling back to gender alone — first among the voices ElevenLabs tags `high_quality`
(`category=high_quality`; the library is mostly community clones on whatever microphone their owner
had, which is where the phone-like npcs came from), then over the whole library when those have
nothing usable, so `voiceQueries` is sixteen searches, not eight. The function's week-long cache is
refreshed when a search is missing from it, and an empty answer counts as an answer in the
browser, so a Polish search with no clean voice is not asked again with the reader's key. The character's name hashes to one of them, so a
character keeps their voice across lines, quests and reloads. Only voices at the ordinary rate are
taken (`rate` 1, no `fiat_rate`), because the cost console and the demo's reservations price every
clip at it. A key that may not use the library (401/402/403 — a free plan cannot through the API)
falls back to the premade George or Rachel for the rest of the session; any other refusal falls
back for that line. Compiled into the demo function too, so the demo picks the same voices.

**No line waits for a search.** A filtered `/v1/shared-voices` search takes 8–14 s; the clip itself
about 1 s (measured on the demo, Oct 2026: a character's first line 13.7 s and 9.0 s, the next one
of the same gender and age 1.2 s). Searching on a character's first line made every new kind of
voice open with that wait. So the function runs all eight searches of a language at once
(`voiceQueries`: each gender with each age, and each gender alone), keeps them in Firestore
`rpgVoices/{lang}` for a week (an hour in memory), and answers `{kind: 'voices', lang}` with them,
cut to the usable ids. The game asks for them when voice is on with the reader's own key
(`prefetchVoices`), stores them in `rpg-voice-lists` (a day), and searches with that key only for
what they did not cover. The demo voice picks on the function's side from the same cache. A search
costs no credits, and the week bounds how often the owner's key makes eight of them.

**How long a line waits for its voice is measured** (owner, 10 Nov 2026; `utils/rpg/voiceLag.ts`).
`speakLines` reports each line's moments (`LineTiming`: asked, clip in hand, the line before it
ended, `play()`, the element's `playing`), and `measureVoice` in `Rpg.tsx` turns a character's line
into `lagMs` (text on screen → sound; a line held behind the hero's was shown when it started),
`fetchMs`, `startMs` and `afterHeroMs` (the silence after the hero's picked or typed line), with
whether the clip was already asked for. In the `~` console: under each character's line in
*Dialogue* (`🔊 0.3 s po tekście · ⏸ 0.4 s`) and the session's median and p90 in *Performance*.
Sentry Logs `rpg.voice.lag` carries the same numbers, `after` (`pick`/`free`/`none`), `cached`
and the line's length — never its words.

**Nor for a cold voice.** The search was half of it. ElevenLabs is also slow the first time an
account speaks with a library voice: 11–17 s for that clip, then ~1 s for every later one whatever
the text, and a voice used the day before was still quick (measured on the demo, Oct 2026). So
`setupBeat` calls `warmVoices` for the giver and the witness: each speaks one character (`.`, a
fraction of a credit, logged in the console like any clip) while the hunter walks over, and their
first real line comes at the ordinary speed. The names warmed are kept in `rpg-voice-warm`.
Library voices take no custom voice slots (ElevenLabs, *How many voice slots*), so warming adds
nothing the account can run out of.

**The premade voices end on 31 Dec 2026** (ElevenLabs, *What are Default voices?*: they expire
and are only available to accounts created before March 2026). That is the fallback and the
hunter's Brian; the replacements ElevenLabs suggests are library voices (Brian → *Sawyer -
Midnight Storyteller*, George → *Eldrin - Crisp British Baritone*), so before then the hunter
needs a library voice id and the fallback becomes silence or another library pick.

`speakLines` requests every clip at once and plays them in order, so the answer is ready when the question ends; a newer choice stops the
queue. **Each line is
spoken once per quest** (`spokenRef`, keyed by voice and text, cleared when a
new quest loads) — at the owner's request, so going back to a menu does not read its greeting
again. One audio element primed inside the Start click (the iOS unlock, see `backseat.md`), clips
cached by text, a 🔊 button to mute. A failed clip is a toast and the line stays readable; it never
blocks the dialogue.

**The answer appears when its speaker starts talking** (owner, Oct 2026). While the hunter's chosen
line is read, the dialogue stays as it was with that option lit and the rest greyed and disabled
(`held` in `Rpg.tsx`); `speakLines`' `onStart` releases it as the answer's clip begins, and its end
or failure releases it too. Without a voice, or for a line already spoken, nothing is held.

**Options say what they are**: a decision (`kind: 'plot'`) is bold and amber with a `➤` before
it; a question (`ask`: story parts, small talk, clue questions, the witness's) is greyed and
italic with a `✓` after it once asked in this quest, and can still be asked; goodbye and back are
plain. The glyphs are there because the owner plays on a phone set to black and white: **nothing
in this game may be told apart by colour alone.**

**Audio tags: v4 for a tagged line, Flash for the rest** (owner, 29 Oct 2026: "ElevenLabs supports
things like [cough], maybe we talk to it wrong?"). We did. The model had started writing sounds as
Polish stage directions, "[Kaszel].", "(Kaszle pyłem)", "(Kliknięcie językiem)" (the quest in
`rpgSaves/wmvsih7dt0`, beat 1, Magister Elara and Siostra Mirabella), and they went to Flash as they
were. **Flash has no audio tags**: it read "Kaszel" out as a word, and the dialogue showed the
brackets. Only v3 and v4 act a tag, and they are told in English. `utils/rpg/audioTags.ts` now:

- The prompt offers a fixed list of English tags in square brackets (`TAGS`: `[coughs]`, `[sighs]`,
  `[whispers]`…), one or two a line, and round brackets only for one short gesture (since 1 Dec 2026,
  *A conversation, not a briefing*: shown in italics by `gestures`, never spoken); the `voice` it writes may not
  describe sounds that are not the voice (Mirabella's "clicking tongue sound between sentences" is
  where her "(Kliknięcie językiem)" came from).
- `directions` splits a line. A known tag, or an old save's Polish one by `ALIASES`, is **spoken**
  as its English tag. Any other `[…]` or `(…)` is a stage direction: never spoken, on any model —
  "(Cyriak freezes as a living statue…)" in Cyriak's voice was worse than silence.
- **The player never reads a tag** (owner, 9 Nov 2026: "nie pokazywać w ogóle tych efektów w
  tekście"). The dialogue and the choices show `shownText`, which leaves out *every* bracket, a known
  tag or not. That is deliberate: the game speaks any language, and a model that writes "[hustet]" or
  "[咳]" instead of "[coughs]" must not need a word list to stay off the page. The dev console still
  logs the raw line. Until then a tag showed as a small italic aside in the game's language.
- **No `[snorts]`** (owner, 9 Nov 2026: it sounded strange on v4). It is out of `TAGS` and its
  aliases, so the prompt never offers it and an old save's snort is a plain direction: dropped.
- `voicing` sends a line to `eleven_v4` **only when it has a tag to act**; everything else stays on
  Flash. v4 is served through **Text to Dialogue** (`/v1/text-to-dialogue`, one input), not the TTS
  endpoint, with stability 0.5. It costs **a credit a character, twice Flash** (`voiceCreditsPerChar`,
  $0.08 against $0.04 per 1k on the API price list), and the console labels each clip with the model
  that spoke it and its credits at that rate. **It is not a small part of the bill**: on the ledger
  (11–25 Nov 2026) tagged lines were ~40% of a quest's characters and 50–65% of its voice credits,
  since the prompt offers one or two tags a line; every line on v4 would be double again and slower.
- **v4 refusing is not fatal**: any 4xx but a 429 from v4 sends the same line to Flash without its
  tags and keeps tags off for the session (`tagsOff`); the demo does the same per clip, settles at
  Flash's price and says which model spoke in `x-demo-model`.
- Untested against the live API at the time of writing (the session could not read the key): the
  request shape is ElevenLabs' reference. If tagged lines go silent or fall back every time, the
  console's voice entry carries v4's status in its label.

## Music

Owner, 30 Oct 2026: "a generated soundtrack in ElevenLabs — music only for now, fitted to the
world's climate and the RPG". `utils/rpg/music.ts`, on the reader's **own** ElevenLabs key only:
the demo never composes, since a track costs ~25 times a line of dialogue and would come off the
owner's credits for strangers. No sound effects yet.

- **What is asked for**: the world's `music` line — genesis writes it in English beside the
  landmark and the terrain (≤25 words: genre, instruments, tempo, era, feel; no artist or franchise
  names, which ElevenLabs refuses) — then the same rules for every track (`MUSIC_RULES` in
  `musicLibrary.ts`): instrumental, under dialogue, no drops, no fade-out, a loop that ends as it
  began. A world from before the line is described from its look in English (weather, water, flora,
  time of day) and its tone, tech and climate as written (`worldMusic`). The Willowlands have a line
  of their own (dark folk, hurdy-gurdy). **No quest tone any more** (owner, 27 Nov 2026: "compose music
  once per world, a bit shorter"): until then each world had up to four tracks, one per tone
  (`TONE_MUSIC`, gone).
- **`POST /v1/music/stream`**, `music_v2_5`, `force_instrumental`, `music_length_ms` 90 000
  (`MUSIC_MS`; 120 000 until 27 Nov 2026), mp3 at 128 kb/s (48 kHz for v2 models, 44.1 for v1:
  `musicFormat`), so the bytes say how many seconds have come. Streamed rather than one silent
  request (the first build used `/v1/music` at 44.1 kHz and failed on the owner's phone the first day,
  reason unseen). Any 4xx but 401 and 429 from v2.5 asks `music_v1` instead and stays on it for the
  session, v2.5's reason kept in the console row. CORS answers `*` (checked 30 Oct 2026).
- **Once per world, in this browser**: the bytes in the Cache API (`rpg-music`, keyed by world). Nothing
  waits for a track: the quest starts in silence and the music fades in when it comes.
- **The library before composing** (owner, same day: "search the bucket before composing — a threshold
  where the music is good enough for the world and we take it from the library, else compose and add it
  to the library"). `utils/rpg/musicLibrary.ts` is the shared half, `functions/src/rpg/musicLibrary.ts`
  the gateway's:
  - **Find**: a signed-in page asks `POST /music/find` with the prompt and the world before composing.
    The gateway answers the world's own track if it was given one (`rpgMusicWorlds/{uid}_{world}`), else
    embeds the world line (`musicQueryOf` takes the rules back off; `gemini-embedding-2`,
    `SEMANTIC_SIMILARITY`, 768 dimensions, on the server's Google key, `musicFind` 200 a day per account)
    and scans `rpgMusicLibrary` for the closest cosine. At or over the threshold it is a hit: given to the
    world (so every device gets the same one) and fetched from the bucket at $0. Under it, or signed out,
    or anything failing, the page composes as before. The console has a `music · library` row either way
    with the closest score, the threshold and the track's own line, which is what to tune by.
  - **The threshold** is `rpgMusic/config.threshold`, default **0.88** (`MUSIC_MATCH_DEFAULT`), read
    every five minutes. Measured on twelve made-up world lines (27 Nov 2026): the same world said twice
    0.94–0.95, the same genre in another place (dark slavic folk in misty marshes / dark medieval folk in
    a cold northern forest) 0.89, a neighbouring genre (that / cosy Celtic folk) 0.85, the rest
    0.68–0.80. `gemini-embedding-001` spread the same pairs over 0.76–0.95, so it separated less.
  - **Add**: `keepAudio` in `assets.ts` puts a kept score in the library, embedded, before the answer
    ends, when the **server's keys** paid (`diesel`) or an **admin's own key** did. A reader's own
    ElevenLabs key composed for them: kept on their account, never handed to strangers. Each track has
    `uses`, `sourceUid`, `world` and its line; the bytes stay where the asset store put them
    (`users/{uid}/rpg/{assetId}/music.mp3`, a download-token URL). A linear scan, not a vector index:
    a few hundred tracks at most for a long while.
  - The library is per project, like everything else: everyrpg's (`korczak-rpg`) and korczak.xyz's
    are separate.
- **What it costs**: ~900 credits a minute (ElevenLabs' pricing page, Oct 2026; $0.15 a minute on
  the API list), so **~1,350 credits a track, ≈ $0.10 on the owner's Creator rate**, once per world and
  nothing for a library hit (`diesel.ts` prices it into the world, not each quest), or the
  response's `character-cost` where the browser may read it (`musicCredits`).
- **Played through Web Audio, not `<audio>`**: iOS ignores `volume` on a media element, so the
  score could not sit under the voices. One `AudioContext`, resumed inside every click that primes
  the voice (`primeMusic`); two buffer sources crossfading 4 s at each pass, so the seam is never
  heard; a master gain at 0.32 that ducks to 0.12 while a dialogue is open (`duckMusic`); suspended
  while the page is hidden. A new tone or world fades the old track out under the new one.
- **🎵 switches it** (`🎵✕` off, never told by colour), left of 🔊 and `~` (at the top on a phone),
  kept in localStorage `rpg-music`. Off composes nothing.
- **It shows where it is** (owner, 30 Oct 2026, after the first failure: "it should be in the loading
  bar, or have its own bar where the note is, and a retry"). `musicState` in `music.ts` is a small
  store: `🎵⏳` with a strip under it filling as the seconds stream in, `🎵` playing, `🎵↻` failed —
  tapped, it composes again (a failure is never kept, `musicTry` in `Rpg.tsx`). The start's progress
  has a **Muzyka (ElevenLabs)** row (task kind `music`, on its own line like the ground, queued
  after the world while one is invented; usual time 60 s in `rpg-typical`). The toast says
  ElevenLabs' own reason (`musicError`: status and `detail.message`), so a key without the music
  permission or a plan without the Music API says so. A track that came but would not decode is
  dropped from the cache too.
- **In the console** as kind `music` (`devlog.ts`), shown without the ElevenLabs checkbox: `♪ music
  (tone)`, the model (with v2.5's status if it fell back), the prompt, the time it took, the error,
  seconds and credits. The Koszty tab and the closing screen have **ElevenLabs muzyka** on its own
  line, apart from the voices (`Spend.musicSeconds`, `musicCredits`, `musicCost`, in the autosave
  like the rest), and it counts in the total and in today's spend. A failure is a toast and a
  `rpg.music.failed` breadcrumb; the game goes on without music.

## On a phone

Owner, Oct 2026: "make it play well on a smartphone, an iPhone SE 3 above all — a small screen,
and I have a black-and-white display set". Decided once per page, by a coarse primary pointer
(`touch` in `Rpg.tsx`), not by width: a narrow desktop window keeps the keys and the mouse.

- **The controls** (`TouchControls.tsx`): a stick under the left thumb (camera-relative like WASD,
  `RpgScene.setStick`; pushed to its rim it runs, as Shift does), a finger dragged anywhere else on
  the canvas turns the camera (pointer events on the canvas, `touch-action: none`), and under the
  right thumb `⚔ Cios` with `⇧ Skok` beside it, `👁 Zmysły` above, and, only while something is in
  reach, a larger light button saying what E would do (talk, examine, pick up). Pointer lock is
  never asked for on a phone.
- **The jump** (`RpgScene.jump`, Space or `⇧`) is **off by default** (owner, 30 Oct 2026: "make
  jumping a toggle in the settings, off by default"): *Jumping* in the settings, `rpg-jump` = `'1'`
  in localStorage, `RpgScene.setJumping`. Off, Space does nothing, the `⇧` button is not drawn and
  the controls list leaves it out. On: only from the ground, up at 6 m/s against 20 m/s²,
  ~0.9 m and ~0.6 s in the air; the ground is flat at 0, so no terrain is consulted. `Jump_Start`
  is squeezed into 0.45 s (its own 1.3 s is mostly the air pose settling), `Jump_Loop` holds until
  the feet touch, and `Jump_Land` plays only when landing standing still: landing on the move runs
  straight on, since a crouch there reads as sliding. A dialogue opened in the air lands the hero
  first (`setPaused`). Obstacles still block in the air: it is a hop, not a way over fences.
- **The whole screen while playing** (`rpg-immersive`: fixed, `100dvh`, the page's scroll locked).
  iOS has no Fullscreen API for anything but video, so the ⛶ button is hidden there.
- **☰ Menu is the way out, on every device** (owner, 24 Nov 2026, a friend's first session on a
  desktop: finished a quest, found no way to end it, closed the tab — the `✕` that went back to the
  intro existed only on a phone). Top left while playing: `☰ Menu` with its word on a desktop (the HP
  bar beside it), the old ✕'s square with ☰ on a phone. It, or Escape with nothing else open (the first
  Escape under pointer lock only frees the mouse; the hint says `Esc: menu`), opens the pause menu
  (`pauseOpen`, the sign-out confirmation's panel): the world pauses, *Back to the game* first and
  white, *Exit to the main menu* calls `leave` — the quest autosaved and offered as Continue behind ⋯.
  The ending screen has *Finish and go to the main menu* under New quest / New world, since before
  it the only buttons there started more play.
  It starts **under** the status bar, not behind it: iOS Safari lays its own blurred gradient over
  whatever sits up there and keeps those taps for itself (owner, Oct 2026: the console's tabs and
  the top dialogue choices unclickable under the clock). The strip above (`.safe-top-band`) is painted black while
  playing, page background included, since Safari tints that blur from both. Inside the container
  `--safe-top` is zeroed, the offset having been paid once by the container itself.
- **The console and the dialogue share the height** (`rpg-dev-open`): the console is on top, so a
  dialogue running up under it hid choices that could not be pressed. With it open the dialogue
  scrolls in what is left (on a phone, console 40 %, dialogue 60 %).
- **The intro** sits under the site's navbar in a box as tall as the screen leaves, scrolling
  inside, with Start first rather than last. The keyboard help becomes three lines about thumbs.
- **The journal is a panel**, not bare shadowed text: on iOS Safari bare text over the WebGL
  canvas left ghosts of its old lines when it changed (owner's screenshot, Oct 2026: "Losy się
  ważą" over "Porozmawiaj", two clue counts stacked). Its own background and `translateZ(0)` are
  the fix; do not take either off to make it look lighter. The `✕`, `🔊` and `~` are one style,
  square, brown-bordered.
- **The corner holds the objective and nothing else** (owner, Oct 2026, an iPhone screenshot: title,
  objective, place, clue count and three past decisions covered a third of the screen — "leave
  only the current objective, move the history deeper"). At most three lines of it, two in
  landscape. Everything else — the quest's title, the place, the traces examined, every decision
  with its consequence — is in the **quest journal**, opened by tapping the objective or with `J`;
  the world pauses while it is open and the touch controls step aside.
- **Small screens** (`max-width` or `max-height` 480 px): the dialogue is a sheet along the bottom,
  full width, scrolling, with 44 px rows; the journal, HP bar and headings shrink; the small
  buttons (🔊, `~`) move to the top, the bottom corners being the thumbs'. Landscape (375 px tall)
  shrinks the stick and buttons and clamps the objective to two lines.

**It installs** (owner, Oct 2026: "it should be a PWA too"): `pwa="rpg"` on both pages, scope
`/apps/rpg`, *Every RPG* under a sword-on-glass icon, a precache tier of its code
(see `pwa.md`). Installed, Safari's bars are gone and immersive mode really is the whole screen;
every inset is read through the site's `--safe-*` properties, so the notch and home bar can be
faked from a desktop console. Offline, an install that has been played once runs the
hand-written quest with every model in place.

Tested in Playwright's `iPhone SE (3rd gen)` profile, both orientations, driving the stick and the
look with CDP touch events; the swiftshader renderer there is slow, so walking covers less ground
per second than on a phone.

## What a frame costs

Owner, Oct 2026: "I have the feeling the fps dropped; an fps counter so I can measure what it
seems, logs to diagnose it". Three things, all in `components/Rpg/frames.ts`:

- **The console's Performance tab** (`~`): fps, the median and 95th-percentile frame, the script's
  share of it (the rest is the GPU), draw calls, triangles (both include the shadow pass), the
  canvas in device pixels, and how many places the world holds. Its switches turn off the shadow,
  the weather or lower the resolution, so which of them a frame is spending on is found on the
  phone itself; kept in `rpg-quality`. **The FPS badge** is the same in one line over the game
  (`rpg-fps-badge`).
- **`rpg.frames` to Sentry** (`recordMeasurement`, Sentry Logs, project `korczak-xyz`): one record
  per minute of play, with the share of frames under 30 and under 20 fps, the worst frame, draw
  calls, triangles, places, resolution and the switches. Numbers only.

**What was found** (measured in the frame loop, Oct 2026): 3 M triangles a frame standing in the
village, whichever way the camera looked. The scattered trees and ground cover were one instanced
mesh per kind over the whole map, and three culls an instanced mesh as one thing, so all 400 trees
and 3,000 tufts were drawn every frame, and the trees again for the shadow. Now each kind is
planted per 48 m square (`CELL` in `RpgScene.ts`), so the camera and the shadow camera skip what
they cannot see, and `cullFar` switches off squares and earlier quests' places beyond the fog:
0.55–0.9 M triangles, in the village and in a world of seven places. The five houses were ~250 kit
pieces, each a draw and another for the shadow; `mergeStatic` (`world.ts`) makes them 7 meshes,
one per material (the kit's positions are quantised integers: convert to floats *before* moving
them, or every piece collapses into its own little box, which is what the first attempt did).
Draw calls ended about where they were (110–180 a frame in the village).

What is still expensive, for the next time: the places' own props are separate meshes with the
kit's heavy trees (a forest place 140 k triangles, a swamp 100 k); a 2048 PCF-soft shadow map; and
the device's pixel ratio up to 2 with antialiasing, which on a phone is most of the pixels drawn.

## Everything the game waits for is on screen

The game is in active development and the owner wants to watch it work (Oct 2026: "show the
tokens streaming, show the errors, the cost of the quest, the total time"). So:

- **`~` opens the developer console** (`components/Rpg/DevConsole.tsx`, also the `~` button):
  every model request of this quest with the model asked and the one that answered
  (`modelVersion` — the `-latest` aliases resolve, e.g. `gemini-flash-latest` was `gemini-3.8-flash`
  in Oct 2026), status, time, time to first byte, the last lines of its thoughts and of its answer
  as they stream, its error, tokens and cost; the ElevenLabs clips behind a checkbox (the music
  is always shown, *Music* above). The sitting's
  totals are the **Koszty** tab (owner, 28 Oct 2026: the strip along the bottom "grew too big"),
  its running total and error count printed on the tab itself so they stay in sight from any other
  tab. **⛶ puts the console over the whole screen** (Escape or ▭ goes back, remembered in
  `rpg-dev-full`): CSS, `position: fixed` under the status bar, not the Fullscreen API, which
  iPhone Safari offers to a `<video>` only. Its **Dialogi** tab is the quest as a script (owner, Oct 2026: "the
  whole history of spoken lines, I'm working out whether the narration and dialogue hold
  together"): each step's title and objective, every character's line, the hunter's questions and
  decisions (⚑), and the clues read, in order. `utils/rpg/transcript.ts` records it — choices with
  a `kind` only, so "Back" and "Goodbye" stay out, and a line shown again in the same beat once.
  It rides in the autosave, so Continue keeps it; a new quest clears it.
  Under each step's lines the tab lists **every decision that step offered** (owner, 28 Oct 2026:
  "I want to see the dialogue options I did not choose"): ⚑ the one taken (matched by label against
  `history[n].chose`), ○ the others with the reply they would have brought, ? while none is taken
  yet, and the beat itself as JSON behind a toggle. Read from `beatsRef`/`historyRef`, not the
  transcript, so a save from before this shows them as well. In **Zapytania** a model request's
  answer unfolds whole (indented, once it parses as JSON) instead of its last eight lines.
- **An account out of money is said once, over the game** (owner, 30 Oct 2026: "errors saying the
  money ran out should be more apparent" — fal.ai's `403 User is locked. Reason: TOP_UP` had shown
  only as a red entry per place in `Zapytania`). Every request ends in `endRequest`, which hands its
  error to `utils/rpg/funds.ts`; a provider's own words for an empty balance (`SIGNS`, narrow on
  purpose: Google's per-model 429 also says "billing details" and is not one) mark that provider.
  Then a banner over the game and the intro (`FundsBanner`, hidden by ×) names it, says what stops
  and links its top-up page, the console carries the same line over every tab, and Sentry gets one
  `rpg.funds` error — not one per request. fal.ai (`withRetries` and the `ensure*` in
  `landmark3d.ts`) and ElevenLabs (clips, voice designs, music) are **not asked again this
  sitting**, and the voice's per-line toast stays quiet; the story's chain is left to move on as it
  does. A paid answer from the same provider clears it; otherwise a reload, which the banner says.
- **The waiting screens show the stream**: the last few lines of what the model is writing, and the
  models that already failed for this beat, under "Losy się ważą…" and the opening's overlay.
- **The closing screen says what the quest cost**: the time played (Start or Continue to the
  ending, a hidden page not counted, kept in the autosave), the writing time (each beat's
  generation, added up), tokens and their price, ElevenLabs characters, credits and price, the
  clues' fal.ai models, and the total — **for every sitting of the quest**, then the **world** on a
  line of its own and the two together (owner, 27 Oct 2026: "it counts only this session, not the
  assets made earlier in this quest, and not the world's generation"). Each request is the
  quest's or the world's (`scopeOf` in `devlog.ts`): the genesis, the hub's sizes and the hub's 3D
  models are the world's, beats, clips, voice designs and clue models the quest's. The quest's
  spend rides in its autosave (`SavedGame.spent`, rewritten 2 s after any quest request ends and
  at every step) and Continue carries it back in (`beginQuestSpend`). The world's is kept on the
  world: `WorldBible.spent` for its model requests (genesis at birth, sizes when asked) and each
  hub model's own `costUsd`, read by `worldSpend`. A save or a world from before shows `+?`, a
  floor: its earlier spend was never written down. The console's own totals stay this sitting's.
- **The intro says what today cost, across the whole site** (owner, Oct 2026: "general, from the
  whole site: how much money went today, how long was played and how many times"). The browser
  reports (`utils/rpg/stats.ts`): a launch at Start or Continue, time played, and each priced
  request on a reader's own keys as it ends — not the demo's, which `rpgDemo` charged itself
  (`countSpend`). Launches go at once, the rest every 30 s and by `sendBeacon` (`text/plain`, no
  preflight) when the page hides. `rpgDemo`'s `{kind:'stats'}` adds them to `rpgStats/{day}`
  (Warsaw day, Admin SDK only, no rule), each report clamped (one launch, 30 min, $1), and its GET
  answers `today` with those plus `demoUsage/rpg-{day}`. Browser-reported, so inflatable by
  anybody determined; nothing but that line reads it.

The record behind all three is `utils/rpg/devlog.ts`, cleared when a quest starts; prices are in
`utils/rpg/cost.ts`, list prices as of Oct 2026 and marked approximate. Thinking tokens are billed
as output. ElevenLabs is credits (`eleven_flash_v2_5` is 0.5 a character, or the response's own
`character-cost` header when the browser may read it), priced at the owner's rate of the day
(`VOICE_PRICES` in `cost.ts`: Creator's $22 / 121k credits until 17 Dec 2026, ElevenLabs' API pricing
at $0.08 per 1k credits after). A save's voice dollars are recomputed from its credits. A model
missing from the table shows `?`, never a guess. A new kind of request the game waits on gets a
`startRequest` too, so this stays the whole picture.

## Debugging

`window.rpg.scene` (`teleport('marker' | 'npc' | 'spawn')`, `facePosition()` toward the marker,
`toggleSenses(on?)`, attack, interact) and `window.rpg.state()` (beat, progress, history, ending, chronicle, busy) exist
for driving a whole quest from a test or the console without a mouse.

#### What the tank will not pay for (security audit, 26 Nov 2026)

The server's keys are the most valuable thing behind the gateway, and a signed-in account with a
free tank used to reach them with any request the route table let through. Now:

- **`dieselRefusal`** (`utils/rpg/wallet.ts`, read by `dieselPayer` before anything is reserved) is
  an allowlist of what the game itself sends: fal only for the apps `falCost` prices
  (`DIESEL_FAL_APPS`) and one image at a time; Gemini and OpenAI only for a priced model, no tools,
  no fetched files, one candidate, output under `MAX_OUTPUT_TOKENS`; ElevenLabs only speech,
  dialogue, music of a stated length up to `DIESEL_MUSIC_MAX_MS`, Voice Design, and the voice
  listings. A refusal is a 403 `diesel-refused` with nothing reserved. A new call site on diesel
  needs its app or model here, or it fails on every account without a key.
- **A DELETE of a voice on the server's ElevenLabs account** is let through only for a voice named
  `rpg · …` (`GAME_VOICE_PREFIX`) in category `generated`, checked on the server against the
  account before passing it on. Without that, any account could delete the owner's own voices.
- **The settle has no ceiling.** What a call really cost is taken even past what was reserved, so
  the balance can go below zero; the next reservation is refused. An overrun used to be free.
- **A day's cap on all of it**: `rpgDiesel/config.dailyUsd` (default $50), summed over ten shards
  in `rpgDieselDays/{day}-{i}`. Past it every paid diesel call is a 429 `diesel-daily-cap` and a
  Sentry event, until Warsaw's midnight.
- **Three free tanks per address and day** (`grantsPerIp`, `rpgDieselGrants/{ipKey}`), so a script
  minting accounts does not get $4 each. A fourth account from the same address starts empty.
- **Replays, frames, self-rigs and SkinTokens** are counted per address or account and day
  (`functions/src/rpg/dailyCap.ts`, `rpgDailyCaps`), since none of them has a payer.
- **Paddle**: a sandbox delivery to a project that has a live secret is refused unpoured
  (`sandbox-refused`), so a sandbox checkout cannot fill a real tank.
