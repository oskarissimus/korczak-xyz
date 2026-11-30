/*
 * Short links against Firestore: `shortLinks/{code}` holds `{ owner, path, createdAt }`, and
 * korczak.xyz/s/{code} sends the browser to `path` (the `/link/` page, behind a `_redirects`
 * rewrite). Any app may mint one for a path on this site; the rules are the short links block in
 * `firestore.rules`.
 *
 * One path, one link per owner: `shorten` looks for the owner's existing link to the path before
 * minting, and remembers the answer in localStorage, so a page that shows the same link on every
 * visit neither mints a new code each time nor waits for a query to show the one it has.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Firestore,
} from 'firebase/firestore';

import { isSafePath, mintCode } from './code';

const LINKS = 'shortLinks';
const MAX_ATTEMPTS = 5;

const cacheKey = (uid: string, path: string) => `short-link:${uid}:${path}`;

export function cachedCode(uid: string, path: string): string | null {
  try {
    return localStorage.getItem(cacheKey(uid, path));
  } catch {
    return null;
  }
}

function remember(uid: string, path: string, code: string | null): void {
  try {
    if (code) localStorage.setItem(cacheKey(uid, path), code);
    else localStorage.removeItem(cacheKey(uid, path));
  } catch {
    // Private mode or a full store: the link is found again by query next time.
  }
}

async function findCode(db: Firestore, uid: string, path: string): Promise<string | null> {
  const snap = await getDocs(
    query(collection(db, LINKS), where('owner', '==', uid), where('path', '==', path), limit(1))
  );
  return snap.empty ? null : snap.docs[0].id;
}

/** The code of the owner's short link to `path`, minting one if there is none yet. */
export async function shorten(db: Firestore, uid: string, path: string): Promise<string> {
  if (!isSafePath(path)) throw new Error(`shorten: not a path on this site: ${path}`);
  const existing = await findCode(db, uid, path);
  if (existing) {
    remember(uid, path, existing);
    return existing;
  }
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const code = mintCode();
    try {
      // The rules allow create but never update, so a code somebody already holds is refused.
      await setDoc(doc(db, LINKS, code), { owner: uid, path, createdAt: serverTimestamp() });
      remember(uid, path, code);
      return code;
    } catch (e) {
      if ((e as { code?: string }).code !== 'permission-denied') throw e;
    }
  }
  throw new Error('shorten: no free code after several attempts');
}

/** Delete the owner's short link to `path`, if any. For an app removing what the link points at. */
export async function unshorten(db: Firestore, uid: string, path: string): Promise<void> {
  const code = cachedCode(uid, path) ?? (await findCode(db, uid, path));
  remember(uid, path, null);
  if (code) await deleteDoc(doc(db, LINKS, code));
}
