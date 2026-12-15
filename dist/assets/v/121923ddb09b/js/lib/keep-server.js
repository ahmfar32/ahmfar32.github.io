/**
 * "I still want this world."
 *
 * When nobody joins a free server for long enough, the platform nudges the
 * owner, then suspends the server, then deletes it. Both emails link back
 * here, `?keep=1` from the nudge and `?reactivate=1` from the suspension.
 * Both mean the same thing, so they hit the same endpoint, and the API works
 * out which stage the server reached.
 */
import { keepServer as postKeep } from './server-power.js';
import { asksToKeep, withoutKeep } from './keep-query.js';

/** Whether the URL is asking us to hold on to this server. */
export function isKeepReturn() {
  try {
    return asksToKeep(window.location.search);
  } catch {
    return false;
  }
}

/** Drop the marker so a refresh does not fire the call again. */
export function clearKeepQuery() {
  try {
    const url = new URL(window.location.href);
    const search = withoutKeep(url.search);
    if (search === url.search) return;
    // The entry keeps its state: the router stamps every entry it writes and
    // reads the stamps back on Back/Forward.
    window.history.replaceState(window.history.state, '', `${url.pathname}${search}${url.hash || ''}`);
  } catch { /* ignore */ }
}

/**
 * Stamp activity, and lift the hold if there is one.
 *
 * @returns {Promise<{kept: boolean, reactivated: boolean}>}
 */
export async function keepServer(uuid) {
  const result = await postKeep(uuid);
  return {
    kept: Boolean(result?.kept),
    reactivated: Boolean(result?.reactivated),
  };
}
