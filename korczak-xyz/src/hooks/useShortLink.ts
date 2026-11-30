/*
 * The short link to a page on this site, for a signed-in, approved account to hand out:
 * `useShortLink(url)` returns korczak.xyz/s/{code} once it is known (straight away when this
 * device has seen it before), `null` while it is being found or minted, and the long `url` itself
 * if shortening failed — so a caller always has something that works to show and copy.
 */

import { useEffect, useState } from 'react';

import { getDb } from '../lib/firebase';
import { describeError, log } from '../lib/logger';
import { pathOf, shortUrl } from '../utils/shortLinks/code';
import { cachedCode, shorten } from '../utils/shortLinks/store';

export function useShortLink(url: string, uid: string | null): string | null {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://korczak.xyz';
  const path = pathOf(url, origin);
  const initial = () => {
    if (!uid || !path) return null;
    const code = cachedCode(uid, path);
    return code ? shortUrl(origin, code) : null;
  };
  const [short, setShort] = useState<string | null>(initial);

  useEffect(() => {
    const cached = initial();
    setShort(cached);
    if (cached) return;
    const db = getDb();
    if (!db || !uid || !path) {
      setShort(url);
      return;
    }
    let live = true;
    shorten(db, uid, path)
      .then((code) => live && setShort(shortUrl(origin, code)))
      .catch((e) => {
        log.warn('shortLink.fail', describeError(e));
        if (live) setShort(url);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, uid, path, origin]);

  return short;
}
