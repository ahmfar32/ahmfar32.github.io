/**
 * File-editor session helpers shared by the storefront editors.
 *
 * Covers the races a textarea cannot see on its own: overlapping loads,
 * API/node blips, another tab saving the same path, a refresh mid-edit,
 * logout in a sibling tab, and the browser going offline.
 *
 * Storage keys are brand-prefixed so two storefronts on one origin cannot
 * restore each other's drafts. Drafts are keyed by server + path (the
 * customer already had to own that server to open it) and expire in 24h.
 */
export const DRAFT_TTL_MS = 24 * 60 * 60 * 1000;
export const DRAFT_MAX_BYTES = 1.5 * 1024 * 1024;
export const DRAFT_MAX_COUNT = 12;
export const LOCK_TTL_MS = 8000;
export const LOCK_HEARTBEAT_MS = 2000;
export const MAX_OPEN_BUFFERS = 8;
export const DRAFT_DEBOUNCE_MS = 400;

const TRANSIENT_STATUS = new Set([0, 408, 425, 429, 500, 502, 503, 504]);

export function createMemoryStorage() {
  const map = new Map();
  return {
    get(key) { return map.has(key) ? map.get(key) : null; },
    set(key, value) { map.set(key, String(value)); return true; },
    remove(key) { map.delete(key); },
    keys() { return [...map.keys()]; },
  };
}

function browserStorage(which) {
  try {
    const store = which === 'session' ? globalThis.sessionStorage : globalThis.localStorage;
    if (!store) return null;
    return {
      get(key) {
        try { return store.getItem(key); } catch { return null; }
      },
      set(key, value) {
        try { store.setItem(key, value); return true; } catch { return false; }
      },
      remove(key) {
        try { store.removeItem(key); } catch { /* ignore */ }
      },
      keys() {
        try { return Object.keys(store); } catch { return []; }
      },
    };
  } catch {
    return null;
  }
}

export function resolveStorage(override, which = 'local') {
  if (override) return override;
  return browserStorage(which) || createMemoryStorage();
}

export function normalizeEditorPath(path) {
  if (!path || path === '/') return '/';
  const parts = String(path).split('/').filter((p) => p && p !== '.');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.length ? `/${out.join('/')}` : '/';
}

export function newTabId() {
  const rand = (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `tab-${rand}`;
}

export function isSha256(value) {
  return typeof value === 'string' && /^[0-9a-f]{64}$/i.test(value);
}

function fnv1aHex(text) {
  let hash = 0x811c9dc5;
  const s = String(text ?? '');
  for (let i = 0; i < s.length; i += 1) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Sync stand-in used when SubtleCrypto is missing; never sent as expected_hash. */
export function weakRevision(text) {
  const s = String(text ?? '');
  return `weak:${fnv1aHex(s)}:${s.length}`;
}

export async function contentRevision(text) {
  const raw = String(text ?? '');
  const data = new TextEncoder().encode(raw);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) {
    const digest = await subtle.digest('SHA-256', data);
    return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  return weakRevision(raw);
}

export function errorStatus(err) {
  if (!err) return 0;
  if (typeof err.status === 'number') return err.status;
  if (typeof err.statusCode === 'number') return err.statusCode;
  return 0;
}

export function isAbortError(err) {
  return Boolean(
    err
    && (err.name === 'AbortError' || err.code === 20
      || (typeof err.message === 'string' && /abort/i.test(err.message))),
  );
}

export function isAuthError(err) {
  return errorStatus(err) === 401;
}

export function isNotFoundError(err) {
  return errorStatus(err) === 404;
}

export function isFileConflict(err) {
  if (errorStatus(err) !== 409) return false;
  const detail = err?.detail;
  if (detail && typeof detail === 'object' && detail.code === 'file_conflict') return true;
  if (typeof detail === 'string' && detail.includes('file_conflict')) return true;
  const msg = typeof err?.message === 'string' ? err.message : '';
  return msg.includes('file_conflict') || msg.includes('has changed on the server');
}

export function conflictDetail(err) {
  const detail = err?.detail;
  if (detail && typeof detail === 'object') return detail;
  return { code: 'file_conflict', missing: false, current_hash: '' };
}

export function isTransientError(err) {
  if (!err || isAbortError(err) || isAuthError(err) || isFileConflict(err) || isNotFoundError(err)) {
    return false;
  }
  const status = errorStatus(err);
  if (TRANSIENT_STATUS.has(status)) return true;
  if (typeof err.message === 'string' && /network|fetch|failed to fetch|offline|econnreset|etimedout|socket/i.test(err.message)) {
    return true;
  }
  return status === 0 && !err.status && err instanceof TypeError;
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

export async function withRetry(fn, {
  signal,
  retries = 3,
  baseDelay = 400,
  isRetryable = isTransientError,
} = {}) {
  let last;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    try {
      return await fn(attempt);
    } catch (err) {
      last = err;
      if (attempt >= retries || !isRetryable(err) || signal?.aborted) throw err;
      const wait = baseDelay * (2 ** attempt) + Math.floor(Math.random() * 120);
      await sleep(wait, signal);
    }
  }
  throw last;
}

export function createLoadGate() {
  let gen = 0;
  return {
    next() {
      gen += 1;
      return gen;
    },
    isCurrent(ticket) {
      return ticket === gen;
    },
    get current() {
      return gen;
    },
  };
}

function draftPrefix(brand) {
  return `${brand}:fm-draft:v1:`;
}

export function draftKey(brand, uuid, path) {
  return `${draftPrefix(brand)}${uuid}:${normalizeEditorPath(path)}`;
}

function lockKey(brand, uuid, path) {
  return `${brand}:fm-lock:v1:${uuid}:${normalizeEditorPath(path)}`;
}

function readJson(store, key) {
  const raw = store.get(key);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function evictDrafts(store, brand) {
  const prefix = draftPrefix(brand);
  const rows = [];
  for (const key of store.keys()) {
    if (!key.startsWith(prefix)) continue;
    const row = readJson(store, key);
    if (!row || (row.savedAt && Date.now() - row.savedAt > DRAFT_TTL_MS)) {
      store.remove(key);
      continue;
    }
    rows.push({ key, savedAt: row.savedAt || 0 });
  }
  rows.sort((a, b) => a.savedAt - b.savedAt);
  while (rows.length > DRAFT_MAX_COUNT) {
    const gone = rows.shift();
    if (gone) store.remove(gone.key);
  }
}

export function saveDraft(brand, { uuid, path, content, original, hash, isNew }, store) {
  const target = resolveStorage(store, 'local');
  const dest = normalizeEditorPath(path || '/untitled');
  if (!uuid || content == null) return false;
  if (String(content) === String(original ?? '')) {
    target.remove(draftKey(brand, uuid, dest));
    return false;
  }
  if (new TextEncoder().encode(String(content)).length > DRAFT_MAX_BYTES) return false;
  const payload = {
    uuid,
    path: dest,
    content: String(content),
    original: original == null ? null : String(original),
    hash: hash || '',
    isNew: Boolean(isNew),
    savedAt: Date.now(),
  };
  const ok = target.set(draftKey(brand, uuid, dest), JSON.stringify(payload));
  evictDrafts(target, brand);
  return ok;
}

export function loadDraft(brand, uuid, path, store) {
  const target = resolveStorage(store, 'local');
  const row = readJson(target, draftKey(brand, uuid, normalizeEditorPath(path)));
  if (!row) return null;
  if (row.savedAt && Date.now() - row.savedAt > DRAFT_TTL_MS) {
    target.remove(draftKey(brand, uuid, path));
    return null;
  }
  if (row.uuid && row.uuid !== uuid) return null;
  return row;
}

export function clearDraft(brand, uuid, path, store) {
  resolveStorage(store, 'local').remove(draftKey(brand, uuid, normalizeEditorPath(path)));
}

export function listDrafts(brand, uuid, store) {
  const target = resolveStorage(store, 'local');
  const prefix = draftPrefix(brand);
  const out = [];
  for (const key of target.keys()) {
    if (!key.startsWith(prefix)) continue;
    const row = readJson(target, key);
    if (!row) continue;
    if (row.savedAt && Date.now() - row.savedAt > DRAFT_TTL_MS) {
      target.remove(key);
      continue;
    }
    if (uuid && row.uuid !== uuid) continue;
    out.push(row);
  }
  return out.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

export function clearDraftsForServer(brand, uuid, store) {
  for (const row of listDrafts(brand, uuid, store)) {
    clearDraft(brand, uuid, row.path, store);
  }
}

export function acquireEditorLock(brand, { uuid, path, tabId }, store) {
  const target = resolveStorage(store, 'local');
  const key = lockKey(brand, uuid, path);
  const now = Date.now();
  const current = readJson(target, key);
  if (current && current.tabId !== tabId && current.at && now - current.at < LOCK_TTL_MS) {
    return { ok: false, peer: current };
  }
  const row = { tabId, uuid, path: normalizeEditorPath(path), at: now };
  target.set(key, JSON.stringify(row));
  return { ok: true, peer: current && current.tabId !== tabId ? current : null };
}

export function heartbeatEditorLock(brand, { uuid, path, tabId }, store) {
  return acquireEditorLock(brand, { uuid, path, tabId }, store);
}

export function releaseEditorLock(brand, { uuid, path, tabId }, store) {
  const target = resolveStorage(store, 'local');
  const key = lockKey(brand, uuid, path);
  const current = readJson(target, key);
  if (!current || current.tabId === tabId) target.remove(key);
}

export function readEditorLock(brand, uuid, path, store) {
  const target = resolveStorage(store, 'local');
  const current = readJson(target, lockKey(brand, uuid, path));
  if (!current) return null;
  if (current.at && Date.now() - current.at > LOCK_TTL_MS) {
    target.remove(lockKey(brand, uuid, path));
    return null;
  }
  return current;
}

export function openEditorChannel(brand, handler) {
  if (typeof BroadcastChannel === 'undefined') {
    return { post() {}, close() {} };
  }
  const channel = new BroadcastChannel(`${brand}-file-editor`);
  const onMessage = (ev) => {
    try { handler?.(ev.data || {}); } catch { /* ignore */ }
  };
  channel.addEventListener('message', onMessage);
  return {
    post(data) {
      try { channel.postMessage(data); } catch { /* ignore */ }
    },
    close() {
      channel.removeEventListener('message', onMessage);
      try { channel.close(); } catch { /* ignore */ }
    },
  };
}

export function debounce(fn, wait = DRAFT_DEBOUNCE_MS) {
  let t = 0;
  const wrapped = (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), wait);
  };
  wrapped.flush = (...args) => {
    clearTimeout(t);
    fn(...args);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

export function nextUntitledName(existingNames = []) {
  const taken = new Set((existingNames || []).map((n) => String(n).toLowerCase()));
  if (!taken.has('untitled.txt')) return 'untitled.txt';
  for (let i = 2; i < 100; i += 1) {
    const name = `untitled-${i}.txt`;
    if (!taken.has(name)) return name;
  }
  return `untitled-${Date.now()}.txt`;
}

export function bufferId(path, isNew) {
  if (isNew && (!path || path === '/' || path.startsWith('/untitled'))) {
    return `new:${path || '/untitled'}`;
  }
  return `file:${normalizeEditorPath(path)}`;
}
