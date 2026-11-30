/*
 * The gift draw's pure half: who buys for whom, the names, and the participant's secret.
 *
 * The whole assignment is drawn once, in the creator's browser, as a single cycle (Sattolo's
 * algorithm): A buys for B, B for C, …, the last for A. That is what makes "the last person to open
 * the link is left with their own name" impossible — there is no drawing from what is left, every
 * giver already has a receiver who is not themselves before anybody opens the link. The rules in
 * `firestore.rules` (the gift draw block) then let each participant learn only their own line.
 */

export const MIN_NAMES = 2;
export const MAX_NAMES = 50;
export const MAX_NAME_LENGTH = 40;
export const MAX_TITLE_LENGTH = 80;

/** `receivers[i]` is whom giver `i` buys for. A single cycle through everybody; never `i` itself. */
export function drawCycle(count: number, random: () => number = Math.random): number[] {
  if (count < MIN_NAMES) throw new Error(`need at least ${MIN_NAMES} names`);
  const order = Array.from({ length: count }, (_, i) => i);
  // Sattolo: like Fisher–Yates, but j < i strictly, which yields a uniformly random n-cycle.
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(random() * i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  // `order` as a cycle: order[k] gives to order[k+1].
  const receivers = new Array<number>(count);
  for (let k = 0; k < count; k++) receivers[order[k]] = order[(k + 1) % count];
  return receivers;
}

export type NamesProblem = 'too-few' | 'too-many' | 'too-long' | 'duplicate';

/** Folded for the duplicate check, so "Ania" and "ania " are one person. */
export function foldName(name: string): string {
  return name.trim().toLocaleLowerCase('pl').normalize('NFC');
}

/** One name per line or comma; blank entries dropped, whitespace collapsed. */
export function parseNames(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((name) => name.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

export function checkNames(names: string[]): { problem: NamesProblem; name?: string } | null {
  if (names.length < MIN_NAMES) return { problem: 'too-few' };
  if (names.length > MAX_NAMES) return { problem: 'too-many' };
  const long = names.find((name) => name.length > MAX_NAME_LENGTH);
  if (long) return { problem: 'too-long', name: long };
  const seen = new Set<string>();
  for (const name of names) {
    const key = foldName(name);
    if (seen.has(key)) return { problem: 'duplicate', name };
    seen.add(key);
  }
  return null;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

/** The participant's own secret: 40 characters (~238 bits) from the platform's CSPRNG. */
export function mintKey(length = 40): string {
  let out = '';
  while (out.length < length) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    // 248 = 4 × 62: drop the top of the byte range so every character is equally likely.
    for (const byte of bytes) {
      if (byte < 248 && out.length < length) out += ALPHABET[byte % 62];
    }
  }
  return out;
}
