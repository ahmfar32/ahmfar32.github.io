/**
 * `?coupon=CODE` on any address of the storefront (docs/architecture/MARKETING.md,
 * "Marketing tools", campaign links).
 *
 * A campaign link carries a coupon code. The first load that has one stores it
 * for the rest of the visit (`sessionStorage` `ct_coupon`) and for seven days
 * (`localStorage` `ct_coupon` with `ct_coupon_until`), and the checkout reads it
 * back to fill the coupon field and ask for the preview. The code is only a
 * suggestion: it never replaces a code the buyer typed, it goes when the buyer
 * removes it, and it goes once an order has used it.
 *
 * Every storefront has its own copy and tests/test_heard_about_ui.py holds
 * them equal. The file imports nothing.
 */

export const COUPON_RE = /^[A-Za-z0-9_-]{2,40}$/;

const KEY = 'ct_coupon';
const UNTIL = 'ct_coupon_until';
const OFF = 'ct_coupon_off';
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

// `code` is also the name of a sign-in or verification code, so it is read
// only where no such code can arrive, and never when it is all digits.
const CODE_QUIET = /^\/(?:auth|login|signup|register|verify|verify-email|reset-password|forgot-password|account|staff|admin|dashboard)(?:\/|$)/;
const DIGITS = /^\d+$/;

function pick(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return COUPON_RE.test(text) ? text.toUpperCase() : '';
}

/** The code an address names, upper cased, or '' when it names none that is safe to keep. */
export function couponFromSearch(search, path = '') {
  let params;
  try {
    params = new URLSearchParams(typeof search === 'string' ? search : '');
  } catch {
    return '';
  }
  const named = pick(params.get('coupon'));
  if (named) return named;
  if (CODE_QUIET.test(String(path || ''))) return '';
  const code = pick(params.get('code'));
  return code && !DIGITS.test(code) ? code : '';
}

function area(name) {
  try {
    return globalThis[name] || null;
  } catch {
    return null;
  }
}

function put(store, key, value) {
  try {
    store?.setItem(key, value);
  } catch {
    /* storage is blocked: the code is then lost with the page */
  }
}

function drop(store, key) {
  try {
    store?.removeItem(key);
  } catch {
    /* nothing to remove */
  }
}

function get(store, key) {
  try {
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

/** Reads the address once and keeps the code it names. Returns the code, or ''. */
export function captureCouponLink({ search = location.search, path = location.pathname, now = Date.now() } = {}) {
  const code = couponFromSearch(search, path);
  if (!code) return '';
  const session = area('sessionStorage');
  const local = area('localStorage');
  put(session, KEY, code);
  put(local, KEY, code);
  put(local, UNTIL, String(now + KEEP_MS));
  drop(session, OFF);
  return code;
}

/** The code to offer at the checkout, or '' when there is none, it has expired or the buyer removed it. */
export function linkedCoupon(now = Date.now()) {
  const session = area('sessionStorage');
  const local = area('localStorage');
  let code = pick(get(session, KEY));
  if (!code) {
    const until = Number(get(local, UNTIL));
    if (Number.isFinite(until) && until > now) code = pick(get(local, KEY));
    else if (get(local, KEY) !== null || get(local, UNTIL) !== null) {
      drop(local, KEY);
      drop(local, UNTIL);
    }
  }
  if (!code) return '';
  return pick(get(session, OFF)) === code ? '' : code;
}

/** The code to put in the coupon field now: the linked one, unless the buyer has typed a different code. */
export function couponToOffer(typed, now = Date.now()) {
  const linked = linkedCoupon(now);
  const wrote = String(typed || '').trim().toUpperCase();
  return linked && (!wrote || wrote === linked) ? linked : '';
}

/** The buyer removed the code: it is not offered again this visit, until a link brings it back. */
export function dismissLinkedCoupon() {
  const code = linkedCoupon();
  if (code) put(area('sessionStorage'), OFF, code);
}

/** An order used `code`: a stored code that matches is forgotten everywhere. */
export function forgetLinkedCoupon(code) {
  const used = pick(code);
  if (!used) return;
  const session = area('sessionStorage');
  const local = area('localStorage');
  for (const store of [session, local]) {
    if (pick(get(store, KEY)) === used) {
      drop(store, KEY);
      drop(store, UNTIL);
    }
  }
  drop(session, OFF);
}
