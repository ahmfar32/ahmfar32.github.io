/**
 * The visitor's consent for the browser tags (docs/architecture/MARKETING.md,
 * "Consent"). One file for every storefront: tests/test_consent_tags.py holds
 * the four copies equal.
 *
 * The choice is the `_ct_consent` cookie, `v1.a<0|1>m<0|1>`: analytics is
 * `analytics_storage`, marketing is `ad_storage`, `ad_user_data` and
 * `ad_personalization` together. With no cookie the region decides
 * (`GET /t/consent`): denied in the EEA, the UK and Switzerland, granted
 * elsewhere. Until that answer arrives nothing is granted, and a visitor whose
 * browser sends Global Privacy Control never has marketing granted.
 *
 * Nothing here throws. A browser that blocks cookies or storage keeps the
 * choice in memory for the page.
 */

const COOKIE = '_ct_consent';
const COOKIE_MAX_AGE = 15552000;
const ENDPOINT = '/t/consent';
const CONFIG_KEY = 'ct_consent_cfg';
const CONFIG_TTL_MS = 3600000;
const NOTICE_KEY = 'ct_consent_notice';
const FETCH_TIMEOUT_MS = 4000;

/** What a visitor gets when the server cannot say where they are: ask, and grant nothing. */
const FAIL_CLOSED = Object.freeze({
  required: true,
  default: Object.freeze({ analytics: false, marketing: false }),
  stored: null,
  gpc: false,
});

function state() {
  const root = globalThis;
  if (!root.__ctConsent) {
    root.__ctConsent = {
      cfg: null,
      cfgPromise: null,
      memoryChoice: null,
      memory: {},
      last: null,
      listeners: new Set(),
      openers: new Set(),
      openRequested: false,
    };
  }
  return root.__ctConsent;
}

function storage(kind) {
  try {
    const store = kind === 'session' ? globalThis.sessionStorage : globalThis.localStorage;
    if (store) return store;
  } catch {
    /* blocked: the memory copy below stands in */
  }
  return null;
}

function readKey(kind, key) {
  const store = storage(kind);
  try {
    if (store) return store.getItem(key);
  } catch {
    /* fall through to memory */
  }
  const value = state().memory[`${kind}:${key}`];
  return value === undefined ? null : value;
}

function writeKey(kind, key, value) {
  state().memory[`${kind}:${key}`] = value;
  const store = storage(kind);
  try {
    if (store) store.setItem(key, value);
  } catch {
    /* kept in memory */
  }
}

/** `v1.a1m0` to `{ analytics: true, marketing: false }`, or null for anything else. */
export function parseChoice(raw) {
  const match = /^v1\.a([01])m([01])$/.exec(String(raw || '').trim());
  if (!match) return null;
  return { analytics: match[1] === '1', marketing: match[2] === '1' };
}

export function formatChoice(choice) {
  return `v1.a${choice.analytics ? 1 : 0}m${choice.marketing ? 1 : 0}`;
}

function readCookie() {
  try {
    for (const part of String(document.cookie || '').split(';')) {
      const at = part.indexOf('=');
      if (at !== -1 && part.slice(0, at).trim() === COOKIE) return part.slice(at + 1).trim();
    }
  } catch {
    /* cookies blocked */
  }
  return null;
}

function readChoice() {
  return parseChoice(readCookie()) || state().memoryChoice;
}

function writeChoice(choice) {
  state().memoryChoice = choice;
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${COOKIE}=${formatChoice(choice)}; Max-Age=${COOKIE_MAX_AGE}; Path=/; SameSite=Lax${secure}`;
  } catch {
    /* the memory copy stands */
  }
}

/** True when the browser sends Global Privacy Control, or the server saw the header. */
export function gpcSignal() {
  try {
    if (globalThis.navigator && globalThis.navigator.globalPrivacyControl === true) return true;
  } catch {
    /* unreadable: treat as absent */
  }
  return state().cfg ? state().cfg.gpc === true : false;
}

function flag(value) {
  return value === true;
}

/** The server's answer cleaned up, or the fail-closed answer for anything unusable. */
export function normaliseConfig(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.required !== 'boolean') return FAIL_CLOSED;
  const fallback = raw.default && typeof raw.default === 'object' ? raw.default : {};
  const stored = parseStored(raw.stored);
  return {
    required: raw.required,
    default: { analytics: flag(fallback.analytics), marketing: flag(fallback.marketing) },
    stored,
    gpc: raw.gpc === true,
  };
}

function parseStored(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.analytics !== 'boolean' || typeof raw.marketing !== 'boolean') return null;
  return { analytics: raw.analytics, marketing: raw.marketing };
}

/** The consent the page acts on now. Marketing is never granted under GPC. */
export function getConsent() {
  const s = state();
  const stored = readChoice();
  let base;
  let source;
  if (stored) {
    base = stored;
    source = 'cookie';
  } else if (s.cfg) {
    base = s.cfg.default;
    source = 'region';
  } else {
    base = { analytics: false, marketing: false };
    source = 'pending';
  }
  return {
    analytics: base.analytics,
    marketing: base.marketing && !gpcSignal(),
    chosen: Boolean(stored),
    source,
  };
}

/** Whether the region asks for a choice (`true`), does not (`false`), or is not known yet (`null`). */
export function consentRequired() {
  const cfg = state().cfg;
  return cfg ? cfg.required : null;
}

function same(a, b) {
  return Boolean(a) && Boolean(b)
    && a.analytics === b.analytics && a.marketing === b.marketing && a.chosen === b.chosen;
}

function notify() {
  const s = state();
  const now = getConsent();
  if (same(s.last, now)) return;
  s.last = now;
  for (const fn of [...s.listeners]) {
    try {
      fn(now);
    } catch {
      /* one listener must not stop the rest */
    }
  }
}

/** Calls `fn(consent)` whenever the state changes. Returns the function that stops it. */
export function onConsentChange(fn) {
  const s = state();
  if (!s.last) s.last = getConsent();
  s.listeners.add(fn);
  return () => s.listeners.delete(fn);
}

function readCachedConfig() {
  try {
    const raw = readKey('session', CONFIG_KEY);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry || typeof entry.at !== 'number' || Date.now() - entry.at > CONFIG_TTL_MS) return null;
    // `stored` is the cookie's own business, read fresh on every load.
    return { ...normaliseConfig(entry.cfg), stored: null };
  } catch {
    return null;
  }
}

function cacheConfig(cfg) {
  writeKey('session', CONFIG_KEY, JSON.stringify({ at: Date.now(), cfg: { ...cfg, stored: null } }));
}

function applyConfig(cfg) {
  const s = state();
  s.cfg = cfg;
  if (cfg.stored && !readChoice()) writeChoice(cfg.stored);
  notify();
}

async function fetchConfig() {
  const init = { credentials: 'same-origin', headers: { Accept: 'application/json' } };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    init.signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
  }
  const res = await fetch(ENDPOINT, init);
  if (!res.ok) throw new Error(`consent answered ${res.status}`);
  return normaliseConfig(await res.json());
}

/**
 * Asks the server where the visitor is, once per page and at most once an hour
 * per session. Resolves with the answer; a failure resolves with the
 * fail-closed answer so the page never waits on it.
 */
export function loadRegion() {
  const s = state();
  if (s.cfgPromise) return s.cfgPromise;
  const cached = readCachedConfig();
  if (cached) {
    applyConfig(cached);
    s.cfgPromise = Promise.resolve(cached);
    return s.cfgPromise;
  }
  s.cfgPromise = fetchConfig().then(
    (cfg) => {
      cacheConfig(cfg);
      applyConfig(cfg);
      return cfg;
    },
    () => {
      applyConfig(FAIL_CLOSED);
      return FAIL_CLOSED;
    },
  );
  return s.cfgPromise;
}

function postChoice(choice) {
  try {
    const sent = fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(choice),
      credentials: 'same-origin',
      keepalive: true,
    });
    if (sent && typeof sent.catch === 'function') sent.catch(() => {});
  } catch {
    /* the cookie already holds the choice */
  }
}

/** Records the visitor's choice: cookie, server, and every listener. */
export function setConsent(choice) {
  const next = {
    analytics: Boolean(choice && choice.analytics),
    marketing: Boolean(choice && choice.marketing) && !gpcSignal(),
  };
  writeChoice(next);
  postChoice(next);
  markNoticeSeen();
  notify();
  return getConsent();
}

/** Whether the one line notice has been shown to this browser before. */
export function noticeSeen() {
  return readKey('local', NOTICE_KEY) === '1';
}

export function markNoticeSeen() {
  writeKey('local', NOTICE_KEY, '1');
}

/** Opens the banner in settings mode: the footer's "Cookie settings" link calls this. */
export function openConsentSettings() {
  const s = state();
  if (!s.openers.size) {
    s.openRequested = true;
    return;
  }
  for (const fn of [...s.openers]) {
    try {
      fn();
    } catch {
      /* a banner that fails to open must not break the link */
    }
  }
}

/** Calls `fn()` when something asks for the settings. Returns the function that stops it. */
export function onConsentSettings(fn) {
  const s = state();
  s.openers.add(fn);
  return () => s.openers.delete(fn);
}

/** True once, after a request for the settings that no banner was mounted to hear. */
export function takeSettingsRequest() {
  const s = state();
  const pending = s.openRequested;
  s.openRequested = false;
  return pending;
}
