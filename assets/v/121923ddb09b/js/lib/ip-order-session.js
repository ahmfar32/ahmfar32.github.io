/**
 * Cross-tab IP order / attach coordination for MCServerHost.
 *
 * Brand-scoped keys so a shared origin with Minehost cannot replay the other
 * storefront's idempotency key.
 */
const NS = 'mcsh:ip';
const CHANNEL = 'mcsh-ip-orders';
const KEY_IDEMPOTENCY = `${NS}:idempotency`;
const KEY_INFLIGHT = `${NS}:inflight`;
const KEY_LOCK_PREFIX = `${NS}:lock:`;
const KEY_CHECKOUT = `${NS}:checkout`;

function lsGet(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function lsSet(key, value) {
  try { localStorage.setItem(key, value); return true; } catch { return false; }
}
function lsRemove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

function newKey() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `ip-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getIdempotencyKey() {
  let key = lsGet(KEY_IDEMPOTENCY);
  if (!key) {
    key = newKey();
    lsSet(KEY_IDEMPOTENCY, key);
  }
  return key;
}

export function rotateIdempotencyKey() {
  const key = newKey();
  lsSet(KEY_IDEMPOTENCY, key);
  lsRemove(KEY_INFLIGHT);
  return key;
}

export function clearIpOrderSession() {
  lsRemove(KEY_IDEMPOTENCY);
  lsRemove(KEY_INFLIGHT);
  try { sessionStorage.removeItem(KEY_CHECKOUT); } catch { /* ignore */ }
  try {
    const doomed = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(KEY_LOCK_PREFIX)) doomed.push(k);
    }
    doomed.forEach(lsRemove);
  } catch { /* ignore */ }
}

export function stashIpCheckout(payload) {
  try { sessionStorage.setItem(KEY_CHECKOUT, JSON.stringify(payload)); } catch { /* ignore */ }
}

export function readIpCheckout(invoiceId) {
  try {
    const raw = sessionStorage.getItem(KEY_CHECKOUT);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (invoiceId != null && String(data.invoiceId) !== String(invoiceId)) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearIpCheckout() {
  try { sessionStorage.removeItem(KEY_CHECKOUT); } catch { /* ignore */ }
}

export function markOrderInFlight(payload) {
  lsSet(KEY_INFLIGHT, JSON.stringify({ ...payload, at: Date.now() }));
  broadcast('order:start', payload);
}

export function readOrderInFlight() {
  const raw = lsGet(KEY_INFLIGHT);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed?.at && Date.now() - parsed.at > 15 * 60 * 1000) {
      lsRemove(KEY_INFLIGHT);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearOrderInFlight() {
  lsRemove(KEY_INFLIGHT);
  broadcast('order:done', {});
}

function channel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  try { return new BroadcastChannel(CHANNEL); } catch { return null; }
}

export function broadcast(type, payload) {
  const ch = channel();
  if (!ch) return;
  try { ch.postMessage({ type, payload, at: Date.now() }); } catch { /* ignore */ }
  ch.close();
}

export function subscribeIpEvents(handler) {
  const ch = channel();
  if (!ch) return () => {};
  const onMsg = (e) => {
    try { handler(e.data || {}); } catch { /* ignore */ }
  };
  ch.addEventListener('message', onMsg);
  const onStorage = (e) => {
    if (e.key === KEY_INFLIGHT) {
      handler({ type: e.newValue ? 'order:start' : 'order:done', payload: {} });
    }
  };
  window.addEventListener('storage', onStorage);
  return () => {
    ch.removeEventListener('message', onMsg);
    ch.close();
    window.removeEventListener('storage', onStorage);
  };
}

export function acquireActionLock(name, ttlMs = 15000) {
  const key = `${KEY_LOCK_PREFIX}${name}`;
  const now = Date.now();
  const owner = newKey();
  const raw = lsGet(key);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.at && now - parsed.at < ttlMs && parsed.owner) return null;
    } catch {
      const ts = Number(raw);
      if (Number.isFinite(ts) && now - ts < ttlMs) return null;
    }
  }
  lsSet(key, JSON.stringify({ owner, at: now }));
  const verify = lsGet(key);
  try {
    const parsed = JSON.parse(verify);
    if (parsed.owner !== owner) return null;
  } catch {
    return null;
  }
  return owner;
}

export function releaseActionLock(name, owner) {
  const key = `${KEY_LOCK_PREFIX}${name}`;
  const raw = lsGet(key);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    if (owner && parsed.owner && parsed.owner !== owner) return;
  } catch { /* ignore */ }
  lsRemove(key);
}

export async function withActionLock(name, fn) {
  const owner = acquireActionLock(name);
  if (!owner) {
    const err = new Error('This action is already running in another tab');
    err.code = 'IP_LOCK';
    throw err;
  }
  broadcast('attach:start', { name });
  try {
    const result = await fn();
    broadcast('attach:done', { name });
    return result;
  } finally {
    releaseActionLock(name, owner);
  }
}
