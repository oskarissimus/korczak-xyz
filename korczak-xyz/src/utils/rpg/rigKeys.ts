/*
 * What a person's rig is called and how it is stored, shared by the page (`components/Rpg/people.ts`)
 * and the server's job runner (`functions/src/rpg/jobRig.ts`), so a rig the server worked out while
 * the phone was in a pocket is found by the page under the same key (owner, 2 Dec 2026: "rig na
 * serwerze"). Nothing here may import three.js or touch the DOM: it is compiled into the functions.
 */

/** Bumped when `selfRig` changes what it answers, so no rig worked out before is reused. */
export const RIG_VERSION = 1;

/** Heights a person is rigged at, feet to crown, by who they are. */
export const PERSON_HEIGHT = { male: 1.78, female: 1.68, hero: 1.85, enemy: 1.8 } as const;

export type RigBody = 'male' | 'female';
export type RigMode = 'voxel' | 'fit' | 'skin';

/**
 * The rig's key in the Cache API and, hashed (`selfRigId`), in the account's store. A query, not a
 * fragment: the Cache API drops fragments, and the GLB itself is kept under its URL. `body` is the
 * body the scene asked for (fitted joints are always on the male donor's skeleton, but the key keeps
 * what was asked); `pose=t` a T-posed model, `turn=1` one turned round to face +Z first.
 */
export function rigKey(url: string, body: RigBody, height: number, mode: RigMode, o: { tPosed?: boolean; turned?: boolean } = {}): string {
  return `${url}?rig=${RIG_VERSION}&body=${body}&height=${height}&w=${mode}${o.tPosed ? '&pose=t' : ''}${o.turned ? '&turn=1' : ''}`;
}

export interface PackedRig {
  positions: Float32Array;
  skinIndex: Uint16Array;
  skinWeight: Float32Array;
  joints: Float32Array;
}

/** A rig as bytes for the Cache API and the bucket: counts, then the four arrays. */
export function packRig(r: PackedRig): ArrayBuffer {
  const nT = r.positions.length / 3, nB = r.joints.length / 3;
  const out = new ArrayBuffer(8 + nT * 12 + nT * 8 + nT * 16 + nB * 12);
  const head = new Uint32Array(out, 0, 2);
  head[0] = nT;
  head[1] = nB;
  let o = 8;
  new Float32Array(out, o, nT * 3).set(r.positions);
  o += nT * 12;
  new Uint16Array(out, o, nT * 4).set(r.skinIndex);
  o += nT * 8;
  new Float32Array(out, o, nT * 4).set(r.skinWeight);
  o += nT * 16;
  new Float32Array(out, o, nB * 3).set(r.joints);
  return out;
}

export function unpackRig(buf: ArrayBuffer): PackedRig {
  const [nT, nB] = new Uint32Array(buf, 0, 2);
  let o = 8;
  const positions = new Float32Array(buf.slice(o, o + nT * 12));
  o += nT * 12;
  const skinIndex = new Uint16Array(buf.slice(o, o + nT * 8));
  o += nT * 8;
  const skinWeight = new Float32Array(buf.slice(o, o + nT * 16));
  o += nT * 16;
  const joints = new Float32Array(buf.slice(o, o + nB * 12));
  return { positions, skinIndex, skinWeight, joints };
}

/**
 * Whether a model stands with its arms straight out, a T-pose (owner, 29 Oct 2026: "now that Nano
 * Banana draws a good, repeatable T-pose, a procedural rig should be easier; the old one was for the
 * A-pose"): across its shoulders' band, 72–86 % of its height, it is most of its height wide, where
 * an A-pose is under half. `positions` is xyz, y up.
 */
export function armsOutOf(positions: ArrayLike<number>): boolean {
  const n = positions.length / 3;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = positions[i * 3 + 1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const height = maxY - minY || 1;
  let minX = Infinity;
  let maxX = -Infinity;
  for (let i = 0; i < n; i++) {
    const y = (positions[i * 3 + 1] - minY) / height;
    if (y < 0.72 || y > 0.86) continue;
    const x = positions[i * 3];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
  }
  return maxX - minX > height * 0.7;
}

/** A person's piece's label, as `landmark3d.ts` names them. */
export type RigLabel = 'person' | 'hero' | 'enemy';

/**
 * The body and height the scene will rig a person at, read from the piece the server made: the
 * scene rigs an npc at their gender's height (`RpgScene.setNpcBody`), the hero at the hero's
 * (`heroBody` of the same look the prompt was written from), an enemy as a man. The prompt says the
 * gender (`personPrompt`: "A man." / "A woman."); null when it does not, and the page rigs it itself.
 */
export function sceneRig(label: string, prompt: string): { body: RigBody; height: number } | null {
  const gender: RigBody | null = /\bA woman\./.test(prompt) ? 'female' : /\bA man\./.test(prompt) ? 'male' : null;
  if (label === 'enemy') return { body: 'male', height: PERSON_HEIGHT.enemy };
  if (!gender) return null;
  if (label === 'hero') return { body: gender, height: PERSON_HEIGHT.hero };
  if (label === 'person') return { body: gender, height: PERSON_HEIGHT[gender] };
  return null;
}
