/*
 * The participant's page, opened from the organiser's link: pick your own name, press Draw, see
 * whom you buy for. No account. A name somebody has drawn with is gone from the list, and this
 * device remembers its own result (`gift-draw:<id>` in localStorage), so a refresh shows the same
 * name again rather than offering a second draw.
 *
 * Layout: the stage below the heading has a fixed minimum height and every state draws inside it,
 * so the names arriving, the drawing and the result never move the heading or the page around.
 */

import { useEffect, useRef, useState, type ReactNode } from 'react';

import { getDb } from '../../lib/firebase';
import { describeError, log } from '../../lib/logger';
import {
  claimName,
  loadDraw,
  NameTakenError,
  readClaim,
  reveal,
  type GiftDraw,
  type SavedClaim,
} from '../../utils/giftDraw/store';
import { fill, translations, type Lang } from './translations';

interface Props {
  lang: Lang;
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'error'; message: string; retry: boolean }
  | { kind: 'pick' }
  | { kind: 'drawing' }
  | { kind: 'result'; giver: number; receiver: number };

/** How long the names shuffle before the answer lands — long enough to feel like a draw. */
const SHUFFLE_MS = 1600;

export default function GiftDrawJoin({ lang }: Props) {
  const t = translations[lang];
  const [id] = useState(() => new URLSearchParams(window.location.search).get('id') ?? '');
  const [draw, setDraw] = useState<GiftDraw | null>(null);
  const [taken, setTaken] = useState<Set<number>>(new Set());
  const [phase, setPhase] = useState<Phase>({ kind: 'loading' });
  const [chosen, setChosen] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [shuffleName, setShuffleName] = useState('');
  const claimRef = useRef<SavedClaim | null>(null);

  const load = async () => {
    const db = getDb();
    if (!id) {
      setPhase({ kind: 'error', message: t.errNoId, retry: false });
      return;
    }
    if (!db) {
      setPhase({ kind: 'error', message: t.errLoadDraw, retry: true });
      return;
    }
    setPhase({ kind: 'loading' });
    try {
      const loaded = await loadDraw(db, id);
      if (!loaded) {
        setPhase({ kind: 'error', message: t.errNotFound, retry: false });
        return;
      }
      setDraw(loaded.draw);
      setTaken(new Set(loaded.taken));
      const saved = readClaim(id);
      if (saved && saved.giver < loaded.draw.names.length) {
        claimRef.current = saved;
        if (typeof saved.receiver === 'number') {
          setPhase({ kind: 'result', giver: saved.giver, receiver: saved.receiver });
        } else {
          // Claimed on an earlier visit, answer never arrived: ask again, no new draw.
          await finish(saved, loaded.draw, false);
        }
        return;
      }
      setPhase({ kind: 'pick' });
    } catch (e) {
      log.error('giftDraw.load.fail', describeError(e));
      setPhase({ kind: 'error', message: t.errLoadDraw, retry: true });
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async (claim: SavedClaim, current: GiftDraw, animate: boolean) => {
    const db = getDb();
    if (!db) return;
    setPhase({ kind: 'drawing' });
    const started = Date.now();
    let timer: number | undefined;
    if (animate) {
      const others = current.names.filter((_, i) => i !== claim.giver);
      let k = 0;
      timer = window.setInterval(() => {
        setShuffleName(others[k++ % others.length]);
      }, 90);
    }
    try {
      const receiver = await reveal(db, id, claim, current.names.length);
      if (animate) {
        const left = SHUFFLE_MS - (Date.now() - started);
        if (left > 0) await new Promise((r) => window.setTimeout(r, left));
      }
      log.info('giftDraw.revealed', { count: current.names.length });
      setPhase({ kind: 'result', giver: claim.giver, receiver });
    } catch (e) {
      log.error('giftDraw.reveal.fail', describeError(e));
      setPhase({ kind: 'error', message: t.errReveal, retry: true });
    } finally {
      if (timer !== undefined) window.clearInterval(timer);
    }
  };

  const drawNow = async () => {
    const db = getDb();
    if (!db || !draw || chosen === null) return;
    setNotice(null);
    setPhase({ kind: 'drawing' });
    setShuffleName(draw.names.find((_, i) => i !== chosen) ?? '');
    try {
      const claim = await claimName(db, id, chosen);
      claimRef.current = claim;
      setTaken((prev) => new Set(prev).add(chosen));
      await finish(claim, draw, true);
    } catch (e) {
      if (e instanceof NameTakenError) {
        setNotice(t.errTaken);
        setTaken((prev) => new Set(prev).add(chosen));
        setChosen(null);
        setPhase({ kind: 'pick' });
        return;
      }
      log.error('giftDraw.claim.fail', describeError(e));
      setNotice(t.errLoadDraw);
      setPhase({ kind: 'pick' });
    }
  };

  const retry = () => {
    if (claimRef.current && draw) void finish(claimRef.current, draw, false);
    else void load();
  };

  const available = draw ? draw.names.map((name, i) => ({ name, i })).filter(({ i }) => !taken.has(i)) : [];

  let stage: ReactNode;
  switch (phase.kind) {
    case 'loading':
      stage = (
        <div className="gd-stage-center" aria-busy="true">
          <span className="gd-hint">…</span>
        </div>
      );
      break;
    case 'error':
      stage = (
        <div className="gd-stage-center">
          <p className="gd-error">{phase.message}</p>
          {phase.retry && (
            <button type="button" className="gd-action" onClick={retry}>
              {t.retry}
            </button>
          )}
        </div>
      );
      break;
    case 'drawing':
      stage = (
        <div className="gd-stage-center" aria-live="polite" aria-busy="true">
          <span className="gd-hint">{t.drawing}</span>
          <span className="gd-reel">{shuffleName || ' '}</span>
        </div>
      );
      break;
    case 'result': {
      const giverName = draw?.names[phase.giver] ?? '';
      const receiverName = draw?.names[phase.receiver] ?? '';
      stage = (
        <div className="gd-stage-center gd-result" aria-live="polite">
          <span className="gd-result-lead">{fill(t.resultLead, { name: giverName })}</span>
          <span className="gd-result-name">🎁 {receiverName}</span>
          <span className="gd-hint">{t.resultNote}</span>
        </div>
      );
      break;
    }
    case 'pick':
      stage =
        available.length === 0 ? (
          <div className="gd-stage-center">
            <p className="gd-hint">{t.allTaken}</p>
            <p className="gd-hint">{t.missingHint}</p>
          </div>
        ) : (
          <div className="gd-pick">
            <h2 className="gd-subhead">{t.pickTitle}</h2>
            <p className="gd-hint">{t.pickHint}</p>
            <div className="gd-names" role="radiogroup" aria-label={t.pickTitle}>
              {available.map(({ name, i }) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={chosen === i}
                  className={chosen === i ? 'gd-name gd-name--on' : 'gd-name'}
                  onClick={() => setChosen(i)}
                >
                  {name}
                </button>
              ))}
            </div>
            <p className="gd-error" role="alert">
              {notice ?? ' '}
            </p>
            <button
              type="button"
              className="gd-action gd-primary gd-draw-btn"
              disabled={chosen === null}
              onClick={drawNow}
            >
              {t.drawButton}
            </button>
            <p className="gd-hint gd-missing">{t.missingHint}</p>
          </div>
        );
      break;
  }

  return (
    <div className="gd-join">
      {/* The title arrives with the draw; the line is there from the first frame either way. */}
      <h1 className="gd-join-title">{draw?.title || (phase.kind === 'loading' ? ' ' : t.untitled)}</h1>
      <div className="gd-stage">{stage}</div>
    </div>
  );
}
