/*
 * The RPG's demo: somebody with no account and no key plays on the owner's keys, Google for the
 * story and ElevenLabs for the voices, within a budget in dollars (owner, Oct 2026: "at most $4 per
 * user per day, and $10 a day across everybody, so I do not go broke").
 *
 * COMPILED TWICE, like `utils/backseat/demoLimits.ts` and for the same reason: the function
 * (`functions/src/rpg/handler.ts`) decides from these, and the game reads the same numbers. Nothing
 * here may import the DOM, Firebase or React — only `quest.ts`, `place.ts`, `genesis.ts` and
 * `cost.ts`, which import nothing else either.
 *
 * DOLLARS, NOT CALLS. A beat on Pro costs ten times one on Flash-Lite, and a clip costs by its
 * length, so a count of calls would be either too strict for one or too loose for the other. Each
 * call RESERVES its worst case before it is made (`beatReservation`: the whole prompt in, the whole
 * output budget out, at the model's price) and is settled at what the usage says it cost. So the
 * caps cannot be passed, only approached: a beat that stops short is refunded, a stream cut before
 * its usage arrived keeps the reservation.
 *
 * THE PROMPT IS BUILT BY THE FUNCTION, from a context checked field by field (`demoContext`), the
 * same rule the roaster's demo keeps. The context still carries text the game wrote earlier — the
 * story so far, the chronicle — so every string is cut to the length the game itself would send
 * and every list to its size; what is left is a few kilobytes of story, with the answer parsed as a
 * beat before the game uses it, and a budget in dollars behind it.
 */

import { tokenPrice, voiceCreditsPerChar, usdPerVoiceCredit } from './cost';
import { demoWorld } from './genesis';
import { parsePlace } from './place';
import { parsePersona } from './persona';
import { parseInitials } from './names';
import { HEARD_MAX, MAX_BEATS, parseMood, SITUATION_MAX, stepShape, type BeatContext, type Meeting, type Character, type ChronicleEntry, type Job, type Lang, type StepRecord } from './quest';
import { normLang } from './language';

/** The Google models the demo may be asked for: the game's picker, less what is not Google. */
export const DEMO_MODELS = [
  'gemini-3.1-pro-preview',
  'gemini-4-argon',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-3.1-flash-lite',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
] as const;

/**
 * The aliases and the names Google answers under another version, priced as what answered them in
 * Oct 2026 (`modelVersion`), so a reservation can be made before the answer says.
 */
const PRICED_AS: Record<string, string> = {
  'gemini-flash-latest': 'gemini-3.8-flash',
  'gemini-flash-lite-latest': 'gemini-3.5-flash-lite',
  'gemini-3.5-flash': 'gemini-3.6-flash',
};

export function priceAs(model: string): string {
  return PRICED_AS[model] ?? model;
}

/** The voices a demo clip may be spoken in (`voice.ts`'s three). */
export const DEMO_VOICES = {
  male: 'JBFqnCBsd6RMkjVDRZzb',
  female: '21m00Tcm4TlvDq8ikWAM',
  player: 'nPczCjzI2devNBz1zQrb',
} as const;

export type DemoVoice = keyof typeof DEMO_VOICES;

/** The longest line the game speaks is under 280 characters; a little room over that. */
export const MAX_CLIP_CHARS = 400;

/** The output budget the game asks every model for, and so the worst case a beat can cost. */
export const MAX_OUTPUT_TOKENS = 16384;

export interface RpgDemoSettings {
  /** The demo's master switch, shared with the roaster's. */
  enabled: boolean;
  /** Whose keys pay: the same account the roaster's demo is paid by. */
  keyUid: string;
  /** The RPG's own switch, `apps.rpg` in the same document. */
  on: boolean;
  /** Dollars per address per Warsaw day. */
  perIpUsd: number;
  /** Dollars per Warsaw day across everybody. */
  dailyUsd: number;
}

export const RPG_DEMO_DEFAULTS = { perIpUsd: 4, dailyUsd: 10 };
/** Above these the owner is not configuring a demo, he is donating. */
export const MAX_PER_IP_USD = 20;
export const MAX_DAILY_USD = 50;

function usd(value: unknown, fallback: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(0, value));
}

/** The RPG's part of `demo/config`. A missing field is the default, never `undefined`. */
export function normalizeRpgDemo(value: unknown): RpgDemoSettings {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const apps = (typeof raw.apps === 'object' && raw.apps !== null ? raw.apps : {}) as Record<string, unknown>;
  return {
    enabled: raw.enabled !== false,
    keyUid: typeof raw.keyUid === 'string' ? raw.keyUid.trim() : '',
    on: apps.rpg !== false,
    perIpUsd: usd(raw.rpgPerIpUsd, RPG_DEMO_DEFAULTS.perIpUsd, MAX_PER_IP_USD),
    dailyUsd: usd(raw.rpgDailyUsd, RPG_DEMO_DEFAULTS.dailyUsd, MAX_DAILY_USD),
  };
}

export type RpgDemoReason = 'disabled' | 'no-key' | 'app-off' | 'ip-cap' | 'all-cap' | 'guest-done';

/**
 * A guest's whole allowance (owner, 23 Nov 2026: "enough for a guest to generate one world and one
 * quest — its first beat — as a mechanism of its own, not diesel; an account gets a 400 L sign-up
 * bonus; a free monthly refill I cannot afford"). Counted per browser (`demo.ts`'s guest id) on the
 * server, in `demoGuests/{id}`, and never refilled: no day, no midnight. Only an answer that streamed
 * counts — a refusal from Google gives the go back. The voice of those two answers is bounded in
 * dollars, since a clip is asked line by line.
 */
export const GUEST_ALLOWANCE = { worlds: 1, beats: 1, voiceUsd: 0.3 } as const;
/**
 * New guests one address may start in a Warsaw day: clearing the browser mints a new guest id, so the
 * address is what stops that being a free tap, and three keeps a shared address (a household, a
 * carrier's NAT) from shutting everybody behind it out after the first.
 */
export const GUESTS_PER_IP_DAY = 3;

/** A guest id as `demo.ts` mints it: anything else is no guest. */
export function guestIdOf(value: unknown): string | null {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{16,64}$/.test(value) ? value : null;
}

export interface GuestUse {
  worlds: number;
  beats: number;
  voiceUsd: number;
}

export function guestUseOf(data: Record<string, unknown> | undefined): GuestUse {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
  return { worlds: n(data?.worlds), beats: n(data?.beats), voiceUsd: n(data?.voiceUsd) };
}

/** What a guest has left: worlds and beats as counts, the voice in dollars. */
export function guestLeft(use: GuestUse): GuestUse {
  return {
    worlds: Math.max(0, GUEST_ALLOWANCE.worlds - use.worlds),
    beats: Math.max(0, GUEST_ALLOWANCE.beats - use.beats),
    voiceUsd: Math.max(0, GUEST_ALLOWANCE.voiceUsd - use.voiceUsd),
  };
}

export type GuestAsk = { kind: 'world' } | { kind: 'beat'; index: number } | { kind: 'voice'; usd: number };

/**
 * Whether a guest may have this. A beat is the first of a quest only (index 0); a clip only once the
 * guest has had a world or a beat to speak, and within the voice's dollars. `fresh` is a guest the
 * server has never seen, and `ipGuests` how many new ones this address has started today.
 */
export function guestMay(use: GuestUse, ask: GuestAsk, fresh: boolean, ipGuests: number): boolean {
  if (fresh && ipGuests >= GUESTS_PER_IP_DAY) return false;
  const left = guestLeft(use);
  if (ask.kind === 'world') return left.worlds > 0;
  if (ask.kind === 'beat') return ask.index === 0 && left.beats > 0;
  return use.worlds + use.beats > 0 && ask.usd <= left.voiceUsd;
}

export type RpgDemoVerdict = { ok: true } | { ok: false; reason: RpgDemoReason; status: number };

/**
 * Whether a call that may cost up to `cost` dollars fits. `spent` is what is already claimed
 * today, reservations included. A refusal for the budget is 402, not 429: a 429 is what Google
 * says about a model's own quota, which the game answers by asking the next model.
 */
export function checkRpgDemo(
  settings: RpgDemoSettings,
  spent: { ip: number; all: number },
  cost: number,
): RpgDemoVerdict {
  if (!settings.enabled) return { ok: false, reason: 'disabled', status: 503 };
  // No `keyUid` is not "no key": the server's own keys (the admin panel) pay first, and the caller
  // checks that a Google key exists from either (`demoKeys`). Until 9 Nov 2026 this line closed the
  // demo on everyrpg.korczak.xyz, whose project has server keys and no `demo/config` at all.
  if (!settings.on) return { ok: false, reason: 'app-off', status: 503 };
  if (spent.ip + cost > settings.perIpUsd) return { ok: false, reason: 'ip-cap', status: 402 };
  if (spent.all + cost > settings.dailyUsd) return { ok: false, reason: 'all-cap', status: 402 };
  return { ok: true };
}

export function remainingUsd(settings: RpgDemoSettings, spent: { ip: number; all: number }) {
  return {
    ip: Math.max(0, settings.perIpUsd - spent.ip),
    all: Math.max(0, settings.dailyUsd - spent.all),
  };
}

/**
 * The most a beat can cost: every character of the prompt as a token (a token is three or four
 * characters, so this is generous) and the whole output budget, thinking included, at the model's
 * price. A model with no price here is not on offer at all — the function refuses it.
 */
export function beatReservation(model: string, promptChars: number): number | null {
  const price = tokenPrice(priceAs(model));
  if (!price) return null;
  return (promptChars * price.input + MAX_OUTPUT_TOKENS * price.output) / 1_000_000;
}

/** A clip's cost is known before it is made: its length, at the rate of its model on `at` (`cost.ts`). */
export function clipCost(chars: number, model = 'eleven_flash_v2_5', at: number = Date.now()): number {
  return chars * voiceCreditsPerChar(model) * usdPerVoiceCredit(at);
}

class BadContext extends Error {}
export { BadContext };

function text(value: unknown, max: number): string {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

function job(value: unknown): Job | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  const kind = r.kind === 'collect' || r.kind === 'slay' || r.kind === 'talk' ? r.kind : null;
  if (!kind) return null;
  const count = Number(r.count);
  return { kind, count: Number.isFinite(count) ? Math.min(5, Math.max(0, Math.round(count))) : 1 };
}

function step(value: unknown): StepRecord {
  const r = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  return {
    npcName: text(r.npcName, 60),
    placeName: typeof r.placeName === 'string' ? r.placeName.slice(0, 60) : null,
    situation: text(r.situation, SITUATION_MAX),
    chose: text(r.chose, 160),
    consequence: text(r.consequence, 300),
    ...(text(r.done, 120) && { done: text(r.done, 120) }),
    ...(text(r.heard, HEARD_MAX) && { heard: text(r.heard, HEARD_MAX) }),
    ...(text(r.witnessName, 60) && { witnessName: text(r.witnessName, 60) }),
    ...(meet(r.meet) && { meet: meet(r.meet)! }),
    ...(r.own === true && { own: true as const }),
    ...(text(r.to, 60) && { to: text(r.to, 60) }),
    ...(r.left === true && { left: true as const }),
    ...(text(r.found, 300) && { found: text(r.found, 300) }),
    ...(text(r.missed, 300) && { missed: text(r.missed, 300) }),
  };
}

function meet(value: unknown): Meeting | null {
  const r = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const who = text(r.who, 160);
  if (!who) return null;
  const name = text(r.name, 60);
  return name ? { name, who } : { who };
}

function list<T>(value: unknown, max: number, each: (v: unknown) => T): T[] {
  return Array.isArray(value) ? value.slice(-max).map(each) : [];
}

/**
 * A stranger's JSON, turned into a context `beatPrompt` can be given: closed values checked, every
 * string cut to what the game itself sends (`decide` cuts a situation to `SITUATION_MAX`), every list to the
 * size the game keeps (four beats, the chronicle's last five, the atlas's sixteen places).
 */
export function demoContext(value: unknown): BeatContext {
  const r = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const lang: Lang = normLang(r.lang);
  const index = Number(r.index);
  if (!Number.isInteger(index) || index < 0 || index > 3) throw new BadContext('Bad beat index');
  const plan = Array.isArray(r.plan) ? r.plan.slice(0, 3).map(job) : [];
  // The frame is the game's for this index, whatever a stranger sends; only whether there is one is theirs.
  const shape = r.shape && typeof r.shape === 'object' ? stepShape(index) : undefined;
  // One way on is a whole plan since 2 Dec 2026 (`planDecisions(0)`); with a shape the model makes its own.
  if (!shape && plan.length < 1) throw new BadContext('Bad plan');
  const chronicle: ChronicleEntry[] = list(r.chronicle, 5, (v) => {
    const e = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    return { title: text(e.title, 120), at: 0, steps: list(e.steps, 4, step), ending: text(e.ending, 400) };
  });
  const characters: Character[] = list(r.characters, 30, (v): Character => {
    const c = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
    return {
      name: text(c.name, 60),
      gender: c.gender === 'female' ? 'female' : 'male',
      color: typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#666666',
      // Told back to the model so someone who returns keeps their manner (`quest.ts`).
      ...(text(c.voice, 300) && { voice: text(c.voice, 300) }),
      ...(parsePersona(c.persona) && { persona: parsePersona(c.persona)! }),
    };
  }).filter((c) => c.name);
  return {
    lang,
    index,
    seed: text(r.seed, 100),
    job: index === 0 ? null : job(r.job),
    plan,
    ...(shape && {
      shape,
      rhythm: list(r.rhythm, MAX_BEATS, (v) => (v === 'slay' || v === 'collect' || v === 'talk' ? v : null)).filter((k) => k !== null),
      counts: counts(r.counts),
    }),
    title: typeof r.title === 'string' ? r.title.slice(0, 120) : null,
    history: list(r.history, 4, step),
    chronicle,
    places: list(r.places, 16, parsePlace).filter((p): p is NonNullable<typeof p> => p !== null),
    characters,
    world: demoWorld(r.world),
    dead: list(r.dead, 40, (v) => text(v, 60)).filter(Boolean),
    ...(parseMood(r.mood) && { mood: parseMood(r.mood)! }),
    ...(personas(r.personas) && { personas: personas(r.personas)! }),
    ...(parseInitials(r.initials) && { initials: parseInitials(r.initials)! }),
  };
}

/** The drawn foes and things, held to what `drawCounts` can draw. */
function counts(value: unknown): { slay: number; collect: number } {
  const r = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const n = (v: unknown, lo: number, hi: number, fallback: number) => {
    const x = Math.round(Number(v));
    return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;
  };
  return { slay: n(r.slay, 1, 4, 2), collect: n(r.collect, 2, 5, 3) };
}

/** The beat's drawn personas, both of them or neither. */
function personas(value: unknown): BeatContext['personas'] | null {
  const r = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const npc = parsePersona(r.npc);
  const witness = parsePersona(r.witness);
  return npc && witness ? { npc, witness } : null;
}
