/**
 * Watching for a crypto payment, shared by the wallet and the invoice page.
 *
 * Both surfaces used to re-read `portal/crypto/deposits` on their own timers and
 * hope. Neither could ask the platform to go and look, so a customer who had
 * just sent a payment had no way to prompt anything. The honest answer to "has
 * it arrived" was "wait for the scan". And the wallet only polled once something
 * was *already* confirming, which is the wrong half: the anxious wait comes
 * before the first sighting.
 *
 * So this is one hook, used by both, with the same behaviour in each:
 *
 *   - a `refresh()` for the button, which asks the platform to check the chain
 *   - an automatic check every 30 seconds while the surface is actually on
 *     screen
 *   - state a panel can render honestly: whether a check is in flight, when the
 *     last one landed, and what came back
 *
 * The hardening is most of the code, and each piece is here for a reason:
 *
 * **Paused when hidden.** A backgrounded tab polling for hours is a chain read
 * every thirty seconds that nobody is looking at. `visibilitychange` stops the
 * timer and a check runs on return, so coming back to the tab is fresh.
 *
 * **Never overlapping.** A slow response used to be able to queue up behind
 * itself; an in-flight guard means one request at a time, so a stalled network
 * cannot stack.
 *
 * **Backs off on failure.** Repeated failures widen the interval instead of
 * hammering a service that is already unhappy, and reset on the first success.
 *
 * **Silent about failure, and about being asked too often.** A customer can do
 * nothing about a provider being briefly unreachable, and the next attempt is
 * thirty seconds away, so a failed check is counted for the backoff and
 * otherwise ignored. The same goes for a press inside the throttle window: the
 * note already reads as fresh and the answer would be identical, so there is
 * nothing to say. This is a tool, not a status console.
 */
import { useCallback, useEffect, useRef, useState } from '../vendor/hooks.mjs';

import { api } from '../api.js';

/** Auto-check cadence while the surface is open and visible. */
export const WATCH_INTERVAL_MS = 30000;

/** Widest the interval gets after repeated failures. */
export const MAX_BACKOFF_MS = 240000;

/**
 * Shortest gap between two checks the customer asked for.
 *
 * Matches the automatic cadence, so pressing the button can never do more than
 * the page already does. A press inside the window is dropped silently: the
 * note already reads as fresh, the answer would be identical, and "you are
 * checking too often" is not something a customer can use.
 */
export const MANUAL_MIN_GAP_MS = 30000;

/**
 * @param {object} options
 * @param {boolean} options.active   Whether the surface is open/mounted.
 * @param {string=} options.network  Chain the customer is looking at, so the
 *   check prices one chain rather than every network in the family.
 * @param {function=} options.onCredited Called when a deposit finishes
 *   crediting, so a panel can refresh a balance it owns.
 */
export function useDepositWatch({ active = true, network, onCredited } = {}) {
  const [deposits, setDeposits] = useState(null);
  const [summary, setSummary] = useState(null);
  const [checking, setChecking] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState(null);

  const inFlight = useRef(false);
  const lastAttempt = useRef(0);
  const failures = useRef(0);
  const alive = useRef(true);
  const creditedSeen = useRef(null);
  const networkRef = useRef(network);
  networkRef.current = network;

  // Held in refs rather than closed over, so `check` can have no dependencies
  // at all. It used to depend on `onCredited`, and both panels pass an inline
  // arrow, which is a new function every render. That made `check` new every
  // render, which re-ran the polling effect, which checked immediately, which
  // set state and rendered again. The thirty-second cadence was a tight loop.
  const onCreditedRef = useRef(onCredited);
  onCreditedRef.current = onCredited;

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const check = useCallback(async ({ manual = false } = {}) => {
    // One at a time. A slow response could otherwise queue behind itself until
    // a recovering network delivered all of them at once.
    if (inFlight.current) return null;
    // A press inside the window does nothing, and says nothing. The note
    // already reads as fresh and the answer would be identical, so there is
    // nothing to report, and the customer has no use for a "slow down"
    // message. It also keeps the button from spending the request budget the
    // automatic poll depends on.
    if (
      manual
      && lastAttempt.current
      && Date.now() - lastAttempt.current < MANUAL_MIN_GAP_MS
    ) {
      return null;
    }
    inFlight.current = true;
    lastAttempt.current = Date.now();
    if (manual) setChecking(true);
    try {
      const body = networkRef.current ? { network: networkRef.current } : {};
      const result = await api.post('portal/crypto/check', body);
      if (!alive.current) return null;

      failures.current = 0;
      setDeposits(result?.deposits || []);
      setSummary(result?.summary || null);

      // Tell the panel when something has finished crediting, so a balance it
      // owns is not left showing a figure the deposit list contradicts.
      const credited = (result?.deposits || [])
        .filter((d) => d.status === 'credited')
        .map((d) => d.id)
        .sort()
        .join(',');
      if (creditedSeen.current !== null && credited !== creditedSeen.current) {
        onCreditedRef.current?.(result);
      }
      creditedSeen.current = credited;
      return result;
    } catch {
      // Counted, because the backoff below reads it, and otherwise ignored.
      // A customer can do nothing about a provider being briefly unreachable,
      // and the next attempt is thirty seconds away.
      if (alive.current) failures.current += 1;
      return null;
    } finally {
      inFlight.current = false;
      if (alive.current) {
        // Stamped on the attempt, not on the answer. The note is there so
        // somebody can see the panel is live, and it says that either way; an
        // ageing note would have them wondering about a failure they cannot
        // act on and that the background scan covers regardless.
        setLastCheckedAt(Date.now());
        if (manual) setChecking(false);
      }
    }
  }, []);

  const refresh = useCallback(() => check({ manual: true }), [check]);

  useEffect(() => {
    if (!active) return undefined;

    let timer = null;
    let stopped = false;

    const delay = () => {
      // Widen after failures rather than hammering something already unhappy.
      const penalty = Math.min(
        MAX_BACKOFF_MS,
        WATCH_INTERVAL_MS * (2 ** Math.min(failures.current, 3)),
      );
      return failures.current ? penalty : WATCH_INTERVAL_MS;
    };

    const schedule = () => {
      if (stopped) return;
      timer = setTimeout(run, delay());
    };

    const run = async () => {
      if (stopped) return;
      // A hidden tab is nobody watching, and this costs a chain read. Skip the
      // work but keep the timer, so returning to the tab is immediately fresh.
      if (typeof document !== 'undefined' && document.hidden) {
        schedule();
        return;
      }
      await check();
      schedule();
    };

    // First look straight away: the customer opened this to find out now.
    run();

    const onVisible = () => {
      if (typeof document === 'undefined' || document.hidden) return;
      check();
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisible);
    }

    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisible);
      }
    };
  }, [active, check]);  // check is stable, so this runs on open/close only

  return {
    deposits,
    summary,
    confirming: summary?.confirming || [],
    pending: summary?.pending || 0,
    checking,
    lastCheckedAt,
    refresh,
  };
}

export default useDepositWatch;
