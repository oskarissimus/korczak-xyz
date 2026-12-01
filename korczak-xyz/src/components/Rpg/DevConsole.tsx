/*
 * The developer console, toggled with `~` (owner, Oct 2026: "active development, I want a debug view
 * as it happens"), and the small preview of what is streaming that the waiting screens show. Both
 * read `devlog.ts`; neither changes anything.
 */

import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { formatMs, formatUsd } from '../../utils/rpg/cost';
import { formatLitres, litres } from '../../utils/rpg/diesel';
import { NO_DIESEL } from '../../utils/rpg/wallet';
import {
  devlogVersion,
  devRequests,
  markStage,
  questSpend,
  questTotals,
  spendUsd,
  OPTIONAL_STAGES,
  STAGES,
  subscribeDevlog,
  timeline,
  worldSpend,
  type DevRequest,
} from '../../utils/rpg/devlog';
import {
  bannerAlerts,
  dismissFunds,
  fundsAlerts,
  fundsVersion,
  subscribeFunds,
  TOP_UP,
  type FundsAlert,
} from '../../utils/rpg/funds';
import type { WorldBible } from '../../utils/rpg/genesis';
import { countOf, loadTypical, progressOf, roughly, type Task, type TaskKind } from '../../utils/rpg/progress';
import { rigsOfStart, rigSummary, stageSummary } from '../../utils/rpg/rigging';
import { personaLabel } from '../../utils/rpg/persona';
import type { Beat, Character, Lang, StepRecord } from '../../utils/rpg/quest';
import { subscribeTranscript, transcript, transcriptVersion, type TranscriptLine } from '../../utils/rpg/transcript';
import { lagFor, subscribeVoiceLags, summarize, voiceLags, voiceLagVersion } from '../../utils/rpg/voiceLag';
import { PIXEL_RATIOS, saveQuality, type FrameStats } from './frames';
import type { Mesher, PersonPainter } from '../../utils/rpg/landmark3d';
import type { Rigger } from './people';
import type { RpgScene } from './RpgScene';
import { RELIEFS, type Relief } from '../../utils/rpg/terrain';
import { ui } from './ui';
import { lastIntro, subscribeIntro, type IntroView } from '../../utils/rpg/intro';
import { proposalsView, subscribeProposals } from '../../utils/rpg/proposals';

function useDevlog(): readonly DevRequest[] {
  useSyncExternalStore(subscribeDevlog, devlogVersion, devlogVersion);
  return devRequests();
}

function useFunds(): void {
  useSyncExternalStore(subscribeFunds, fundsVersion, fundsVersion);
}

/** One provider out of money: who, what stops, where to top up, and the provider's own words. */
function FundsNotice({ lang, alert, onHide }: { lang: Lang; alert: FundsAlert; onHide?: () => void }) {
  const t = ui(lang);
  const { name, url } = TOP_UP[alert.provider];
  // The game's own tank ran dry (`wallet.ts`), not the provider's balance: nothing to top up there.
  if (alert.error.includes(NO_DIESEL)) {
    return (
      <div className="rpg-funds-notice" role="alert">
        <strong>⛽ {t.dieselOut}</strong> {t.dieselOutWhat}
        <span className="rpg-funds-said">
          {t.fundsRefused(alert.count)}: {alert.error}
        </span>
        {onHide && (
          <button type="button" className="rpg-funds-hide" onClick={onHide} aria-label={t.fundsHide} title={t.fundsHide}>
            ×
          </button>
        )}
      </div>
    );
  }
  return (
    <div className="rpg-funds-notice" role="alert">
      <strong>💸 {t.fundsTitle(name)}</strong> {t.fundsWhat(alert.provider)}{' '}
      <a href={url} target="_blank" rel="noopener noreferrer">
        {t.fundsTopUp} ({url.replace(/^https:\/\//, '').split('/')[0]})
      </a>
      , {t.fundsThenReload}
      <span className="rpg-funds-said">
        {t.fundsRefused(alert.count)}: {alert.error}
      </span>
      {onHide && (
        <button type="button" className="rpg-funds-hide" onClick={onHide} aria-label={t.fundsHide} title={t.fundsHide}>
          ×
        </button>
      )}
    </div>
  );
}

/**
 * Over the game, from the intro on: an account out of money is said once here, by provider, rather
 * than as a red entry per refused request in the console (`funds.ts`). Hidden by its ×; the console
 * keeps the line.
 */
export function FundsBanner({ lang }: { lang: Lang }) {
  useFunds();
  const alerts = bannerAlerts();
  if (alerts.length === 0) return null;
  return (
    <div className="rpg-funds">
      {alerts.map((a) => (
        <FundsNotice key={a.provider} lang={lang} alert={a} onHide={() => dismissFunds(a.provider)} />
      ))}
    </div>
  );
}

/** How long a character's line was on screen before its voice (`voiceLag.ts`), under the line. */
function LagNote({ lang, who, text }: { lang: Lang; who: string; text: string }) {
  useSyncExternalStore(subscribeVoiceLags, voiceLagVersion, voiceLagVersion);
  const lag = lagFor(who, text);
  if (!lag) return null;
  const parts = [ui(lang).devVoiceLag(formatMs(lag.lagMs), lag.cached)];
  if (lag.afterHeroMs !== null) parts.push(`⏸ ${formatMs(lag.afterHeroMs)}`);
  return <span className="rpg-dev-lag">{parts.join(' · ')}</span>;
}

function useTranscript(): readonly TranscriptLine[] {
  useSyncExternalStore(subscribeTranscript, transcriptVersion, transcriptVersion);
  return transcript();
}

/** Re-renders every `ms` while `on`, for the clocks of requests still running. */
function useTick(on: boolean, ms = 250) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!on) return;
    const id = window.setInterval(() => setTick((n) => n + 1), ms);
    return () => window.clearInterval(id);
  }, [on, ms]);
}

function elapsed(r: DevRequest): number {
  return r.ms ?? Date.now() - r.startedAt;
}

function tokens(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/*
 * Dollars are the admin's; a player sees diesel only (owner, 25 Nov 2026: "Dla gracza nie powinno być
 * widocznych dolarów tylko dizel"). The console is open to everyone under ~, so every amount in it goes
 * through `money`, which adds the dollars only while `DevConsole` was rendered with `admin`. Set at the
 * top of that render, read by its children in the same pass.
 */
let usdShown = false;

function money(usd: number | null, lang: Lang | 'en'): string {
  const l = formatLitres(litres(usd ?? 0), lang);
  if (usd === null) return usdShown ? '?' : '? L';
  return usdShown ? `${formatUsd(usd)} ≈ ${l}` : l;
}

function tail(text: string, lines: number): string {
  const all = text.trimEnd().split('\n');
  return all.slice(-lines).join('\n');
}

function headline(r: DevRequest): string {
  const parts = [r.servedBy && r.servedBy !== r.model ? `${r.model} → ${r.servedBy}` : r.model];
  if (r.beat !== null) parts.unshift(r.label ? `beat ${r.beat + 1} (${r.label})` : `beat ${r.beat + 1}`);
  else if (r.kind === 'model') parts.unshift(r.label ?? 'world');
  else if (r.kind === 'voice' && r.label) parts.unshift(r.label);
  else if (r.kind === 'fal') parts.unshift(r.label ?? 'landmark');
  else if (r.kind === 'music') parts.unshift(`♪ music${r.label ? ` (${r.label})` : ''}`);
  parts.push(`${r.status} ${formatMs(elapsed(r))}`);
  if (r.firstMs !== null && r.kind === 'model') parts.push(`1st byte ${formatMs(r.firstMs)}`);
  if (r.usage) parts.push(`in ${tokens(r.usage.input)} out ${tokens(r.usage.output)} think ${tokens(r.usage.thoughts)}`);
  if (r.kind === 'voice' && r.status === 'ok') parts.push(`${r.chars} chars ≈ ${Math.round(r.credits)} cr`);
  if (r.kind === 'music' && r.status === 'ok') parts.push(`${r.chars} s ≈ ${Math.round(r.credits)} cr`);
  // Priced by the gateway (`utils/rpg/gateway.ts`), the figure the reader's ledger holds; else the page's estimate.
  const priced = typeof r.serverCost === 'number';
  if (r.kind === 'model' ? r.usage || priced : r.status === 'ok') parts.push(`${money(r.cost, 'en')}${priced ? ' (server)' : ''}`);
  // Asked by the server's job runner (`utils/rpg/serverJobs.ts`), which goes on with the page in the background.
  if (r.server) parts.push('☁ server');
  return parts.join(' · ');
}

function thousands(n: number): string {
  return n >= 1e6 ? `${(n / 1e6).toFixed(2)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : String(n);
}

/** A model's answer as it came, indented if it is JSON (it is once it has all come). */
function pretty(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}

/** The quest as the console reads it: every beat written so far, and what was decided in each. */
export interface QuestView {
  beats: readonly Beat[];
  history: readonly StepRecord[];
  /** Everyone met in this world and quest so far, with their personality types. */
  people?: readonly Character[];
}

/** "ENTP Dyskutant · Błazen", or a dash for someone met before types were drawn. */
function personaOf(c: Character, lang: Lang): string {
  return c.persona ? personaLabel(c.persona, lang) : '—';
}

/** Who a step is with and who they are (owner, 30 Oct 2026: the personality type, shown in the console). */
function BeatCast({ lang, beat }: { lang: Lang; beat: Beat }) {
  const t = ui(lang);
  return (
    <div className="rpg-dev-cast">
      🎭 {beat.npc.name}: {personaOf(beat.npc, lang)}
      {beat.witness && (
        <>
          {' · '}
          {t.devWitness} {beat.witness.npc.name}: {personaOf(beat.witness.npc, lang)}
        </>
      )}
      {beat.hides && (
        <div>
          🤐 {t.devHides}: {beat.hides}
        </div>
      )}
    </div>
  );
}

/** Everyone met so far, with their type, archetype and the voice the model wrote for them. */
function PeopleTab({ lang, people }: { lang: Lang; people: readonly Character[] }) {
  const t = ui(lang);
  if (people.length === 0) return <div className="rpg-dev-list rpg-dev-empty">{t.devNoPeople}</div>;
  return (
    <div className="rpg-dev-list rpg-dev-people">
      {people.map((c) => (
        <div key={c.name} className="rpg-dev-person">
          <b>{c.name}</b> <span className="rpg-dev-persona">{personaOf(c, lang)}</span>
          {c.voice && <span className="rpg-dev-voice">{c.voice}</span>}
        </div>
      ))}
      <div className="rpg-dev-empty">{t.devPeopleHint}</div>
    </div>
  );
}

/**
 * Every decision a step offered, the one taken marked and the rest with what they would have
 * brought (owner, 28 Oct 2026: "I want to see the dialogue options I did not choose"), and the
 * step itself as the model wrote it, behind a toggle. Read from the beats, which the autosave
 * keeps, so a quest from before the transcript knew of them shows them too.
 */
function BeatDecisions({ lang, beat, chose }: { lang: Lang; beat: Beat; chose: string | null }) {
  const t = ui(lang);
  const [json, setJson] = useState(false);
  return (
    <div className="rpg-dev-options">
      {beat.decisions.map((d, i) => {
        const taken = chose !== null && d.label.trim() === chose.trim();
        return (
          <div key={i} className={taken ? 'rpg-dev-option-taken' : 'rpg-dev-option'}>
            {taken ? '⚑' : chose === null ? '?' : '○'} {d.label}
            {!taken && <span> → {d.reply}</span>}
          </div>
        );
      })}
      <button type="button" className="rpg-dev-json" onClick={() => setJson(!json)} aria-expanded={json}>
        {json ? '▾' : '▸'} {t.devBeatJson}
      </button>
      {json && <pre className="rpg-dev-text">{JSON.stringify(beat, null, 2)}</pre>}
    </div>
  );
}

/** The badge's one line: what a frame is now. */
export function frameLine(f: FrameStats): string {
  return `${Math.round(f.fps)} fps · ${f.frameMs.toFixed(0)}/${f.slowMs.toFixed(0)} ms · ${f.calls} dc · ${thousands(f.triangles)} △`;
}

/** The FPS counter over the game, refreshed twice a second. */
export function FpsBadge({ scene }: { scene: RpgScene | null }) {
  useTick(true, 500);
  if (!scene) return null;
  return <div className="rpg-fps">{frameLine(scene.frameStats())}</div>;
}

function PerfTab({
  lang,
  scene,
  badge,
  onBadge,
  remake,
}: {
  lang: Lang;
  scene: RpgScene | null;
  badge: boolean;
  onBadge: (on: boolean) => void;
  remake: (() => RemakeOffer | null) | null;
}) {
  const t = ui(lang);
  useTick(true, 500);
  const [, setVersion] = useState(0);
  if (!scene) return <div className="rpg-dev-list" />;
  const f = scene.frameStats();
  const q = scene.getQuality();
  const set = (patch: Partial<typeof q>) => {
    const next = { ...q, ...patch };
    scene.setQuality(next);
    saveQuality(next);
    setVersion((n) => n + 1);
  };
  const land = scene.terrainReport();
  const lags = voiceLags();
  const lagLine = (values: number[]) => {
    const sum = summarize(values);
    return sum.median === null || sum.p90 === null ? t.perfLagNone : t.perfLagLine(formatMs(sum.median), formatMs(sum.p90), sum.n);
  };
  const device = Math.min(window.devicePixelRatio, 2);
  const rows: [string, string][] = [
    ['FPS', Math.round(f.fps).toString()],
    [t.perfFrame, `${f.frameMs.toFixed(1)} · ${f.slowMs.toFixed(1)}`],
    [t.perfScript, f.cpuMs.toFixed(1)],
    ['draw calls', String(f.calls)],
    ['△', thousands(f.triangles)],
    ['points', thousands(f.points)],
    ['px', `${f.width}×${f.height} @ ${f.pixelRatio}×`],
    [t.perfPlaces, String(scene.placeCount())],
    [t.perfTerrain, t.perfTerrainLine(t.reliefName[land.relief] ?? land.relief, land.max.toFixed(1), Math.round(land.hilly * 100), Math.round(land.ms))],
    [t.perfGround, t.perfGroundLine(land.heroY.toFixed(1), Math.round(land.heroSlope * 100))],
    [t.perfVoiceLag, lagLine(lags.map((l) => l.lagMs))],
    [t.perfVoiceAfterHero, lagLine(lags.flatMap((l) => (l.afterHeroMs === null ? [] : [l.afterHeroMs])))],
  ];
  return (
    <div className="rpg-dev-list rpg-dev-perf">
      <dl>
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
      </dl>
      <label>
        <input type="checkbox" checked={badge} onChange={(e) => onBadge(e.target.checked)} /> {t.perfBadge}
      </label>
      <label>
        <input type="checkbox" checked={q.shadows} onChange={(e) => set({ shadows: e.target.checked })} /> {t.perfShadows}
      </label>
      <label>
        <input type="checkbox" checked={q.weather} onChange={(e) => set({ weather: e.target.checked })} /> {t.perfWeather}
      </label>
      <label>
        {t.perfResolution}{' '}
        <select value={String(q.pixelRatio)} onChange={(e) => set({ pixelRatio: e.target.value === 'null' ? null : Number(e.target.value) })}>
          {PIXEL_RATIOS.map((r) => (
            <option key={String(r)} value={String(r)}>
              {r === null ? t.perfDevice(device) : `${r}×`}
            </option>
          ))}
        </select>
      </label>
      <label>
        {t.perfRelief}{' '}
        <select
          value={land.override ?? ''}
          onChange={(e) => {
            scene.setReliefOverride((e.target.value || null) as Relief | null);
            setVersion((n) => n + 1);
          }}
        >
          <option value="">{t.perfReliefWorld(t.reliefName[land.worldRelief] ?? land.worldRelief)}</option>
          {RELIEFS.map((r) => (
            <option key={r} value={r}>
              {t.reliefName[r]}
            </option>
          ))}
        </select>
      </label>
      <p className="rpg-dev-empty">{t.perfHint}</p>
      <RemakeBox lang={lang} offer={remake?.() ?? null} />
    </div>
  );
}

/** The remake the Perf tab offers (`remakePeople` in `Rpg.tsx`): who stands here, and at what. */
export interface RemakeOffer {
  nearest: string | null;
  /** The hero stands as a generated model. */
  hero: boolean;
  /** Everyone standing as a generated model: the people, the hero, the job's enemy. */
  count: number;
  /** One person's picture, model and rig as the switches stand. */
  eachUsd: number;
  makers: { painter: PersonPainter; mesher: Mesher; rigger: Rigger };
  /** Remakes still being made. */
  running: number;
  run: (who: 'nearest' | 'hero' | 'all') => void;
}

function RemakeBox({ lang, offer }: { lang: Lang; offer: RemakeOffer | null }) {
  const t = ui(lang);
  if (!offer) return <p className="rpg-dev-empty">{t.remakeNone}</p>;
  const { painter, mesher, rigger } = offer.makers;
  return (
    <div className="rpg-dev-remake">
      <strong>{t.remakeTitle}</strong>
      <span>
        {t.shortPainters[painter]} → {t.shortMeshers[mesher]} → {t.shortRiggers[rigger]} · {money(offer.eachUsd, lang)} {t.remakeEach}
      </span>
      <button type="button" disabled={!offer.nearest} onClick={() => offer.run('nearest')}>
        {offer.nearest ? t.remakeNearest(offer.nearest, money(offer.eachUsd, lang)) : t.remakeNobody}
      </button>
      <button type="button" onClick={() => offer.run('hero')}>
        {t.remakeHero(money(offer.eachUsd, lang))}
      </button>
      <button type="button" disabled={offer.count === 0} onClick={() => offer.run('all')}>
        {t.remakeAll(offer.count, money(offer.count * offer.eachUsd, lang))}
      </button>
      {offer.running > 0 && <span className="rpg-dev-pending">{t.remakeRunning(offer.running)}</span>}
    </div>
  );
}

/** Seconds after the start, to a tenth. */
function at(ms: number): string {
  return `+${(ms / 1000).toFixed(1)} s`;
}

/**
 * Where the start's time went (owner, 27 Oct 2026: "two minutes before the game is ready"): when
 * each thing the reader waits for arrived, and every request since the click, by when it began,
 * first answered and ended — a bar per request, so the steps that ran one after another show.
 */
/**
 * The rigs of this start (`utils/rpg/rigging.ts`): how many, how many worked out rather than taken
 * from a cache, the wall time from the first asked to the last in, and the longest one. Each worked
 * rig is also its own bar below (model `self-rig`, or Meshy's), with SkinTokens' share in its text.
 */
function RigStats({ lang, since }: { lang: Lang; since: number }) {
  const t = ui(lang);
  const now = Date.now();
  const list = rigsOfStart(since, now);
  const running = list.some((j) => j.endedAt === null);
  useTick(running, 500);
  if (list.length === 0) return null;
  const s = rigSummary(list, now);
  const failed = list.filter((j) => j.failed).length;
  // The slowest person's time to each stage (`People.staged`): stickman, static model, quick rig, full rig.
  const stages = stageSummary(list);
  const at = (ms: number | null) => (ms === null ? '—' : formatMs(ms));
  return (
    <div className="rpg-dev-start-eta">
      {running ? '⏳ ' : ''}
      {t.devRigs(s.count, s.worked, formatMs(s.spanMs), formatMs(s.longestMs))}
      {failed > 0 ? ` · ${t.progressFailed(failed)}` : ''}
      {stages.static !== null || stages.fast !== null ? (
        <div>{t.devRigStages(at(stages.stickman), at(stages.static), at(stages.fast), at(stages.full))}</div>
      ) : null}
    </div>
  );
}

function StartTab({ lang, requests, tasks }: { lang: Lang; requests: readonly DevRequest[]; tasks: (() => Task[]) | null }) {
  const t = ui(lang);
  const line = timeline();
  const list = tasks?.() ?? [];
  const typical = loadTypical();
  const p = progressOf(list, Date.now(), typical);
  if (!line)
    return (
      <div className="rpg-dev-list rpg-dev-start">
        <ProposalStats lang={lang} />
        <div className="rpg-dev-empty">{t.devStartEmpty}</div>
      </div>
    );
  const mine = requests.filter((r) => r.startedAt >= line.since && r.kind !== 'voice');
  // The clock runs while something does, and stops at the last thing that came.
  const busy = mine.some((r) => r.ms === null);
  const ends = [...Object.values(line.stages), ...mine.map((r) => r.startedAt - line.since + elapsed(r))] as number[];
  const now = busy ? Date.now() - line.since : Math.max(0, ...ends);
  const span = Math.max(now, ...ends, 1);
  const reached = STAGES.filter((s) => line.stages[s] !== undefined).sort((a, b) => line.stages[a]! - line.stages[b]!);
  const waiting = STAGES.filter((s) => line.stages[s] === undefined && !OPTIONAL_STAGES.includes(s));
  const pct = (ms: number) => `${Math.min(100, (ms / span) * 100).toFixed(2)}%`;
  return (
    <div className="rpg-dev-list rpg-dev-start">
      <div className="rpg-dev-beat">
        {line.what === 'world' ? t.devStartWorld : t.devStartQuest} · {formatMs(now)}
      </div>
      <ProposalStats lang={lang} />
      <IntroStats lang={lang} requests={requests} since={line.since} />
      {list.length > 0 && (
        <div className="rpg-dev-start-eta">
          {t.devProgress(p.ended, p.total, p.failed)}
          {p.finished ? '' : ` · ETA ${formatMs(p.leftMs)}`} · {t.devTypical(formatMs(typical.world), formatMs(typical.quest), formatMs(typical.ground), formatMs(typical.model), formatMs(typical.rig))}
        </div>
      )}
      <RigStats lang={lang} since={line.since} />
      <dl>
        {reached.map((s) => (
          <React.Fragment key={s}>
            <dt>{at(line.stages[s]!)}</dt>
            <dd>{t.stageNames[s]}</dd>
          </React.Fragment>
        ))}
        {waiting.map((s) => (
          <React.Fragment key={s}>
            <dt>…</dt>
            <dd className="rpg-dev-pending">{t.stageNames[s]}</dd>
          </React.Fragment>
        ))}
      </dl>
      {mine.map((r) => {
        const from = r.startedAt - line.since;
        const took = elapsed(r);
        const what = r.kind === 'model' ? (r.beat === null ? (r.label ?? 'world') : `beat ${r.beat + 1}`) : (r.label ?? r.kind);
        return (
          <div key={r.id} className={`rpg-dev-span rpg-dev-${r.status}`}>
            <div className="rpg-dev-span-text">
              {what} · {r.servedBy ?? r.model} · {at(from)} → {r.ms === null ? '…' : at(from + took)} ({formatMs(took)}
              {r.firstMs !== null && r.kind === 'model' ? `, 1st ${formatMs(r.firstMs)}` : ''})
            </div>
            <div className="rpg-dev-bar-track" aria-hidden="true">
              <div className="rpg-dev-bar-fill" style={{ marginLeft: pct(from), width: pct(took) }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * What this sitting's requests cost and how long they wrote for (owner, 28 Oct 2026: the strip
 * along the bottom "grew too big, it can be a tab of its own"). The closing screen's
 * `QuestSummary` is the one that counts every sitting and the world.
 */
/**
 * The intro's own figures (`intro.ts`; owner, standing rule: the tokens, the errors, the cost with
 * the tokens and ElevenLabs apart, and the time): how soon it spoke and showed a picture, which model
 * wrote it, and what its words, its voice and its pictures cost — the requests labelled `intro`.
 */
function IntroStats({ lang, requests, since }: { lang: Lang; requests: readonly DevRequest[]; since: number }) {
  const t = ui(lang);
  useSyncExternalStore(subscribeIntro, lastIntro, lastIntro);
  const v: IntroView | null = lastIntro();
  const mine = requests.filter((r) => r.label === 'intro' && r.startedAt >= since);
  if (!v && mine.length === 0) return null;
  const sum = (kind: DevRequest['kind']) => mine.filter((r) => r.kind === kind).reduce((n, r) => n + (r.cost ?? 0), 0);
  const tok = mine.filter((r) => r.kind === 'model' && r.usage).reduce((n, r) => ({ input: n.input + r.usage!.input, output: n.output + r.usage!.output }), { input: 0, output: 0 });
  const chars = mine.filter((r) => r.kind === 'voice').reduce((n, r) => n + r.chars, 0);
  const credits = mine.filter((r) => r.kind === 'voice').reduce((n, r) => n + r.credits, 0);
  const pictures = mine.filter((r) => r.kind === 'fal' && r.status === 'ok').length;
  const errors = mine.filter((r) => r.status === 'error').length;
  const ms = (n: number | null | undefined) => (n === null || n === undefined ? '…' : formatMs(n));
  return (
    <div className="rpg-dev-start-eta">
      🎬 {t.introDev}
      {v ? ` · ${t.introDevVoice} ${ms(v.firstVoiceMs)} · ${t.introDevPicture} ${ms(v.firstPictureMs)} · ${t.introDevNamed} ${ms(v.sketchMs)} · ${t.introDevWritten} ${ms(v.writtenMs)}` : ''}
      {v?.model ? ` · ${v.model}` : ''}
      <br />
      in {tokens(tok.input)} out {tokens(tok.output)} ≈ {money(sum('model'), lang)} · ElevenLabs {chars} {t.chars} ≈ {Math.round(credits)} cr ≈ {money(sum('voice'), lang)} · fal.ai {pictures}× ≈ {money(sum('fal'), lang)} · {t.total} ≈ {money(sum('model') + sum('voice') + sum('fal'), lang)}
      {errors > 0 ? ` · ✗ ${t.errors(errors)}` : ''}
      {v?.error ? ` · ${v.error}` : ''}
    </div>
  );
}

/**
 * The menu's proposed worlds (`proposals.ts`): no model on the page any more, only a file the server
 * writes once a day — so what is worth seeing is where the four came from (kept here, the file, or
 * the server translating it now), the pool's size and language, when it was written, how long the
 * file took and whether it failed.
 */
function ProposalStats({ lang }: { lang: Lang }) {
  const t = ui(lang);
  const v = useSyncExternalStore(subscribeProposals, proposalsView, proposalsView);
  if (!v.lang) return null;
  return (
    <div className="rpg-dev-start-eta">
      🗺 {t.proposalsDev} · {v.items.length}/4 · pool {v.pool.length} {v.poolLang ?? ''} · {v.source ?? '…'}
      {v.at ? ` · ${new Date(v.at).toLocaleString()}` : ''}
      {v.ms !== null ? ` · ${formatMs(v.ms)}` : v.loading ? ' · ⏳' : ''}
      {v.error ? ` · ✗ ${v.error}` : ''}
    </div>
  );
}

function CostTab({ lang }: { lang: Lang }) {
  const t = ui(lang);
  const totals = questTotals();
  const rows: [string, string][] = [
    [t.genTime, formatMs(totals.generationMs)],
    [
      t.tokensLine,
      `in ${tokens(totals.tokens.input)} out ${tokens(totals.tokens.output)} think ${tokens(totals.tokens.thoughts)} ≈ ${money(totals.modelCost, lang)}${totals.unpriced ? '+?' : ''}`,
    ],
    ['ElevenLabs', `${totals.voiceChars} ${t.chars} ≈ ${Math.round(totals.voiceCredits)} cr ≈ ${money(totals.voiceCost, lang)}`],
    [t.musicLine, `${totals.musicSeconds} s ≈ ${Math.round(totals.musicCredits)} cr ≈ ${money(totals.musicCost, lang)}`],
    ['fal.ai', `${totals.falModels}× 3D${totals.falTextures > 0 ? ` + ${totals.falTextures}× tex` : ''} ≈ ${money(totals.falCost, lang)}`],
    [
      t.total,
      `≈ ${money(totals.modelCost + totals.voiceCost + totals.musicCost + totals.falCost, lang)}${totals.unpriced ? '+?' : ''}`,
    ],
    [t.devRequestCount, String(totals.requests)],
  ];
  return (
    <div className="rpg-dev-list rpg-dev-perf">
      <dl>
        {rows.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </React.Fragment>
        ))}
        {totals.errors > 0 && (
          <>
            <dt>✗</dt>
            <dd className="rpg-dev-error">{t.errors(totals.errors)}</dd>
          </>
        )}
      </dl>
      <p className="rpg-dev-empty">{t.devCostsHint}</p>
    </div>
  );
}

const FULL_KEY = 'rpg-dev-full';

function loadFull(): boolean {
  try {
    return localStorage.getItem(FULL_KEY) === '1';
  } catch {
    return false;
  }
}

function saveFull(on: boolean) {
  try {
    localStorage.setItem(FULL_KEY, on ? '1' : '0');
  } catch {
    // Private mode: the console just opens as a strip next time.
  }
}

export function DevConsole({
  lang,
  onClose,
  scene = null,
  tasks = null,
  quest = null,
  badge = false,
  onBadge = () => {},
  remake = null,
  tankLitres = null,
  admin = false,
}: {
  lang: Lang;
  /** An admin sees the dollars beside the litres; everyone else diesel only (`money`). */
  admin?: boolean;
  /** The diesel left — the account's tank, or the demo's day — beside the costs tab; null when there is none. */
  tankLitres?: number | null;
  onClose: () => void;
  scene?: RpgScene | null;
  /** What the start is still making (`WorldProgress`), for the Start tab's ETA. */
  tasks?: (() => Task[]) | null;
  /** The quest's beats and decisions, for the Dialogi tab's options not taken. */
  quest?: (() => QuestView | null) | null;
  badge?: boolean;
  onBadge?: (on: boolean) => void;
  /** The Perf tab's remake of the people standing here, as the switches now stand. */
  remake?: (() => RemakeOffer | null) | null;
}) {
  usdShown = admin;
  const t = ui(lang);
  const requests = useDevlog();
  const running = requests.some((r) => r.status === 'waiting' || r.status === 'streaming');
  const [tab, setTab] = useState<'requests' | 'start' | 'lines' | 'people' | 'costs' | 'perf'>('requests');
  // Over the whole screen, to read a long stream or a transcript (owner, 28 Oct 2026). Not the
  // Fullscreen API: iOS Safari has none for anything but a video, so this is CSS, the same on every device.
  const [full, setFull] = useState(loadFull);
  const toggleFull = () => {
    setFull(!full);
    saveFull(!full);
  };
  useTick(running);
  useFunds();
  const broke = fundsAlerts();
  const totals = questTotals();
  const totalUsd = totals.modelCost + totals.voiceCost + totals.musicCost + totals.falCost;
  const listRef = useRef<HTMLDivElement>(null);
  const [showVoice, setShowVoice] = useState(false);
  const lines = useTranscript();
  const shown = showVoice ? requests : requests.filter((r) => r.kind !== 'voice');
  // The requests whose whole answer is unfolded, rather than its last lines.
  const [open, setOpen] = useState<ReadonlySet<string | number>>(new Set());
  const toggleOpen = (id: string | number) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpen(next);
  };
  const view = tab === 'lines' || tab === 'people' ? (quest?.() ?? null) : null;
  const beats = view?.beats ?? [];
  const steps = [...new Set([...lines.map((l) => l.beat), ...beats.map((b) => b.index)])].sort((a, b) => a - b);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setFull(false);
      saveFull(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [full]);

  // Follows the newest output, unless the reader has scrolled up to read something.
  useEffect(() => {
    const el = listRef.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 80) el.scrollTop = el.scrollHeight;
  });

  return (
    <div className={`rpg-dev${full ? ' rpg-dev-full' : ''}`} role="log" aria-label={t.devConsole}>
      <div className="rpg-dev-bar">
        <strong>~ {t.devConsole}</strong>
        <div className="rpg-dev-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'requests'} onClick={() => setTab('requests')}>
            {t.devRequests}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'start'} onClick={() => setTab('start')}>
            {t.devStart}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'lines'} onClick={() => setTab('lines')}>
            {t.devLines}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'people'} onClick={() => setTab('people')}>
            {t.devPeople}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'costs'} onClick={() => setTab('costs')}>
            {t.devCosts} ≈ {money(totalUsd, lang)}
            {totals.unpriced ? '+?' : ''}
            {tankLitres !== null && <> · ⛽ {formatLitres(tankLitres, lang)}</>}
            {totals.errors > 0 && <span className="rpg-dev-error"> ✗{totals.errors}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'perf'} onClick={() => setTab('perf')}>
            {t.devPerf}
          </button>
        </div>
        {tab === 'requests' && (
          <label>
            <input type="checkbox" checked={showVoice} onChange={(e) => setShowVoice(e.target.checked)} /> ElevenLabs
          </label>
        )}
        <button
          type="button"
          className="rpg-dev-fulltoggle"
          onClick={toggleFull}
          aria-pressed={full}
          aria-label={full ? t.devFullExit : t.devFull}
          title={full ? t.devFullExit : t.devFull}
        >
          {full ? '▭' : '⛶'}
        </button>
        <button type="button" className="rpg-dev-close" onClick={onClose} aria-label={t.close}>
          ×
        </button>
      </div>
      {broke.length > 0 && (
        <div className="rpg-dev-funds">
          {broke.map((a) => (
            <FundsNotice key={a.provider} lang={lang} alert={a} />
          ))}
        </div>
      )}
      {tab === 'perf' ? (
        <PerfTab lang={lang} scene={scene} badge={badge} onBadge={onBadge} remake={remake} />
      ) : tab === 'costs' ? (
        <CostTab lang={lang} />
      ) : tab === 'people' ? (
        <PeopleTab lang={lang} people={view?.people ?? []} />
      ) : tab === 'start' ? (
        <StartTab lang={lang} requests={requests} tasks={tasks} />
      ) : tab === 'lines' ? (
        <div className="rpg-dev-list rpg-dev-lines" ref={listRef}>
          {lines.length === 0 && beats.length === 0 && <div className="rpg-dev-empty">{t.devNoLines}</div>}
          {steps.map((n) => {
            const beat = beats.find((b) => b.index === n);
            return (
              <React.Fragment key={n}>
                {lines
                  .filter((l) => l.beat === n)
                  .map((l, i) =>
                    l.kind === 'beat' ? (
                      <div key={i} className="rpg-dev-beat">
                        {t.devBeat(l.beat + 1)} · {l.speaker}
                        <span>{l.text}</span>
                      </div>
                    ) : (
                      <div key={i} className={`rpg-dev-line rpg-dev-line-${l.kind}`}>
                        <b>{l.kind === 'decision' ? `${l.speaker} ⚑` : l.speaker}:</b> {l.text}
                        {l.kind === 'npc' && <LagNote lang={lang} who={l.speaker} text={l.text} />}
                      </div>
                    ),
                  )}
                {beat && !lines.some((l) => l.beat === n && l.kind === 'beat') && (
                  <div className="rpg-dev-beat">
                    {t.devBeat(n + 1)} · {beat.title}
                    <span>{beat.objectiveText}</span>
                  </div>
                )}
                {beat && <BeatCast lang={lang} beat={beat} />}
                {beat && beat.decisions.length > 0 && <BeatDecisions lang={lang} beat={beat} chose={view?.history[n]?.chose ?? null} />}
              </React.Fragment>
            );
          })}
        </div>
      ) : (
        <div className="rpg-dev-list" ref={listRef}>
          {shown.length === 0 && <div className="rpg-dev-empty">{t.devEmpty}</div>}
          {shown.map((r) => (
            <div key={r.id} className={`rpg-dev-entry rpg-dev-${r.status}`}>
              <div className="rpg-dev-head">{headline(r)}</div>
              {r.kind === 'model' && r.thoughts && <pre className="rpg-dev-thoughts">{tail(r.thoughts, 4)}</pre>}
              {r.text && (
                <pre className="rpg-dev-text">{r.kind !== 'model' ? r.text : open.has(r.id) ? pretty(r.text) : tail(r.text, 8)}</pre>
              )}
              {r.kind === 'model' && r.text && (
                <button type="button" className="rpg-dev-json" onClick={() => toggleOpen(r.id)} aria-expanded={open.has(r.id)}>
                  {open.has(r.id) ? `▾ ${t.devAnswerTail}` : `▸ ${t.devAnswerFull}`}
                </button>
              )}
              {r.error && <div className="rpg-dev-error">✗ {r.error}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * One line about the model request still running, under the journal while a beat is written in
 * the background: which model, how long so far, and the last line it wrote or thought.
 */
/** About how long, in the game's words: "35 s", "1 min 20 s", or a moment. */
function eta(ms: number, lang: Lang): string {
  const r = roughly(ms);
  const t = ui(lang);
  if (!r) return t.progressMoment;
  return t.progressLeft(r.min > 0 ? `${r.min} min${r.s ? ` ${r.s} s` : ''}` : `${r.s} s`);
}

/** What the wait is mostly for: the world while any of it is still coming, else the quest, else its pieces. */
function progressHeadline(list: readonly Task[], lang: Lang): string {
  const t = ui(lang);
  const open = (kinds: TaskKind[]) => list.some((x) => kinds.includes(x.kind) && (x.state === 'running' || x.state === 'queued'));
  return open(['world', 'ground', 'model'])
    ? t.progressTitle
    : open(['quest'])
      ? t.progressQuestTitle
      : open(['piece'])
        ? t.progressPiecesTitle
        : open(['rig'])
          ? t.progressRigTitle
          : open(['music'])
            ? t.progressMusicTitle
            : t.progressTitle;
}

/** The rows of the start's progress, one per kind of work, in the order they usually end. */
const PROGRESS_ROWS: {
  kinds: TaskKind[];
  key: 'progressWorld' | 'progressQuest' | 'progressGround' | 'progressModels' | 'progressPieces' | 'progressRigs' | 'progressMusic';
}[] = [
  { kinds: ['world'], key: 'progressWorld' },
  { kinds: ['quest'], key: 'progressQuest' },
  { kinds: ['ground'], key: 'progressGround' },
  { kinds: ['model'], key: 'progressModels' },
  { kinds: ['piece'], key: 'progressPieces' },
  { kinds: ['rig'], key: 'progressRigs' },
  { kinds: ['music'], key: 'progressMusic' },
];

/**
 * What the start is still making and about how long it has left (owner, 27 Oct 2026: "I'd like to
 * know whether what I see is already everything, and roughly how long it takes"): the world, the
 * opening, the ground, the hub's 3D models and the quest's own, each done or counted, and the time
 * left by `progress.ts`. Once all of it has come it says so for a few seconds and goes.
 */
/** How long the start must have nothing left before it counts as finished (`WorldProgress`). */
const SETTLE_MS = 1_500;

export function WorldProgress({ lang, tasks, since }: { lang: Lang; tasks: () => Task[]; since: number | null }) {
  const t = ui(lang);
  useDevlog();
  const list = tasks();
  const now = Date.now();
  const p = progressOf(list, now, loadTypical());
  useTick(list.length > 0, 1000);
  // Shown while anything runs, and for a few seconds after the last thing came. Finished only once it
  // has stayed so for a moment: a person's model coming in ends its piece a render before the scene
  // asks for its rig, and *World ready* must not flash up in between.
  const [doneAt, setDoneAt] = useState<number | null>(null);
  const [wasBusy, setWasBusy] = useState(false);
  const [quietSince, setQuietSince] = useState<number | null>(null);
  const settled = p.finished && quietSince !== null && now - quietSince >= SETTLE_MS;
  useEffect(() => {
    if (list.length === 0) return;
    if (!p.finished) {
      setWasBusy(true);
      setDoneAt(null);
      setQuietSince(null);
    } else if (quietSince === null) {
      setQuietSince(Date.now());
    } else if (settled && wasBusy && doneAt === null) {
      setDoneAt(Date.now());
      markStage('all');
    }
  }, [list.length, p.finished, wasBusy, doneAt, quietSince, settled]);
  if (list.length === 0) return null;
  if (p.finished && (settled || !wasBusy)) {
    if (!wasBusy || (doneAt !== null && now - doneAt > 10_000)) return null;
    return (
      <div className="rpg-progress rpg-progress-done" role="status">
        ✓ {t.progressDone}
        {since !== null ? ` · ${formatMs((doneAt ?? now) - since)}` : ''}
        {p.failed > 0 ? ` · ${t.progressFailed(p.failed)}` : ''}
      </div>
    );
  }
  return (
    <div className="rpg-progress" role="status">
      <div className="rpg-progress-head">
        ⏳ {progressHeadline(list, lang)} · {eta(p.leftMs, lang)}
      </div>
      <div className="rpg-progress-track" aria-hidden="true">
        <div className="rpg-progress-fill" style={{ width: `${Math.round((p.ended / Math.max(p.total, 1)) * 100)}%` }} />
      </div>
      {PROGRESS_ROWS.map(({ kinds, key }) => {
        const c = countOf(list, kinds);
        if (c.total === 0) return null;
        // A kind of work that has all come leaves the list (owner, 12 Nov 2026: "what has loaded can
        // go, so only what is still loading stays"); the bar and the closing line still count it.
        if (c.done + c.failed === c.total) return null;
        return (
          <div key={key} className="rpg-progress-row">
            {c.running > 0 ? '⏳' : '…'} {t[key]}
            {c.total > 1 ? ` ${c.done}/${c.total}` : ''}
            {c.failed > 0 ? ` · ${t.progressFailed(c.failed)}` : ''}
          </div>
        );
      })}
    </div>
  );
}

export function StreamLine() {
  const requests = useDevlog();
  const current = [...requests].reverse().find((r) => r.kind === 'model');
  const running = current?.status === 'waiting' || current?.status === 'streaming';
  useTick(running, 500);
  if (!current || !running) return null;
  const last = tail(current.text || current.thoughts, 1).trim();
  return (
    <div className="rpg-journal-stream">
      {current.servedBy ?? current.model} · {formatMs(elapsed(current))}
      {last ? ` · ${last}` : ''}
    </div>
  );
}

/**
 * What the quest cost, in diesel, and how long it was written for, on the closing screen: every sitting of it
 * (the autosave carries the earlier ones), and the world it was played in on a line of its own.
 */
export function QuestSummary({ lang, world }: { lang: Lang; world: WorldBible | null }) {
  const t = ui(lang);
  useDevlog();
  const q = questSpend();
  const w = worldSpend(world);
  // Said in diesel, the game's own money (owner, 25 Nov 2026: "the cost at the end should show in
  // diesel, not dollars"); the console's rows keep the dollars beside the litres.
  const dz = (usd: number) => formatLitres(litres(usd), lang);
  const floor = (unknown: boolean) => (unknown ? ' +?' : '');
  const questUsd = spendUsd(q);
  const worldUsd = w ? spendUsd(w) : 0;
  const worldParts = w
    ? [
        // A world from before costs were kept: what its genesis cost is not known.
        w.tokens.input + w.tokens.output + w.tokens.thoughts > 0
          ? `${tokens(w.tokens.input + w.tokens.output + w.tokens.thoughts)} ${t.worldTokens} ≈ ${dz(w.modelCost)}${floor(w.unpriced || Boolean(w.partial))}`
          : w.partial
            ? `${t.tokensLine.toLowerCase()} ?`
            : null,
        w.falModels + w.falTextures > 0
          ? `fal.ai ${w.falModels}× 3D${w.falTextures > 0 ? ` + ${w.falTextures}× tex` : ''} ≈ ${dz(w.falCost)}`
          : null,
        w.ms > 0 ? formatMs(w.ms) : null,
      ].filter(Boolean)
    : [];
  return (
    <>
      <dl className="rpg-summary">
        <dt>{t.genTime}</dt>
        <dd>{formatMs(q.ms)}{floor(Boolean(q.partial))}</dd>
        <dt>{t.tokensLine}</dt>
        <dd>
          {tokens(q.tokens.input + q.tokens.output + q.tokens.thoughts)} ≈ {dz(q.modelCost)}
          {floor(q.unpriced || Boolean(q.partial))}
        </dd>
        <dt>ElevenLabs</dt>
        <dd>
          {q.voiceChars} {t.chars} ≈ {Math.round(q.voiceCredits)} cr ≈ {dz(q.voiceCost)}
          {floor(Boolean(q.partial))}
        </dd>
        {q.musicSeconds > 0 && (
          <>
            <dt>{t.musicLine}</dt>
            <dd>
              {q.musicSeconds} s ≈ {Math.round(q.musicCredits)} cr ≈ {dz(q.musicCost)}
            </dd>
          </>
        )}
        {q.falCost > 0 && (
          <>
            <dt>fal.ai</dt>
            <dd>
              {q.falModels}× 3D{q.falTextures > 0 ? ` + ${q.falTextures}× tex` : ''} ≈ {dz(q.falCost)}
            </dd>
          </>
        )}
        <dt>{t.total}</dt>
        <dd>≈ {dz(questUsd)}{floor(q.unpriced || Boolean(q.partial))}</dd>
        {w && (
          <>
            <dt>{t.worldLine}</dt>
            <dd>
              ≈ {dz(worldUsd)}
              {floor(w.unpriced || Boolean(w.partial))}
              {worldParts.length > 0 && <span className="rpg-summary-detail"> ({worldParts.join(' · ')})</span>}
            </dd>
            <dt>{t.totalWithWorld}</dt>
            <dd>
              ≈ {dz(questUsd + worldUsd)}
              {floor(q.unpriced || Boolean(q.partial) || w.unpriced || Boolean(w.partial))}
            </dd>
          </>
        )}
      </dl>
      <p className="rpg-ending-note">{t.costSittings}</p>
      {(q.partial || w?.partial) && <p className="rpg-ending-note">{t.costFloor}</p>}
    </>
  );
}
