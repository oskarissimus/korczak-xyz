/*
 * The organiser's page: create a draw, get the link, watch who has drawn.
 *
 * Signed-in and approved only — the rules refuse anybody else's create. The participants never
 * come here; they open the link, which is `GiftDrawJoin`.
 */

import { useCallback, useEffect, useState, type FormEvent } from 'react';

import { useAuth } from '../../hooks/useAuth';
import { useShortLink } from '../../hooks/useShortLink';
import { getDb } from '../../lib/firebase';
import { log, describeError } from '../../lib/logger';
import { checkNames, MAX_TITLE_LENGTH, parseNames } from '../../utils/giftDraw/draw';
import { createDraw, deleteDraw, drawLink, listMyDraws, type OwnedDraw } from '../../utils/giftDraw/store';
import { pathOf } from '../../utils/shortLinks/code';
import { unshorten } from '../../utils/shortLinks/store';
import { fill, translations, type GiftDrawText, type Lang } from './translations';

interface Props {
  lang: Lang;
}

/**
 * The draw's link, shortened to korczak.xyz/s/{code} (`useShortLink`). Until the short one is known
 * the field holds "…" in the same box, and copy/share hand out the long link, which works too.
 */
function LinkBox({ url, uid, t }: { url: string; uid: string | null; t: GiftDrawText }) {
  const short = useShortLink(url, uid);
  const link = short ?? url;
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard permission: the field is selectable, which is the fallback.
    }
  };

  return (
    <div className="gd-link">
      <input
        className="gd-input gd-link-input"
        readOnly
        value={short ?? '…'}
        onFocus={(e) => e.currentTarget.select()}
        aria-label={t.copy}
      />
      <div className="gd-link-actions">
        {/* Fixed width, so "Copied" does not resize the button and push its neighbour. */}
        <button type="button" className="gd-action gd-copy" onClick={copy}>
          {copied ? t.copied : t.copy}
        </button>
        {canShare && (
          <button
            type="button"
            className="gd-action"
            onClick={() => navigator.share({ url: link }).catch(() => undefined)}
          >
            {t.share}
          </button>
        )}
      </div>
    </div>
  );
}

export default function GiftDrawOwner({ lang }: Props) {
  const t = translations[lang];
  const auth = useAuth();
  const uid = auth.user?.uid ?? null;

  const [title, setTitle] = useState('');
  const [namesText, setNamesText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [createdId, setCreatedId] = useState<string | null>(null);

  const [draws, setDraws] = useState<OwnedDraw[] | null>(null);
  const [loadError, setLoadError] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://korczak.xyz';
  const names = parseNames(namesText);

  const refresh = useCallback(async () => {
    const db = getDb();
    if (!db || !uid) return;
    try {
      setDraws(await listMyDraws(db, uid));
      setLoadError(false);
    } catch (e) {
      log.error('giftDraw.list.fail', describeError(e));
      setLoadError(true);
      setDraws([]);
    }
  }, [uid]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (auth.loading) return <div className="gd-loading" />;

  if (!auth.user) {
    const loginPath =
      lang === 'en' ? '/login/?redirect=/apps/gift-draw/' : '/pl/login/?redirect=/pl/apps/gift-draw/';
    return (
      <section className="gd-panel">
        <h2 className="gd-subhead">{t.signedOutTitle}</h2>
        <p className="gd-hint">{t.signedOutBody}</p>
        <p className="gd-hint">{t.howItWorks}</p>
        <a className="gd-action gd-primary" href={loginPath}>
          {t.signIn}
        </a>
      </section>
    );
  }

  const problemText = (): string | null => {
    const problem = checkNames(names);
    if (!problem) return null;
    switch (problem.problem) {
      case 'too-few':
        return t.errTooFew;
      case 'too-many':
        return t.errTooMany;
      case 'too-long':
        return fill(t.errTooLong, { name: problem.name ?? '' });
      case 'duplicate':
        return fill(t.errDuplicate, { name: problem.name ?? '' });
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem = problemText();
    if (problem) {
      setError(problem);
      return;
    }
    const db = getDb();
    if (!db || !uid) return;
    setBusy(true);
    setError(null);
    try {
      const id = await createDraw(db, uid, title.trim().slice(0, MAX_TITLE_LENGTH) || t.untitled, names);
      log.info('giftDraw.created', { count: names.length });
      setCreatedId(id);
      setTitle('');
      setNamesText('');
      void refresh();
    } catch (err) {
      log.error('giftDraw.create.fail', describeError(err));
      setError(t.errCreate);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (draw: OwnedDraw) => {
    if (!window.confirm(fill(t.removeConfirm, { title: draw.title }))) return;
    const db = getDb();
    if (!db) return;
    try {
      await deleteDraw(db, draw);
      const path = pathOf(drawLink(window.location.origin, lang, draw.id), window.location.origin);
      if (uid && path) void unshorten(db, uid, path).catch(() => undefined);
      if (createdId === draw.id) setCreatedId(null);
      setDraws((list) => list?.filter((d) => d.id !== draw.id) ?? null);
    } catch (e) {
      log.error('giftDraw.delete.fail', describeError(e));
    }
  };

  return (
    <div className="gd-owner">
      <form className="gd-panel" onSubmit={submit}>
        <h2 className="gd-subhead">{t.newTitle}</h2>
        <label className="gd-field">
          <span className="gd-label">{t.titleLabel}</span>
          <input
            className="gd-input"
            value={title}
            maxLength={MAX_TITLE_LENGTH}
            placeholder={t.titlePlaceholder}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="gd-field">
          <span className="gd-label">
            {t.namesLabel} <span className="gd-count">{fill(t.namesCount, { count: names.length })}</span>
          </span>
          <textarea
            className="gd-input gd-textarea"
            value={namesText}
            rows={8}
            placeholder={t.namesPlaceholder}
            onChange={(e) => {
              setNamesText(e.target.value);
              setError(null);
            }}
          />
          <span className="gd-hint">{t.namesHint}</span>
        </label>
        {/* Always rendered, so an error appearing does not push the button down. */}
        <p className="gd-error" role="alert">
          {error ?? ' '}
        </p>
        <button type="submit" className="gd-action gd-primary" disabled={busy}>
          {busy ? t.creating : t.create}
        </button>
        <p className="gd-hint">{t.howItWorks}</p>
      </form>

      {createdId && (
        <section className="gd-panel gd-created">
          <p className="gd-created-lead">{t.created}</p>
          <LinkBox url={drawLink(origin, lang, createdId)} uid={uid} t={t} />
        </section>
      )}

      <section className="gd-panel">
        <h2 className="gd-subhead">{t.myDraws}</h2>
        {draws === null ? (
          <p className="gd-hint">{t.loadingDraws}</p>
        ) : loadError ? (
          <p className="gd-error">{t.errLoad}</p>
        ) : draws.length === 0 ? (
          <p className="gd-hint">{t.noDraws}</p>
        ) : (
          <ul className="gd-draws">
            {draws.map((draw) => {
              const taken = new Set(draw.taken);
              const link = drawLink(origin, lang, draw.id);
              return (
                <li key={draw.id} className="gd-draw">
                  <div className="gd-draw-head">
                    <strong className="gd-draw-title">{draw.title}</strong>
                    <span className="gd-count">
                      {fill(t.progress, { done: draw.taken.length, total: draw.names.length })}
                    </span>
                  </div>
                  <ul className="gd-chips" aria-label={t.drewAlready}>
                    {draw.names.map((name, i) => (
                      <li key={i} className={taken.has(i) ? 'gd-chip gd-chip--done' : 'gd-chip'}>
                        {taken.has(i) ? '✓ ' : ''}
                        {name}
                      </li>
                    ))}
                  </ul>
                  <LinkBox url={link} uid={uid} t={t} />
                  <div className="gd-draw-actions">
                    <a className="gd-link-btn" href={link}>
                      {t.open}
                    </a>
                    <button type="button" className="gd-link-btn" onClick={() => remove(draw)}>
                      {t.remove}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
