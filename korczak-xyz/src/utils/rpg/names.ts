/*
 * WHAT PEOPLE ARE CALLED (owner, 28 Nov 2026: "why are the names so often Kaelen and Elara — is it the
 * model or is it our prompts?"). It was the model: the prompt only asked for "a name of their own",
 * and asked that, Gemini (like every LLM) reaches for the same handful of generic-fantasy names —
 * Elara, Kael, Lyra, Thorne — in every world, whatever its culture. Three things push against it:
 *
 * - the names come from the world's own culture, said in the prompt (`nameLines` in `quest.ts`);
 * - the names models overuse are listed and banned outright (`OVERUSED_NAMES`);
 * - the first letter of a new npc's and a new witness's name is drawn by the game (`drawInitials`),
 *   like the jobs and the personas, so two runs cannot both settle on the model's favourite.
 */

/** Names models give a fantasy character unprompted; none of them, nor a variant, is ever used. */
export const OVERUSED_NAMES = [
  'Elara', 'Kael', 'Kaelen', 'Lyra', 'Thorne', 'Seraphina', 'Aria', 'Elowen', 'Zephyr', 'Kira',
  'Aldric', 'Silas', 'Elias', 'Finn', 'Rowan', 'Isolde', 'Lirael', 'Theron', 'Eldrin', 'Mira',
  'Aelith', 'Caelum', 'Vex', 'Nyx', 'Sylas', 'Torin', 'Corin', 'Bram',
] as const;

/** First letters a given name can start with in nearly any Latin-script language; Q, X and Y are left out. */
const INITIALS = 'ABCDEFGHIJKLMNOPRSTUWZ';

export interface Initials {
  npc: string;
  witness: string;
}

/** The first letters of a new npc's and a new witness's names, two different ones. */
export function drawInitials(rand: () => number = Math.random): Initials {
  const at = (n: number) => Math.min(n - 1, Math.floor(rand() * n));
  const npc = INITIALS[at(INITIALS.length)];
  const rest = INITIALS.replace(npc, '');
  return { npc, witness: rest[at(rest.length)] };
}

function initial(value: unknown): string | null {
  const c = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return c.length === 1 && INITIALS.includes(c) ? c : null;
}

/** Initials from JSON (the demo's request), both of them or null. */
export function parseInitials(raw: unknown): Initials | null {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const npc = initial(r.npc);
  const witness = initial(r.witness);
  return npc && witness ? { npc, witness } : null;
}
