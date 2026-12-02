/*
 * The RPG's generation, run here so it outlives the page (owner, 28 Oct 2026: "when I switch apps
 * on the phone the quest stops generating; the server should do it and I should come back to it
 * finished — the same with the world"). The why and the shape of a job are in
 * `korczak-xyz/src/utils/rpg/jobs.ts`; this is the runner.
 *
 * A job is a document the browser writes under `users/{uid}/rpgJobs/{id}` with `status: 'queued'`.
 * `rpgJob` (index.ts) fires on the write, claims it in a transaction (so a second delivery of the
 * same event does nothing), and does what it says on the account's own keys from
 * `users/{uid}/keys/config` — never the owner's, never a secret of ours:
 *
 * - `llm`: the models in order, streamed, each answer checked with the game's own parser
 *   (`parseBeat`, `parseWorlds`, `parseHubSizes`, compiled in from the site), moving on as the browser
 *   does — a 404, 429, 503, a 400 naming the model, a stall or a timeout, or an unplayable answer.
 *   The answer so far, the tail of the thoughts and each finished try are written back at most once
 *   a second, which is what the developer console and the progress bar read.
 * - `fal`: FLUX.1 [schnell] draws, TRELLIS (through fal's queue) models; a picture alone for the
 *   ground and the cover.
 *
 * A world born with `pieces` creates its hub's jobs at once (`worldPieceJobs`), which fire this
 * function in turn: the village is being built while the phone is in a pocket.
 *
 * **An account with no key of its own runs on diesel here too** (owner, 2 Dec 2026: a quest left in
 * the background on a phone came back still at "Miejsca i rzeczy 6/11" an hour later — every piece
 * had come back `noKey` in half a second and been made by the page, which iOS froze). The server's
 * key from the admin panel pays, out of the account's tank, exactly as the gateway's `dieselPayer`
 * does: each model's turn and each piece reserves its worst case first (`beatReservation`, the
 * piece's list price), is settled at what it cost (`settleDiesel`), goes in the ledger
 * (`ledgerWrites`) and in the admin's request log. An account never granted its first tank, an empty
 * tank or the day's cap still answers `noKey`, so the page asks through the gateway, which grants
 * with the caller's address and says why it refused.
 *
 * A person's model is followed by their rig (`jobRig.ts`), a job of its own.
 */

import { FieldValue, Timestamp, type DocumentReference } from 'firebase-admin/firestore';
import { db } from '../runtime';
import { reportError } from '../sentry';
import { keepJobFile } from './assets';
import { readServerKeys } from './admin';
import { ledgerWrites } from './gateway';
import { queueRig, runRig } from './jobRig';
import { logRequest } from './requestLog';
import { reserveDiesel, settleDiesel } from './wallet';
import { dayKey } from '../demo/limits';
import { beatReservation, priceAs } from '../../../korczak-xyz/src/utils/rpg/demoLimits';
import { tokenCost } from '../../../korczak-xyz/src/utils/rpg/cost';
import { balanceOf, WALLET_COLLECTION } from '../../../korczak-xyz/src/utils/rpg/wallet';
import { describePrice } from '../../../korczak-xyz/src/utils/rpg/requestLog';
import type { GatewayProvider, GatewayTarget } from '../../../korczak-xyz/src/utils/rpg/gatewayRoutes';
import { keysFrom } from '../../../korczak-xyz/src/utils/accountKeys/keys';
import { parseBeat, type BeatContext } from '../../../korczak-xyz/src/utils/rpg/quest';
import {
  askedFor,
  parseHubSizes,
  parseWorlds,
  pickWorld,
  typicalityTarget,
  type GenesisContext,
} from '../../../korczak-xyz/src/utils/rpg/genesis';
import { FAL_IMAGE_MODEL, FAL_MATTE_MODEL, FAL_MESH_MODEL, FAL_PRICES, imageCost, MATTE_BODY, mattes } from '../../../korczak-xyz/src/utils/rpg/falPrompts';
import { CARD_ERROR, isCard } from '../../../korczak-xyz/src/utils/rpg/meshShape';
import {
  JOB_BUDGET_MS,
  JOBS,
  KEEP_MS,
  MODEL_MS,
  STALL_MS,
  textRandom,
  worldPieceJobs,
  type FalProgress,
  type FalSpec,
  type JobCurrent,
  type JobDoc,
  type JobTry,
  type LlmSpec,
} from '../../../korczak-xyz/src/utils/rpg/jobs';

/** How often a running job writes its progress at most. Firestore's own guidance is a write a second per document. */
const FLUSH_MS = 1000;
const THOUGHTS_KEPT = 4000;

class ProviderError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
    readonly timedOut = false,
  ) {
    super(message);
  }
}

/** The job's document, written no more than once a second unless a step ends. */
class Progress {
  private pending: Record<string, unknown> = {};
  private last = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(private readonly ref: DocumentReference) {}

  set(fields: Record<string, unknown>, now = false): Promise<void> {
    Object.assign(this.pending, fields);
    if (now) return this.flush();
    if (!this.timer) {
      const wait = Math.max(0, this.last + FLUSH_MS - Date.now());
      this.timer = setTimeout(() => void this.flush(), wait);
    }
    return Promise.resolve();
  }

  flush(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    const fields = this.pending;
    this.pending = {};
    this.last = Date.now();
    if (Object.keys(fields).length === 0) return this.chain.then(() => undefined);
    this.chain = this.chain.then(() => this.ref.update({ ...fields, heartbeat: Date.now() })).catch((e) => console.warn('rpgJob write', e));
    return this.chain.then(() => undefined);
  }
}

async function errorText(response: Response): Promise<string> {
  const body = await response.text().catch(() => '');
  try {
    const parsed = JSON.parse(body);
    return parsed?.error?.message || body.slice(0, 500);
  } catch {
    return body.slice(0, 500);
  }
}

/** Reads a server-sent event stream, every `data:` payload parsed; resets the stall timer on each chunk. */
async function readEvents(response: Response, kick: () => void, onData: (data: any) => void): Promise<void> {
  if (!response.body) {
    for (const line of (await response.text()).split('\n')) handleLine(line, onData);
    return;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    kick();
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf('\n')) >= 0) {
      handleLine(buffer.slice(0, newline), onData);
      buffer = buffer.slice(newline + 1);
    }
  }
  handleLine(buffer, onData);
}

function handleLine(line: string, onData: (data: any) => void): void {
  const trimmed = line.trim();
  if (!trimmed.startsWith('data:')) return;
  let data: unknown;
  try {
    data = JSON.parse(trimmed.slice(5));
  } catch {
    return;
  }
  onData(data);
}

/**
 * Who pays for a job: the account's own key, else the server's on diesel (an account granted its
 * first tank, with a server key for the provider), else nobody and the page asks itself.
 */
export interface JobPayer {
  key: string;
  diesel: boolean;
}

/** The server's keys, a minute per instance: a world's ten pieces would each read the panel's document. */
let serverKeysCache: { at: number; keys: Awaited<ReturnType<typeof readServerKeys>> } | null = null;
async function serverKeys() {
  if (serverKeysCache && Date.now() - serverKeysCache.at < 60_000) return serverKeysCache.keys;
  serverKeysCache = { at: Date.now(), keys: await readServerKeys() };
  return serverKeysCache.keys;
}

export async function jobPayer(uid: string, provider: 'google' | 'openai' | 'fal', own: string | null): Promise<JobPayer | null> {
  if (own) return { key: own, diesel: false };
  const key = (await serverKeys())[provider];
  if (!key) return null;
  // The first tank is granted by the gateway, which knows the caller's address (`GRANTS_PER_IP`);
  // a job knows none, so an account never granted is handed to the page.
  if (balanceOf((await db.collection(WALLET_COLLECTION).doc(uid).get()).data()) === null) return null;
  return { key, diesel: true };
}

/**
 * A diesel request settled: the rest of the reservation back to the tank, what it cost into the
 * ledger and the admin's request log, as the gateway's `passOnDiesel` does. Never throws.
 */
async function settleJob(
  uid: string,
  reserved: number,
  spent: number | null,
  log: { provider: GatewayProvider; host: string; path: string; model: string; status: number; at: number; body: Record<string, unknown>; usage?: { input: number; output: number; thoughts: number } | null },
): Promise<void> {
  try {
    if (reserved > 0 || (spent ?? 0) > 0) await settleDiesel(uid, reserved, spent);
    const usd = spent ?? reserved;
    const writes = ledgerWrites(uid, { provider: log.provider, model: log.model, usd, kind: 'diesel', world: null, quest: null }, dayKey());
    if (writes.length) {
      const batch = db.batch();
      for (const w of writes) batch.set(db.doc(w.path), w.data, { merge: true });
      await batch.commit();
    }
    if (!(usd > 0)) return;
    const target: GatewayTarget = { provider: log.provider, host: log.host, path: log.path, key: log.provider === 'fal' ? 'fal' : log.provider === 'openai' ? 'openai' : 'google' };
    const price = describePrice(target, log.body, { usd, model: log.model, usage: log.usage ?? null, image: false, credits: null, at: log.at });
    const body = JSON.stringify(log.body);
    await logRequest(
      {
        at: log.at,
        uid,
        payer: 'diesel',
        provider: log.provider,
        host: log.host,
        method: 'POST',
        path: log.path,
        model: log.model,
        status: log.status,
        ms: Date.now() - log.at,
        world: null,
        quest: null,
        usd,
        source: price.source,
        basis: `${price.basis} · made by the server's job (rpgJob)`,
        usage: price.usage,
        reservedUsd: reserved,
        requestBytes: body.length,
        responseBytes: 0,
        contentType: null,
      },
      {
        request: { method: 'POST', url: `https://${log.host}${log.path}`, headers: {}, body: log.body.prompt ? { ...log.body, prompt: String(log.body.prompt).slice(0, 4000) } : log.body },
        response: { status: log.status, headers: {}, body: null },
      },
    );
  } catch (e) {
    reportError('rpgJob.diesel', e, { provider: log.provider });
  }
}

/** One model's turn, streamed into `current`. */
async function askModel(spec: LlmSpec, key: string, model: string, current: JobCurrent, onChange: () => void): Promise<string> {
  const controller = new AbortController();
  let reason: string | null = null;
  const fire = (why: string) => {
    reason = why;
    controller.abort();
  };
  let stall: ReturnType<typeof setTimeout> = setTimeout(() => fire(`no answer for ${STALL_MS / 1000}s`), STALL_MS);
  const kick = () => {
    clearTimeout(stall);
    stall = setTimeout(() => fire(`no answer for ${STALL_MS / 1000}s`), STALL_MS);
  };
  const cap = setTimeout(() => fire(`still writing after ${MODEL_MS / 1000}s`), MODEL_MS);
  const started = Date.now();
  const first = () => {
    if (current.firstMs === null) current.firstMs = Date.now() - started;
  };
  try {
    if (spec.provider === 'google') {
      const gemma = model.startsWith('gemma');
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: spec.prompt }] }],
            generationConfig: {
              temperature: spec.temperature,
              maxOutputTokens: 16384,
              ...(gemma
                ? {}
                : {
                    responseMimeType: 'application/json',
                    thinkingConfig: { includeThoughts: true, ...(spec.thinking ? { thinkingLevel: spec.thinking } : {}) },
                  }),
            },
          }),
        },
      );
      if (!response.ok) throw new ProviderError(await errorText(response), response.status);
      let why: string | null = null;
      await readEvents(response, kick, (data) => {
        if (data?.error) throw new ProviderError(data.error.message ?? 'stream error', data.error.code ?? null);
        if (data?.modelVersion && !current.servedBy) current.servedBy = data.modelVersion;
        const candidate = data?.candidates?.[0];
        for (const part of candidate?.content?.parts ?? []) {
          if (typeof part?.text !== 'string') continue;
          first();
          if (part.thought === true) current.thoughts = (current.thoughts + part.text).slice(-THOUGHTS_KEPT);
          else current.text += part.text;
        }
        const u = data?.usageMetadata;
        if (u) current.usage = { input: u.promptTokenCount ?? 0, output: u.candidatesTokenCount ?? 0, thoughts: u.thoughtsTokenCount ?? 0 };
        why = candidate?.finishReason ?? data?.promptFeedback?.blockReason ?? why;
        onChange();
      });
      if (!current.text) throw new ProviderError(`empty answer (${why ?? 'no candidates'})`, response.status);
      return current.text;
    }
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: Math.min(spec.temperature, 1.2),
        response_format: { type: 'json_object' },
        stream: true,
        stream_options: { include_usage: true },
        messages: [{ role: 'user', content: spec.prompt }],
      }),
    });
    if (!response.ok) throw new ProviderError(await errorText(response), response.status);
    await readEvents(response, kick, (data) => {
      if (data?.model && !current.servedBy) current.servedBy = data.model;
      const delta = data?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string') {
        first();
        current.text += delta;
      }
      const u = data?.usage;
      if (u) current.usage = { input: u.prompt_tokens ?? 0, output: u.completion_tokens ?? 0, thoughts: 0 };
      onChange();
    });
    if (!current.text) throw new ProviderError('empty answer', response.status);
    return current.text;
  } catch (e) {
    if (reason && e instanceof Error && e.name === 'AbortError') throw new ProviderError(reason, null, true);
    throw e;
  } finally {
    clearTimeout(stall);
    clearTimeout(cap);
  }
}

/** The same rule as the browser's `tryNext`: what is worth the next model. */
function tryNext(e: unknown): boolean {
  if (e instanceof TypeError) return true; // the connection went
  if (!(e instanceof ProviderError)) return false;
  return (
    e.timedOut ||
    e.status === 404 ||
    e.status === 429 ||
    e.status === 500 ||
    e.status === 503 ||
    (e.status === 400 && /model|not (found|supported|available)/i.test(e.message))
  );
}

function describe(e: unknown): string {
  if (e instanceof ProviderError) return e.status ? `${e.status}: ${e.message}` : e.message;
  return e instanceof Error ? e.message : String(e);
}

/** Whether the answer is one the game can play, and for a world the world it will be. */
export function check(spec: LlmSpec, raw: string, at: number): { ok: boolean; world: ReturnType<typeof pickWorld> } {
  const ctx = JSON.parse(spec.ctx);
  if (spec.parse === 'beat') return { ok: parseBeat(raw, ctx as BeatContext) !== null, world: null };
  if (spec.parse === 'sizes') return { ok: parseHubSizes(raw) !== null, world: null };
  const g = ctx as GenesisContext;
  const world = pickWorld(parseWorlds(raw, g, at), typicalityTarget(g.exotic, askedFor(g)), () => textRandom(raw));
  return { ok: world !== null, world };
}

async function runLlm(uid: string, ref: DocumentReference, spec: LlmSpec, keys: ReturnType<typeof keysFrom>): Promise<void> {
  const progress = new Progress(ref);
  const pay = await jobPayer(uid, spec.provider, spec.provider === 'google' ? keys.google : keys.openai);
  if (!pay) {
    await progress.set({ status: 'failed', noKey: true, error: `no ${spec.provider} key on the account`, finishedAt: Date.now() }, true);
    return;
  }
  const key = pay.key;
  const started = Date.now();
  const tries: JobTry[] = [];
  let outcome: 'unusable' | 'failed' = 'failed';
  let error: string | null = null;
  for (const model of spec.models) {
    if (Date.now() - started > JOB_BUDGET_MS) {
      error = error ?? 'out of time';
      break;
    }
    const at = Date.now();
    const current: JobCurrent = { model, at, firstMs: null, text: '', thoughts: '', usage: null, servedBy: null };
    const record = (status: number | null, err: string | null) =>
      tries.push({ model, at, status, ms: Date.now() - at, firstMs: current.firstMs, error: err, usage: current.usage, servedBy: current.servedBy });
    // On diesel, the turn's worst case out of the tank first, as the gateway reserves it.
    let reserved = 0;
    if (pay.diesel) {
      const usd = beatReservation(model, spec.prompt.length);
      if (usd === null) {
        record(null, `diesel: model ${model} has no price`);
        continue;
      }
      const r = await reserveDiesel(uid, usd);
      if (!r.ok) {
        // Nothing asked yet: the page asks through the gateway, which says what is wrong with the tank.
        if (tries.every((t) => t.status === null)) {
          await progress.set({ status: 'failed', noKey: true, error: `diesel: ${'reason' in r && r.reason === 'daily-cap' ? "the day's cap" : 'the tank'} cannot pay for ${model}`, tries, finishedAt: Date.now() }, true);
          return;
        }
        error = error ?? 'diesel: the tank cannot pay for the next model';
        break;
      }
      reserved = usd;
    }
    const settle = (status: number) =>
      pay.diesel
        ? settleJob(uid, reserved, current.usage ? tokenCost(priceAs(current.servedBy ?? model), current.usage) ?? tokenCost(priceAs(model), current.usage) : current.text || current.thoughts ? null : 0, {
            provider: spec.provider,
            host: spec.provider === 'google' ? 'generativelanguage.googleapis.com' : 'api.openai.com',
            path: spec.provider === 'google' ? `/v1beta/models/${model}:streamGenerateContent` : '/v1/chat/completions',
            model: current.servedBy ?? model,
            status,
            at,
            body: { model, prompt: spec.prompt, temperature: spec.temperature },
            usage: current.usage,
          })
        : Promise.resolve();
    await progress.set({ current }, true);
    try {
      const raw = await askModel(spec, key, model, current, () => void progress.set({ current }));
      const { ok, world } = check(spec, raw, at);
      const unplayable = ok ? null : `the answer was not ${spec.parse === 'sizes' ? 'a set of sizes' : `a playable ${spec.parse}`}`;
      record(200, unplayable);
      await settle(200);
      if (ok) {
        await progress.set(
          { status: 'done', outcome: 'generated', raw, model, at, tries, current: null, error: null, finishedAt: Date.now(), 'spec.ctx': FieldValue.delete() },
          true,
        );
        if (world && spec.pieces && (await jobPayer(uid, 'fal', keys.fal))) await startPieces(uid, world);
        return;
      }
      outcome = 'unusable';
      error = unplayable;
      await progress.set({ tries, current: null }, true);
    } catch (e) {
      record(e instanceof ProviderError ? e.status : null, describe(e));
      await settle(e instanceof ProviderError && e.status ? e.status : 0);
      if (outcome !== 'unusable') error = describe(e);
      await progress.set({ tries, current: null }, true);
      if (!tryNext(e)) break;
    }
  }
  if (pay.diesel && tries.every((t) => t.status === null && t.error?.startsWith('diesel:'))) {
    // No model in the chain diesel can price: the page asks through the gateway instead.
    await progress.set({ status: 'failed', noKey: true, error: error ?? 'diesel: no model it can pay for', tries, current: null, finishedAt: Date.now() }, true);
    return;
  }
  await progress.set({ status: 'failed', outcome, error, tries, current: null, finishedAt: Date.now(), 'spec.ctx': FieldValue.delete() }, true);
}

/** The hub's and forest's pieces of a world just born; one already asked for by the browser is left as it is. */
async function startPieces(uid: string, world: NonNullable<ReturnType<typeof pickWorld>>): Promise<void> {
  const now = Date.now();
  await Promise.all(
    worldPieceJobs(world).map(({ id, spec }) =>
      db
        .doc(`users/${uid}/${JOBS}/${id}`)
        .create(fresh(spec, now))
        .catch(() => undefined),
    ),
  );
}

/** A new job's document, as the browser writes it too. */
export function fresh(spec: JobDoc['spec'], now: number): Record<string, unknown> {
  return {
    spec,
    status: 'queued',
    createdAt: now,
    heartbeat: null,
    finishedAt: null,
    error: null,
    expireAt: Timestamp.fromMillis(now + KEEP_MS),
  };
}

function falHeaders(key: string): Record<string, string> {
  return {
    Authorization: `Key ${key}`,
    'Content-Type': 'application/json',
    'X-Fal-Object-Lifecycle-Preference': JSON.stringify({ expiration_duration_seconds: null }),
  };
}

async function falFailure(res: Response): Promise<Error> {
  const detail = (await res.text().catch(() => '')).slice(0, 300);
  return new Error(`${res.status}${detail ? ` ${detail}` : ''}`);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function runFal(uid: string, ref: DocumentReference, spec: FalSpec, own: string | null): Promise<void> {
  const progress = new Progress(ref);
  const pay = await jobPayer(uid, 'fal', own);
  if (!pay) {
    await progress.set({ status: 'failed', noKey: true, error: 'no fal.ai key on the account', finishedAt: Date.now() }, true);
    return;
  }
  const key = pay.key;
  // On diesel, the whole piece at list price out of the tank first; each step settled as it ends.
  let reserved = 0;
  if (pay.diesel) {
    const usd = imageCost(spec.size, spec.size) + (spec.simplify === null ? 0 : (mattes(spec.label) ? FAL_PRICES.matte : 0) + FAL_PRICES.mesh);
    const r = await reserveDiesel(uid, usd);
    if (!r.ok) {
      await progress.set({ status: 'failed', noKey: true, error: `diesel: ${'reason' in r && r.reason === 'daily-cap' ? "the day's cap" : 'the tank'} cannot pay for this piece`, finishedAt: Date.now() }, true);
      return;
    }
    reserved = usd;
  }
  /** One step paid on diesel: its share of the reservation settled at its price, logged. */
  const paid = (step: { model: string; host: string; usd: number; status: number; at: number; body: Record<string, unknown> }) => {
    if (!pay.diesel) return Promise.resolve();
    const share = Math.min(reserved, step.usd);
    reserved -= share;
    return settleJob(uid, share, step.usd, { provider: 'fal', host: step.host, path: `/${step.model}`, model: step.model, status: step.status, at: step.at, body: step.body });
  };
  const payer = pay.diesel ? 'diesel' : 'account';
  const started = Date.now();
  const fal: FalProgress = { image: { url: null, ms: null, error: null, retry: null }, mesh: null };
  let cost = 0;
  try {
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      res = await fetch(`https://fal.run/${FAL_IMAGE_MODEL}`, {
        method: 'POST',
        headers: falHeaders(key),
        body: JSON.stringify({
          prompt: spec.prompt,
          image_size: { width: spec.size, height: spec.size },
          num_inference_steps: 4,
          num_images: 1,
          enable_safety_checker: true,
        }),
      });
      if (res.status !== 429 || attempt >= 5) break;
      fal.image.retry = `429, fal.ai at its limit: again in ${2 ** attempt} s`;
      await progress.set({ fal }, true);
      await sleep(1000 * 2 ** attempt);
    }
    if (!res.ok) throw Object.assign(await falFailure(res), { step: 'image' });
    const drawn = ((await res.json()) as { images?: { url?: string }[] }).images?.[0]?.url;
    if (!drawn) throw Object.assign(new Error('no image in the answer'), { step: 'image' });
    // Kept in the account's bucket with its prompt (`assets.ts`); the bucket's URL from here on.
    const image = await keepJobFile(
      uid,
      { model: FAL_IMAGE_MODEL, prompt: spec.prompt, params: { prompt: spec.prompt, image_size: { width: spec.size, height: spec.size }, label: spec.label }, usd: imageCost(spec.size, spec.size), world: null, quest: null },
      { role: 'images.0', url: drawn, contentType: null },
      payer,
    );
    cost += imageCost(spec.size, spec.size);
    await paid({ model: FAL_IMAGE_MODEL, host: 'fal.run', usd: imageCost(spec.size, spec.size), status: 200, at: started, body: { prompt: spec.prompt, image_size: { width: spec.size, height: spec.size } } });
    fal.image = { url: image, ms: Date.now() - started, error: null, retry: null };
    if (spec.simplify === null) {
      const ms = Date.now() - started;
      await progress.set(
        { fal, status: 'done', result: { image, glb: null, costUsd: cost, ms, queuedMs: 0, at: Date.now() }, finishedAt: Date.now() },
        true,
      );
      return;
    }
    // The background out first, so TRELLIS does not build the picture's shadow into a black sheet
    // (`matteImage` in `landmark3d.ts` says why). A failure is said and the picture as drawn is meshed.
    let meshFrom = image;
    if (mattes(spec.label)) {
      const matteStart = Date.now();
      fal.matte = { url: null, ms: null, error: null };
      await progress.set({ fal }, true);
      try {
        const m = await fetch(`https://fal.run/${FAL_MATTE_MODEL}`, { method: 'POST', headers: falHeaders(key), body: JSON.stringify(MATTE_BODY(image)) });
        if (!m.ok) throw await falFailure(m);
        const cut = ((await m.json()) as { image?: { url?: string } }).image?.url;
        if (!cut) throw new Error('no image in the answer');
        meshFrom = await keepJobFile(
          uid,
          { model: FAL_MATTE_MODEL, prompt: spec.prompt, params: { ...MATTE_BODY(image), label: spec.label }, usd: FAL_PRICES.matte, world: null, quest: null },
          { role: 'image', url: cut, contentType: 'image/png' },
          payer,
        );
        cost += FAL_PRICES.matte;
        await paid({ model: FAL_MATTE_MODEL, host: 'fal.run', usd: FAL_PRICES.matte, status: 200, at: matteStart, body: MATTE_BODY(image) });
        fal.matte = { url: meshFrom, ms: Date.now() - matteStart, error: null };
      } catch (e) {
        fal.matte = { url: null, ms: Date.now() - matteStart, error: e instanceof Error ? e.message : String(e) };
      }
    }
    const meshStart = Date.now();
    fal.mesh = { state: 'queued', position: null, glb: null, kb: null, queuedMs: null, ms: null, error: null };
    await progress.set({ fal }, true);
    const submit = await fetch(`https://queue.fal.run/${FAL_MESH_MODEL}`, {
      method: 'POST',
      headers: falHeaders(key),
      body: JSON.stringify({ image_url: meshFrom, texture_size: 512, mesh_simplify: spec.simplify }),
    });
    if (!submit.ok) throw await falFailure(submit);
    const queued = (await submit.json()) as { status_url?: string; response_url?: string };
    if (!queued.status_url || !queued.response_url) throw new Error('the queue gave no request to follow');
    const auth = { Authorization: `Key ${key}` };
    const deadline = meshStart + 400_000;
    for (;;) {
      await sleep(2000);
      if (Date.now() > deadline) throw new Error('timed out in the queue');
      const r = await fetch(queued.status_url, { headers: auth });
      if (!r.ok) throw await falFailure(r);
      const s = (await r.json()) as { status?: string; queue_position?: number };
      if (s.status === 'IN_QUEUE') {
        fal.mesh.position = s.queue_position ?? null;
      } else {
        if (fal.mesh.queuedMs === null) fal.mesh.queuedMs = Date.now() - meshStart;
        fal.mesh.state = 'running';
      }
      await progress.set({ fal });
      if (s.status === 'COMPLETED') break;
    }
    const r = await fetch(queued.response_url, { headers: auth });
    if (!r.ok) throw await falFailure(r);
    const body = (await r.json()) as { model_mesh?: { url?: string; file_size?: number } };
    const meshed = body.model_mesh?.url;
    if (!meshed) throw new Error('no model in the answer');
    cost += FAL_PRICES.mesh;
    await paid({ model: FAL_MESH_MODEL, host: 'queue.fal.run', usd: FAL_PRICES.mesh, status: 200, at: meshStart, body: { image_url: meshFrom, texture_size: 512, mesh_simplify: spec.simplify } });
    // Crossed cards rather than a model (`meshShape.ts`): failed, so the browser's next try is a new
    // job with a new picture rather than this one taken again. Unreadable bytes are let through.
    const bytes = await fetch(meshed).then((g) => (g.ok ? g.arrayBuffer() : null)).catch(() => null);
    if (bytes && isCard(bytes)) throw new Error(CARD_ERROR);
    const glb = await keepJobFile(
      uid,
      { model: FAL_MESH_MODEL, prompt: spec.prompt, params: { image_url: meshFrom, texture_size: 512, mesh_simplify: spec.simplify, label: spec.label }, usd: FAL_PRICES.mesh, world: null, quest: null },
      { role: 'model_mesh', url: meshed, bytes: bytes ? Buffer.from(bytes) : undefined, contentType: 'model/gltf-binary' },
      payer,
    );
    const queuedMs = fal.mesh.queuedMs ?? 0;
    fal.mesh = {
      ...fal.mesh,
      state: 'done',
      glb,
      kb: body.model_mesh?.file_size ? Math.round(body.model_mesh.file_size / 1024) : null,
      ms: Date.now() - meshStart,
    };
    await progress.set(
      { fal, status: 'done', result: { image, glb, costUsd: cost, ms: Date.now() - started, queuedMs, at: Date.now() }, finishedAt: Date.now() },
      true,
    );
    // A person's rig next, on the server too, so the page finds it made (`jobRig.ts`).
    await queueRig(uid, spec.label, spec.prompt, glb, fresh);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if ((e as { step?: string }).step === 'image' || !fal.mesh) fal.image.error = message;
    else fal.mesh.error = message;
    await progress.set({ fal, status: 'failed', error: message, costUsd: cost, finishedAt: Date.now() }, true);
  } finally {
    // What a step that never finished had reserved goes back to the tank.
    if (pay.diesel && reserved > 0) await settleDiesel(uid, reserved, 0).catch((e) => reportError('rpgJob.diesel', e, { provider: 'fal' }));
  }
}

/** Claims a queued job and runs it. A job not queued, or claimed by another delivery, is left alone. */
export async function runJob(uid: string, jobId: string): Promise<void> {
  const ref = db.doc(`users/${uid}/${JOBS}/${jobId}`);
  const job = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const doc = snap.data() as JobDoc | undefined;
    if (!doc || doc.status !== 'queued') return null;
    tx.update(ref, { status: 'running', heartbeat: Date.now() });
    return doc;
  });
  if (!job) return;
  try {
    const keySnap = await db.doc(`users/${uid}/keys/config`).get();
    const keys = keysFrom(keySnap.exists ? keySnap.data() : {});
    if (job.spec.kind === 'llm') await runLlm(uid, ref, job.spec, keys);
    else if (job.spec.kind === 'rig') await runRig(uid, ref, job.spec);
    else await runFal(uid, ref, job.spec, keys.fal);
  } catch (e) {
    await ref.update({ status: 'failed', crashed: true, error: describe(e), finishedAt: Date.now(), heartbeat: Date.now() }).catch(() => undefined);
    throw e;
  }
}
