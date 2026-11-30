/*
 * The contract `firestore.rules` is supposed to keep, executed against the real rules engine.
 *
 * It lives here rather than in the site's test suite because it needs the Firestore emulator — a
 * jar and a JVM — and the site's `npm test` is a two-second vitest run that should stay one. It is
 * gated the same way `smoke.live.test.ts` is: skipped unless something has put an emulator in
 * front of it, which `emulators:exec` does by setting FIRESTORE_EMULATOR_HOST.
 *
 *   npx firebase-tools@15 emulators:exec --only firestore --project demo-rules \
 *     "npm test --prefix functions -- src/rules.test.ts"
 *
 * The deploy workflow runs exactly that line before pushing the rules out, which is the point: the
 * rules are the entire admissions policy since sign-up was opened up, and the failure mode they
 * guard against is silent. A ruleset that quietly grants everything looks, from every screen in
 * the app, precisely like one that works.
 *
 * The cases are written as the sentences they are meant to be. If one of them ever has to be
 * deleted to make a change pass, that is the change asking for a second opinion.
 */

import fs from 'node:fs';
import path from 'node:path';

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

const emulated = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const maybe = emulated ? describe : describe.skip;

const RULES = path.join(__dirname, '..', '..', 'firestore.rules');

/** An account row as the client would write one, with the verdicts overridable per test. */
function account(email: string, extra: Partial<Record<string, unknown>> = {}) {
  return {
    email,
    emailVerified: false,
    approved: true,
    emailTrusted: true,
    createdAt: 0,
    lastSeenAt: null,
    ...extra,
  };
}

maybe('firestore.rules', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-rules',
      firestore: { rules: fs.readFileSync(RULES, 'utf8') },
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // The world as production looks: the owner, the invitee he let in by hand, an admin row,
      // one household share, and a stranger who has signed up and been told to wait.
      await setDoc(doc(db, 'accounts/owner'), account('owner@example.com'));
      await setDoc(doc(db, 'accounts/wife'), account('wife@example.com'));
      await setDoc(
        doc(db, 'accounts/stranger'),
        account('stranger@example.com', { approved: false, emailTrusted: false, emailVerified: true, createdAt: 5 })
      );
      await setDoc(doc(db, 'admins/owner'), { email: 'owner@example.com' });
      await setDoc(doc(db, 'shares/wife@example.com'), {
        email: 'wife@example.com',
        ownerUid: 'owner',
        ownerEmail: 'owner@example.com',
        createdAt: 1,
      });
      await setDoc(doc(db, 'users/owner/progress/p1'), { done: 1 });
      await setDoc(doc(db, 'users/owner/shopping/i1'), { name: 'mleko' });
      await setDoc(doc(db, 'events/e1'), { title: 'x' });
      await setDoc(doc(db, 'transitItems/t1'), { title: 'x' });
    });
  });

  const as = (uid: string, email: string, emailVerified = false) =>
    env.authenticatedContext(uid, { email, email_verified: emailVerified }).firestore();

  const owner = () => as('owner', 'owner@example.com');
  const wife = () => as('wife', 'wife@example.com');
  const stranger = () => as('stranger', 'stranger@example.com', true);

  describe('an approved account', () => {
    it('reads and writes its own subtree', async () => {
      await assertSucceeds(getDoc(doc(owner(), 'users/owner/progress/p1')));
      await assertSucceeds(setDoc(doc(owner(), 'users/owner/progress/p2'), { done: 2 }));
    });

    it('reads the corpora the collectors write, and writes neither', async () => {
      await assertSucceeds(getDoc(doc(owner(), 'events/e1')));
      await assertSucceeds(getDoc(doc(owner(), 'transitItems/t1')));
      await assertFails(setDoc(doc(owner(), 'events/e2'), { title: 'y' }));
    });

    it('reads its documents and lists its collections (a list query, not only a get)', async () => {
      await assertSucceeds(getDoc(doc(owner(), 'users/owner/rpgState/current')));
      await assertSucceeds(getDoc(doc(owner(), 'users/owner/rpgState/cleanSlate')));
      await assertSucceeds(getDocs(collection(owner(), 'users/owner/rpgWorlds')));
      await assertSucceeds(getDocs(collection(owner(), 'users/owner/rpgSaves')));
    });

    it('cannot reach another account’s subtree', async () => {
      await assertFails(getDoc(doc(wife(), 'users/owner/progress/p1')));
    });

    it('writes its own API keys and can never read them back', async () => {
      const keys = doc(owner(), 'users/owner/keys/config');
      await assertSucceeds(setDoc(keys, { apiKeys: { google: 'AIza-x' } }, { merge: true }));
      await assertSucceeds(setDoc(keys, { apiKeys: { google: null } }, { merge: true }));
      await assertFails(getDoc(keys));
      await assertFails(getDocs(collection(owner(), 'users/owner/keys')));
      await assertFails(getDoc(doc(wife(), 'users/owner/keys/config')));
      await assertFails(setDoc(doc(wife(), 'users/owner/keys/config'), { apiKeys: { google: 'x' } }));
    });
  });

  describe('the household share', () => {
    it('lets a trusted invitee work the shared list', async () => {
      await assertSucceeds(getDoc(doc(wife(), 'shares/wife@example.com')));
      await assertSucceeds(setDoc(doc(wife(), 'users/owner/shopping/i2'), { name: 'chleb' }));
    });

    it('closes when the address is neither verified nor vouched for', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'accounts/wife'), account('wife@example.com', { emailTrusted: false }));
      });
      await assertFails(setDoc(doc(wife(), 'users/owner/shopping/i3'), { name: 'x' }));
    });

    // The scenario the old shouted comment in firestore.rules was about: sign-up is open, so
    // somebody else can register the invited address. Approval alone must not be enough.
    it('is not opened by registering the invited address', async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(
          doc(ctx.firestore(), 'accounts/impostor'),
          account('wife@example.com', { emailTrusted: false })
        );
      });
      const impostor = as('impostor', 'wife@example.com');
      await assertFails(getDoc(doc(impostor, 'shares/wife@example.com')));
      await assertFails(setDoc(doc(impostor, 'users/owner/shopping/i9'), { name: 'x' }));
    });
  });

  describe('an account nobody has approved', () => {
    it('opens nothing at all — not even its own subtree', async () => {
      await assertFails(getDoc(doc(stranger(), 'users/stranger/progress/p1')));
      await assertFails(setDoc(doc(stranger(), 'users/stranger/progress/p1'), { done: 1 }));
      // An arbitrary collection under its own uid, to pin the recursive wildcard rather than the
      // one collection named above. This used to be `logs`, which the site no longer writes.
      await assertFails(setDoc(doc(stranger(), 'users/stranger/anything/x1'), { x: 1 }));
      await assertFails(getDoc(doc(stranger(), 'events/e1')));
      await assertFails(getDoc(doc(stranger(), 'transitItems/t1')));
    });

    it('sees its own row and nobody else’s', async () => {
      await assertSucceeds(getDoc(doc(stranger(), 'accounts/stranger')));
      await assertFails(getDoc(doc(stranger(), 'accounts/owner')));
      await assertFails(getDocs(collection(stranger(), 'accounts')));
    });

    it('cannot admit itself, vouch for itself, or appoint itself', async () => {
      await assertFails(updateDoc(doc(stranger(), 'accounts/stranger'), { approved: true }));
      await assertFails(updateDoc(doc(stranger(), 'accounts/stranger'), { emailTrusted: true }));
      await assertFails(setDoc(doc(stranger(), 'admins/stranger'), { x: 1 }));
    });

    it('may keep its own mirror honest', async () => {
      await assertSucceeds(
        updateDoc(doc(stranger(), 'accounts/stranger'), {
          email: 'stranger@example.com',
          emailVerified: true,
          lastSeenAt: 99,
        })
      );
    });
  });

  describe('a brand new sign-up', () => {
    const fresh = () => as('fresh', 'fresh@example.com');

    it('creates its own pending row', async () => {
      await assertSucceeds(
        setDoc(doc(fresh(), 'accounts/fresh'), account('fresh@example.com', {
          approved: false,
          emailTrusted: false,
          createdAt: 10,
          lastSeenAt: 10,
        }))
      );
    });

    it('cannot create itself approved, verified, or as somebody else', async () => {
      const approved = account('fresh@example.com', { emailTrusted: false, createdAt: 10 });
      await assertFails(setDoc(doc(fresh(), 'accounts/fresh'), approved));
      await assertFails(
        setDoc(doc(fresh(), 'accounts/fresh'), account('fresh@example.com', {
          approved: false,
          emailTrusted: false,
          emailVerified: true,
          createdAt: 10,
        }))
      );
      await assertFails(
        setDoc(doc(fresh(), 'accounts/owner'), account('fresh@example.com', {
          approved: false,
          emailTrusted: false,
          createdAt: 10,
        }))
      );
    });
  });

  describe('the admin', () => {
    it('reads the queue and decides it', async () => {
      await assertSucceeds(getDocs(collection(owner(), 'accounts')));
      await assertSucceeds(updateDoc(doc(owner(), 'accounts/stranger'), { approved: true }));
      await assertSucceeds(updateDoc(doc(owner(), 'accounts/stranger'), { emailTrusted: true }));
      await assertSucceeds(deleteDoc(doc(owner(), 'accounts/stranger')));
    });

    it('cannot rewrite somebody’s address out from under them', async () => {
      await assertFails(updateDoc(doc(owner(), 'accounts/stranger'), { email: 'other@example.com' }));
    });

    it('is the only one who can decide anything', async () => {
      await assertFails(updateDoc(doc(wife(), 'accounts/stranger'), { approved: true }));
    });
  });

  it('an approved stranger becomes an ordinary user, and no more than one', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(
        doc(ctx.firestore(), 'accounts/stranger'),
        account('stranger@example.com', { emailVerified: true, emailTrusted: false })
      );
    });
    await assertSucceeds(setDoc(doc(stranger(), 'users/stranger/progress/p1'), { done: 1 }));
    await assertSucceeds(getDoc(doc(stranger(), 'events/e1')));
    await assertFails(getDoc(doc(stranger(), 'users/owner/progress/p1')));
  });
});

/** The line `.github/workflows/rpg-release.yml` rewrites before deploying to korczak-rpg. */
const SELF_ADMISSION_OFF = 'return false; // SELF_ADMISSION';
const SELF_ADMISSION_ON = 'return true; // SELF_ADMISSION';

maybe('firestore.rules as deployed to the game (korczak-rpg)', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(RULES, 'utf8');
    if (!rules.includes(SELF_ADMISSION_OFF)) throw new Error('the self-admission line the release rewrites is gone');
    env = await initializeTestEnvironment({
      projectId: 'demo-rules-rpg',
      firestore: { rules: rules.replace(SELF_ADMISSION_OFF, SELF_ADMISSION_ON) },
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'admins/owner'), { email: 'owner@example.com' });
      await setDoc(doc(db, 'accounts/owner'), account('owner@example.com'));
      await setDoc(
        doc(db, 'accounts/revoked'),
        account('revoked@example.com', { approved: false, emailTrusted: false, createdAt: 5 })
      );
    });
  });

  const as = (uid: string, email: string) => env.authenticatedContext(uid, { email, email_verified: false }).firestore();
  const fresh = () => as('fresh', 'fresh@example.com');
  const row = (extra: Partial<Record<string, unknown>> = {}) =>
    account('fresh@example.com', { emailTrusted: false, createdAt: 10, lastSeenAt: 10, ...extra });

  it('a sign-up can use the game at once, and creates its own row approved', async () => {
    await assertSucceeds(setDoc(doc(fresh(), 'users/fresh/rpgSaves/w1'), { quest: '{}' }));
    await assertSucceeds(setDoc(doc(fresh(), 'accounts/fresh'), row()));
    await assertSucceeds(setDoc(doc(fresh(), 'users/fresh/rpgSaves/w1'), { quest: '{}' }));
    await assertSucceeds(getDoc(doc(fresh(), 'users/fresh/rpgSaves/w1')));
  });

  it('an older client writing a pending row still may', async () => {
    await assertSucceeds(setDoc(doc(fresh(), 'accounts/fresh'), row({ approved: false })));
  });

  it('still cannot trust its own address, impersonate anybody, or read anybody else', async () => {
    await assertFails(setDoc(doc(fresh(), 'accounts/fresh'), row({ emailTrusted: true })));
    await assertFails(setDoc(doc(fresh(), 'accounts/owner'), row()));
    await assertSucceeds(setDoc(doc(fresh(), 'accounts/fresh'), row()));
    await assertFails(getDoc(doc(fresh(), 'accounts/owner')));
    await assertFails(getDocs(collection(fresh(), 'accounts')));
  });

  it('an account marked not approved, made before the gate came off, plays like any other', async () => {
    const old = as('revoked', 'revoked@example.com');
    await assertSucceeds(setDoc(doc(old, 'users/revoked/rpgSaves/w1'), { quest: '{}' }));
    await assertSucceeds(getDoc(doc(old, 'users/revoked/rpgSaves/w1')));
    await assertFails(getDoc(doc(old, 'users/fresh/rpgSaves/w1')));
  });

  it('signed out is still nobody, and the admin list is still the admin list', async () => {
    await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'users/fresh/rpgSaves/w1')));
    await assertFails(setDoc(doc(fresh(), 'admins/fresh'), {}));
    await assertFails(updateDoc(doc(as('revoked', 'revoked@example.com'), 'accounts/revoked'), { emailTrusted: true }));
  });
});

/*
 * The gift draw: the one path where a stranger with no account reads and writes, and where the
 * rules alone keep an assignment secret from everybody but the giver. See the block in
 * firestore.rules for the scheme; these are its sentences.
 */
maybe('firestore.rules — the gift draw', () => {
  let env: RulesTestEnvironment;
  const KEY_ANNA = 'a'.repeat(40);
  const KEY_OTHER = 'b'.repeat(40);

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-rules-gifts',
      firestore: { rules: fs.readFileSync(RULES, 'utf8') },
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'accounts/owner'), account('owner@example.com'));
      await setDoc(
        doc(db, 'accounts/stranger'),
        account('stranger@example.com', { approved: false, emailTrusted: false })
      );
    });
  });

  const owner = () => env.authenticatedContext('owner', { email: 'owner@example.com' }).firestore();
  const stranger = () => env.authenticatedContext('stranger', { email: 'stranger@example.com' }).firestore();
  const guest = () => env.unauthenticatedContext().firestore();

  /** Anna(0) → Bartek(1) → Celina(2) → Anna. */
  async function createDraw(db = owner(), id = 'd1', receivers = [1, 2, 0]) {
    const batch = writeBatch(db);
    batch.set(doc(db, `giftDraws/${id}`), {
      owner: 'owner',
      title: 'Wigilia',
      names: ['Anna', 'Bartek', 'Celina'],
      createdAt: serverTimestamp(),
    });
    receivers.forEach((receiver, giver) => batch.set(doc(db, `giftDraws/${id}/picks/${giver}`), { receiver }));
    await batch.commit();
  }

  async function claim(db: ReturnType<typeof guest>, giver: number, key: string) {
    const batch = writeBatch(db);
    batch.set(doc(db, `giftDraws/d1/taken/${giver}`), { at: serverTimestamp() });
    batch.set(doc(db, `giftDraws/d1/keys/${giver}`), { key });
    await batch.commit();
  }

  it('an approved account creates a draw with its picks in one batch', async () => {
    await assertSucceeds(createDraw());
  });

  it('a pending account cannot create one, and nobody can add picks to a draw that exists', async () => {
    await assertFails(createDraw(stranger(), 'd2'));
    await createDraw();
    await assertFails(setDoc(doc(owner(), 'giftDraws/d1/picks/0'), { receiver: 2 }));
  });

  it('nobody draws themselves: a self-pick is refused', async () => {
    await assertFails(createDraw(owner(), 'd3', [0, 2, 1]));
  });

  it('nobody, owner included, can read the picks or the keys', async () => {
    await createDraw();
    await claim(guest(), 0, KEY_ANNA);
    await assertFails(getDoc(doc(owner(), 'giftDraws/d1/picks/0')));
    await assertFails(getDocs(collection(owner(), 'giftDraws/d1/picks')));
    await assertFails(getDoc(doc(guest(), 'giftDraws/d1/picks/0')));
    await assertFails(getDoc(doc(guest(), 'giftDraws/d1/keys/0')));
    await assertFails(getDoc(doc(owner(), 'giftDraws/d1/keys/0')));
  });

  it('a guest with the link reads the draw and which names are taken, but cannot list draws', async () => {
    await createDraw();
    await assertSucceeds(getDoc(doc(guest(), 'giftDraws/d1')));
    await assertSucceeds(getDocs(collection(guest(), 'giftDraws/d1/taken')));
    await assertFails(getDocs(collection(guest(), 'giftDraws')));
    await assertSucceeds(getDocs(query(collection(owner(), 'giftDraws'), where('owner', '==', 'owner'))));
  });

  it('a name is claimed once; the second claim fails', async () => {
    await createDraw();
    await assertSucceeds(claim(guest(), 0, KEY_ANNA));
    await assertFails(claim(guest(), 0, KEY_OTHER));
    await assertFails(setDoc(doc(guest(), 'giftDraws/d1/keys/0'), { key: KEY_OTHER }));
  });

  it('taken and the key go together or not at all', async () => {
    await createDraw();
    await assertFails(setDoc(doc(guest(), 'giftDraws/d1/taken/1'), { at: serverTimestamp() }));
    await assertFails(setDoc(doc(guest(), 'giftDraws/d1/keys/1'), { key: KEY_OTHER }));
    await assertFails(claim(guest(), 7, KEY_OTHER));
  });

  it('the claimer learns their receiver by the right guess only, and can read it back', async () => {
    await createDraw();
    await claim(guest(), 0, KEY_ANNA);
    const reveal = doc(guest(), `giftDraws/d1/reveals/${KEY_ANNA}`);
    await assertFails(setDoc(reveal, { giver: '0', receiver: 2 }));
    await assertSucceeds(setDoc(reveal, { giver: '0', receiver: 1 }));
    await assertSucceeds(getDoc(reveal));
    await assertSucceeds(setDoc(reveal, { giver: '0', receiver: 1 }));
  });

  it('nobody else can ask the question for a name they did not claim', async () => {
    await createDraw();
    await claim(guest(), 0, KEY_ANNA);
    // Without the key, every guess for Anna fails, so the answer cannot be probed out.
    for (const receiver of [1, 2]) {
      await assertFails(setDoc(doc(guest(), `giftDraws/d1/reveals/${KEY_OTHER}`), { giver: '0', receiver }));
    }
    // An unclaimed name has no key at all.
    await assertFails(setDoc(doc(guest(), `giftDraws/d1/reveals/${KEY_OTHER}`), { giver: '1', receiver: 2 }));
    await assertFails(getDocs(collection(guest(), 'giftDraws/d1/reveals')));
  });

  it('only the owner deletes the draw and its parts', async () => {
    await createDraw();
    await claim(guest(), 0, KEY_ANNA);
    await assertFails(deleteDoc(doc(guest(), 'giftDraws/d1')));
    await assertFails(deleteDoc(doc(guest(), 'giftDraws/d1/taken/0')));
    const db = owner();
    const batch = writeBatch(db);
    for (const sub of ['picks', 'taken', 'keys']) {
      for (const i of [0, 1, 2]) batch.delete(doc(db, `giftDraws/d1/${sub}/${i}`));
    }
    batch.delete(doc(db, 'giftDraws/d1'));
    await assertSucceeds(batch.commit());
  });
});

/*
 * Short links (korczak.xyz/s/{code}): anybody follows one, only an approved account mints one, a
 * code is never taken over, and the path can only ever be a path on this site.
 */
maybe('firestore.rules — short links', () => {
  let env: RulesTestEnvironment;

  beforeAll(async () => {
    env = await initializeTestEnvironment({
      projectId: 'demo-rules-short-links',
      firestore: { rules: fs.readFileSync(RULES, 'utf8') },
    });
  });

  afterAll(async () => {
    await env?.cleanup();
  });

  beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'accounts/owner'), account('owner@example.com'));
      await setDoc(doc(db, 'accounts/other'), account('other@example.com'));
      await setDoc(
        doc(db, 'accounts/stranger'),
        account('stranger@example.com', { approved: false, emailTrusted: false })
      );
    });
  });

  const owner = () => env.authenticatedContext('owner', { email: 'owner@example.com' }).firestore();
  const other = () => env.authenticatedContext('other', { email: 'other@example.com' }).firestore();
  const stranger = () => env.authenticatedContext('stranger', { email: 'stranger@example.com' }).firestore();
  const guest = () => env.unauthenticatedContext().firestore();

  const link = (path: string, by = 'owner') => ({ owner: by, path, createdAt: serverTimestamp() });

  it('an approved account mints a link to a path on this site', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/pl/apps/gift-draw/draw/?id=abc')));
  });

  it('anybody, signed in or not, follows a link by its code', async () => {
    await setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/'));
    await assertSucceeds(getDoc(doc(guest(), 'shortLinks/k7mq2x')));
  });

  it('nobody but the owner lists links, so the codes cannot be enumerated', async () => {
    await setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/'));
    await assertFails(getDocs(collection(guest(), 'shortLinks')));
    await assertFails(getDocs(query(collection(other(), 'shortLinks'), where('owner', '==', 'owner'))));
    await assertSucceeds(
      getDocs(query(collection(owner(), 'shortLinks'), where('owner', '==', 'owner'), where('path', '==', '/')))
    );
  });

  it('a guest or an unapproved account cannot mint one', async () => {
    await assertFails(setDoc(doc(guest(), 'shortLinks/k7mq2x'), link('/', 'nobody')));
    await assertFails(setDoc(doc(stranger(), 'shortLinks/k7mq2x'), link('/', 'stranger')));
  });

  it('a code already taken is never overwritten, not even by its owner', async () => {
    await setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/'));
    await assertFails(setDoc(doc(other(), 'shortLinks/k7mq2x'), link('/elsewhere/', 'other')));
    await assertFails(setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/elsewhere/')));
  });

  it('the path can never point at another host', async () => {
    const db = owner();
    for (const path of ['//evil.example/', '/\\evil.example/', 'https://evil.example/', 'javascript:alert(1)', '']) {
      await assertFails(setDoc(doc(db, 'shortLinks/k7mq2x'), link(path)));
    }
  });

  it('a link is minted in the minter\'s own name, with a well-formed code and nothing extra', async () => {
    const db = owner();
    await assertFails(setDoc(doc(db, 'shortLinks/k7mq2x'), link('/', 'other')));
    await assertFails(setDoc(doc(db, 'shortLinks/BAD!'), link('/')));
    await assertFails(setDoc(doc(db, 'shortLinks/k7mq2x'), { ...link('/'), extra: 1 }));
  });

  it('only the owner deletes a link', async () => {
    await setDoc(doc(owner(), 'shortLinks/k7mq2x'), link('/'));
    await assertFails(deleteDoc(doc(other(), 'shortLinks/k7mq2x')));
    await assertFails(deleteDoc(doc(guest(), 'shortLinks/k7mq2x')));
    await assertSucceeds(deleteDoc(doc(owner(), 'shortLinks/k7mq2x')));
  });
});
