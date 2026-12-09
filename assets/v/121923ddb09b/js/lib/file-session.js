/**
 * File-manager session helpers for MCServerHost.
 *
 * Covers the races the listing/editor used to lose: a slower list overwriting
 * a newer folder, a pull surviving an API reboot, another tab saving the same
 * file, and a logout that left XHRs running with a dead token.
 */
import { onAuthStorageChange } from '../auth.js';
import { isMachineAwayError } from './server-outage.js';
import { allows } from './subusers.js';

export const FM_TAB_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const CHANNEL_PREFIX = 'mcsh-fm:';
const PULL_KEY = (uuid) => `mcsh-fm-pulls:${uuid}`;
const CLIP_KEY = (uuid) => `mcsh-fm-clip:${uuid}`;

export function isAbortError(err) {
  return err?.name === 'AbortError' || err?.code === 20
    || (typeof err?.message === 'string' && /abort|cancel/i.test(err.message));
}

export function errorStatus(err) {
  const n = Number(err?.status || err?.statusCode || 0);
  return Number.isFinite(n) ? n : 0;
}

export function isAuthError(err) {
  return errorStatus(err) === 401;
}

export function isBusyError(err) {
  const status = errorStatus(err);
  if (status === 409 || status === 429) return true;
  const detail = err?.detail;
  if (detail && typeof detail === 'object' && detail.reason === 'server_busy') return true;
  return /already in progress|rate limit|paused while the server/i.test(String(err?.message || ''));
}

export function isTransientError(err) {
  if (!err || isAbortError(err) || isAuthError(err)) return false;
  const status = errorStatus(err);
  if (status === 0 || status === 502 || status === 503 || status === 504) return true;
  return /network|failed to fetch|api is restarting|node is unreachable|temporarily/i.test(
    String(err?.message || ''),
  );
}

export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const t = setTimeout(resolve, ms);
    if (!signal) return;
    const onAbort = () => {
      clearTimeout(t);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * Run a file call again after a blip, a few times, with a growing wait.
 *
 * A 503 that says the machine the server lives on did not answer
 * (`code: "node_unreachable"`) is not a blip. It is thrown at once, with its
 * sentence for the customer, and nothing here asks the machine again.
 */
export async function retryTransient(run, { signal, attempts = 3, baseMs = 400 } = {}) {
  let last;
  for (let i = 0; i < attempts; i += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await run();
    } catch (err) {
      last = err;
      if (isMachineAwayError(err) || !isTransientError(err) || i === attempts - 1) throw err;
      await sleep(Math.min(baseMs * (2 ** i), 4000), signal);
    }
  }
  throw last;
}

/**
 * A read that never answers, given a deadline.
 *
 * `fetch` has none of its own, so a listing issued as the link dies leaves the
 * manager spinning on a request that will not return and offers no way back.
 * Reads only: a write that reached the node may well have been applied, and
 * telling somebody it failed is worse than making them wait for the truth.
 */
export function createDeadline(ms, parentSignal) {
  const controller = new AbortController();
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    controller.abort();
  }, ms);
  const onParent = () => controller.abort();
  if (parentSignal) {
    if (parentSignal.aborted) controller.abort();
    else parentSignal.addEventListener('abort', onParent, { once: true });
  }
  return {
    signal: controller.signal,
    expired: () => expired,
    done() {
      clearTimeout(timer);
      try { parentSignal?.removeEventListener('abort', onParent); } catch { /* ignore */ }
    },
  };
}

/**
 * Status 0 so `isTransientError` agrees, and `retryTransient` gets to try
 * again before anybody is told the node is unreachable.
 */
export function timedOutError(what = 'The request') {
  const err = new Error(`${what} timed out. The server did not answer.`);
  err.status = 0;
  err.transient = true;
  return err;
}

/**
 * One run in flight per key.
 *
 * Every button that starts a request stays on screen while it is out, which on
 * a slow link is most of the time, and a second press archived, deleted or
 * created a second time. Keyed rather than global: a rename must not be
 * refused because an upload is running.
 */
export function createSingleFlight() {
  const running = new Map();
  return {
    run(key, fn) {
      const existing = running.get(key);
      if (existing) return existing;
      let promise;
      try {
        promise = Promise.resolve(fn());
      } catch (err) {
        promise = Promise.reject(err);
      }
      const release = () => {
        if (running.get(key) === promise) running.delete(key);
      };
      // Handled here as well as by the caller, so the bookkeeping chain is
      // never itself an unhandled rejection.
      promise.then(release, release);
      running.set(key, promise);
      return promise;
    },
    busy(key) {
      return running.has(key);
    },
    size() {
      return running.size;
    },
  };
}

/**
 * The directory listings behind you, held for the walk back.
 *
 * A listing is a round trip to Wings, and the common movement in a file
 * manager is down one level and straight back up. On a slow link that reads as
 * two blank waits for an answer that has not changed. Held per manager,
 * capped, dropped when anything writes to the directory, and always
 * revalidated: served rows are a first paint, never the final word.
 */
export function createListingCache({ max = 24, ttlMs = 60000, now = () => Date.now() } = {}) {
  const held = new Map();
  return {
    // Free of side effects, because the manager reads this while rendering:
    // an expired row is reported as absent and overwritten or evicted later,
    // rather than deleted from under a render in progress.
    read(dir) {
      const row = held.get(dir);
      if (!row || now() - row.at > ttlMs) return null;
      return row.rows;
    },
    write(dir, rows) {
      held.delete(dir);
      held.set(dir, { rows, at: now() });
      // Insertion order, so the directory you have not visited for longest
      // goes first.
      while (held.size > max) held.delete(held.keys().next().value);
    },
    invalidate(dir) {
      held.delete(dir);
    },
    clear() {
      held.clear();
    },
    size() {
      return held.size;
    },
  };
}

/** Generation + abort so a stale list/read cannot land after a newer one. */
export function createRequestGate() {
  let ticket = 0;
  let controller = null;

  return {
    next(parentSignal) {
      ticket += 1;
      const mine = ticket;
      if (controller) {
        try { controller.abort(); } catch { /* ignore */ }
      }
      controller = new AbortController();
      if (parentSignal) {
        if (parentSignal.aborted) controller.abort();
        else {
          const onAbort = () => controller.abort();
          parentSignal.addEventListener('abort', onAbort, { once: true });
        }
      }
      return {
        ticket: mine,
        signal: controller.signal,
        isCurrent: () => mine === ticket,
      };
    },
    isCurrent(id) {
      return id === ticket;
    },
    abort() {
      ticket += 1;
      if (controller) {
        try { controller.abort(); } catch { /* ignore */ }
        controller = null;
      }
    },
  };
}

/**
 * What the viewer may do in the file manager: the grant, matched the same way
 * every other gate matches it (`allows`: owner, `*`, the key, or `file.*`),
 * and the API's own capability flag where it sends one. This used to keep a
 * matcher of its own that read an empty grant as "everything" and did not
 * know the category wildcard.
 */
export function fileAccess(server) {
  const cap = (key) => server?.capabilities?.[key] !== false;
  const has = (perm, capKey) => {
    if (capKey && !cap(capKey)) return false;
    return allows(server, perm);
  };
  return {
    read: has('file.read'),
    readContent: has('file.read-content'),
    create: has('file.create', 'file_create'),
    update: has('file.update', 'file_update'),
    updateContent: has('file.update-content', 'file_update') || has('file.update', 'file_update'),
    delete: has('file.delete', 'file_delete'),
    archive: has('file.archive', 'file_archive'),
  };
}

export function serverFileStatus(server) {
  return String(server?.status || '').trim().toLowerCase();
}

export function writesBlocked(server) {
  const status = serverFileStatus(server);
  return status === 'installing' || status === 'transferring';
}

export function readsBlocked(server) {
  return serverFileStatus(server) === 'transferring';
}

export function validateFileName(name) {
  const text = String(name || '').trim();
  if (!text) return 'A name is required';
  if (text.includes('/') || text.includes('\\')) return 'Names cannot contain /';
  if (text === '.' || text === '..') return 'Invalid filename';
  if (text.length > 255) return 'That name is too long';
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) < 32) return 'Invalid filename';
  }
  return '';
}

function lsGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function lsRemove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}
function ssGet(key) {
  try { return sessionStorage.getItem(key); } catch { return null; }
}
function ssSet(key, value) {
  try { sessionStorage.setItem(key, value); return true; } catch { return false; }
}
function ssRemove(key) {
  try { sessionStorage.removeItem(key); } catch { /* ignore */ }
}

export function readPullJournal(uuid) {
  try {
    const raw = ssGet(PULL_KEY(uuid)) || lsGet(PULL_KEY(uuid));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((row) => row && row.id) : [];
  } catch {
    return [];
  }
}

export function writePullJournal(uuid, rows) {
  const list = Array.isArray(rows) ? rows.slice(0, 20) : [];
  const raw = JSON.stringify(list);
  ssSet(PULL_KEY(uuid), raw);
  lsSet(PULL_KEY(uuid), raw);
}

export function rememberPull(uuid, row) {
  if (!row?.id) return;
  const next = readPullJournal(uuid).filter((item) => item.id !== row.id);
  next.unshift({ ...row, updatedAt: Date.now() });
  writePullJournal(uuid, next);
}

export function forgetPull(uuid, id) {
  writePullJournal(uuid, readPullJournal(uuid).filter((item) => item.id !== id));
}

export function clearFileJournals(uuid) {
  ssRemove(PULL_KEY(uuid));
  lsRemove(PULL_KEY(uuid));
  lsRemove(CLIP_KEY(uuid));
}

export function readClipboard(uuid) {
  try {
    const raw = lsGet(CLIP_KEY(uuid));
    const data = raw ? JSON.parse(raw) : null;
    if (!data?.names?.length) return null;
    return data;
  } catch {
    return null;
  }
}

export function writeClipboard(uuid, clip) {
  if (!clip?.names?.length) {
    lsRemove(CLIP_KEY(uuid));
    return;
  }
  lsSet(CLIP_KEY(uuid), JSON.stringify({ ...clip, tabId: FM_TAB_ID, at: Date.now() }));
}

export function createFileBroadcast(uuid) {
  const name = `${CHANNEL_PREFIX}${uuid}`;
  let channel = null;
  try {
    if (typeof BroadcastChannel === 'function') channel = new BroadcastChannel(name);
  } catch {
    channel = null;
  }
  const listeners = new Set();
  const onMessage = (ev) => {
    const data = ev?.data;
    if (!data || typeof data !== 'object') return;
    if (data.tabId === FM_TAB_ID) return;
    listeners.forEach((fn) => {
      try { fn(data); } catch { /* ignore */ }
    });
  };
  if (channel) channel.addEventListener('message', onMessage);
  return {
    emit(type, payload = {}) {
      const body = { type, tabId: FM_TAB_ID, at: Date.now(), ...payload };
      try { channel?.postMessage(body); } catch { /* ignore */ }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close() {
      listeners.clear();
      try { channel?.removeEventListener('message', onMessage); } catch { /* ignore */ }
      try { channel?.close(); } catch { /* ignore */ }
    },
  };
}

export function bindBeforeUnload(shouldBlock) {
  if (typeof window === 'undefined') return () => {};
  const onLeave = (e) => {
    if (!shouldBlock()) return;
    e.preventDefault();
    e.returnValue = '';
  };
  window.addEventListener('beforeunload', onLeave);
  return () => window.removeEventListener('beforeunload', onLeave);
}

export function bindWakeReload(onWake) {
  if (typeof document === 'undefined') return () => {};
  let lastHidden = 0;
  const onVis = () => {
    if (document.hidden) {
      lastHidden = Date.now();
      return;
    }
    if (lastHidden && Date.now() - lastHidden > 15000) onWake('visible');
  };
  const onOnline = () => onWake('online');
  document.addEventListener('visibilitychange', onVis);
  window.addEventListener('online', onOnline);
  return () => {
    document.removeEventListener('visibilitychange', onVis);
    window.removeEventListener('online', onOnline);
  };
}

export function bindAuthAbort(onLogout) {
  return onAuthStorageChange({
    onLogout,
  });
}

export function isWingsPullId(id) {
  const text = String(id || '').trim();
  if (!text || text.length > 128) return false;
  if (text.startsWith('pull-')) return false;
  return !/[/\x00-\x1f]/.test(text);
}

export {
  confirmLeave,
  confirmLeaveAsync,
  leaveContext,
  registerLeaveGuard,
  setLeavePrompter,
  shouldBlockLeave,
} from './leave-guards.js';
