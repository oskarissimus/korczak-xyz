/*
 * The short link's code and the one check every path goes through before anybody is sent to it.
 * Pure, so the redirect page (an inline script with no bundle) and the minting side agree on both
 * by sharing tests rather than by hoping. See `store.ts` and the short links block in
 * `firestore.rules`.
 */

/**
 * Lower-case letters and digits without the ones that are misread when a link is typed off a
 * phone screen or said aloud: 0/o, 1/l/i. 31 characters.
 */
export const CODE_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const CODE_LENGTH = 6;

/** A fresh code, uniformly drawn (rejection sampling, so no character is more likely than another). */
export function mintCode(length = CODE_LENGTH, random: (count: number) => ArrayLike<number> = defaultRandom): string {
  const n = CODE_ALPHABET.length;
  const limit = 256 - (256 % n);
  let out = '';
  while (out.length < length) {
    for (const byte of Array.from(random(length * 2))) {
      if (byte < limit) out += CODE_ALPHABET[byte % n];
      if (out.length === length) break;
    }
  }
  return out;
}

function defaultRandom(count: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(count));
}

/** Whether a string can be a code at all, so a stray `/s/whatever` never costs a read. */
export function isCode(value: string): boolean {
  return /^[a-z0-9]{4,16}$/.test(value);
}

/**
 * A path the site may send somebody to: one leading `/`, and not `//` or `/\`, which a browser
 * reads as a link to another host. The same test as `firestore.rules`.
 */
export function isSafePath(path: string): boolean {
  return path.length <= 1000 && /^\/([^/\\][^\n\r]*)?$/.test(path);
}

/** The path a URL on this origin stands for (`/pl/apps/x/?id=1#y`), or null for another origin. */
export function pathOf(url: string, origin: string): string | null {
  try {
    const parsed = new URL(url, origin);
    if (parsed.origin !== new URL(origin).origin) return null;
    const path = parsed.pathname + parsed.search + parsed.hash;
    return isSafePath(path) ? path : null;
  } catch {
    return null;
  }
}

export function shortUrl(origin: string, code: string): string {
  return `${origin}/s/${code}`;
}
