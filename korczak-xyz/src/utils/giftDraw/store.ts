/*
 * The gift draw against Firestore: create, list and delete for the owner; claim and reveal for a
 * participant. The scheme (and why a participant needs no account) is the gift draw block in
 * `firestore.rules`.
 *
 * A participant's claim is kept in localStorage under `gift-draw:<id>` — the name they took, the
 * secret that proves it, and once known, whom they drew. That is what makes a refresh show the
 * same result rather than a second draw: the name is gone from the list for good, and the secret
 * reads the answer back. Lose the browser's storage and the result stays on the device that drew.
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';

import { drawCycle, mintKey } from './draw';

export interface GiftDraw {
  id: string;
  title: string;
  names: string[];
  createdAt: number | null;
}

export interface OwnedDraw extends GiftDraw {
  taken: number[];
}

export interface SavedClaim {
  giver: number;
  key: string;
  receiver?: number;
}

const DRAWS = 'giftDraws';

function toDraw(id: string, data: Record<string, unknown>): GiftDraw {
  const created = data.createdAt as { toMillis?: () => number } | null | undefined;
  return {
    id,
    title: typeof data.title === 'string' ? data.title : '',
    names: Array.isArray(data.names) ? data.names.map(String) : [],
    createdAt: created?.toMillis ? created.toMillis() : null,
  };
}

export async function createDraw(db: Firestore, uid: string, title: string, names: string[]): Promise<string> {
  const receivers = drawCycle(names.length);
  const ref = doc(collection(db, DRAWS));
  const batch = writeBatch(db);
  batch.set(ref, { owner: uid, title, names, createdAt: serverTimestamp() });
  receivers.forEach((receiver, giver) => batch.set(doc(ref, 'picks', String(giver)), { receiver }));
  await batch.commit();
  return ref.id;
}

async function takenOf(db: Firestore, id: string): Promise<number[]> {
  const snap = await getDocs(collection(db, DRAWS, id, 'taken'));
  return snap.docs.map((d) => Number(d.id)).filter(Number.isInteger).sort((a, b) => a - b);
}

export async function listMyDraws(db: Firestore, uid: string): Promise<OwnedDraw[]> {
  const snap = await getDocs(query(collection(db, DRAWS), where('owner', '==', uid)));
  const draws = await Promise.all(
    snap.docs.map(async (d) => ({ ...toDraw(d.id, d.data()), taken: await takenOf(db, d.id) }))
  );
  return draws.sort((a, b) => (b.createdAt ?? Infinity) - (a.createdAt ?? Infinity));
}

export async function deleteDraw(db: Firestore, draw: GiftDraw): Promise<void> {
  const batch = writeBatch(db);
  for (const sub of ['picks', 'taken', 'keys']) {
    draw.names.forEach((_, i) => batch.delete(doc(db, DRAWS, draw.id, sub, String(i))));
  }
  batch.delete(doc(db, DRAWS, draw.id));
  await batch.commit();
}

export async function loadDraw(db: Firestore, id: string): Promise<{ draw: GiftDraw; taken: number[] } | null> {
  const snap = await getDoc(doc(db, DRAWS, id));
  if (!snap.exists()) return null;
  return { draw: toDraw(id, snap.data()), taken: await takenOf(db, id) };
}

// --- the participant's own claim, on this device ------------------------------------------------

const storageKey = (id: string) => `gift-draw:${id}`;

export function readClaim(id: string): SavedClaim | null {
  try {
    const raw = localStorage.getItem(storageKey(id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedClaim;
    if (typeof parsed.giver !== 'number' || typeof parsed.key !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeClaim(id: string, claim: SavedClaim): void {
  try {
    localStorage.setItem(storageKey(id), JSON.stringify(claim));
  } catch {
    // Private mode or a full store: the draw still works, it just will not survive a refresh.
  }
}

export class NameTakenError extends Error {}

/** Take the name. Fails with NameTakenError when somebody else got there first. */
export async function claimName(db: Firestore, id: string, giver: number): Promise<SavedClaim> {
  const key = mintKey();
  const batch = writeBatch(db);
  batch.set(doc(db, DRAWS, id, 'taken', String(giver)), { at: serverTimestamp() });
  batch.set(doc(db, DRAWS, id, 'keys', String(giver)), { key });
  try {
    await batch.commit();
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new NameTakenError();
    throw e;
  }
  const claim = { giver, key };
  // Saved before the reveal, so a reveal lost to the network can be asked again after a refresh.
  writeClaim(id, claim);
  return claim;
}

/**
 * Learn whom the claimed name buys for.
 *
 * Reads the reveal back first (a refresh, or a retry after a lost answer). Otherwise asks the rules
 * one guess per name: only the right one is accepted, and only for the holder of the key.
 */
export async function reveal(db: Firestore, id: string, claim: SavedClaim, count: number): Promise<number> {
  if (typeof claim.receiver === 'number') return claim.receiver;
  const ref = doc(db, DRAWS, id, 'reveals', claim.key);
  const existing = await getDoc(ref).catch(() => null);
  let receiver: number | null = null;
  if (existing?.exists() && typeof existing.data().receiver === 'number') {
    receiver = existing.data().receiver as number;
  } else {
    const guesses = Array.from({ length: count }, (_, i) => i).filter((i) => i !== claim.giver);
    const results = await Promise.allSettled(
      guesses.map((guess) => setDoc(ref, { giver: String(claim.giver), receiver: guess }).then(() => guess))
    );
    const hit = results.find((r): r is PromiseFulfilledResult<number> => r.status === 'fulfilled');
    if (!hit) throw new Error('reveal: no guess was accepted');
    receiver = hit.value;
  }
  writeClaim(id, { ...claim, receiver });
  return receiver;
}

export function drawLink(origin: string, lang: 'en' | 'pl', id: string): string {
  return `${origin}${lang === 'pl' ? '/pl' : ''}/apps/gift-draw/draw/?id=${encodeURIComponent(id)}`;
}
