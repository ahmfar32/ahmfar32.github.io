/**
 * Pure console-session helpers. Kept free of Preact so Node tests can import
 * them without pulling the CDN ANSI renderer.
 */
import { MACHINE_AWAY_CODE } from './server-outage.js';

/**
 * Why a session is on its quiet retry when the machine the server lives on is
 * not answering. It rides with the `ended` phase, like `denied`.
 */
export const MACHINE_AWAY = 'outage';

export const CONSOLE_CLOSE = {
  AUTH: 4001,
  DENIED: 4003,
  NODE: 4004,
  SESSION: 4008,
  SUSPENDED: 4010,
  GONE: 4011,
  RESTART: 1012,
  BUSY: 4029,
};

const FATAL_CLOSE = new Set([
  CONSOLE_CLOSE.AUTH,
  CONSOLE_CLOSE.DENIED,
  CONSOLE_CLOSE.SESSION,
  CONSOLE_CLOSE.SUSPENDED,
  CONSOLE_CLOSE.GONE,
]);

/**
 * Timings the session keeps.
 *
 * - A hidden tab keeps its socket for a minute (half that for a stats-only
 *   list socket) and then *pauses*: the socket is closed and reopened the
 *   moment the tab is visible again. Pausing is different from closing. The
 *   old code set the same flag for both, and a tab left in the background
 *   came back to a console that would never reconnect without a page refresh.
 * - A close the relay calls final (auth, denied, revoked, suspended, gone)
 *   still gets a quiet retry once a minute: an unsuspension, a re-granted
 *   permission or a restored session should not need the customer to reload.
 *   A session whose machine is away is held on the same retry.
 * - No frame at all for 45 s means the socket is dead whatever its state
 *   says (the relay keeps alive every 20 s); a relay that says its daemon
 *   side has been gone for two minutes gets a fresh session, node resolution
 *   and all.
 */
export const CONSOLE_TIMING = {
  hiddenPauseConsoleMs: 60000,
  hiddenPauseStatsMs: 30000,
  slowRetryMs: 60000,
  silenceLimitMs: 45000,
  upstreamDownResetMs: 120000,
  watchdogTickMs: 5000,
  backoffMinMs: 800,
  backoffMaxMs: 20000,
  // A ticket request or a WebSocket handshake that has not answered in this
  // long is given up and retried. Without a bound, a fetch hung by a network
  // change left `opening` set forever and nothing would ever reconnect.
  ticketTimeoutMs: 15000,
  connectTimeoutMs: 15000,
};

/** Reject `promise` if it has not settled in `ms`. The error carries `timeout: true`. */
export function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`timed out after ${ms}ms`);
      err.timeout = true;
      reject(err);
    }, ms);
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

/**
 * What to do after a dropped console socket.
 *
 * `retry` is an immediate (backed-off) reopen; `slowRetryMs` is the quiet
 * once-a-minute reopen for a close the relay called final. Either way the
 * session is never left with nothing scheduled: the only end states are the
 * customer signing out and the component unmounting.
 */
export function consoleClosePolicy(code) {
  const n = Number(code) || 0;
  if (FATAL_CLOSE.has(n)) {
    return { retry: false, delayMs: 0, reason: 'fatal', slowRetryMs: CONSOLE_TIMING.slowRetryMs };
  }
  if (n === CONSOLE_CLOSE.BUSY) return { retry: true, delayMs: 8000, reason: 'busy', slowRetryMs: 0 };
  if (n === CONSOLE_CLOSE.RESTART || n === CONSOLE_CLOSE.NODE) {
    return { retry: true, delayMs: 400, reason: 'restart', slowRetryMs: 0 };
  }
  return { retry: true, delayMs: 0, reason: 'drop', slowRetryMs: 0 };
}

/**
 * What to do when the ticket request itself fails.
 *
 * 401 is a session that is (or is being) signed out: the UI says so, and the
 * next login event reconnects at once. A quiet retry runs meanwhile, since
 * a 401 during a token refresh is not a sign-out. 403/404 is a server the
 * caller may not see right now (permission pulled, mid-transfer, deleted):
 * the UI says so and a quiet retry keeps checking. A 503 whose `code` says
 * the machine the server lives on did not answer gets the same quiet retry:
 * the backoff would ask a machine that is away every 20 seconds, for as long
 * as it is away. Anything else is the API being unreachable: keep the normal
 * backoff.
 */
export function ticketFailurePolicy(status, code = null) {
  const n = Number(status) || 0;
  if (code === MACHINE_AWAY_CODE) return { phase: 'ended', reason: MACHINE_AWAY, slowRetryMs: CONSOLE_TIMING.slowRetryMs };
  if (n === 401) return { phase: 'ended', reason: 'signed-out', slowRetryMs: CONSOLE_TIMING.slowRetryMs };
  if (n === 403 || n === 404) return { phase: 'ended', reason: 'denied', slowRetryMs: CONSOLE_TIMING.slowRetryMs };
  return { phase: 'error', reason: 'unreachable', slowRetryMs: 0 };
}

/**
 * Read a relay keepalive / control frame for the daemon side's health.
 * Returns `true` (daemon connected), `false` (relay is waiting on it) or
 * `null` (the frame says nothing about it, as from an older relay).
 */
export function upstreamFromControl(info) {
  if (!info || typeof info !== 'object') return null;
  if (info.type === 'daemon_reconnected') return true;
  if (info.type === 'daemon_reconnect') return false;
  if (typeof info.upstream === 'boolean') return info.upstream;
  return null;
}

/** Exponential, jittered. Without jitter a recycled API gets every tab back at once. */
export function consoleBackoffMs(attempt, { min = 800, max = 20000, extra = 0 } = {}) {
  const ceiling = Math.min(max, min * (2 ** Math.max(0, attempt)));
  return Math.round(ceiling * (0.7 + Math.random() * 0.6) + extra);
}

export function stripForDedupe(text) {
  return String(text ?? '')
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/\u001b\][^\u0007]*(?:\u0007|\u001b\\)/g, '')
    .trim();
}

/**
 * Drop Wings backlog lines we already have, but only for a few seconds after
 * a reconnect. Repeating "Can't keep up!" during a healthy session must stay.
 */
export function createReconnectDedupe({ windowSize = 120 } = {}) {
  const ring = [];
  const seen = new Set();
  let armedUntil = 0;

  function remember(key) {
    if (!key || seen.has(key)) return;
    seen.add(key);
    ring.push(key);
    if (ring.length > windowSize) seen.delete(ring.shift());
  }

  return {
    remember,
    arm(ms = 4000) {
      armedUntil = Date.now() + ms;
    },
    accept(text) {
      const key = stripForDedupe(text);
      if (!key) return false;
      if (Date.now() < armedUntil && seen.has(key)) return false;
      remember(key);
      return true;
    },
  };
}
