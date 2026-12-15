/**
 * The display currency (docs/architecture/DISPLAY_CURRENCY.md).
 *
 * The catalogue, the invoices and the wallet are in US dollars. A page shows a
 * price as dollars times the rate the server publishes, and says it is an
 * estimate. The server prices the charge. A guest's choice is kept in
 * localStorage (`mcsh_display_currency`); a signed-in customer's is saved with
 * `PATCH portal/payment-preference`. Without a choice a guest gets the currency
 * of the country the request comes from, when that currency is payable.
 *
 * Until the rates have loaded a converted price is its dollar amount, and any
 * failure ends in dollars. Nothing waits on this module: the first paint has
 * every price in dollars and the rates arrive behind it.
 */
import { h } from '../vendor/preact.mjs';
import { useEffect, useState } from '../vendor/hooks.mjs';
import htm from '../vendor/htm.mjs';
import { api } from '../api.js';
import { AUTH_EVENT, getToken } from '../auth.js';
import { currencyPlaces, money, setCurrencyPlaces } from './format.js';

const html = htm.bind(h);

export const LS_CURRENCY_KEY = 'mcsh_display_currency';

let _code = 'USD';
let _rates = [];
let _ready = false;
let _source = 'default';
let _loading = null;
let _generation = 0;
let _stale = false;
const _listeners = new Set();

function roundHalfUp(value, places) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const f = 10 ** places;
  return Math.round((n + Number.EPSILON) * f) / f;
}

function rowCode(row) {
  return String(row?.quote_currency || row?.code || '').toUpperCase();
}

function readLocalCurrency() {
  try {
    const raw = localStorage.getItem(LS_CURRENCY_KEY);
    return raw ? String(raw).toUpperCase() : null;
  } catch {
    return null;
  }
}

function writeLocalCurrency(code) {
  try {
    localStorage.setItem(LS_CURRENCY_KEY, (code || 'USD').toUpperCase());
  } catch {
    /* Private mode: the choice lasts for this page. */
  }
}

function isPayable(code, rates = _rates) {
  const c = (code || 'USD').toUpperCase();
  if (c === 'USD') return true;
  return rates.some((r) => rowCode(r) === c && (r.is_enabled == null || r.is_enabled));
}

function clampCode(code, rates = _rates) {
  const c = (code || 'USD').toUpperCase();
  return isPayable(c, rates) ? c : 'USD';
}

function payableRows(list) {
  return Array.isArray(list) ? list.filter((r) => r && (r.is_enabled == null || r.is_enabled)) : [];
}

function snapshot() {
  return { code: _code, ready: _ready, rates: _rates.slice(), source: _source };
}

function notify() {
  for (const fn of _listeners) {
    try {
      fn(snapshot());
    } catch {
      /* One broken subscriber must not stop the others. */
    }
  }
}

export function isReady() {
  return _ready;
}

export function getCode() {
  return _code || 'USD';
}

export function getRates() {
  return _rates.slice();
}

export function getCurrencySource() {
  return _source;
}

/** Payable codes, USD first. */
export function getEnabledCodes() {
  const codes = new Set(['USD']);
  for (const r of _rates) {
    const c = rowCode(r);
    if (c && (r.is_enabled == null || r.is_enabled)) codes.add(c);
  }
  return [...codes];
}

/** Dollars to one unit of `code`, or null when the server published no rate for it. */
export function getRate(code = _code) {
  const c = (code || 'USD').toUpperCase();
  if (c === 'USD') return 1;
  const row = _rates.find((r) => rowCode(r) === c);
  const rate = row && row.rate != null ? Number(row.rate) : null;
  return rate && rate > 0 ? rate : null;
}

/** An amount already in `currency`, formatted in the page's language. */
export function formatMoney(amount, currency = 'USD') {
  return money(amount, currency);
}

export function formatUsd(amount) {
  return money(amount, 'USD');
}

/** US dollars in the major units of `code`, rounded half up to its places. */
export function usdToDisplay(usd, code = _code) {
  const c = (code || 'USD').toUpperCase();
  const base = Number(usd);
  if (!Number.isFinite(base)) return 0;
  if (c === 'USD') return roundHalfUp(base, 2);
  const rate = getRate(c);
  if (rate == null) return roundHalfUp(base, 2);
  return roundHalfUp(base * rate, currencyPlaces(c));
}

/** An amount typed or shown in `code` back to US dollars, to the four places the ledger keeps. */
export function displayToUsd(amount, code = _code) {
  const c = (code || 'USD').toUpperCase();
  const n = Number(amount);
  if (!Number.isFinite(n)) return 0;
  if (c === 'USD') return roundHalfUp(n, 4);
  const rate = getRate(c);
  if (rate == null || rate <= 0) return roundHalfUp(n, 4);
  return roundHalfUp(n / rate, 4);
}

/** The currency a price is shown in: dollars until the rates are known or when `code` has no rate. */
function shownCurrency(code) {
  const c = (code || 'USD').toUpperCase();
  if (c === 'USD') return 'USD';
  if (code === _code && !_ready) return 'USD';
  return getRate(c) == null ? 'USD' : c;
}

/** US dollars as text in the display currency; the dollar amount until the rates load. */
export function formatPrimary(usd, code = _code) {
  const c = shownCurrency(code);
  return money(usdToDisplay(usd, c), c);
}

/**
 * `{ primary, secondaryUsd, code, usd }`: the price in the display currency
 * and, for any other currency, `≈ $X USD` beneath it. No second line while the
 * rates load or when the price is in dollars.
 */
export function formatDual(usd, code = _code) {
  const c = shownCurrency(code);
  return {
    primary: money(usdToDisplay(usd, c), c),
    secondaryUsd: c === 'USD' ? null : `≈ ${formatUsd(usd)} USD`,
    code: c,
    usd: Number(usd) || 0,
  };
}

/** What a payment charges in its own currency, with the dollars it stands for beneath it. */
export function formatChargeDual(ledgerUsd, chargeAmount, chargeCurrency) {
  const cc = (chargeCurrency || '').toUpperCase();
  if (cc && chargeAmount != null && Number.isFinite(Number(chargeAmount))) {
    return {
      primary: money(chargeAmount, cc),
      secondaryUsd: cc === 'USD' ? null : `≈ ${formatUsd(ledgerUsd)} USD`,
      code: cc,
      usd: Number(ledgerUsd) || 0,
    };
  }
  return formatDual(ledgerUsd);
}

export function subscribe(fn) {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}

/** Change the code in memory and in localStorage, so it outlives a sign-out. Clamped to the payable list. */
export function setCode(code) {
  const next = clampCode(code);
  writeLocalCurrency(next);
  if (next === _code) return;
  _code = next;
  notify();
}

/** Same as `setCode`; returns the code in use. */
export function preferCode(code) {
  setCode(code);
  return getCode();
}

async function resolveState() {
  const lsCode = readLocalCurrency();

  if (getToken()) {
    const [prefs, portalRates] = await Promise.all([
      api.get('portal/payment-preference').catch(() => null),
      api.get('portal/currencies').catch(() => null),
    ]);
    const list = Array.isArray(portalRates) && portalRates.length
      ? portalRates
      : await api.get('storefront/currencies', { public: true }).catch(() => null);
    const rates = payableRows(list);
    let source = String(prefs?.currency_source || 'default').toLowerCase();
    let code = String(prefs?.preferred_payment_currency || 'USD').toUpperCase();

    // What a visitor picked before signing in wins over a default or a guess
    // from their country, once.
    if ((source === 'default' || source === 'geo') && lsCode && lsCode !== code && isPayable(lsCode, rates)) {
      try {
        await api.patch('portal/payment-preference', { currency: lsCode });
        code = lsCode;
        source = 'user';
      } catch {
        /* Keep the saved preference. */
      }
    }

    code = clampCode(code, rates);
    // Without a rate list the code was clamped to dollars by a failed read,
    // which must not overwrite a choice this browser remembers.
    if (rates.length) writeLocalCurrency(code);
    return { code, rates, source };
  }

  const [geo, storeRates] = await Promise.all([
    api.get('portal/geo-currency').catch(() => null),
    api.get('storefront/currencies', { public: true }).catch(() => null),
  ]);
  const rates = payableRows(storeRates);
  let source = 'geo';
  let code = String(geo?.suggested_currency || 'USD').toUpperCase();
  if (lsCode && isPayable(lsCode, rates)) {
    code = lsCode;
    source = 'user';
  }
  return { code: clampCode(code, rates), rates, source };
}

function start() {
  const generation = ++_generation;
  _stale = false;
  const run = resolveState()
    .catch(() => ({ code: 'USD', rates: [], source: 'default' }))
    .then((next) => {
      // A newer load has started since: its answer is the one that counts.
      if (generation === _generation) {
        _rates = next.rates;
        _code = next.code;
        _source = next.source;
        _ready = true;
        setCurrencyPlaces(_rates);
        notify();
      }
      return snapshot();
    })
    .finally(() => {
      if (generation === _generation) _loading = null;
    });
  _loading = run;
  return run;
}

/** Resolves once the code and the rates are known; one request pair however many callers ask. */
export function ensureLoaded() {
  if (_stale) return start();
  if (_loading) return _loading;
  if (_ready) return Promise.resolve(snapshot());
  return start();
}

/**
 * Read the account's currency again. A sign in or out runs it by itself (the
 * session events below); the old currency stays on screen until the new one
 * lands, so prices do not flash dollars in between.
 */
export function reload() {
  return start();
}

/** Save the currency for whoever is here: this browser for a guest, the account when signed in. Throws when the server refuses it. */
export async function persistPreferredCurrency(code) {
  const next = clampCode(code);
  if (getToken()) {
    await api.patch('portal/payment-preference', { currency: next });
    _source = 'user';
  }
  preferCode(next);
  return getCode();
}

/** Re-render when the display currency or its rates change. */
export function useDisplayCurrency() {
  const [state, setState] = useState(snapshot);
  useEffect(() => {
    let alive = true;
    const sync = () => {
      if (alive) setState(snapshot());
    };
    const off = subscribe(sync);
    ensureLoaded().then(sync);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return state;
}

if (typeof window !== 'undefined') {
  window.addEventListener(AUTH_EVENT, (event) => {
    const type = event?.detail?.type;
    if (type === 'login' || type === 'logout') {
      // A staff page prices nothing in this currency. The session the console
      // mints for its member is read when the first storefront page asks.
      if (event.detail.quiet) _stale = true;
      else reload().catch(() => {});
    }
  });
}

/** A price in the display currency with its dollar estimate beneath it. */
export function MoneyDual({
  usd,
  chargeAmount,
  chargeCurrency,
  className = '',
  primaryClass = '',
  secondaryClass = '',
}) {
  useDisplayCurrency();
  const dual = chargeAmount != null && chargeCurrency
    ? formatChargeDual(usd, chargeAmount, chargeCurrency)
    : formatDual(usd);
  return html`
    <span class=${`mcsh-money ${className}`.trim()}>
      <span class=${`mcsh-money__primary ${primaryClass}`.trim()}>${dual.primary}</span>
      ${dual.secondaryUsd && html`<span class=${`mcsh-money__est ${secondaryClass}`.trim()}>${dual.secondaryUsd}</span>`}
    </span>
  `;
}

/** A price in the display currency on one line. */
export function MoneyPrimary({ usd, className = '' }) {
  useDisplayCurrency();
  return html`<span class=${className}>${formatPrimary(usd)}</span>`;
}
