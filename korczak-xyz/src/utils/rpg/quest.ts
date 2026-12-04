/*
 * The RPG's story layer: what a quest is, the one written by hand, and how a model's answer becomes
 * part of one.
 *
 * A QUEST IS WRITTEN ONE STEP AT A TIME, AFTER EACH DECISION. Since Oct 2026 (owner: "a generative
 * feel, like a text RPG with an LLM: branching, and our decisions shape the quests to come") a
 * quest is up to `MAX_BEATS` beats. Each beat is a character somewhere — the village square or a
 * place of its own — maybe a job to do there first, and then a situation with two or three
 * decisions. The model writes the next beat only once the hunter has decided, with every earlier
 * beat and decision in the prompt, and the quest's ending goes into the chronicle
 * (`chronicle.ts`) that every later quest is written against.
 *
 * THE MODEL WRITES WORDS AND CHOOSES BLOCKS; THE ENGINE BUILDS AND THE GAME SHAPES. The model
 * invents places only out of the closed vocabularies in `place.ts`. The frame of the branching is
 * the game's (`stepShape`: how many decisions, when the quest may or must end, and the counts), and
 * since 4 Dec 2026 the model chooses inside it where each decision leads, from what was said and the
 * quest's rhythm (`StepShape`). Before, `planDecisions` drew that too, because left to choose, models
 * wrote "collect 3" every time and never ended a story; it still does for a context without a shape.
 * `parseBeat` is the boundary, pure so a test can pin it: an answer that does not fit is not played.
 */

import {
  BIOMES,
  DIRECTIONS,
  DISTANCES,
  ENEMY_SHAPES,
  FEATURES,
  ITEM_SHAPES,
  freeSlot,
  MAX_PARTS,
  PART_MATERIALS,
  PART_SHAPES,
  parseLook,
  parsePlace,
  placeFromMiddles,
  type PlaceSpec,
  type TargetLook,
} from './place';
import { classicWorld, firstObject, worldLines, type LandmarkModel, type WorldBrief } from './genesis';
import { asAge, type VoiceAge } from './voicePick';
import { TAGS } from './audioTags';
import { personaWords, type Persona } from './persona';
import { OVERUSED_NAMES, type Initials } from './names';
import { asCraft, craftLines, type Craft } from './craft';
import { base, languageName, type BaseLang, type Lang } from './language';
import { CONTENT_RULES } from './contentPolicy';
import { unsaidName } from './unlock';

const TAG_LIST = TAGS.map((t) => `[${t}]`).join(', ');

export type { Lang } from './language';

/** What can be done at a place: gather things lying there, or kill what lives there. */
export type ObjectiveKind = 'collect' | 'slay';
/** What a beat asks of the hunter before its character has something to say: `talk` is nothing. */
export type JobKind = ObjectiveKind | 'talk';

export interface Job {
  kind: JobKind;
  /** 0 for `talk`. */
  count: number;
}

export interface DialogueOption {
  /** What the player says. */
  label: string;
  /** What the NPC answers. */
  reply: string;
  /** Who answered a typed line, when it was not the step's own character (`freeLine.ts`). */
  with?: string;
}

export interface Character {
  name: string;
  /** Picks the voice, with `age`. */
  gender: 'male' | 'female';
  /** How old they sound, for the voice (`voicePick.ts`); absent in beats from before it was asked. */
  age?: VoiceAge;
  /**
   * Who they are as a voice, in English, for ElevenLabs' Voice Design (`voiceDesign.ts`): language,
   * gender, age, persona, emotion, timbre and pace. Also the manner their lines are written in, and
   * what the model is reminded of when they come back. Absent in beats from before it was asked.
   */
  voice?: string;
  /** `#rrggbb`, their clothes. */
  color: string;
  /**
   * How they look, in English, for the picture their 3D model is made from (`personPrompt`): build,
   * age, clothes, hair. Absent in beats from before it was asked; they are drawn from `voice` then.
   */
  appearance?: string;
  /** Their model from fal.ai once made (`ensurePersonModel`), kept wherever they are, so it is made once. */
  model?: LandmarkModel;
  /**
   * Their personality type, and maybe an archetype (`persona.ts`), drawn by the game when they first
   * appear and kept for good. Absent in characters from before 30 Oct 2026 until they appear again.
   */
  persona?: Persona;
  /**
   * Their workplace and tool, if the model gave them one (`craft.ts`): the engine builds the station
   * beside them and they work at it. Most people have none and only walk about. Kept once given.
   */
  craft?: Craft;
}

export interface Decision {
  /** What the hunter says or does, in their own words. */
  label: string;
  /** The character's answer. For a decision that ends the quest, the epilogue. */
  reply: string;
  /** One sentence for the chronicle: what this choice did to the world. */
  consequence: string;
  /** What the next beat asks of the hunter; null ends the quest here. Drawn by the game. */
  next: Job | null;
  /**
   * What the hunter must have heard before this is offered: the witness, a clue by index, or a
   * small-talk question by index (`{ ask }`). A decision that rests on something optional waits for
   * it (owner, Oct 2026: a choice named the innkeeper whom only the witness had mentioned, and one
   * accused the blacksmith whom only a follow-up question had). Absent: the story is enough.
   */
  after?: 'witness' | number | { ask: number };
  /** Who dies if the hero chooses this, by name (`dead` in `BeatContext`). */
  dies?: string[];
  /**
   * For a decision that leads to a talk: whom the hero sets out to meet. `name` only when it is
   * someone already met; without it, a new person the next beat must invent (owner, 28 Oct 2026: a
   * witness said "my friend from the tribe knows more", the hero went to find the friend, and the
   * next beat had the witness himself waiting there).
   */
  meet?: Meeting;
  /**
   * The hero's own words, typed rather than picked (`freeLine.ts`): kept on the beat once said, so
   * the autosave's index finds it, and never offered as an option.
   */
  free?: true;
  /** Whom a typed decision was said to, when not the step's own character (`freeLine.ts`). */
  to?: string;
}

/** Whom a talk step is with, as the decision before it set out. */
export interface Meeting {
  /** Someone already met, by their exact name; absent for someone new. */
  name?: string;
  /** Who they are, in the story's words: "Tiago's friend from the tribe, a scout on the outskirts". */
  who: string;
}

export interface BeatJob {
  kind: ObjectiveKind;
  count: number;
  /** Names one of the things, for the HUD counter: "herb", "drowner". */
  targetName: string;
  look: TargetLook;
  /**
   * A thing to gather, in English, for the fal.ai model it is shown as in an invented world (owner,
   * 27 Oct 2026: "the things to pick up should be generated assets too"), and that model once made.
   * For a slay job, one of the enemies, made only when they walk on two legs (`humanoid`) and rigged
   * as a person is (`people.ts`).
   */
  prop?: string;
  model?: LandmarkModel;
}

/** One turn of a character telling their story: what the hunter says to hear it, and what they say. */
export interface StoryPart {
  ask: string;
  say: string;
}

/** Something at the place the hunter can examine, and what asking the character about it brings. */
export interface Clue {
  name: string;
  /** What the hunter notices, in their own words. */
  text: string;
  /**
   * What the hero mutters on seeing it from a few steps off, under the senses (owner, 1 Dec 2026: "the world
   * speaks first"). Absent in beats from before it.
   */
  remark?: string;
  /** The hunter's question about it, offered once it has been examined. */
  ask: string;
  reply: string;
  look: TargetLook;
  /**
   * The thing itself in English, for the picture its 3D model is made from (`landmark3d.ts`,
   * `generateClueModel`): an image model reads Polish badly. Absent in beats from before it.
   */
  prop?: string;
  /** Its model from fal.ai once made, kept on the beat so the autosave never asks twice. */
  model?: LandmarkModel;
}

/** Somebody else at the place, with their own view of it. */
export interface Witness {
  npc: Character;
  greeting: string;
  /** Said to nobody as the hero walks past, over their head, before any talk. Absent in beats from before it. */
  bark?: string;
  talk: DialogueOption[];
}

export interface Beat {
  /** 0 is the opening, in the village. */
  index: number;
  /** The quest's title; carried from the opening unless a beat renames it. */
  title: string;
  npc: Character;
  /** Where the character stands and the job happens; null is the village square. */
  place: PlaceSpec | null;
  job: BeatJob | null;
  /** One line for the journal while the beat is open. */
  objectiveText: string;
  /** Said when the hunter comes to talk with the job done (or there is none). */
  greeting: string;
  /**
   * The character's story, told in turns: the hunter asks, they say a little more. The decisions
   * come after the last part.
   */
  story: StoryPart[];
  /** The story in one string, for later prompts and the chronicle. */
  situation: string;
  /** Things to examine at the place, each opening a question for the character. */
  clues: Clue[];
  witness: Witness | null;
  /** Said if talked to before the job is done; empty when the beat has no job. */
  waitingLine: string;
  /**
   * What the npc will not volunteer and what brings it out, in English, for the storyteller only (owner, 1 Dec
   * 2026: an npc with a secret is a person, one who answers every question in order is a briefing). Planned
   * before the lines, handed to the typed-line prompt. Absent in beats from before it.
   */
  hides?: string;
  /**
   * What the hero mutters on first seeing the place of a slay or collect step, before anyone speaks (owner,
   * 2 Dec 2026: a step is several scenes, and the hero did not know what waited there). Absent without a job.
   */
  arrival?: string;
  /** Talk that changes nothing: lore, a rumour, a joke. */
  smallTalk: DialogueOption[];
  decisions: Decision[];
  /**
   * Who is dead as this beat tells it, by name: someone the story says was killed or found dead.
   * Never its own npc or witness. Absent in beats from before it was asked.
   */
  dead?: string[];
}

/** One decided beat, as later beats and the chronicle are told it. */
export interface StepRecord {
  npcName: string;
  placeName: string | null;
  situation: string;
  chose: string;
  consequence: string;
  /**
   * What the hero did at the place before the talk, in English with the target as the model named
   * it: "killed Ronin Takeda", "killed 4 × bandit". Absent for a talk and in steps from before it.
   */
  done?: string;
  /**
   * What else the hero heard there besides the npc's story: the witness, the follow-up questions
   * asked (`heardAside`). A decision may rest on it, so the next beat has to know it was said.
   */
  heard?: string;
  /** The witness at the place, so the next beat knows who that was. */
  witnessName?: string;
  /** Whom the chosen decision sent the hero to meet (`Decision.meet`). */
  meet?: Meeting;
  /** The hero decided in their own words, not from the offered decisions (`freeLine.ts`). */
  own?: true;
  /** Whom the decision was said to, when not `npcName` (a typed line to anyone, `freeLine.ts`). */
  to?: string;
  /** The step's job was left undone: the hero typed a course of their own before finishing it. */
  left?: true;
  /** What the hero looked into at the place: clues examined, the witness heard (`foundAndMissed`). */
  found?: string;
  /** What the hero walked past at the place: clues never examined, a witness never spoken to. */
  missed?: string;
}

/** A finished quest, as every later quest is told it. */
export interface ChronicleEntry {
  title: string;
  at: number;
  steps: StepRecord[];
  ending: string;
}

/** Everything the model is told when it writes a beat. */
export interface BeatContext {
  lang: Lang;
  index: number;
  seed: string;
  /** This beat's job, drawn by the previous decision; null for the opening. */
  job: Job | null;
  /**
   * What each of this beat's decisions leads to, in order: the game's draw (`planDecisions`). Used only
   * without `shape`; still sent beside it so a server from before 4 Dec 2026 writes a whole beat.
   */
  plan: (Job | null)[];
  /**
   * The frame the model chooses the decisions inside (`stepShape`, since 4 Dec 2026): how many there
   * may be and whether they may end the quest. With it, the model says where each one leads.
   */
  shape?: StepShape;
  /** The kinds of this quest's steps so far, this one last (`questRhythm`): what the model varies against. */
  rhythm?: JobKind[];
  /** How many foes or things a step the model sends the hero to has, drawn by the game (`drawCounts`). */
  counts?: { slay: number; collect: number };
  title: string | null;
  history: StepRecord[];
  chronicle: ChronicleEntry[];
  /** The world's places so far (its atlas and this quest's), which a beat may return to and a new one must keep clear of. */
  places: PlaceSpec[];
  /** The world's people so far, who may come back. */
  characters: Character[];
  /** Where it all happens (`genesis.ts`); absent is the classic world of the hand-written quest. */
  world?: WorldBrief;
  /**
   * Everyone dead in this world, by name: a foe the hero killed, someone a decision killed, someone
   * the story said had died. Nobody here comes back (owner, Oct 2026: "I killed Takeda earlier and
   * here he suddenly is and you can talk to him").
   */
  dead?: string[];
  /** What kind of quest this is and how it touches the world's past (`drawMood`); absent is a grim one of its own. */
  mood?: QuestMood;
  /**
   * Who a new npc and a new witness are (`drawPersonas`), drawn per beat like the plan; someone who
   * returns keeps their own. Absent: the model is told no type and nobody gets one.
   */
  personas?: { npc: Persona; witness: Persona };
  /**
   * The first letters of a new npc's and a new witness's names (`drawInitials` in `names.ts`), drawn
   * per beat like the personas. Absent: the model picks freely, still told the names' style.
   */
  initials?: Initials;
}

/*
 * THE QUEST'S MOOD (owner, 28 Oct 2026: "a new quest should not be a strict continuation of the last
 * one; it may cross it, but rather rarely than often, the same place or the same person. Not every
 * quest needs a deep moral choice: there can be simple, easy, light quests that show the world, and
 * funny ones"). Left to the prompt, every quest was a grey dilemma that "refers to at least one of
 * those deeds" — so both are drawn here, once per quest, and told to the model as given, like the jobs.
 */
export const TONES = ['light', 'comic', 'adventure', 'grim'] as const;
export type Tone = (typeof TONES)[number];
/**
 * How the quest touches the world's past: not at all, through a place already standing, a person already met,
 * or a decision of an earlier quest coming back as its consequence (`echo`, 2 Dec 2026).
 */
export const TIES = ['fresh', 'place', 'person', 'echo'] as const;
export type Tie = (typeof TIES)[number];
export interface QuestMood {
  tone: Tone;
  tie: Tie;
}

const TONE_WEIGHTS: Record<Tone, number> = { light: 25, comic: 20, adventure: 25, grim: 30 };
/** Most quests are their own story; a crossing with the past is the exception. */
const TIE_WEIGHTS: Record<Tie, number> = { fresh: 55, place: 15, person: 15, echo: 15 };

function weighted<T extends string>(weights: Partial<Record<T, number>>, rand: () => number): T {
  const entries = Object.entries(weights) as [T, number][];
  let r = rand() * entries.reduce((n, [, w]) => n + w, 0);
  for (const [k, w] of entries) {
    if ((r -= w) < 0) return k;
  }
  return entries[entries.length - 1][0];
}

/** A quest's tone and tie, drawn at its start: a tie only to what the world already has. */
export function drawMood(past: { places: number; people: number; quests?: number }, rand: () => number = Math.random): QuestMood {
  const tone = weighted(TONE_WEIGHTS, rand);
  const ties: Partial<Record<Tie, number>> = { fresh: TIE_WEIGHTS.fresh };
  if (past.places > 0) ties.place = TIE_WEIGHTS.place;
  if (past.people > 0) ties.person = TIE_WEIGHTS.person;
  if ((past.quests ?? 0) > 0) ties.echo = TIE_WEIGHTS.echo;
  return { tone, tie: weighted(ties, rand) };
}

/** A mood as stored or sent, or null. */
export function parseMood(raw: unknown): QuestMood | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tone = (TONES as readonly unknown[]).includes(r.tone) ? (r.tone as Tone) : null;
  const tie = (TIES as readonly unknown[]).includes(r.tie) ? (r.tie as Tie) : null;
  return tone && tie ? { tone, tie } : null;
}

/** Quests from before the mood: grim, and their own story. */
const DEFAULT_MOOD: QuestMood = { tone: 'grim', tie: 'fresh' };

/**
 * Whether `name` is one of the dead. Also by a single name inside a longer one, because the model
 * names a target "Ronin Takeda" and then the man "Takeda".
 */
export function isDead(name: string, dead: readonly string[] | undefined): boolean {
  return (dead ?? []).some((d) => samePerson(name, d));
}

/** Whether two names are one person's: the same, or one's words all inside the other's. */
export function samePerson(a: string, b: string): boolean {
  const mine = nameWords(a);
  const theirs = nameWords(b);
  if (mine.length === 0 || theirs.length === 0) return false;
  const [short, long] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
  return short.every((w) => long.includes(w));
}

/** A name's words of three letters or more, lower case: "Ronin Takeda" is ronin, takeda. */
function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3);
}

/**
 * What the hero heard at a beat besides the npc's story, in one string for `StepRecord.heard`: the
 * witness's greeting and answers once spoken to, the follow-up questions asked, and what the hero
 * said in their own words (`freeLine.ts`). Only the story used to be passed on, so "my friend from
 * the tribe knows more" — the witness's line the decision rested on — never reached the beat that
 * followed it.
 */
export function heardAside(
  b: Beat,
  witnessHeard: boolean,
  askedTalk: Iterable<number>,
  free: readonly DialogueOption[] = [],
): string {
  const parts: string[] = [];
  if (b.witness && witnessHeard) {
    const w = b.witness;
    parts.push(`${w.npc.name} (another person there): ${[w.greeting, ...w.talk.map((o) => o.reply)].join(' ')}`);
  }
  for (const i of [...askedTalk].sort((a, z) => a - z)) {
    const o = b.smallTalk[i];
    if (o) parts.push(`asked "${o.label}", ${b.npc.name}: ${o.reply}`);
  }
  for (const o of free) {
    parts.push(o.with ? `the hero said to ${o.with} "${o.label}", ${o.with}: ${o.reply}` : `the hero said "${o.label}", ${b.npc.name}: ${o.reply}`);
  }
  return parts.join(' | ').slice(0, HEARD_MAX);
}

/** How much of what the hero looked into or passed by is kept per step. */
export const FOUND_MAX = 300;

/**
 * A choice made in deed (owner, 2 Dec 2026, from the quest-structure doc): what the hero examined at the place
 * and what they walked past, so the next step may reward the one and make the other come back.
 */
export function foundAndMissed(
  b: Beat,
  seen: Iterable<number>,
  askedClues: Iterable<number>,
  witnessHeard: boolean,
): { found?: string; missed?: string } {
  const looked = new Set(seen);
  const asked = new Set(askedClues);
  const found: string[] = [];
  const missed: string[] = [];
  b.clues.forEach((c, i) => {
    if (looked.has(i)) found.push(asked.has(i) ? `${c.name} (and asked ${b.npc.name} about it)` : c.name);
    else missed.push(c.name);
  });
  if (b.witness) (witnessHeard ? found : missed).push(`${b.witness.npc.name}, who was there`);
  const cut = (xs: string[]) => xs.join('; ').slice(0, FOUND_MAX);
  return { ...(found.length > 0 && { found: cut(found) }), ...(missed.length > 0 && { missed: cut(missed) }) };
}

/** How much of what else was heard is kept per step, as the game sends it and the demo accepts it. */
export const HEARD_MAX = 1200;
/** How much of a step's story is kept (it was 300, which cut the elder off mid-word). */
export const SITUATION_MAX = 700;

/** One line for what a beat's job came to, for `StepRecord.done`; null for a talk. */
export function jobDone(job: BeatJob | null): string | null {
  if (!job) return null;
  const verb = job.kind === 'slay' ? 'killed' : 'gathered';
  return job.count === 1 ? `${verb} ${job.targetName}` : `${verb} ${job.count} × ${job.targetName}`;
}

/** Whom a beat's job killed by name: a single foe, the one the story set the hero on. */
export function slainBy(job: BeatJob | null): string | null {
  return job?.kind === 'slay' && job.count === 1 ? job.targetName : null;
}

export const MAX_BEATS = 4;
export const MIN_COUNT = 1;
export const MAX_COUNT = 5;

/**
 * Slay 40%, collect 30%, talk 30%. Slay is 1–4 (one is a single dangerous creature, which the
 * prompt says), collect 2–5 (one thing to pick up is an errand, not a job).
 */
export function pickJob(random: () => number = Math.random, kinds: readonly JobKind[] = ['slay', 'collect', 'talk']): Job {
  const weight: Record<JobKind, number> = { slay: 0.4, collect: 0.3, talk: 0.3 };
  const total = kinds.reduce((s, k) => s + weight[k], 0);
  let roll = random() * total;
  let kind = kinds[kinds.length - 1];
  for (const k of kinds) {
    roll -= weight[k];
    if (roll < 0) {
      kind = k;
      break;
    }
  }
  if (kind === 'talk') return { kind, count: 0 };
  const low = kind === 'slay' ? 1 : 2;
  const high = kind === 'slay' ? 4 : 5;
  return { kind, count: low + Math.min(high - low, Math.floor(random() * (high - low + 1))) };
}

/** Jobs of different kinds, so two decisions never lead to the same thing to do. */
function distinctJobs(n: number, random: () => number): Job[] {
  const jobs: Job[] = [];
  let kinds: JobKind[] = ['slay', 'collect', 'talk'];
  for (let i = 0; i < n; i++) {
    const job = pickJob(random, kinds);
    jobs.push(job);
    kinds = kinds.filter((k) => k !== job.kind);
  }
  return jobs;
}

/**
 * What each decision of beat `index` leads to: on, to a job, or to the end (null). The opening
 * always branches two ways; the second beat two or three (one of them may end it); the third
 * goes on once or ends; the last only ends — two or three different endings.
 */
export function planDecisions(index: number, random: () => number = Math.random): (Job | null)[] {
  if (index >= MAX_BEATS - 1) return random() < 0.5 ? [null, null] : [null, null, null];
  // Not every step is a fork (2 Dec 2026): half the openings have one way on, the hero simply taking it up.
  if (index === 0) return random() < 0.5 ? distinctJobs(1, random) : distinctJobs(2, random);
  if (index === 1) return random() < 0.5 ? distinctJobs(2, random) : [...distinctJobs(2, random), null];
  return [...distinctJobs(1, random), null];
}

/**
 * THE MODEL CHOOSES WHERE THE DECISIONS LEAD, INSIDE THE GAME'S FRAME (owner, 4 Dec 2026, after a
 * decision sent the hero to "the old herbalist in the orangery" nobody had mentioned, because the game
 * had drawn a talk and the model had to invent someone to talk to: "the model should decide, in the
 * context of the quest so far and what was said, what the next steps are and whether there is a
 * choice at all"). The draw had a reason (`planDecisions`): left alone, models wrote "collect 3" every
 * time and never ended a quest. So the game keeps what models do badly — how long a quest is, when it
 * must end, how many foes or things (`drawCounts`) — and hands the model the quest's rhythm so far
 * (`questRhythm`) with the Witcher's rule that kinds alternate. What the model picks, it picks from
 * what was said in the step.
 */
export interface StepShape {
  /** The fewest and most decisions this step may end in. */
  min: number;
  max: number;
  /** "no": every decision goes on; "may": one may end the quest, one at least goes on; "only": all end it. */
  ending: 'no' | 'may' | 'only';
}

/** The frame of beat `index`'s decisions: the opening goes on, the middle may end, the last only ends. */
export function stepShape(index: number): StepShape {
  if (index >= MAX_BEATS - 1) return { min: 2, max: 3, ending: 'only' };
  if (index === 0) return { min: 1, max: 2, ending: 'no' };
  if (index === 1) return { min: 1, max: 3, ending: 'may' };
  return { min: 1, max: 2, ending: 'may' };
}

/** How many foes and things a step the model chooses gets: a number models pick too uniformly (always 3). */
export function drawCounts(random: () => number = Math.random): { slay: number; collect: number } {
  return { slay: pickJob(random, ['slay']).count, collect: pickJob(random, ['collect']).count };
}

/** The kinds of the steps so far and of the one being written: the opening and a talk step are talks. */
export function questRhythm(earlier: readonly { job: { kind: JobKind } | null }[], job: Job | null): JobKind[] {
  return [...earlier.map((b) => b.job?.kind ?? 'talk'), job?.kind ?? 'talk'];
}

/** A hand-written story in parts, as [what the hunter asks, what they are told]. */
function told(parts: [string, string][]): Pick<Beat, 'story' | 'situation'> {
  const story = parts.map(([ask, say]) => ({ ask, say }));
  return { story, situation: story.map((p) => p.say).join(' ') };
}

const VILLAGE_STEP: Record<BaseLang, string> = { en: 'the village square', pl: 'plac we wsi' };

/** The quest the game plays without a key: the drowners, now with two ways to end it. */
export function staticBeat(lang: Lang, index: number): Beat {
  const pl = lang === 'pl';
  const alderman: Character = { name: pl ? 'Sołtys Bogumił' : 'Alderman Bogumil', gender: 'male', color: '#7a5230' };
  if (index === 0) {
    return {
      index,
      title: pl ? 'Utopce znad jeziora' : 'Drowners by the Lake',
      npc: alderman,
      place: null,
      job: null,
      objectiveText: pl ? 'Porozmawiaj z sołtysem' : 'Talk to the alderman',
      greeting: pl
        ? 'Wiedźmin? We wsi? Bogom niech będą dzięki. Mamy kłopot, panie.'
        : 'A witcher? In our village? Thank the gods. We have trouble, sir.',
      ...told(
        pl
          ? [
              ['Co się stało?', 'Jezioro, panie. Na wschodzie, za polem. Coś tam siedzi w trzcinach i wyłazi, jak się ściemni.'],
              ['Co takiego?', 'Utopce. Trzy, może więcej. Kowalowa widziała je przy kładce, ledwo uciekła. Dziewki boją się chodzić po wodę.'],
              ['Czego ode mnie chcesz?', 'Ubij je, panie. Wieś się zrzuci. Zapłacę uczciwie, słowo sołtysa.'],
            ]
          : [
              ['What happened?', 'The lake, sir. East, past the field. Something sits in the reeds and comes out when it gets dark.'],
              ['What kind of something?', 'Drowners. Three, maybe more. The smith’s wife saw them by the footbridge and barely got away. The girls are afraid to fetch water.'],
              ['What do you want of me?', 'Kill them, sir. The village will pay. Honest coin, on my word as alderman.'],
            ],
      ),
      clues: [],
      witness: null,
      waitingLine: '',
      smallTalk: [
        {
          label: pl ? 'Co to za miejsce?' : 'What is this place?',
          reply: pl
            ? 'Wierzbowo, panie. Kiedyś stał tu gród, dziś zostały ruiny na północy. Po nocach coś tam świeci, ale nikt nie sprawdzał.'
            : 'Willowby, sir. There was a keep here once; only the ruins to the north are left. Something glows there at night, but nobody has gone to look.',
        },
      ],
      decisions: [
        {
          label: pl ? 'Zajmę się nimi.' : 'I will deal with them.',
          reply: pl
            ? 'Dzięki ci, panie. Jezioro jest na wschód od wsi, za polem. Rybak Mirek tam czeka, on ci wszystko pokaże.'
            : 'Thank you, sir. The lake is east of the village, past the field. Mirek the fisherman is waiting there.',
          consequence: pl ? 'Wiedźmin przyjął zlecenie na utopce.' : 'The witcher took the contract on the drowners.',
          next: { kind: 'slay', count: 3 },
        },
        {
          label: pl ? 'Za taką cenę? Poszukaj głupszego.' : 'For that price? Find a bigger fool.',
          reply: pl
            ? 'Jak uważasz, panie. Wieś sobie poradzi… jakoś.'
            : 'As you wish, sir. The village will manage… somehow.',
          consequence: pl ? 'Wiedźmin odmówił wsi pomocy.' : 'The witcher refused to help the village.',
          next: null,
        },
      ],
    };
  }
  return {
    index,
    title: pl ? 'Utopce znad jeziora' : 'Drowners by the Lake',
    npc: { name: pl ? 'Rybak Mirek' : 'Mirek the Fisherman', gender: 'male', color: '#4a5d6b' },
    place: {
      name: pl ? 'Jezioro za polem' : 'The Lake Past the Field',
      direction: 'east',
      distance: 'far',
      biome: 'lakeshore',
      features: ['water', 'rocks', 'dead_trees'],
      groundColor: '#5d7a45',
    },
    job: { kind: 'slay', count: 3, targetName: pl ? 'utopiec' : 'drowner', look: { shape: 'humanoid', color: '#3f5a4a', size: 1 } },
    objectiveText: pl ? 'Zabij utopce nad jeziorem' : 'Kill the drowners by the lake',
    greeting: pl ? 'Ubiłeś je! Widziałem z łodzi, panie.' : 'You killed them! I saw it from the boat, sir.',
    ...told(
      pl
        ? [
            ['Wiedziałeś, co tu siedzi?', 'Wiedziałem, kim byli. Tego z blizną na ręku poznałem. Janek, od Wierzbów.'],
            ['Znałeś ich?', 'Wszyscy znaliśmy. Utopili się zeszłej wiosny, kiedy sołtys kazał zamknąć śluzę, żeby mu młyn szedł. A teraz płaci za ich zabicie drugi raz.'],
            ['Czego chcesz?', 'Niczego, panie. Tylko… ich wdowy nie mają za co żyć. Pomyśl o tym, zanim weźmiesz jego srebro.'],
          ]
        : [
            ['You knew what was out here?', 'I knew who they were. The one with the scar on his arm, I knew him. Janek, from the willow farm.'],
            ['You knew them?', 'We all did. They drowned last spring, when the alderman had the sluice shut so his mill would turn. Now he pays to have them killed a second time.'],
            ['What do you want?', 'Nothing, sir. Only… their widows have nothing to live on. Think on that before you take his silver.'],
          ],
    ),
    clues: [],
    witness: null,
    waitingLine: pl ? 'Uważaj, panie, wciąż tam są!' : 'Careful, sir, they are still out there!',
    smallTalk: [],
    decisions: [
      {
        label: pl ? 'Biorę zapłatę i ruszam w drogę.' : 'I take my pay and move on.',
        reply: pl
          ? 'Rozumiem, każdy musi z czegoś żyć. Bywaj, wiedźminie.'
          : 'I understand, everyone has to live on something. Farewell, witcher.',
        consequence: pl ? 'Wiedźmin wziął zapłatę od sołtysa.' : 'The witcher took the alderman’s coin.',
        next: null,
      },
      {
        label: pl ? 'Oddaj moją zapłatę wdowom.' : 'Give my pay to the widows.',
        reply: pl
          ? 'Niech cię bogowie błogosławią. Wieś będzie o tobie śpiewać, a sołtys… sołtys będzie się wstydził.'
          : 'May the gods bless you. The village will sing of you, and the alderman… the alderman will be ashamed.',
        consequence: pl
          ? 'Wiedźmin oddał zapłatę wdowom topielców; sołtys stracił twarz.'
          : 'The witcher gave his pay to the drowned men’s widows; the alderman lost face.',
        next: null,
      },
    ],
  };
}

const list = (items: readonly string[]) => items.map((i) => `"${i}"`).join(', ');

export function jobWords(job: Job): string {
  if (job.kind === 'talk') return 'going somewhere to meet and talk with someone (no fight, nothing to gather)';
  if (job.kind === 'slay') return job.count === 1 ? 'defeating a single dangerous foe' : `defeating ${job.count} hostile foes`;
  return `gathering ${job.count} things`;
}

/**
 * How a model builds a landmark from blocks (`place.ts`, `Landmark`). The example is a windmill
 * because it uses everything at once: a body, a roof, a door, sails that turn.
 */
const LANDMARK_LINES = [
  '- landmark: the building or thing that makes the place what it is (a mill if it is a mill, a',
  '  wreck, a shrine, a pump station, a giant skeleton…), built from up to ' + MAX_PARTS + ' simple parts like toy blocks.',
  '  Make its shape say what it is: proportions, a roof, a door, a chimney, a mast. Each part:',
  `  {"shape": one of ${list(PART_SHAPES)} (wedge = a gable-roof prism, ridge along z),`,
  '   "size": [width x, height y, depth z] in metres, "at": [x, y, z] where its MIDDLE is,',
  '   "turn": degrees about the vertical, "tilt": [degrees about x, degrees about z],',
  `   "material": one of ${list(PART_MATERIALS)} (wall/roof are this world's own), "color": optional "#rrggbb",`,
  '   "spin": optional "x", "y" or "z" for a part that turns about its middle (sails, a wheel), so parts',
  '   that turn together share one "at"}.',
  '  Metres, the landmark\'s own centre at 0,0, ground at y 0, its front facing +z (toward the hero);',
  '  everything within 9 m of the centre and under 24 m high; a person is 1.8 m, a door 2 m tall.',
  '  Every "at" is the part\'s middle: a part on the ground has y = half its height, and a part resting on',
  '  another has y = the top of that one + half its own height. Example, a windmill:',
  '  {"name": "the old mill", "parts": [{"shape": "cylinder", "size": [5, 7, 5], "at": [0, 3.5, 0], "material": "wall"},',
  '   {"shape": "cone", "size": [6, 3, 6], "at": [0, 8.5, 0], "material": "roof"},',
  '   {"shape": "box", "size": [1.2, 2, 0.3], "at": [0, 1, 2.45], "material": "dark"},',
  '   {"shape": "box", "size": [0.6, 11, 0.2], "at": [0, 6, 2.8], "material": "wood", "spin": "z"},',
  '   {"shape": "box", "size": [11, 0.6, 0.2], "at": [0, 6, 2.8], "material": "wood", "spin": "z"}]}',
  '  (the two sails share their middle, so they turn together as one cross). Leave it out only for a place that',
  '  is truly nothing but nature.',
  '- assets: what stands there, for 3D models made from pictures, so IN ENGLISH whatever the language above:',
  '  [{"role": "landmark", "what": the landmark alone as it looks, at most 14 words, "size": [height, length] in metres:',
  '   its highest point and its whole footprint, roof and overhangs included, next to a 1.8 m person, erring larger},',
  '   {"role": "scatter", "what": a thing that stands or lies around the place many times over, at most 14 words,',
  '    "size": [height, length]}] — the landmark once when there is one, and one or two "scatter" things',
  '  ("a rusted pressure tank", "a cracked burial urn", "a coral head"). Each a single solid object, made the way',
  '  this world makes things; never a tree or plant (the world has its own), never ground, water or a crowd.',
  '  A new place is {"name", "direction", "distance", "biome", "features", "groundColor", "landmark", "assets"};',
];

/** How this quest is to stand to the chronicle: its own story, crossing the past at most once. */
function tieLines(tie: Tie): string[] {
  const own = 'THIS QUEST is a story of its own, NOT a sequel to the earlier ones: new trouble, mostly new people and new places.';
  if (tie === 'place') {
    return [
      own,
      'It crosses the past in one way only: one of its steps happens at a place already standing in this world',
      '(listed below), and may show what became of it. Nobody from those quests needs to appear.',
    ];
  }
  if (tie === 'person') {
    return [
      own,
      'It crosses the past in one way only: one person already met (from PEOPLE ALREADY IN THIS WORLD) takes part,',
      'with a new trouble of their own, not the old one continued.',
    ];
  }
  if (tie === 'echo') {
    return [
      own,
      'It crosses the past in one way only: ONE decision from THE WORLD REMEMBERS comes back as its consequence,',
      'months on — something the hero chose then has grown into this trouble or into a help. Someone who lived with',
      'that consequence says it plainly, in their own words, once; the quest is about the new trouble, not the old one.',
    ];
  }
  return [own, 'The past may show at most in a passing remark or a rumour; do not build on it.'];
}

/** Whether to go back to a place: always free within the quest, and to an older one only when the tie says so. */
function placeAdvice(ctx: BeatContext, mood: QuestMood): string {
  const ours = ctx.history.some((s) => s.placeName);
  const grow = 'Otherwise build a new place, in a direction and distance nothing stands at yet (the world grows outward).';
  const older = ctx.places.filter((p) => !ctx.history.some((s) => s.placeName === p.name));
  if (mood.tie === 'place' && older.length) {
    return `This quest is to pass through one of the places from before it (${list(older.map((p) => p.name))}) in one of its steps, unless a step so far already has. ${grow}`;
  }
  return `${ours ? 'A place this quest has already been to may be used again. ' : ''}The older places stay standing but are no part of this quest unless it truly needs one — never required. ${grow}`;
}

/**
 * How new people are named (`names.ts`): from the world's own culture, never the generic-fantasy
 * names models reach for, and starting with the letters the game drew.
 */
function nameLines(ctx: BeatContext, language: string): string[] {
  const lines = [
    'NAMES. A new person’s name comes from THIS world’s own culture: the names its people would really give',
    `their children, judging by who they are, what they build and the words they use; where the world does not`,
    `say otherwise, names that sound natural to a speaker of ${language}. Ordinary, varied, believable, like a real`,
    'people’s names, not the generic fantasy names a storyteller reaches for. Never any of these, nor a variant',
    `or a near-spelling of one: ${OVERUSED_NAMES.join(', ')}.`,
  ];
  if (ctx.initials) {
    lines.push(
      `Drawn by the game: a NEW npc’s given name starts with "${ctx.initials.npc}", a NEW witness’s with`,
      `"${ctx.initials.witness}" (in a script without Latin letters, with that sound). Someone already met keeps their name.`,
    );
  }
  lines.push('');
  return lines;
}

/** Every name the world has used, living and dead, which no new character may take. */
function takenNames(ctx: BeatContext): string[] {
  const all = [...ctx.characters.map((c) => c.name), ...(ctx.dead ?? [])];
  return all.filter((n, i) => n && all.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === i);
}

/** What the quest feels like, and so what its decisions are: a dilemma only in a grim one. */
/**
 * Plain speech (owner, 30 Nov 2026: a line like "the afterimage of a great idea that was never allowed to
 * be" — nobody talks like that). A quick fix in the prompt while the real measure of new terms is worked out.
 */
export const PLAIN_SPEECH = [
  'PLAIN WORDS. People talk simply and to the point, in everyday spoken language, the way a villager, a',
  'shopkeeper or a soldier really talks: short, concrete sentences about what happened, who, where and what they',
  'want. No poetic metaphors, no abstractions, no lofty or philosophical phrasing, no riddles. Wrong: "It is the',
  'afterimage of a great idea that was never allowed to be." Right: "They wanted to build a bridge here. The',
  'council stopped it." Do not bury the player in new names and terms: at most one new name or term of this world',
  'in a line, and only when it matters; call a thing by its plain word rather than by an invented name.',
  'This holds for every personality and every voice. A mysterious, wise or visionary person shows it in what they',
  'hold back, not in being hard to understand: at most one image or saying in a line, the rest plain. Asked to',
  'explain, anyone explains in simpler words than before, never in a new riddle.',
];

/**
 * How a line is built (owner, 1 Dec 2026, over Felicjan's opening: "too packed with information — the story
 * is pushed at the player instead of flowing"). Measured on production openings before it: every greeting
 * over 8 words (17.7 on average), lines of one size (19 words ± 21 %), four clauses a line, 8 % of lines
 * defining a word in an aside. Shared with `freePrompt`.
 */
export const ONE_THING = [
  'ONE THING AT A TIME. Each line carries ONE new piece of information, no more; the next comes when the hero',
  'reacts. Vary the length the way people do: some lines are two or three words ("Not here. Inside."), some',
  'two or three sentences, never every line the same size. No asides that define a word in passing (", the',
  'gate that holds the river back,", "Brana, our ferrywoman,"): a new name or thing is understood from what is',
  'happening around it, or explained only when the hero asks. No filler like "usually", "however", "you see",',
  'and never "energy", "power" or "magic" without a concrete thing you could see, hear or touch.',
];

const TONE_LINES: Record<Tone, string[]> = {
  grim: [
    'THIS QUEST’S TONE: grim and grey. Make the decisions real choices with a cost — mercy or coin, truth or',
    'peace, a promise kept or broken — so that each one leads to a genuinely different story.',
  ],
  adventure: [
    'THIS QUEST’S TONE: adventure. Danger, wonder and a clear goal; nobody needs to be morally grey and there is',
    'no dilemma. The decisions are different ways to go about it — bold, clever, careful, kind — each leading',
    'somewhere genuinely different.',
  ],
  light: [
    'THIS QUEST’S TONE: light. A small, easy, warm errand that shows off this world: its everyday life, trades,',
    'customs, food, festivals, oddities and the people in it. Low stakes, no dilemma, nobody dies, nobody is a',
    'villain. Foes, if the step has any, are pests or a nuisance. The decisions are different ways to help, each',
    'pleasant, each leading somewhere different. Keep it short and simple.',
  ],
  comic: [
    'THIS QUEST’S TONE: comic. Make the player laugh: an absurd problem taken deadly seriously, a vain, stubborn',
    'or ridiculous character, misunderstandings, this world’s quirks played for laughs, a punchline of an ending.',
    'Nobody dies; foes are more silly than grim. The decisions are funny alternatives, each leading somewhere',
    'different. Funny in the characters’ own lines, never a narrator winking.',
  ],
};

function meetingWords(m: Meeting): string {
  return m.name ? `"${m.name}", already met (${m.who})` : `someone NOT met yet: ${m.who}`;
}

/** Who a talk step's npc is: whom the decision went to meet, never by default whoever was just left. */
function talkNpc(ctx: BeatContext): string[] {
  const last = ctx.history.at(-1);
  const left = last ? [last.npcName, ...(last.witnessName ? [last.witnessName] : [])] : [];
  const notLeft = left.length
    ? ` It is not ${left.map((n) => `"${n}"`).join(' or ')}, whom the hero has just left, unless that is who the decision named.`
    : '';
  if (last?.meet?.name) {
    return [`The "npc" is the person the hero set out to meet: "${last.meet.name}" (${last.meet.who}), with exactly that name.`];
  }
  if (last?.meet) {
    return [
      `The "npc" is the person the hero set out to meet: ${last.meet.who}. They have not been met yet: a NEW character with a name of their own.${notLeft}`,
    ];
  }
  return [`The "npc" is the person the last decision sends the hero to meet: a new character, or one already met (same exact name).${notLeft}`];
}

function thisStep(ctx: BeatContext, hub: string): string[] {
  const job = ctx.job;
  const mood = ctx.mood ?? DEFAULT_MOOD;
  if (!job) {
    return [
      `THIS STEP IS THE OPENING. The hero meets someone (the "npc") in ${hub}, who presents a problem.`,
      ...(ctx.characters.length
        ? [
            mood.tie === 'person'
              ? 'The npc may be the person already met who returns in this quest (see above), or someone new who leads the hero to them.'
              : 'Someone the hero has not met yet, with a name of their own: the world grows with every quest.',
          ]
        : []),
      `Set "place" to "village" (that is ${hub}).`,
      ...noveltyBudget(ctx, hub),
    ];
  }
  const where = [
    'Where it happens ("place"): either a NEW place, built from these blocks, so choose only from them:',
    '- name: an evocative name of its own (required; the landmark has a name of its own besides)',
    `- direction from ${hub}: one of ${list(DIRECTIONS)}`,
    `- distance: one of ${list(DISTANCES)}`,
    `- biome: one of ${list(BIOMES)}`,
    `- features: 1 to 4 of ${list(FEATURES)}`,
    '- groundColor: a "#rrggbb" colour that suits the mood of the place',
    ...LANDMARK_LINES,
    ctx.places.length
      ? `or a place already standing in this world, given as {"name": "<its exact name>"}: ${list(ctx.places.map((p) => p.name))}. ${placeAdvice(ctx, mood)}`
      : '',
    job.kind === 'talk' ? `or "village" to have the meeting in ${hub}.` : '',
  ].filter(Boolean);
  const npc = 'The "npc" is the person the hero talks to there: a new character, or one already met (same exact name).';
  if (job.kind === 'talk') {
    return [`THIS STEP: the hero goes to meet someone and talk (given by the last decision).`, ...where, ...talkNpc(ctx)];
  }
  const shapes = job.kind === 'slay' ? ENEMY_SHAPES : ITEM_SHAPES;
  return [
    job.kind === 'slay'
      ? job.count === 1
        ? 'THIS STEP: the hero must defeat a single dangerous foe at the place — a creature, machine, spirit, whatever this world fears — bigger than a common one (size 1.5 to 2). Count 1, given.'
        : `THIS STEP: the hero must defeat ${job.count} hostile foes at the place. Count ${job.count}, given; choose foes that belong to this world, the place and the story.`
      : `THIS STEP: the hero must gather ${job.count} things lying at the place. Count ${job.count}, given; choose what suits this world and the story.`,
    `THE HERO DID NOT KNOW WHAT WAITS HERE: they set out with "${ctx.history.at(-1)?.chose ?? ''}", not to fight or gather.`,
    'Make the job follow from the story: what they find at the place is what the last step was about, and the',
    'clues here are its traces (tracks, damage, something dropped). The npc speaks of it once the job is done.',
    'A STEP OF SEVERAL SCENES: the hero arrives and sees it ("arrival"), deals with it, looks around, then talks.',
    ...where,
    `${npc} They are at the place and speak once the job is done.`,
    `What the targets look like ("look"): shape is one of ${list(shapes)}; a "#rrggbb" colour; size 0.5 to 2.`,
  ];
}

/*
 * HOW MUCH IS NEW AT ONCE (owner, 30 Nov 2026: "the game should be casual, above all its start, the first
 * quest, the first line; one or two things in the first beat; the aim is a narration that makes you curious,
 * not flooding the player with terms"). Measured on the production quests the same day: 1.38 new terms a
 * line over the first five lines against 0.28 after the twentieth, 9 % of them explained where first said,
 * 65 % never heard again. So the opening is given a budget, and every step is told what the player has
 * already heard (`knownTerms`), so that everything else counts as new and is explained.
 */

/** The opening's budget of new names and terms: two in a world's very first quest, three in a later one. */
function noveltyBudget(ctx: BeatContext, hub: string): string[] {
  const first = !ctx.chronicle.length && !ctx.characters.length;
  if (first) {
    return [
      'THE PLAYER HAS JUST ARRIVED IN THIS WORLD AND KNOWS NOTHING OF IT. This is their very first conversation, so',
      'keep it casual and easy to follow: everyday speech, a small concrete problem anyone understands at once.',
      `In the WHOLE step (title, objective, greeting, story, small talk, clues, witness and decisions together) bring in`,
      `at most TWO new names or terms of this world besides the npc's own name and ${hub}. Call everything else by its`,
      'plain everyday word ("the well", "the old mine", "the night guard", "the sickness"), never by an invented name.',
      'Each of the two comes in only when the scene needs it and is understood from the situation, never defined in an',
      'aside. The greeting brings in nothing new, not even the npc’s name. The aim is curiosity: one strange detail the',
      'player wants to ask about, not a lesson about the world. Leave the rest of the world for later steps and quests.',
    ];
  }
  return [
    'This is the first conversation of a new quest: keep it easy to follow. In the whole step bring in at most THREE',
    'new names or terms the player has not heard yet, each understood from the situation rather than defined in an',
    'aside; call everything else by its plain everyday word. The greeting brings in nothing new.',
  ];
}

const TERMS_MAX = 40;

/**
 * The names and terms the player has already heard in this world, newest last: the hub, the world's name, the
 * places and people met, and every capitalised word or run of words in what this quest and the chronicle say
 * (a word that opens a sentence is not counted, being capitalised for that alone). A guess, not a glossary the
 * game keeps: a lowercase term is not caught, and the prompt only uses the list to tell the new from the known.
 */
export function knownTerms(ctx: BeatContext): string[] {
  const world = ctx.world ?? classicWorld(ctx.lang);
  const out: string[] = [];
  const add = (t: string | null | undefined) => {
    const term = t?.trim();
    if (!term || term.length < 2) return;
    const at = out.findIndex((o) => o.toLowerCase() === term.toLowerCase());
    if (at >= 0) out.splice(at, 1);
    out.push(term);
  };
  add(world.name);
  add(world.hub);
  const texts: string[] = [];
  for (const q of ctx.chronicle.slice(-5)) {
    add(q.title);
    for (const st of q.steps) texts.push(st.chose, st.consequence);
    texts.push(q.ending);
  }
  for (const p of ctx.places) add(p.name);
  for (const c of ctx.characters) add(c.name);
  for (const d of ctx.dead ?? []) add(d);
  for (const st of ctx.history) {
    add(st.placeName);
    add(st.npcName);
    texts.push(st.situation, st.heard ?? '', st.chose, st.consequence);
  }
  for (const t of texts) for (const term of capitalisedRuns(t)) add(term);
  return out.slice(-TERMS_MAX);
}

/** Runs of capitalised words in a text, leaving out a word that only opens a sentence. */
export function capitalisedRuns(text: string): string[] {
  const runs: string[] = [];
  let run: string[] = [];
  let opens = true;
  const flush = () => {
    if (run.length) runs.push(run.join(' '));
    run = [];
  };
  for (const m of text.matchAll(/[\p{L}\p{M}'’-]+|[^\p{L}\p{M}\s'’-]+/gu)) {
    const tok = m[0];
    if (!/\p{L}/u.test(tok)) {
      flush();
      if (/[.!?…:;"„”“«»—–()[\]]/u.test(tok)) opens = true;
      continue;
    }
    const capital = /^\p{Lu}\p{Ll}/u.test(tok);
    if (capital && (!opens || run.length)) run.push(tok);
    else flush();
    opens = false;
  }
  flush();
  return runs;
}

function knownLines(ctx: BeatContext): string[] {
  const terms = knownTerms(ctx);
  return [
    `WHAT THE PLAYER ALREADY KNOWS: ${list(terms)}. These may be used freely. Any other name or term of this world`,
    'is NEW to the player: bring one in only when the scene needs it, at most one in a line, and let it be understood',
    'from what is happening, never defined in an aside. Wrong: "Brana, our ferrywoman, saw it." Right: "Ask Brana.',
    'She takes people across every morning." Wrong: "The sluice, the gate that holds the river back, is open."',
    'Right: "Someone opened the sluice. The whole field is under water." A thing that can be said in plain everyday',
    'words needs no name of its own.',
  ];
}

/**
 * What kind of thing the npc's first line is. Left to choose, the model opened 14 openings of 18 with a
 * warning ("Uważaj na…", "Nie stój tak…", measured 1 Dec 2026 on production worlds) once the greeting was
 * told to react to the moment — so, like the jobs and the mood, the game draws it and the model is told.
 */
export const GREETING_KINDS = {
  busy: 'caught mid-work, they talk to the work or to themselves, not yet to the hero.',
  mistaken: 'they take the hero for someone they were waiting for, or say who they expected instead.',
  relief: 'plain relief that anyone at all has come.',
  grumble: 'a complaint about something right there: the weather, a thing that broke, the day they are having.',
  question: 'a blunt question to the hero about something in front of them, before any hello.',
  argument: 'the tail of a quarrel with someone else, then they notice the hero.',
  wary: 'wary and low-voiced: who saw the hero come, or why they are here.',
  warning: 'a real warning about something dangerous right there.',
} as const;
export type GreetingKind = keyof typeof GREETING_KINDS;

/** The greeting's kind for a beat: drawn from the beat's own seed and number, so the demo needs nothing new. */
export function greetingKind(ctx: Pick<BeatContext, 'seed' | 'index' | 'initials'>): GreetingKind {
  const kinds = Object.keys(GREETING_KINDS) as GreetingKind[];
  let h = 2166136261;
  for (const ch of `${ctx.seed}|${ctx.index}|${ctx.initials?.npc ?? ''}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return kinds[h % kinds.length];
}

/** The decisions as the game drew them (`planDecisions`): how many, and where each leads. */
function drawnDecisionLines(ctx: BeatContext): string[] {
  const out: string[] = [];
  out.push(`THE DECISIONS that end this step: exactly ${ctx.plan.length}, in this order. Each one is given:`);
  ctx.plan.forEach((next, i) => {
    out.push(
      !next
        ? `${i + 1}. ENDS the quest: its "reply" is the epilogue, how it ends for everyone involved.`
        : next.kind === 'talk'
          ? `${i + 1}. leads on to a step of ${jobWords(next)}: write it as a course of action the hero takes, not what it will turn up.`
          : `${i + 1}. leads on to a step whose task the hero does not know yet (the game has drawn it: ${jobWords(next)}). The label says only WHERE the hero goes and WHY, in their own words and naming a place or thing from this conversation; never foes, intruders, fighting, chasing off, killing, hunting or gathering, nor does its consequence.`,
    );
  });
  if (ctx.plan.length === 1) {
    out.push(
      'With one decision there is nothing to choose here: its label is the hero simply taking it on or setting off, short and in their own manner.',
    );
  }
  return out;
}

const KIND_WORDS: Record<JobKind | 'end', string> = {
  talk: 'the hero goes to meet and talk with someone (no fight, nothing to gather)',
  slay: 'the hero goes to a place where something hostile waits, to be fought there',
  collect: 'the hero goes to a place where things have to be found and gathered',
  end: 'ENDS the quest: its "reply" is the epilogue, how it ends for everyone involved',
};

const KIND_NAMES: Record<JobKind, string> = { talk: 'a talk', slay: 'a fight', collect: 'a search' };

/**
 * The decisions as the model chooses them (`StepShape`): how many inside the frame, where each leads,
 * and the rule that each rests on something said in this step — the reason for the change.
 */
function chosenDecisionLines(ctx: BeatContext, shape: StepShape): string[] {
  const kinds: (JobKind | 'end')[] =
    shape.ending === 'only' ? ['end'] : shape.ending === 'may' ? ['talk', 'slay', 'collect', 'end'] : ['talk', 'slay', 'collect'];
  const rhythm = ctx.rhythm?.length ? ctx.rhythm : [ctx.job?.kind ?? 'talk'];
  const here = rhythm[rhythm.length - 1];
  const many = shape.min === shape.max ? `exactly ${shape.min}` : `${shape.min} to ${shape.max}`;
  const out = [
    `THE DECISIONS that end this step: ${many}. YOU choose how many and where each one leads ("leads"), from what was said in this step.`,
    ...kinds.map((k) => `- "${k}": ${KIND_WORDS[k]}.`),
  ];
  if (shape.ending === 'only') {
    out.push('This is the last step: every decision ends the quest, each in a different way.');
    return out;
  }
  out.push(
    `THE QUEST'S RHYTHM so far, step by step: ${rhythm.map((k, i) => (i === rhythm.length - 1 ? `${KIND_NAMES[k]} (this step)` : KIND_NAMES[k])).join(' → ')}.`,
    'Good quests alternate, as The Witcher’s designers put it: "there is gameplay, there is story, there is gameplay,',
    'there is story". After a talk the hero does something (a fight, a search); after a fight or a search there is',
    `someone to talk to. So a decision does not lead to ${KIND_NAMES[here]} again unless the story plainly calls for it, and two`,
    'decisions never lead to the same kind.',
    ...(shape.min === 1
      ? [
          'ONE OR MORE: offer a real choice (two ways that each make sense, said aloud in this step) only where the hero',
          'could honestly go either way; where the conversation leaves one obvious way on, give one decision, its label the',
          'hero simply taking it on or setting off, short and in their own manner.',
        ]
      : []),
    ...(shape.ending === 'may'
      ? ['A decision may end the quest here ("end") when the trouble could honestly be settled now; at least one decision goes on.']
      : []),
    'EVERY DECISION RESTS ON SOMETHING SAID IN THIS STEP (by the npc, the witness, a clue’s reply or a smallTalk answer),',
    'never on a person, place or danger nobody has spoken of:',
    '- "talk" goes to someone this step named or spoke of ("my sister at the mill", "the old keeper"), or to someone in',
    '  PEOPLE ALREADY IN THIS WORLD; never a person who appears for the first time in the label. If only the witness, a',
    '  clue or a smallTalk answer spoke of them, the decision sets "after" to that.',
    '- "slay" goes where something said here points at danger or at whoever caused the trouble; "collect" where',
    '  something said here points at things to find, recover or gather.',
    '- If you want a decision the conversation does not support yet, add it to the conversation first: a story part,',
    '  the witness or a clue’s reply says it.',
    'The label of a "slay" or "collect" decision says WHERE the hero goes and WHY, in their own words, naming a place or',
    'thing from this conversation. It may name a danger or a thing only as this conversation already named it ("the',
    'brooms in the old hall"), never a foe, a creature or an item nobody spoke of; how many there are and what exactly',
    'waits is found on arrival. A "talk" label says whom the hero will go to.',
  );
  return out;
}

/** The prompt for one beat. Everything the model may choose, and everything it may not, is in it. */
export function beatPrompt(ctx: BeatContext): string {
  const language = languageName(ctx.lang);
  const chronicle = ctx.chronicle.slice(-5);
  const world = ctx.world ?? classicWorld(ctx.lang);
  const mood = ctx.mood ?? DEFAULT_MOOD;
  const lines: string[] = [
    'You are the storyteller of an RPG played like a branching text adventure: the quest is written one step at a',
    'time, and the hero’s decisions decide what comes next.',
    '',
    ...worldLines(world),
    '',
    ...CONTENT_RULES,
    '',
  ];
  if (chronicle.length) {
    lines.push('THE WORLD REMEMBERS the hero’s earlier quests (the world’s past, not this quest’s plot):');
    for (const q of chronicle) {
      const chose = q.steps.map((s) => `chose "${s.chose}" (${s.consequence})`).join('; then ');
      lines.push(`- "${q.title}": ${chose}. Ending: ${q.ending}`);
    }
  }
  if (chronicle.length || ctx.places.length || ctx.characters.length) lines.push(...tieLines(mood.tie), '');
  const living = ctx.characters.filter((c) => !isDead(c.name, ctx.dead));
  if (living.length) {
    lines.push(
      `PEOPLE ALREADY IN THIS WORLD (whoever of them takes part is written with this exact name, in the same voice and manner): ${living
        .map((c) => {
          const about = [c.voice, c.persona && personaWords(c.persona), c.craft && `craft: ${c.craft}`].filter(Boolean).join('; ');
          return about ? `"${c.name}" (${about})` : `"${c.name}"`;
        })
        .join(', ')}.`,
      '',
    );
  }
  lines.push(...nameLines(ctx, language));
  const taken = takenNames(ctx);
  if (taken.length) {
    lines.push(
      `NAMES ALREADY TAKEN: ${list(taken)}. Each belongs to one person only, living or dead. Someone who returns`,
      'is written with exactly that name. A NEW character never gets any of these names, nor a first name or a',
      'surname from one of them (no second "Takeda", no "Marta Nowak" beside a "Marta", no son named after his',
      'father), so the player never mistakes one person for another.',
      '',
    );
  }
  if (ctx.dead?.length) {
    lines.push(
      `THE DEAD: ${list(ctx.dead)}. They are dead for good. None of them is ever the "npc" or the "witness", none of`,
      'them appears, speaks, fights or is met again, not under another title or as a ghost, unless this world’s',
      'magic is stated to raise the dead. Others may only speak of them as dead: grieve them, curse them, inherit',
      'their feuds, find their bodies.',
      '',
    );
  }
  if (ctx.history.length) {
    lines.push(`THIS QUEST SO FAR ("${ctx.title ?? ''}"):`);
    ctx.history.forEach((s, i) => {
      lines.push(
        `${i + 1}. At ${s.placeName ?? world.hub}${s.done ? `, where the hero ${s.done}` : s.left ? ', where the hero left the job undone' : ''}, ${s.npcName}: ${s.situation}`,
        ...(s.heard ? [`   Also heard there: ${s.heard}`] : []),
        ...(s.found ? [`   The hero looked into: ${s.found}`] : []),
        ...(s.missed ? [`   The hero passed by: ${s.missed}`] : []),
        `   The hero decided${s.own ? ' in their own words' : ''} (said to ${s.to ?? s.npcName}): "${s.chose}" — ${s.consequence}`,
        ...(s.meet ? [`   and set out to meet: ${meetingWords(s.meet)}`] : []),
      );
    });
    if (ctx.history.at(-1)?.own) {
      lines.push(
        'THE PLAYER STEERED THE QUEST: the last decision was typed by the player, not picked from the ones offered.',
        'This step carries out exactly what the hero said — where they go, whom they seek, how they go about it —',
        'even where it leaves the path the story seemed to lay out. Bend the story to the hero’s plan, never the plan',
        'back to the story.',
      );
    }
    lines.push(
      `Now write step ${ctx.index + 1} of at most ${MAX_BEATS}. It follows directly from the last decision and honours it.`,
      ...(ctx.history.some((s) => s.found || s.missed)
        ? [
            'What the hero did counts as much as what they said: something they looked into may give them an edge here',
            '(they recognise a mark, they know a name), something they passed by may come back against them. Use one of',
            'these if it fits, quietly, without pointing at it.',
          ]
        : []),
      '',
    );
  }
  lines.push(...knownLines(ctx), '');
  lines.push(...thisStep(ctx, world.hub), '');
  lines.push(...(ctx.shape ? chosenDecisionLines(ctx, ctx.shape) : drawnDecisionLines(ctx)));
  lines.push(...TONE_LINES[mood.tone], 'Never two decisions that are two ways of saying the same thing.', '');
  lines.push(
    'HOW IT IS TOLD. This is a conversation with a real person, not a briefing, and the hero walked into the middle',
    'of their day. The "greeting" is AT MOST 8 WORDS and reacts to what is happening right now: the hero walking up,',
    'the work in their hands, the thing lying at their feet, the weather. It introduces nobody and explains nothing.',
    'Wrong: "You stand in my way, novice. I am Felicjan, keeper of the archive, and the fire spirit has fled."',
    `THIS GREETING'S KIND is drawn by the game, like the decisions: ${GREETING_KINDS[greetingKind(ctx)]} Find words`,
    'that only this person, in this place, would say. Not a warning ("Watch out", "Careful", "Mind the…", "Don’t',
    'stand there") unless the kind says so, and none of the stock openings "Finally", "Thank the gods", "Third time',
    'today", "Can you…?".',
    'The story then comes out in 2 to 4 parts, a little at a time, and what they want',
    'comes last. Let them hesitate, dodge, contradict themselves, get one detail wrong. Concrete details (a smell,',
    'the time of night, a broken thing), not abstractions.',
    'THE HERO IS NOT AN INTERVIEWER. Every "ask" is the hero REACTING to what was just said, with an attitude, in',
    'their own voice: pressing, doubting, bargaining, joking, accusing, comforting, impatient. Never a generic',
    'prompt to go on: no "What happened?", "What did you see?", "What do you want?", "Tell me more.", "What is',
    'wrong?", "How does it look?" and no such words in other languages. Wrong: "What happened?" Right: "Three nights',
    'and you only come to me now?", "And who pays for my boots?", "You are shaking. Was it you?" The hero is no',
    'fixed persona: across the step their lines take different attitudes, so the player hears choices of tone.',
    'THE NPC HIDES SOMETHING. Decide it first ("hides"): one thing they know and will not volunteer (their own part',
    'in it, a debt, who they really suspect, what they took). Their story steps around it; it comes out only through',
    'a clue’s "reply", the witness, or a later story part when the hero presses. Never confessed in the greeting.',
    'THE WORLD SPEAKS FIRST. The greeting or the first part points at something right there — one of the clues, the',
    'damage, the work in their hands — so the player looks around before being told. A gesture may go in round',
    'brackets, short and in the language above, at most one in a line: "(wipes the soot off his hands) Gone. Like',
    'that." It is shown, never read aloud. When the npc has a "craft", they keep working while they talk.',
    'More of the truth is found, not told: 1 or 2 "clues" are things lying at the place the hero can examine',
    '(claw marks, a torn shawl, a letter, fresh digging), and each one lets the hero ask the npc about it — and',
    'the npc then admits something they did not say. A "witness" may stand there too: someone else with their own',
    'version, a rumour, or a reason to want the opposite of what the npc wants.',
    'The player hears the greeting and the story parts, and only then the decisions and the questions, so none of',
    'them may refer to anything not yet said (a clue’s question is offered only after it is examined).',
    'A DECISION IS AN INTENTION, NOT A CONCLUSION. Its "label" says what the hero will do ("I will search the',
    'burnt barn.", "I will track the beast by the pen tonight."), never what doing it will prove or uncover: no',
    'culprit, no hidden motive, no fact the hero has not been told. Wrong: "I will search the ashes and find',
    'proof the blacksmith did it." when nobody has named the blacksmith. The truth comes out in the NEXT step,',
    'while the hero does what they chose, so the "consequence" also says only what the hero set out to do;',
    'what is found is for the next step to write. A decision that ends the quest may name only who and what the',
    'player has already heard of.',
    'Every decision is said to the npc, who answers it ("reply"); never address the witness in a label. A decision',
    'that follows up something the witness said speaks of them in the third person ("I will find the friend Tiago',
    'spoke of.") and sets "after": "witness".',
    'A decision that sends the hero to meet someone NEW says who they are as the hero knows them ("I will find',
    'whoever keeps the sluices.", "I will ask the old miner the ferrywoman spoke of.") and never gives them a name nobody',
    'has said: the hero cannot know it yet. The npc may name them in the "reply", and the next step gives the name.',
    'Each decision rests on the npc’s greeting and story parts by default. A decision that only makes sense',
    'after something optional — the witness, a clue, or the answer to a "smallTalk" question — sets "after":',
    '"witness", "clue 1", "clue 2", "question 1" or "question 2" (smallTalk in order), and the game offers it only',
    'once the hero has heard that; at least one decision must need none of them. If a smallTalk answer names',
    'someone or something, a decision that uses it waits for that question.',
    '',
    'THEY ARE CHARACTERS, NOT NARRATORS (owner: "like people in a theatre or a film, not the narrator of a book").',
    'Every person has a temperament and a way of talking, which their "voice" describes, and every line of theirs',
    'sounds like it: a gruff smith in clipped half-sentences, a frightened girl who rambles and backtracks, a liar',
    'smooth and a little too eager, a proud elder who answers a question with a question. Nobody explains everything',
    'in order or puts the truth in the clearest words: they trail off (…), interrupt themselves, dodge, answer a',
    'different question, exaggerate, lie, joke, snap, now and then a saying or a curse. Half-sentences are fine.',
    'What matters most to them comes out sideways, and some of it only when the hero presses. The npc and the',
    'witness never sound alike. The player must still be able to follow: the facts a decision needs are said',
    'somewhere, just not tidily.',
    'Character shows in BEHAVIOUR, not in epithets: what they do while talking, what they refuse to look at, how they',
    'take the hero’s pushback. Nobody calls the hero names or lectures them in the greeting ("novice", "stranger",',
    '"you stand in my way"), and nobody describes themselves ("I am a simple man", "as a scholar I…").',
    ...personaLines(ctx.personas),
    '',
    ...PLAIN_SPEECH,
    '',
    ...ONE_THING,
    '',
    'IT IS SPOKEN DIALOGUE, read aloud by a voice actor. Every "greeting", "say", "waitingLine", every "reply" and',
    'everything the witness says is that person’s own words to the hero, in the first person ("I", "my',
    'daughter"), addressing them as "you". Never narration, no stage directions but one short gesture, never the speaker in the third',
    'person, never "she says that…". Wrong: "Helena weeps and says her daughter-in-law hanged herself."',
    'Right: "My Hania… she hanged herself. On the old willow, by the graves." A sound the voice actor makes',
    `goes in as an audio tag, in English and square brackets whatever the language above, only one of: ${TAG_LIST}`,
    '— at most one or two in a line, where it matters ("[coughs] The dust… it is everywhere."). No other square',
    'tags; round brackets only for the one short gesture above, never a sound or a description of the voice. A',
    'clue’s "text" is the hero’s own eye, first person ("Claw marks, and too high for a wolf.").',
    'Every "label" and "ask" is the hero’s own spoken line, short: at most 12 words, one sentence. That holds for the',
    'witness’s "talk" too: its "label" is what the hero says to the witness ("And you just watched?"), never a',
    'description of the talk ("Felicjan speaks of the escape.").',
    `Write everything the player reads in ${language}. Keep each line under 280 characters.`,
    `Make it original${mood.tone === 'grim' ? ', with a twist or a hint of moral greyness' : ''}. Inspiration: ${ctx.seed}.`,
    '',
    'Answer with ONE JSON object and nothing else, no markdown fence, with these keys:',
    '{',
    '  "title": string (the quest’s title),',
    '  "npc": {"name": string, "gender": "male" or "female", "age": "young", "middle_aged" or "old" (picks their voice),',
    '          "color": "#rrggbb" for their clothes,',
    `          "voice": string (in English, to design their voice: "Native ${language}. Male or Female, <age range>. Persona: <2–5 words>. Emotion: <2–3 adjectives>." then one sentence on timbre, pace and how they talk${ctx.personas ? ' as their personality type' : ''}, never on how they sound recorded (no phone, radio, echo) and never a sound that is not their voice (no ticking, clicking, rattling); never a manner that makes them hard to follow (riddles, metaphors, speaking in hints); for someone already met, what you were told),`,
    '          "appearance": string (IN ENGLISH whatever the language above, at most 20 words: how they look, for a 3D model of',
    '                        them: build, age, clothes, hair, nothing held — "a stooped old woman in a patched green wool dress and',
    '                        leather apron, grey braid"; for someone already met, what you were told),',
    `          "craft": one of ${craftLines()}, or null — a workplace the game builds beside them and a tool they work`,
    '                   with; only for someone whose trade is plainly one of these and who would be at work where they',
    '                   stand. Most people have none and just walk about; but the npc of a step is best met in the',
    '                   middle of their work, so give them one whenever one fits who they are. For someone',
    '                   already met, what you were told},',
    ctx.job ? '  "place": {...} or {"name": string}' + (ctx.job.kind === 'talk' ? ' or "village",' : ',') : '  "place": "village",',
    ctx.job && ctx.job.kind !== 'talk'
      ? '  "targetName": string (singular noun for one of the things), "look": {"shape": string, "color": string, "size": number},'
      : '',
    ctx.job?.kind === 'collect'
      ? '  "targetProp": string (IN ENGLISH whatever the language above, at most 12 words: one of the things alone as it looks, for a 3D model — "a cracked green glowing reactor core"),'
      : ctx.job?.kind === 'slay'
        ? '  "targetProp": string (IN ENGLISH whatever the language above, at most 20 words: one of them alone as it looks, for a 3D model — "a gaunt drowned man with grey-green skin, rags and weeds in his hair", "a fat grey rat the size of a dog with yellow teeth and a bald tail"; it must be the look\'s shape),'
        : '',
    '  "hides": string (IN ENGLISH, one sentence, for the storyteller only, never shown: what the npc will not volunteer and what brings it out — a clue, the witness, or pressing),',
    ctx.job && ctx.job.kind !== 'talk'
      ? '  "arrival": string (what the hero mutters on first seeing the place and what is there, at most 12 words, spoken, no explanation),'
      : '',
    '  "objectiveText": string (one line for the journal: what to do in this step),',
    ctx.job && ctx.job.kind !== 'talk'
      ? '  "waitingLine": string (what the npc says if talked to before the job is done: short, and never the greeting again),'
      : '',
    '  "greeting": string (at most 8 words, reacting to the moment),',
    '  "story": [{"ask": string (the hero’s reaction to the line before, with an attitude), "say": string (the npc’s next part: one new thing)}],',
    '  "smallTalk": [{"label": string (the hero picking up something in the story, in their own tone), "reply": string}],',
    `  "clues": [{"name": string (a few words), "text": string, "remark": string (what the hero mutters seeing it from a few steps off, at most 8 words, no explanation: "Fresh. Someone was here tonight."), "ask": string, "reply": string, "shape": one of ${list(ITEM_SHAPES)},`,
    '             "prop": string (IN ENGLISH whatever the language above, at most 12 words: the object alone as it',
    '                     looks, for a 3D model — "a torn blue wool shawl caught on a thorn branch")}],',
    '  "witness": {"name": string, "gender": string, "age": string, "color": string, "voice": string, "appearance": string,',
    '              "craft": as for the npc, or null,',
    '              "greeting": string,',
    '              "bark": string (what they say to themselves or call out as the hero walks past, before any talk, at most 10 words),',
    '              "talk": [{"label": string (what the hero says to them), "reply": string}]} or null,',
      ctx.shape
      ? `  "decisions": [{"leads": ${ctx.shape.ending === 'only' ? '"end"' : ctx.shape.ending === 'may' ? '"talk", "slay", "collect" or "end"' : '"talk", "slay" or "collect"'}, "label": string (what the hero says, first person, at most 12 words),`
      : '  "decisions": [{"label": string (what the hero says, first person, at most 12 words),',
    '                 "reply": string (the npc’s answer), "consequence": string (one sentence: what it changed),',
    '                 "after": "witness", "clue 1", "clue 2", "question 1" or "question 2", only when needed,',
    '                 "dies": [names of anyone who dies if the hero chooses this], only when someone does,',
    '                 "meet": {"name": exact name of someone already met, or null for someone new, "who": who they are in a few words},',
    '                 only for a decision that leads on to meeting and talking with someone}],',
    '  "dead": [names of everyone this step tells is dead: killed earlier, found dead, said to have died] (may be empty)',
    '}',
  );
  return lines.filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');
}

/** A few nudges so two runs do not tell the same story; these are a grim quest's, `seedFor` the rest's. */
export const SEEDS = [
  'a grieving widow',
  'a greedy merchant',
  'a superstitious elder',
  'a child who saw something',
  'a curse nobody admits to',
  'an old debt',
  'a missing brother',
  'a forbidden love',
  'a deserter hiding from those they served',
  'an outcast the settlement needs and fears',
  'a feud between two families',
  'a relic someone powerful wants back',
];

const LIGHT_SEEDS: Record<Exclude<Tone, 'grim'>, string[]> = {
  light: [
    'a festival short of one thing',
    'a lost pet with opinions',
    'a recipe that needs one rare ingredient',
    'a shy suitor and a letter',
    'a craftsman’s masterpiece missing its last part',
    'a child’s birthday',
    'a traveller asking the way',
    'a local custom the hero does not know',
    'a delivery that must arrive today',
    'an old couple’s anniversary',
  ],
  comic: [
    'a self-proclaimed genius and their invention',
    'a feud over a prize vegetable',
    'a pompous official and a missing hat',
    'a fortune teller who is always wrong',
    'a bet made while drunk',
    'an animal that someone swears can talk',
    'a hero’s reputation wildly exaggerated',
    'a wedding where everything goes wrong',
    'a ghost who is merely annoying',
    'a merchant selling something useless as a miracle',
  ],
  adventure: [
    'a map with one corner torn off',
    'a beast that has been seen nearer the settlement',
    'a rescue against the clock',
    'something wondrous that fell from the sky',
    'a race or a contest',
    'a guide who never came back',
    'an old path reopened',
    'a treasure everyone says is a legend',
    'a storm coming',
    'a stranger who needs an escort',
  ],
};

/** A seed that suits the quest's tone. */
export function seedFor(tone: Tone, rand: () => number = Math.random): string {
  const seeds = tone === 'grim' ? SEEDS : LIGHT_SEEDS[tone];
  return seeds[Math.floor(rand() * seeds.length)];
}

function text(value: unknown, max = 400): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.length > max ? `${trimmed.slice(0, max - 1)}…` : trimmed;
}

/** The first `{…}` in a reply, which tolerates a fence or a sentence around it. */
export function extractJson(reply: string): unknown {
  const start = reply.indexOf('{');
  const end = reply.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  const body = reply.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch {
    // The two ways a model's JSON is usually broken: a raw line break inside a string (Gemma does
    // this with long lines), and a trailing comma. Outside strings both repairs are harmless.
    try {
      return JSON.parse(body.replace(/[\u0000-\u001f]+/g, ' ').replace(/,\s*([}\]])/g, '$1'));
    } catch {
      // Something after the object, such as braces a model kept closing (`firstObject`).
      return firstObject(reply);
    }
  }
}

/**
 * A line that tells about the character instead of being said by them: it opens with their own name
 * as the subject ("Helena płacze…", not "Helena, listen") or reports speech ("mówi, że", "says
 * that"). Models fall into this as the story gets long; the owner caught it in the first week.
 */
export function narrated(line: string, name: string): boolean {
  if (!line) return false;
  const words = name.trim().split(/\s+/);
  const opens = [name.trim(), words[words.length - 1]].some(
    (n) => n.length > 1 && line.startsWith(n) && !/^[,!?:]/.test(line.slice(n.length).trimStart()),
  );
  // Not \b: in JavaScript it is ASCII-only, and there is no boundary before "że".
  const reported = /(^|\s)(mówi|powiada|szepcze|błaga|says|whispers|begs|tells you),? (że|that)(?=[\s,.]|$)/i.test(line);
  return opens || reported;
}

/** What the hunter says to hear more, when a story part comes without its own question. */
const MORE: Record<BaseLang, string[]> = {
  en: ['What happened?', 'Go on.', 'And then?', 'What do you want of me?'],
  pl: ['Co się stało?', 'Mów dalej.', 'I co potem?', 'Czego ode mnie chcesz?'],
};

function options(raw: unknown, max: number): DialogueOption[] {
  return (Array.isArray(raw) ? raw : [])
    .map((o) => {
      const option = o as Record<string, unknown> | null;
      const label = text(option?.label, 100);
      const replyText = text(option?.reply);
      return label && replyText ? { label, reply: replyText } : null;
    })
    .filter((o): o is DialogueOption => o !== null)
    .slice(0, max);
}

/**
 * A decision's `after`: "witness", "clue 2" (or a bare 2) as clue index 1, "question 1" as small-talk
 * index 0.
 */
function rawAfter(raw: unknown): Decision['after'] {
  if (typeof raw === 'string' && /witness|świadek/i.test(raw)) return 'witness';
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw.match(/\d+/)?.[0]) : NaN;
  if (!Number.isInteger(n) || n < 1 || n > 2) return undefined;
  return typeof raw === 'string' && /question|pytanie|smalltalk/i.test(raw) ? { ask: n - 1 } : n - 1;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

const CLOTHES = ['#7a5230', '#4a5d6b', '#6b3a4a', '#3f5a3a', '#5b4a7a', '#8a6a3a', '#3a4a5b'];

/**
 * The personality types the game drew for this beat (`drawPersonas`), told as given. Shown in how
 * they talk and choose, never said: a villager who announces "as an introvert…" is a quiz, not a person.
 */
function personaLines(drawn: BeatContext['personas']): string[] {
  if (!drawn) return [];
  return [
    'WHO THEY ARE is drawn by the game, like the decisions, and given:',
    `- a NEW npc is ${personaWords(drawn.npc)}.`,
    `- a NEW witness is ${personaWords(drawn.witness)}.`,
    'Someone already met keeps the type listed with them above. The type and the archetype shape everything about',
    'the person: their "voice", how they talk, what they notice, what they want and fear, how they answer pressure,',
    'and how they take each of the hero’s decisions. Shown, never named: nobody says a type, a letter or an archetype',
    'aloud, and nobody is a caricature of one.',
  ];
}

function character(raw: unknown, known: readonly Character[], drawn?: Persona): Character | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const name = text(r.name, 60);
  if (!name) return null;
  const voice = text(r.voice, 400);
  const appearance = text(r.appearance, 200);
  const craft = asCraft(r.craft);
  // A name inside a known one is that person ("Takeda" is "Ronin Takeda"): a new character may not
  // take an old one's name (owner, 28 Oct 2026: "no new characters with old characters' names").
  const met = known.find((c) => same(c.name, name)) ?? known.find((c) => samePerson(c.name, name));
  // Someone met before voices (or looks) were described keeps everything else, and gets one now.
  if (met) {
    const more = {
      ...(!met.voice && voice ? { voice } : {}),
      ...(!met.appearance && appearance ? { appearance } : {}),
      ...(!met.persona && drawn ? { persona: drawn } : {}),
      ...(!met.craft && craft ? { craft } : {}),
    };
    return Object.keys(more).length ? { ...met, ...more } : met;
  }
  const color = typeof r.color === 'string' && /^#[0-9a-f]{6}$/i.test(r.color.trim()) ? r.color.trim().toLowerCase() : null;
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const age = asAge(r.age);
  return {
    name,
    gender: r.gender === 'female' ? 'female' : 'male',
    color: color ?? CLOTHES[h % CLOTHES.length],
    ...(age && { age }),
    ...(voice && { voice }),
    ...(appearance && { appearance }),
    ...(drawn && { persona: drawn }),
    ...(craft && { craft }),
  };
}

function beatPlace(raw: unknown, ctx: BeatContext, job: Job): PlaceSpec | null | undefined {
  if (typeof raw === 'string' && /village|wie[sś]/i.test(raw)) return job.kind === 'talk' ? null : undefined;
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const name = typeof r?.name === 'string' ? r.name : '';
  const earlier = ctx.places.find((p) => same(p.name, name));
  if (earlier) return earlier;
  // The model writes every part by its middle; the game keeps them by their base (`place.ts`).
  const fresh = parsePlace(placeFromMiddles(raw));
  if (fresh) return freeSlot(fresh, ctx.places);
  // A meeting needs nowhere special; a fight or a search does.
  return job.kind === 'talk' ? null : undefined;
}

const LEADS: Record<string, JobKind | 'end'> = {
  talk: 'talk',
  slay: 'slay',
  collect: 'collect',
  end: 'end',
  // Words a model writes for the same four.
  fight: 'slay',
  search: 'collect',
  gather: 'collect',
  meet: 'talk',
  ends: 'end',
};

/**
 * Where the model's decisions lead (`"leads"`), each with its place among them, or null when they
 * break the frame: too few, the last step not ending, nothing going on before it. More than the frame
 * allows are cut to it, and a second decision going on to the same kind is dropped while the frame
 * allows (measured 4 Dec 2026: 6 steps of 32 had two, though the prompt says never). Counts are the
 * game's, drawn before the model was asked (`drawCounts`).
 */
export function chosenPlan(
  raw: readonly unknown[],
  shape: StepShape,
  counts: { slay: number; collect: number } = { slay: 2, collect: 3 },
): { at: number; next: Job | null }[] | null {
  const plan: { at: number; next: Job | null }[] = [];
  for (const [at, d] of raw.entries()) {
    const r = (d && typeof d === 'object' ? d : {}) as Record<string, unknown>;
    const said = typeof r.leads === 'string' ? LEADS[r.leads.trim().toLowerCase()] : undefined;
    // An answer without "leads" that still sets out to meet someone is a talk.
    const kind = said ?? (shape.ending === 'only' ? 'end' : r.meet ? 'talk' : undefined);
    if (!kind) return null;
    if (kind === 'end' ? shape.ending === 'no' : shape.ending === 'only') return null;
    if (kind !== 'end' && plan.some((p) => p.next?.kind === kind)) continue;
    if (plan.length === shape.max) continue;
    plan.push({
      at,
      next: kind === 'end' ? null : kind === 'talk' ? { kind, count: 0 } : { kind, count: Math.min(MAX_COUNT, Math.max(MIN_COUNT, counts[kind])) },
    });
  }
  if (plan.length < shape.min) return null;
  if (shape.ending !== 'only' && !plan.some((p) => p.next)) return null;
  return plan;
}

/**
 * A model's reply as a beat, or null when it cannot be played. The parts the game depends on are
 * not guessed: a beat without a character, a place its job needs, the thing to kill or gather, or
 * as many decisions as the plan has is thrown away. The job comes from the context, and so does what
 * each decision leads to — the game's plan, or with a `shape` the model's own (`chosenPlan`).
 */
export function parseBeat(reply: string, ctx: BeatContext): Beat | null {
  const raw = extractJson(reply);
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;

  const npc = character(r.npc, ctx.characters, ctx.personas?.npc);
  if (!npc) return null;
  // The dead do not come back; a beat written around one cannot be played, the next model may do better.
  if (isDead(npc.name, ctx.dead)) return null;
  // The hero went to meet someone new; a beat with someone already met waiting there is not that meeting.
  const meet = ctx.job?.kind === 'talk' ? ctx.history.at(-1)?.meet : undefined;
  if (meet && !meet.name && ctx.characters.some((c) => samePerson(c.name, npc.name))) return null;

  let place: PlaceSpec | null = null;
  let job: BeatJob | null = null;
  if (ctx.job) {
    const p = beatPlace(r.place, ctx, ctx.job);
    if (p === undefined) return null;
    place = p;
    if (ctx.job.kind !== 'talk') {
      const targetName = text(r.targetName, 40);
      if (!targetName) return null;
      job = {
        kind: ctx.job.kind,
        count: Math.min(MAX_COUNT, Math.max(MIN_COUNT, ctx.job.count)),
        targetName,
        look: parseLook(r.look, ctx.job.kind),
      };
      const prop = ctx.job.kind === 'collect' ? text(r.targetProp, 120) : ctx.job.kind === 'slay' ? text(r.targetProp, 200) : '';
      if (prop) job.prop = prop;
    }
  }

  const rawDecisions = Array.isArray(r.decisions) ? r.decisions : [];
  const plan = ctx.shape ? chosenPlan(rawDecisions, ctx.shape, ctx.counts) : ctx.plan.map((next, at) => ({ at, next }));
  if (!plan) return null;
  const decisions: Decision[] = [];
  for (const { at, next } of plan) {
    const d = (rawDecisions[at] ?? null) as Record<string, unknown> | null;
    const label = text(d?.label, 120);
    const replyText = text(d?.reply, 600);
    if (!label || !replyText) return null;
    const after = rawAfter(d?.after);
    const dies = names(d?.dies);
    const meet = next?.kind === 'talk' ? meeting(d?.meet, ctx.characters) : null;
    decisions.push({
      label,
      reply: replyText,
      consequence: text(d?.consequence, 200) ?? label,
      next,
      ...(after !== undefined && { after }),
      ...(dies.length > 0 && { dies }),
      ...(meet && { meet }),
    });
  }

  const title = text(r.title, 80) ?? ctx.title;
  const greeting = text(r.greeting) ?? '';
  const story: StoryPart[] = (Array.isArray(r.story) ? r.story : [])
    .map((o, i) => {
      const part = o as Record<string, unknown> | null;
      const say = text(part?.say, 500);
      return say ? { ask: text(part?.ask, 100) ?? MORE[base(ctx.lang)][Math.min(i, MORE[base(ctx.lang)].length - 1)], say } : null;
    })
    .filter((p): p is StoryPart => p !== null)
    .slice(0, 5);
  // The beat format before the story came in parts, which a model may still fall back to.
  const flat = text(r.situation, 700);
  if (story.length === 0 && flat) story.push({ ask: MORE[base(ctx.lang)][0], say: flat });
  if (!title || story.length === 0) return null;
  const situation = story.map((p) => p.say).join(' ');

  const smallTalk = options(r.smallTalk, 2);
  const clues: Clue[] = (Array.isArray(r.clues) ? r.clues : [])
    .map((o) => {
      const c = o as Record<string, unknown> | null;
      const name = text(c?.name, 50);
      const seen = text(c?.text, 300);
      const ask = text(c?.ask, 100);
      const replyText = text(c?.reply);
      if (!name || !seen || !ask || !replyText) return null;
      const prop = text(c?.prop, 120);
      const remark = text(c?.remark, 120);
      return {
        name,
        text: seen,
        ...(remark && !narrated(remark, npc.name) ? { remark } : {}),
        ask,
        reply: replyText,
        look: parseLook({ shape: c?.shape, color: '#e8d9a8', size: 0.8 }, 'collect'),
        ...(prop ? { prop } : {}),
      };
    })
    .filter((c): c is Clue => c !== null)
    .slice(0, 2);
  let witness: Witness | null = null;
  const w = r.witness && typeof r.witness === 'object' ? (r.witness as Record<string, unknown>) : null;
  const wnpc = w ? character(w, ctx.characters, ctx.personas?.witness) : null;
  if (w && wnpc && !same(wnpc.name, npc.name) && !isDead(wnpc.name, ctx.dead)) {
    const wGreeting = text(w.greeting);
    const talk = options(w.talk, 2);
    if (wGreeting && !narrated(wGreeting, wnpc.name) && !talk.some((o) => narrated(o.reply, wnpc.name))) {
      const bark = text(w.bark, 120);
      witness = { npc: wnpc, greeting: wGreeting, ...(bark && !narrated(bark, wnpc.name) ? { bark } : {}), talk };
    }
  }

  // A gate on something the beat does not have is no gate; and if every decision waits, the
  // character's story was not enough to decide on, which the prompt forbids. Better a beat that can
  // be finished than one that cannot: then nothing waits.
  for (const d of decisions) {
    const a = d.after;
    if (a === 'witness' ? !witness : typeof a === 'number' ? !clues[a] : a && !smallTalk[a.ask]) delete d.after;
  }
  if (decisions.every((d) => d.after !== undefined)) for (const d of decisions) delete d.after;

  // Narration where a line should be spoken breaks the scene and the voice; the next model may do better.
  const spoken = [
    greeting,
    ...story.map((p) => p.say),
    text(r.waitingLine) ?? '',
    ...decisions.map((d) => d.reply),
    ...smallTalk.map((o) => o.reply),
    ...clues.map((c) => c.reply),
  ];
  if (spoken.some((line) => narrated(line, npc.name))) return null;

  // A decision that sends the hero to someone new may not name them: nobody has, and the hero
  // cannot know the name before the next step gives it (`unsaidName`). The next model may do better.
  const said = [
    title,
    text(r.objectiveText) ?? '',
    npc.name,
    place?.name ?? '',
    greeting,
    ...story.flatMap((p) => [p.ask, p.say]),
    ...smallTalk.flatMap((o) => [o.label, o.reply]),
    ...clues.flatMap((c) => [c.name, c.text, c.ask, c.reply]),
    ...(witness ? [witness.npc.name, witness.greeting, ...witness.talk.flatMap((o) => [o.label, o.reply])] : []),
    ...ctx.characters.map((c) => c.name),
    ...ctx.places.map((p) => p.name),
    JSON.stringify(ctx.history),
    JSON.stringify(ctx.chronicle),
    ctx.world ? JSON.stringify(ctx.world) : '',
  ].join(' ');
  if (decisions.some((d) => d.next?.kind === 'talk' && !d.meet?.name && unsaidName(d.label, said))) return null;

  // Whoever is standing there talking is not dead, whatever the list says.
  const dead = names(r.dead).filter((n) => !same(n, npc.name) && !(witness && same(n, witness.npc.name)));

  return {
    index: ctx.index,
    // The opening names the quest; a later beat may rename it, but only the opening has to.
    title: ctx.index === 0 ? title : (ctx.title ?? title),
    npc,
    place,
    job,
    objectiveText: text(r.objectiveText, 120) ?? `${npc.name} — ${place?.name ?? VILLAGE_STEP[base(ctx.lang)]}`,
    greeting,
    story,
    situation,
    clues,
    witness,
    // A beat with no job never says it, so it is not filled in with the greeting (which then read twice in the console).
    waitingLine: text(r.waitingLine) ?? (job ? greeting : ''),
    ...(text(r.hides, 300) ? { hides: text(r.hides, 300)! } : {}),
    ...(job && text(r.arrival, 140) && !narrated(text(r.arrival, 140)!, npc.name) ? { arrival: text(r.arrival, 140)! } : {}),
    smallTalk,
    decisions,
    ...(dead.length > 0 && { dead }),
  };
}

/** A decision's `meet`: a known person by their exact name, or someone new described. */
export function meeting(raw: unknown, known: readonly Character[]): Meeting | null {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : null;
  const who = text(r?.who, 160);
  const name = text(r?.name, 60);
  const met = name ? (known.find((c) => same(c.name, name)) ?? known.find((c) => samePerson(c.name, name))) : undefined;
  if (met) return { name: met.name, who: who ?? met.name };
  return who ? { who } : null;
}

/** A model's list of names: strings only, short, at most six. */
export function names(raw: unknown): string[] {
  return (Array.isArray(raw) ? raw : [])
    .map((n) => text(n, 60))
    .filter((n): n is string => n !== null)
    .slice(0, 6);
}
