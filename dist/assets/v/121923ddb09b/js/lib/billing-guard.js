/**
 * Client-side billing safety: one submit at a time, user-scoped resume, multi-tab.
 *
 * A second tab, a logout, or a refresh used to start a second PaymentIntent or
 * lose the PayPal order id. The server now holds checkout sessions; this module
 * keeps the browser from racing itself and from leaking one account's checkout
 * into another after login.
 */
const CHANNEL = 'coritan-billing';
const STORE_PREFIX = 'coritan_bill_store_';
const LOCK_MS = 45000;

function actorKey() {
  try {
    const token = localStorage.getItem('_mh_at')
      || localStorage.getItem('_mcsh_at')
      || localStorage.getItem('token')
      || '';
    return token ? token.slice(-16) : 'anon';
  } catch {
    return 'anon';
  }
}

function storeKey(name) {
  return `${STORE_PREFIX}${actorKey()}_${name}`;
}

export function newIdempotencyKey(operation, extra = '') {
  const rand = (globalThis.crypto && crypto.randomUUID)
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${operation}:${extra}:${rand}`.slice(0, 128);
}

export function beginSubmit(lockName) {
  const key = storeKey(`lock_${lockName}`);
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const at = Number(JSON.parse(raw).at || 0);
      if (Date.now() - at < LOCK_MS) return false;
    }
    localStorage.setItem(key, JSON.stringify({ at: Date.now() }));
  } catch {
    /* In private mode, still allow the click. */
  }
  announce(lockName, 'started');
  return true;
}

export function endSubmit(lockName) {
  try {
    localStorage.removeItem(storeKey(`lock_${lockName}`));
  } catch { /* ignore */ }
  announce(lockName, 'ended');
}

export function persistCheckout(record) {
  if (!record || !record.invoiceId) return;
  try {
    localStorage.setItem(storeKey(`inv_${record.invoiceId}`), JSON.stringify({
      ...record,
      actor: actorKey(),
      at: Date.now(),
    }));
  } catch { /* ignore */ }
}

export function loadCheckout(invoiceId) {
  try {
    const raw = localStorage.getItem(storeKey(`inv_${invoiceId}`));
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (data.actor && data.actor !== actorKey()) return null;
    if (data.at && Date.now() - data.at > 2 * 60 * 60 * 1000) return null;
    return data;
  } catch {
    return null;
  }
}

export function clearCheckout(invoiceId) {
  try {
    localStorage.removeItem(storeKey(`inv_${invoiceId}`));
  } catch { /* ignore */ }
}

export function clearBillingForActor() {
  try {
    const suffix = actorKey();
    const keys = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && key.startsWith(STORE_PREFIX) && key.includes(suffix)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch { /* ignore */ }
}

let channel;
function getChannel() {
  if (channel !== undefined) return channel;
  try {
    channel = ('BroadcastChannel' in window) ? new BroadcastChannel(CHANNEL) : null;
  } catch {
    channel = null;
  }
  return channel;
}

function announce(name, state) {
  const ch = getChannel();
  if (!ch) return;
  try {
    ch.postMessage({ name, state, at: Date.now() });
  } catch { /* ignore */ }
}

export function onBillingBroadcast(handler) {
  const ch = getChannel();
  if (!ch) return () => {};
  const listener = (event) => handler(event.data || {});
  ch.addEventListener('message', listener);
  return () => ch.removeEventListener('message', listener);
}

export function onVisibility(handler) {
  const wrapped = () => {
    if (document.visibilityState === 'visible') handler();
  };
  document.addEventListener('visibilitychange', wrapped);
  window.addEventListener('focus', handler);
  return () => {
    document.removeEventListener('visibilitychange', wrapped);
    window.removeEventListener('focus', handler);
  };
}
