---
name: gift-draw
description: The gift draw (Secret Santa) at /apps/gift-draw/ - the cycle drawn at creation, participants with no account, and how firestore.rules alone keeps each assignment secret.
paths:
  - "**/utils/giftDraw/**"
  - "**/components/GiftDraw/**"
  - "**/styles/gift-draw.css"
  - "**/pages/**/apps/gift-draw.astro"
  - "**/pages/**/apps/gift-draw/**"
  - "firestore.rules"
---

## Gift draw

At `/apps/gift-draw/` (owner, Nov 2026). An approved account types the names and gets a link;
everybody else opens `/apps/gift-draw/draw/?id=…` with **no account**, picks their own name (taken
names are gone from the list), presses *Losuj* and sees whom they buy for.

- **The whole draw happens at creation**, as one random cycle (Sattolo, `utils/giftDraw/draw.ts`).
  Nobody draws themselves and the last person can never be left with their own name, because
  nobody is drawing "from what is left" — every giver already has a receiver.
- **No server.** The secrecy is `firestore.rules` alone (the gift draw block explains the scheme:
  `picks` unreadable, `taken`+`keys` created together, `reveals/{key}` accepted only for the
  holder of the key and the right guess). The client asks one guess per name in parallel; the
  failed writes are expected permission-denied errors, not bugs.
- **This is the one place participants are `request.auth == null`**, deliberately — family should
  not need an account. Creating and deleting still go through `approved()`. The draw id (random
  Firestore id) is the capability.
- **A refresh shows the same result**: `gift-draw:<id>` in localStorage holds the name, the key and
  the receiver. Another device cannot draw again — the name is taken — and the page says the
  result is on the device that drew.
- What it does not hide: the creator's browser drew the cycle, so a creator who went digging could
  learn it. The owner's page never shows it.
- Every participant state draws inside `.gd-stage` (fixed min-height), so loading, the names, the
  reel and the result never move the heading. The reel (`SlotReel.tsx`) spins while the answer is
  asked for, then slows and lands on it; confetti and the pop are transforms in an absolutely
  positioned layer, so none of it is layout. Reduced motion skips both.
- **The organiser hands out a short link**, korczak.xyz/s/{code} (`useShortLink`, see *Short links*
  in CLAUDE.md), not the long `?id=` one. The field shows "…" in the same box until it is known;
  copy and share fall back to the long link meanwhile. Removing a draw deletes its short link too.
  The participant page itself still lives at `?id=` — the short link only forwards there.
- `functions/src/rules.test.ts` has the contract (*the gift draw*); it runs before every rules deploy.
