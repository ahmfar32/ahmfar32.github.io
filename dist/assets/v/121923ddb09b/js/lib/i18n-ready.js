/**
 * `useTranslationsReady()`, for chrome that paints before the deferred
 * namespaces land but reads one of them.
 *
 * `false` until `whenTranslationsReady()` settles, then `true` once,
 * re-rendering the caller. The wallet drawer is mounted by the layout at
 * chrome time and reads `payment`; without this it painted `wallet.title` on
 * every signed-in page in every non-English locale and nothing re-rendered it.
 *
 * Its own module because it needs Preact's hooks: `lib/i18n.js` is imported
 * by Node in the tests, where an `https:` import cannot load.
 */
import { useEffect, useState } from '../vendor/hooks.mjs';
import { translationsReady, whenTranslationsReady } from './i18n.js';

export function useTranslationsReady() {
  const [ready, setReady] = useState(translationsReady());
  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    whenTranslationsReady().then(() => {
      if (alive) setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);
  return ready;
}
