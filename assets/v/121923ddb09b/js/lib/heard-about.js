/**
 * "How did you first hear about us?": the options, the shape of an answer,
 * the two API calls and the memory that keeps the question to once per
 * invoice (docs/architecture/MARKETING.md, "Attribution on customers and
 * orders").
 *
 * Every storefront has its own copy and tests/test_heard_about_ui.py holds
 * them equal. The file imports nothing: the component passes in the
 * storefront's own `api`, so a test can run it against a fake page.
 *
 * Storage keys, all in localStorage and all written from this file:
 * - `ct_heard_<invoice_number>`: the question was shown (and, once saved,
 *   answered) for that invoice in this browser. It is never asked twice.
 * - `ct_heard_service_<service id>` and `ct_heard_server_<uuid>`: a free
 *   order this browser just placed. A free order has no payment page, so the
 *   page the buyer lands on reads this to know which invoice to ask about.
 * - `ct_order_<invoice id>` and `ct_paying_<invoice number>` are written by
 *   `lib/tag-items.js` for a paid order and read here to know that this browser
 *   is the one that placed or paid the invoice.
 */

export const OTHER_MAX = 200;
/** How long the thanks line stays before the card goes. */
export const THANKS_MS = 4000;

/** The options when the API does not send its own list. The values are the contract's. */
export const OPTIONS = Object.freeze([
  { value: 'google_search', label: 'Google search' },
  { value: 'google_ads', label: 'Google Ads' },
  { value: 'bing_search', label: 'Bing or other search' },
  { value: 'reddit', label: 'Reddit' },
  { value: 'forum', label: 'A forum' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'discord', label: 'Discord' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'x', label: 'X' },
  { value: 'friend', label: 'A friend' },
  { value: 'other', label: 'Other' },
].map((option) => Object.freeze(option)));

const ASKED = 'ct_heard_';
const FREE_SERVICE = 'ct_heard_service_';
const FREE_SERVER = 'ct_heard_server_';
const ORDER_MEMORY = 'ct_order_';
const PAYING = 'ct_paying_';
const MEMORY_MS = 30 * 24 * 60 * 60 * 1000;
const FREE_ORDER_MS = 24 * 60 * 60 * 1000;
/** An invoice paid or made this recently is the buyer's own order even when this browser has no memory of it. */
const RECENT_MS = 60 * 60 * 1000;
const MAX_OPTIONS = 20;
const VALUE_RE = /^[a-z][a-z0-9_]{0,39}$/;
/** What the API says when the invoice is not this customer's, has no order behind it, or the route is not there. */
const NO_QUESTION = new Set([401, 403, 404, 405, 410]);

// Control characters, then the format characters that reorder or hide text.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u001f\u007f-\u009f]/g;
const HIDDEN_RE = /[\u200b\u200e\u200f\u2028\u2029\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** What the buyer typed under Other on one line: control characters gone, spaces folded, at most `OTHER_MAX` characters. */
export function cleanOther(value) {
  if (typeof value !== 'string') return '';
  const line = value.replace(CONTROL_RE, ' ').replace(HIDDEN_RE, '').replace(/\s+/g, ' ').trim();
  return Array.from(line).slice(0, OTHER_MAX).join('').trim();
}

/** The options the API sent, checked, or null when there is nothing usable. */
export function readOptions(raw) {
  if (!Array.isArray(raw)) return null;
  const seen = new Set();
  const out = [];
  for (const row of raw) {
    const value = typeof row?.value === 'string' ? row.value : '';
    const label = typeof row?.label === 'string' ? row.label.trim().slice(0, 60) : '';
    if (!VALUE_RE.test(value) || !label || seen.has(value)) continue;
    seen.add(value);
    out.push({ value, label });
    if (out.length >= MAX_OPTIONS) break;
  }
  return out.length ? out : null;
}

/** The body to send, or null when `source` is not an option or Other came without words. */
export function answerFor(source, other, options = OPTIONS) {
  if (!options.some((option) => option.value === source)) return null;
  if (source !== 'other') return { source };
  const detail = cleanOther(other);
  return detail ? { source, detail } : null;
}

function store() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function readJson(key) {
  try {
    const raw = store()?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  try {
    store()?.setItem(key, JSON.stringify(value));
  } catch {
    /* storage is blocked: the question then shows once per page view */
  }
}

function fresh(memory, ms, now = Date.now()) {
  const at = Number(memory?.at);
  return Boolean(memory) && Number.isFinite(at) && now - at >= 0 && now - at <= ms;
}

/** True once the question has been shown for this invoice in this browser. */
export function wasAsked(invoiceNumber) {
  if (!invoiceNumber) return false;
  return readJson(`${ASKED}${invoiceNumber}`) !== null;
}

/** `state` is `shown` when the card first draws and `answered` once the answer is saved. */
export function markAsked(invoiceNumber, state = 'shown') {
  if (!invoiceNumber) return;
  const known = readJson(`${ASKED}${invoiceNumber}`);
  if (known?.state === 'answered') return;
  writeJson(`${ASKED}${invoiceNumber}`, { at: Date.now(), state });
}

/** A time from the API: ISO text, with or without a zone (a bare one is UTC). */
function parseTime(value) {
  if (typeof value !== 'string' || !value) return NaN;
  return Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/.test(value) ? value : `${value}Z`);
}

/**
 * Whether this browser is the buyer's own: it placed the order or showed the
 * invoice unpaid (so the tag memory has it), or the invoice was made or paid
 * in the last hour. An invoice opened later from an email, or in another
 * browser, is not asked about.
 */
export function isOwnOrder({ invoiceId, invoiceNumber, paidAt, createdAt, now = Date.now() } = {}) {
  if (invoiceId !== undefined && invoiceId !== null && invoiceId !== '' && fresh(readJson(`${ORDER_MEMORY}${invoiceId}`), MEMORY_MS, now)) return true;
  if (invoiceNumber && fresh(readJson(`${PAYING}${invoiceNumber}`), MEMORY_MS, now)) return true;
  const at = parseTime(paidAt || createdAt);
  return Number.isFinite(at) && now - at <= RECENT_MS && at - now <= 5 * 60 * 1000;
}

/** Called with the answer of a free order, before the page moves on. */
export function rememberFreeOrder(placed, uuid) {
  const invoiceId = placed?.invoice_id ?? placed?.invoice?.id;
  const invoiceNumber = placed?.invoice_number ?? placed?.invoice?.invoice_number;
  if (invoiceId === undefined || invoiceId === null || !invoiceNumber) return;
  const note = { at: Date.now(), invoice_id: invoiceId, invoice_number: String(invoiceNumber) };
  const serviceId = placed?.service_id ?? placed?.service?.id;
  if (serviceId !== undefined && serviceId !== null) writeJson(`${FREE_SERVICE}${serviceId}`, note);
  if (uuid) writeJson(`${FREE_SERVER}${uuid}`, note);
}

function freeNotes() {
  const keys = [];
  try {
    const ls = store();
    for (let i = 0; ls && i < ls.length; i += 1) {
      const key = ls.key(i);
      if (key && key.startsWith(FREE_SERVICE)) keys.push(key);
    }
  } catch {
    return [];
  }
  return keys.map((key) => readJson(key));
}

/**
 * The free order this browser placed in the last day and has not been asked
 * about: `{ invoiceId, invoiceNumber }`, or null. With a service id or a server
 * uuid it answers for that server only; with neither, for the newest order.
 */
export function pendingFreeOrder({ serviceId, uuid } = {}) {
  const named = (serviceId !== undefined && serviceId !== null) || Boolean(uuid);
  let notes = [];
  if (serviceId !== undefined && serviceId !== null) notes.push(readJson(`${FREE_SERVICE}${serviceId}`));
  if (uuid) notes.push(readJson(`${FREE_SERVER}${uuid}`));
  if (!named) notes = freeNotes();
  const now = Date.now();
  const live = notes
    .filter((note) => note && fresh(note, FREE_ORDER_MS, now) && note.invoice_number && !wasAsked(note.invoice_number))
    .sort((a, b) => b.at - a.at);
  return live.length ? { invoiceId: live[0].invoice_id, invoiceNumber: live[0].invoice_number } : null;
}

export function questionPath(invoiceId) {
  return `storefront/orders/${encodeURIComponent(invoiceId)}/heard-about`;
}

/**
 * Asks whether the order has an answer and which options to offer. `ask` with
 * the built in list covers a read that failed for a reason that passes
 * (offline, busy, an older API); `none` covers an invoice that cannot be
 * answered (not the buyer's, no order behind it) or one that already has an answer.
 */
export async function loadQuestion(api, invoiceId) {
  let out;
  try {
    out = await api.get(questionPath(invoiceId));
  } catch (err) {
    return NO_QUESTION.has(Number(err?.status)) ? { state: 'none', options: OPTIONS } : { state: 'ask', options: OPTIONS };
  }
  if (out && typeof out === 'object' && out.answered === true) return { state: 'none', options: OPTIONS };
  return { state: 'ask', options: readOptions(out?.options) || OPTIONS };
}

/** Saves an answer. Rejects when the API refuses it or cannot be reached; `saved` is false when an earlier answer stands. */
export async function saveAnswer(api, invoiceId, answer) {
  const out = await api.post(questionPath(invoiceId), answer);
  return { saved: out?.saved !== false };
}
