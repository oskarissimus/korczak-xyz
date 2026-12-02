/*
 * A person's rig, worked out here as soon as their model is made (owner, 2 Dec 2026, on the card
 * "Dizel w rpgJob + rig na serwerze": a quest left generating in the background came back to
 * "Riggowanie postaci 2/7" — every rig was the page's, so nothing was rigged while the phone was in
 * a pocket). `runFal` queues one of these after a person's, the hero's or an enemy's TRELLIS model
 * (`queueRig`); it is its own job document, so the ~30 s of SkinTokens has its own nine minutes.
 *
 * It does what the page's `People.build` does for the default rigger (`skin`), under the same keys
 * (`rigKeys.ts`): the joints fitted to the T-pose on the male donor's skeleton and voxel weights
 * (`selfRig`, `joints: 'fit'` — the quick rig), then SkinTokens' weights on those joints (the full
 * rig), each kept in the account's store as the page keeps its own (`keepRigBytes`). The page then
 * finds both there (`cachedRig` → `fetchSelfRig`) and only loads them.
 *
 * What it does not do, and leaves to the page: a model that is not T-posed (the warp on the
 * gender's donor), one the page finds facing −Z (its key gains `&turn=1`, and the facing check needs
 * the picture rendered), Meshy's rig, and a prompt that does not say the gender. Each is a key the
 * server never writes, so the page works that one out as before. Nothing here is the only way to a
 * rig.
 */

import { createHash } from 'node:crypto';
import type { DocumentReference } from 'firebase-admin/firestore';

import { db } from '../runtime';
import { selfRigId } from '../../../korczak-xyz/src/utils/rpg/assetStore';
import { glbMesh } from '../../../korczak-xyz/src/utils/rpg/glbMesh';
import { JOBS, type RigSpec } from '../../../korczak-xyz/src/utils/rpg/jobs';
import { armsOutOf, packRig, RIG_VERSION, rigKey, sceneRig } from '../../../korczak-xyz/src/utils/rpg/rigKeys';
import { selfRig, type Donor, type DonorBone } from '../../../korczak-xyz/src/utils/rpg/selfRig';
import tposeMale from '../../../korczak-xyz/src/utils/rpg/tposeMaleBones.json';
import { hasRig, keepRigBytes } from './assets';
import { takeDaily } from './dailyCap';
import { askSkinTokens } from './skin';

/** The pieces that are people, as `landmark3d.ts` labels them. */
const PERSON_LABELS = new Set(['person', 'hero', 'enemy']);

/**
 * The male donor stood in the T-pose (`tPoseDonor` in `people.ts`, worked out with three.js and kept
 * as JSON so the functions need no three.js; `rigKeys.test.ts` checks it still agrees). Fitted joints
 * read only the skeleton — names, parents and where each joint stands — never the donor's surface.
 */
const FIT_DONOR: Donor = {
  bones: (tposeMale as { name: string; parent: number; world: [number, number, number] }[]).map(
    (b): DonorBone => ({ name: b.name, parent: b.parent, world: b.world, position: [0, 0, 0], quaternion: [0, 0, 0, 1] }),
  ),
  positions: new Float32Array(0),
  skinIndex: new Uint8Array(0),
  skinWeight: new Float32Array(0),
};

function b64(bytes: ArrayBufferView): string {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
}

function unb64(s: string): ArrayBuffer {
  const b = Buffer.from(s, 'base64');
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

/** The rig job for a person's model, if the server can rig them; its id is the full rig's key, hashed. */
export function rigJobFor(label: string, prompt: string, glb: string): { id: string; spec: RigSpec } | null {
  if (!PERSON_LABELS.has(label)) return null;
  const rig = sceneRig(label, prompt);
  if (!rig) return null;
  const key = rigKey(glb, rig.body, rig.height, 'skin', { tPosed: true });
  const id = `rig-${createHash('sha1').update(key).digest('hex').slice(0, 32)}`;
  return { id, spec: { kind: 'rig', glb, body: rig.body, height: rig.height, label } };
}

/** Queues the rig of a person whose model a job just made. Never throws: the page rigs them otherwise. */
export async function queueRig(uid: string, label: string, prompt: string, glb: string, fresh: (spec: RigSpec, now: number) => Record<string, unknown>): Promise<void> {
  const job = rigJobFor(label, prompt, glb);
  if (!job) return;
  await db
    .doc(`users/${uid}/${JOBS}/${job.id}`)
    .create(fresh(job.spec, Date.now()))
    .catch(() => undefined);
}

/** What `runRig` came to, written on the job for the console and the logs. */
type RigOutcome = 'kept' | 'made' | 'quick-only' | 'skipped';

export async function runRig(uid: string, ref: DocumentReference, spec: RigSpec): Promise<void> {
  const started = Date.now();
  const finish = (outcome: RigOutcome, extra: Record<string, unknown> = {}) =>
    ref.update({ status: 'done', rigOutcome: outcome, ...extra, finishedAt: Date.now(), heartbeat: Date.now(), result: { ms: Date.now() - started } });
  const fitKey = rigKey(spec.glb, spec.body, spec.height, 'fit', { tPosed: true });
  const skinKey = rigKey(spec.glb, spec.body, spec.height, 'skin', { tPosed: true });
  const [fitId, skinId] = await Promise.all([selfRigId(fitKey), selfRigId(skinKey)]);
  if (await hasRig(uid, skinId)) return void (await finish('kept'));

  const res = await fetch(spec.glb);
  if (!res.ok) throw new Error(`${res.status} fetching the model`);
  const mesh = glbMesh(await res.arrayBuffer());
  if (!mesh || !mesh.index) return void (await finish('skipped', { error: 'not a GLB read as the page reads it' }));
  // An A-posed model is rigged on the warp by the page, under a key without `&pose=t`.
  if (!armsOutOf(mesh.positions)) return void (await finish('skipped', { error: 'not T-posed' }));

  const fitStarted = Date.now();
  const base = selfRig(FIT_DONOR, mesh.positions, spec.height, { index: mesh.index, joints: 'fit' });
  const fitMs = Date.now() - fitStarted;
  if (!(await hasRig(uid, fitId))) {
    await keepRigBytes(uid, fitId, Buffer.from(packRig(base)), { cacheKey: fitKey, version: RIG_VERSION, weights: 'voxel', joints: 'fit', ms: fitMs, by: 'server' });
  }

  if (!(await takeDaily('skin', { uid }))) return void (await finish('quick-only', { error: 'skin weights: too many today', fitMs }));
  const skinStarted = Date.now();
  const answer = await askSkinTokens(
    JSON.stringify({
      positions: b64(base.positions),
      index: b64(mesh.index),
      joints: b64(base.joints),
      parents: FIT_DONOR.bones.map((b) => b.parent),
    }),
  );
  const body = (await answer.json().catch(() => ({}))) as { skinIndex?: string; skinWeight?: string; ms?: number; error?: unknown };
  if (!answer.ok || !body.skinIndex || !body.skinWeight) {
    const why = typeof body.error === 'string' ? body.error : JSON.stringify(body.error ?? answer.status);
    return void (await finish('quick-only', { error: `SkinTokens: ${why}`.slice(0, 300), fitMs }));
  }
  const skinIndex = new Uint16Array(unb64(body.skinIndex));
  const skinWeight = new Float32Array(unb64(body.skinWeight));
  if (skinIndex.length !== (base.positions.length / 3) * 4 || skinWeight.length !== skinIndex.length) {
    return void (await finish('quick-only', { error: 'SkinTokens answered another mesh', fitMs }));
  }
  const skinMs = Date.now() - skinStarted;
  await keepRigBytes(uid, skinId, Buffer.from(packRig({ ...base, skinIndex, skinWeight })), {
    cacheKey: skinKey,
    version: RIG_VERSION,
    weights: 'skintokens',
    joints: 'fit',
    ms: fitMs + skinMs,
    by: 'server',
  });
  await finish('made', { fitMs, skinMs, serviceMs: body.ms ?? null });
}
