/**
 * Invoice helpers for the Mightycraft account area.
 *
 * Live Mightycraft invoices speak cents (`total_cents`) and a four-way status
 * (paid / unpaid / cancelled / refunded). Coritan's org portal speaks dollars
 * (`total`) and adds `overdue` and `draft`. These functions are the only place
 * that translation happens, so a row and the detail page cannot disagree about
 * whether something is outstanding.
 */

import { money, parseDate } from './format.js';

const UNPAID = new Set(['unpaid', 'overdue', 'open', 'pending']);
//: Closed by cancellation. `void` is a legacy spelling of `cancelled` that two
//: org paths used to write; an unmapped status falls through to "unpaid" below,
//: so a cancelled invoice was showing here as one the customer still owed.
const CANCELLED = new Set(['cancelled', 'canceled', 'void']);

export function asList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

/** Live's `n()`: `Invoice.Unpaid` and `unpaid` both become `unpaid`. */
export function invoiceStatus(invoice) {
  const raw = String(invoice?.status || '');
  const leaf = raw.includes('.') ? raw.split('.').pop() : raw;
  const status = leaf.toLowerCase();
  if (status === 'paid') return 'paid';
  if (CANCELLED.has(status)) return 'cancelled';
  if (status === 'refunded') return 'refunded';
  if (UNPAID.has(status)) return 'unpaid';
  return status || 'unpaid';
}

export function isUnpaidInvoice(invoice) {
  return invoiceStatus(invoice) === 'unpaid';
}

function dollars(value, cents) {
  if (value != null && value !== '') {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  if (cents != null && cents !== '') {
    const n = Number(cents);
    if (Number.isFinite(n)) return n / 100;
  }
  return 0;
}

export function invoiceAmount(invoice) {
  return dollars(invoice?.total ?? invoice?.amount, invoice?.total_cents);
}

/** What is still owed: the remaining amount when the API sends it, otherwise the total. */
export function invoiceAmountDue(invoice) {
  if (invoice?.amount_remaining != null && invoice.amount_remaining !== '') {
    const n = Number(invoice.amount_remaining);
    if (Number.isFinite(n)) return n;
  }
  return invoiceAmount(invoice);
}

export function invoiceSubtotal(invoice) {
  return dollars(invoice?.subtotal, invoice?.subtotal_cents);
}

export function invoiceTax(invoice) {
  return dollars(invoice?.tax, invoice?.tax_cents);
}

export function invoiceNumber(invoice) {
  if (invoice?.invoice_number) return String(invoice.invoice_number);
  if (invoice?.id != null) return String(invoice.id);
  return '';
}

/** Live's `subscription_id`; Coritan puts the service on the line item. */
export function invoiceServiceId(invoice) {
  if (invoice?.subscription_id != null) return invoice.subscription_id;
  const items = invoice?.items || invoice?.lines || [];
  const hit = items.find((item) => item && item.org_service_id != null);
  return hit ? hit.org_service_id : null;
}

export function invoiceItems(invoice) {
  const items = invoice?.items || invoice?.lines || [];
  return Array.isArray(items) ? items : [];
}

export function pendingUpgrade(invoice) {
  if (!invoice?.notes) return null;
  try {
    const parsed = JSON.parse(invoice.notes);
    const meta = Array.isArray(parsed) ? parsed[0] : parsed;
    return meta && meta.is_pending_upgrade ? meta : null;
  } catch {
    return null;
  }
}

export function notesAreJson(notes) {
  if (!notes) return false;
  try {
    JSON.parse(notes);
    return true;
  } catch {
    return false;
  }
}

export function isDuePast(invoice) {
  if (!isUnpaidInvoice(invoice) || !invoice?.due_date) return false;
  const date = parseDate(invoice.due_date);
  return Boolean(date && date.getTime() < Date.now());
}

export function creditUsd(credit) {
  if (!credit) return 0;
  const n = Number(
    credit.balance ?? credit.balance_usd ?? credit.balances?.usd?.amount ?? 0,
  );
  return Number.isFinite(n) ? n : 0;
}

/** The wallet's currency, from its own answer: dollars, never what the customer is billed in. */
export function creditCurrency(credit) {
  return String(credit?.credit_currency || credit?.currency || 'USD').toUpperCase();
}

export function creditDisplay(credit) {
  return money(creditUsd(credit), creditCurrency(credit));
}

/**
 * What the wallet pays of `invoice`, in the invoice's currency, as the API
 * quotes it (`credit_covers`). An older answer without the quote is read only
 * when the invoice is in the wallet's currency; otherwise this is null, and
 * nothing may claim the credit covers the invoice.
 */
export function creditCovers(invoice, credit) {
  if (invoice?.credit_covers != null && invoice.credit_covers !== '') {
    const n = Number(invoice.credit_covers);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  if (String(invoice?.currency || 'USD').toUpperCase() !== creditCurrency(credit)) return null;
  return Math.min(creditUsd(credit), invoiceAmountDue(invoice));
}

const DAY_MS = 86400000;

function number(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** The invoice's own currency code, upper case. */
export function invoiceCurrency(invoice) {
  return String(invoice?.currency || 'USD').toUpperCase();
}

/** What has been paid against the invoice so far, in its currency. */
export function invoicePaidSoFar(invoice) {
  return number(invoice?.amount_paid);
}

/** What the invoice's discount lines take off (`discount`), and the code that gave it (`coupon`), or null. */
export function invoiceDiscount(invoice) {
  const amount = Math.abs(number(invoice?.discount));
  return amount > 0 ? { amount, code: invoice?.coupon || '' } : null;
}

/** A line's text without the old catalogue's "0GB " prefix and " Server" suffix. */
export function cleanLine(text) {
  return String(text || '').replace(/^0GB\s+/, '').replace(/\s+Server$/i, '').trim();
}

/**
 * What the invoice is for, in a few words: the product of its first line that
 * names one, else that line's description. `more` counts the other lines; a
 * discount line is not something bought, so it is not one of them.
 */
export function invoiceSummary(invoice) {
  const items = invoiceItems(invoice).filter((item) => item?.item_type !== 'discount');
  const named = items.find((item) => item && item.product_name);
  const first = items[0];
  const title = cleanLine(named?.product_name || first?.description || '');
  return { title, more: Math.max(0, items.length - 1) };
}

/**
 * Where an invoice stands, for the words beside its dates:
 * `processing` (a payment is on its way), `overdue` (`days` late, at least 1),
 * `today` (due within a day), `soon` (due in `days`, three or fewer), `open`
 * (due later, or with no date), or the closed states `paid`, `refunded` and
 * `cancelled`.
 */
export function dueState(invoice, now = Date.now()) {
  const status = invoiceStatus(invoice);
  if (status !== 'unpaid') return { kind: status, days: null };
  if (invoice?.payment_processing) return { kind: 'processing', days: null };
  const due = parseDate(invoice?.due_date);
  if (!due) return { kind: 'open', days: null };
  const left = due.getTime() - now;
  if (left < 0) return { kind: 'overdue', days: Math.max(1, Math.ceil(-left / DAY_MS)) };
  if (left < DAY_MS) return { kind: 'today', days: 0 };
  const days = Math.ceil(left / DAY_MS);
  return { kind: days <= 3 ? 'soon' : 'open', days };
}

/** The unpaid invoice to pay first: the one whose due date came, or comes, soonest. */
export function mostUrgent(invoices) {
  const open = (invoices || []).filter(isUnpaidInvoice);
  if (!open.length) return null;
  const at = (inv) => parseDate(inv.due_date)?.getTime() ?? Number.MAX_SAFE_INTEGER;
  return open.reduce((best, inv) => (at(inv) < at(best) ? inv : best), open[0]);
}

/** The year an invoice was issued in, in the visitor's time zone, or null. */
export function invoiceYear(invoice) {
  const date = parseDate(invoice?.created_at);
  return date ? date.getFullYear() : null;
}

/** Every year the list has an invoice in, newest first. */
export function invoiceYears(invoices) {
  const years = new Set();
  for (const inv of invoices || []) {
    const year = invoiceYear(inv);
    if (year) years.add(year);
  }
  return [...years].sort((a, b) => b - a);
}

/** Whether `text` finds the invoice: its number, a line, a product or the coupon, ignoring case. */
export function matchesSearch(invoice, text) {
  const needle = String(text || '').trim().toLowerCase();
  if (!needle) return true;
  const hay = [invoiceNumber(invoice), invoice?.coupon];
  for (const item of invoiceItems(invoice)) hay.push(item?.description, item?.product_name);
  return hay.some((value) => value && String(value).toLowerCase().includes(needle));
}

/** The list filters a page keeps in its address, with their empty values. */
export const LIST_FILTERS = Object.freeze({ status: 'all', q: '', year: '', page: 1 });
export const LIST_STATUSES = Object.freeze(['all', 'unpaid', 'paid', 'refunded', 'cancelled']);

/** The filters `search` (a query string) holds; a status the list does not know reads as all. */
export function readListFilters(search) {
  const query = new URLSearchParams(search || '');
  const status = query.get('status') || LIST_FILTERS.status;
  const year = query.get('year') || '';
  const page = Number.parseInt(query.get('page') || '1', 10);
  return {
    status: LIST_STATUSES.includes(status) ? status : LIST_FILTERS.status,
    q: (query.get('q') || '').slice(0, 100),
    year: /^\d{4}$/.test(year) ? year : '',
    page: Number.isFinite(page) && page > 0 ? page : 1,
  };
}

/** `search` with the filters written in; a filter at its empty value leaves the query. */
export function writeListFilters(search, filters) {
  const query = new URLSearchParams(search || '');
  for (const [key, empty] of Object.entries(LIST_FILTERS)) {
    const value = filters[key];
    if (value == null || value === '' || String(value) === String(empty)) query.delete(key);
    else query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : '';
}

/** The invoices the filters keep, in the order given. */
export function filterInvoices(invoices, { status = 'all', q = '', year = '' } = {}) {
  return (invoices || []).filter((inv) => {
    if (status !== 'all' && invoiceStatus(inv) !== status) return false;
    if (year && String(invoiceYear(inv)) !== String(year)) return false;
    return matchesSearch(inv, q);
  });
}

/**
 * Runs of invoices issued in the same month, in the order given: `{ key,
 * date, items, total }`. `total` adds the invoices' own amounts when they
 * share one currency, and is null when they do not.
 */
export function groupByMonth(invoices) {
  const groups = [];
  for (const inv of invoices || []) {
    const date = parseDate(inv?.created_at);
    const key = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}` : 'none';
    let group = groups[groups.length - 1];
    if (!group || group.key !== key) {
      group = { key, date, items: [], currency: invoiceCurrency(inv), total: 0 };
      groups.push(group);
    }
    group.items.push(inv);
    if (group.total != null && invoiceCurrency(inv) === group.currency) group.total += invoiceAmount(inv);
    else group.total = null;
  }
  return groups;
}

/**
 * How a payment row on an invoice was made: `credit` (from the wallet),
 * `refund`, `chargeback`, `paypal`, `crypto`, `card` (a card processor) or
 * `other`. The processor's own name never reaches the page.
 */
export function paymentKind(payment) {
  const type = String(payment?.transaction_type || '').toLowerCase();
  if (type === 'credit_deduct') return 'credit';
  if (type === 'refund' || payment?.is_refund) return 'refund';
  if (type === 'chargeback') return 'chargeback';
  if (type === 'credit_add') return 'credit_back';
  const gateway = String(payment?.gateway || '').toLowerCase().split(/[-_:]/)[0];
  if (gateway === 'paypal') return 'paypal';
  if (gateway === 'onchain' || gateway === 'crypto' || gateway === 'cryptocurrency') return 'crypto';
  if (gateway === 'stripe' || gateway === 'square' || gateway === 'oceanpayment') return 'card';
  return 'other';
}

/** Whether a payment row took money back from the customer's side (a refund, a chargeback, credit returned). */
export function isMoneyBack(payment) {
  const kind = paymentKind(payment);
  return kind === 'refund' || kind === 'chargeback' || kind === 'credit_back';
}

/** What went back on the invoice and when the last of it did: `{ amount, currency, at }`, or null. */
export function refundedOn(invoice) {
  const rows = (Array.isArray(invoice?.payments) ? invoice.payments : []).filter((p) => paymentKind(p) === 'refund');
  if (!rows.length) return null;
  const currency = String(rows[0].currency || invoiceCurrency(invoice)).toUpperCase();
  const amount = rows.reduce((sum, p) => sum + Math.abs(number(p.amount)), 0);
  return { amount, currency, at: rows[rows.length - 1].created_at };
}

/** The last payment that brought money in, across the list's invoices: `{ invoice, at }`, or null. */
export function lastPaid(invoices) {
  let best = null;
  for (const inv of invoices || []) {
    const status = invoiceStatus(inv);
    if (status !== 'paid' && status !== 'refunded') continue;
    const at = parseDate(inv.paid_at);
    if (at && (!best || at.getTime() > best.at.getTime())) best = { invoice: inv, at };
  }
  return best;
}

/**
 * Whether paying `invoice` starts what it is for rather than keeping it
 * running: every service on it is still waiting for its first payment
 * (`pending`). Null while the services are not known yet.
 */
export function startsService(invoice, services) {
  const ids = asList(invoice?.items).map((item) => item && item.org_service_id).filter((id) => id != null);
  if (!ids.length) return false;
  if (!Array.isArray(services)) return null;
  const byId = new Map(services.map((service) => [Number(service.id), service]));
  return ids.every((id) => byId.get(Number(id))?.status === 'pending');
}

/** Whether a saved card's expiry month has ended by `now`. A method without an expiry never expires. */
export function methodExpired(method, now = Date.now()) {
  const month = Number(method?.expires_month);
  const year = Number(method?.expires_year);
  if (!month || !year) return false;
  return now >= Date.UTC(year, month, 1);
}

/**
 * The saved payment method an invoice offers to pay with in one press: the
 * customer's default, else their first saved card, else their first method.
 * A card past its expiry is never offered. Null when nothing is left.
 */
export function pickSavedMethod(methods, now = Date.now()) {
  const list = asList(methods).filter((m) => m && m.id != null && !methodExpired(m, now));
  if (!list.length) return null;
  return list.find((m) => m.is_default)
    || list.find((m) => String(m.method_type || 'card') === 'card')
    || list[0];
}

/** `08/28` for a saved card's expiry, or empty when the method has none. */
export function methodExpiry(method) {
  const month = Number(method?.expires_month);
  const year = Number(method?.expires_year);
  if (!month || !year) return '';
  return `${String(month).padStart(2, '0')}/${String(year % 100).padStart(2, '0')}`;
}

/** One CSV field: quoted when it holds a comma, a quote or a line break, and never read as a formula. */
function csvField(value) {
  let text = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text) && !/^-?\d+(\.\d+)?$/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** `rows` (arrays of cells) as CSV text, the header row first, lines ending in CRLF. */
export function toCsv(header, rows) {
  return [header, ...rows].map((row) => row.map(csvField).join(',')).join('\r\n');
}
