/**
 * Org-portal mail API for the client area (Mail Hosting + SMTP Relay).
 * Paths are relative; api.js prefixes the org slug.
 */
import { api } from '../api.js';
import { formatPrimary } from './display-currency.js';
import { dateTime, parseDate } from './format.js';
import { isolateLtr } from './i18n.js';

function q(params) {
  const sp = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== '' && v != null && v !== false) sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

export const mailApi = {
  services: () => api.get('portal/mail/services'),
  summary: (id) => api.get(`portal/mail/${id}`),
  domains: (id) => api.get(`portal/mail/${id}/domains`),
  addDomain: (id, domain) => api.post(`portal/mail/${id}/domains`, { domain }),
  domainRecords: (id, domainId) => api.get(`portal/mail/${id}/domains/${domainId}/records`),
  verifyDomain: (id, domainId) => api.post(`portal/mail/${id}/domains/${domainId}/verify`),
  removeDomain: (id, domainId) => api.delete(`portal/mail/${id}/domains/${domainId}`),
  mailboxes: (id) => api.get(`portal/mail/${id}/mailboxes`),
  createMailbox: (id, body) => api.post(`portal/mail/${id}/mailboxes`, body),
  resetPassword: (id, accountId) => api.post(`portal/mail/${id}/mailboxes/${accountId}/password`, { password: null }),
  deleteMailbox: (id, accountId) => api.delete(`portal/mail/${id}/mailboxes/${accountId}`),
  aliases: (id) => api.get(`portal/mail/${id}/aliases`),
  createAlias: (id, body) => api.post(`portal/mail/${id}/aliases`, body),
  deleteAlias: (id, accountId) => api.delete(`portal/mail/${id}/aliases/${accountId}`),
  credentials: (id) => api.get(`portal/mail/${id}/credentials`),
  createCredential: (id, body) => api.post(`portal/mail/${id}/credentials`, body),
  rotateCredential: (id, accountId) => api.post(`portal/mail/${id}/credentials/${accountId}/rotate`),
  deleteCredential: (id, accountId) => api.delete(`portal/mail/${id}/credentials/${accountId}`),
  apiKeys: (id) => api.get(`portal/mail/${id}/api-keys`),
  createApiKey: (id, label) => api.post(`portal/mail/${id}/api-keys`, { label }),
  revokeApiKey: (id, keyId) => api.delete(`portal/mail/${id}/api-keys/${keyId}`),
  suppressions: (id) => api.get(`portal/mail/${id}/suppressions`),
  addSuppression: (id, address) => api.post(`portal/mail/${id}/suppressions`, { address }),
  removeSuppression: (id, sid) => api.delete(`portal/mail/${id}/suppressions/${sid}`),
  webhooks: (id) => api.get(`portal/mail/${id}/webhooks`),
  createWebhook: (id, body) => api.post(`portal/mail/${id}/webhooks`, body),
  deleteWebhook: (id, wid) => api.delete(`portal/mail/${id}/webhooks/${wid}`),
  events: (id, params) => api.get(`portal/mail/${id}/events${q(params)}`),
  usage: (id, days = 30) => api.get(`portal/mail/${id}/usage${q({ days })}`),
  reputation: (id) => api.get(`portal/mail/${id}/reputation`),
  setDmarc: (id, domainId, body) => api.patch(`portal/mail/${id}/domains/${domainId}/dmarc`, body),
  setCategory: (id, defaultCategory) => api.patch(`portal/mail/${id}/category`, { default_category: defaultCategory }),
  appPasswords: (id, accountId) => api.get(`portal/mail/${id}/mailboxes/${accountId}/app-passwords`),
  createAppPassword: (id, accountId, label) => api.post(`portal/mail/${id}/mailboxes/${accountId}/app-passwords`, { label }),
  deleteAppPassword: (id, accountId, credentialId) => api.delete(`portal/mail/${id}/mailboxes/${accountId}/app-passwords/${credentialId}`),
  enableTotp: (id, accountId) => api.post(`portal/mail/${id}/mailboxes/${accountId}/totp`, {}),
  disableTotp: (id, accountId) => api.delete(`portal/mail/${id}/mailboxes/${accountId}/totp`),
  webmailSessions: (id, accountId) => api.get(`portal/mail/${id}/mailboxes/${accountId}/sessions`),
  endWebmailSession: (id, accountId, sessionId) => api.delete(`portal/mail/${id}/mailboxes/${accountId}/sessions/${sessionId}`),
  endWebmailSessions: (id, accountId) => api.delete(`portal/mail/${id}/mailboxes/${accountId}/sessions`),
  imports: (id, accountId) => api.get(`portal/mail/${id}/mailboxes/${accountId}/imports`),
  startImport: (id, accountId, body) => api.post(`portal/mail/${id}/mailboxes/${accountId}/imports`, body),
  uploadImport: (id, accountId, form, onProgress) => api.uploadWithProgress(`portal/mail/${id}/mailboxes/${accountId}/imports/upload`, form, { onProgress }),
  steerImport: (id, accountId, importId, action) => api.post(`portal/mail/${id}/mailboxes/${accountId}/imports/${importId}/${action}`, {}),
  signInImport: (id, accountId, body) => api.post(`portal/mail/${id}/mailboxes/${accountId}/imports/oauth`, body),
  discoverMigration: (id, body) => api.post(`portal/mail/${id}/migrations/cpanel/discover`, body),
  startMigration: (id, body) => api.post(`portal/mail/${id}/migrations/cpanel`, body),
  migrations: (id) => api.get(`portal/mail/${id}/migrations`),
  migration: (id, migrationId) => api.get(`portal/mail/${id}/migrations/${migrationId}`),
  syncMigration: (id, migrationId) => api.post(`portal/mail/${id}/migrations/${migrationId}/sync`, {}),
  finishMigration: (id, migrationId) => api.post(`portal/mail/${id}/migrations/${migrationId}/finish`, {}),
  planOptions: (orgServiceId) => api.get(`portal/services/${orgServiceId}/plans`),
  changePlan: (orgServiceId, orgPricingId, idempotencyKey) => api.post(`portal/services/${orgServiceId}/change-plan`, { org_pricing_id: Number(orgPricingId) }, { idempotencyKey }),
  requestLimitIncrease: (id, body) => api.post(`portal/mail/${id}/limits/increase-request`, body),
};

function productMeta(p) {
  return p?.metadata || p?.metadata_ || {};
}

export function isMailProduct(p) {
  const mod = String(p?.module_name || productMeta(p).module_name || '').toLowerCase();
  const cat = String(productMeta(p).storefront_category || '').toLowerCase();
  return mod === 'mail' || mod === 'smtp_relay' || cat === 'email';
}

/** The monthly dedicated-IP add-on: a relay-module product that attaches to a relay, never a plan card. */
export function isRelayAddon(p) {
  const m = productMeta(p);
  const cfg = p?.config_schema && typeof p.config_schema === 'object' ? p.config_schema : {};
  return Boolean(m.addon || cfg.addon || String(m.product_kind || '').endsWith('_addon'));
}

export function isRelayProduct(p) {
  const mod = String(p?.module_name || productMeta(p).module_name || '').toLowerCase();
  const kind = String(productMeta(p).product_kind || '').toLowerCase();
  return (mod === 'smtp_relay' || kind === 'smtp_relay') && !isRelayAddon(p);
}

function plainT(_key, opts) {
  return String(opts.defaultValue).replace(/\{\{(\w+)\}\}/g, (_, k) => (opts[k] == null ? '' : String(opts[k])));
}

/** What the relay's dedicated-IP add-on costs a month in dollars. The order reads the real row. */
export const DEDICATED_IP_USD = 50;

/** A relay plan as the customer should read it; `t` translates the fixed phrases. */
export function relayPlanFacts(p, t = plainT) {
  const m = productMeta(p);
  const n = (v) => Number(v || 0).toLocaleString();
  const parts = [];
  if (m.monthly_messages) parts.push(t('mail.facts.perMonth', { defaultValue: '{{n}} emails a month', n: n(m.monthly_messages) }));
  if (Number(m.price_per_thousand) > 0) parts.push(t('mail.facts.perThousand', { defaultValue: '{{price}} per 1,000', price: formatPrimary(Number(m.price_per_thousand)) }));
  parts.push(Number(m.quota_buffer_pct) > 0
    ? t('mail.facts.buffer', { defaultValue: '{{pct}}% buffer over the allowance', pct: m.quota_buffer_pct })
    : t('mail.facts.hardStop', { defaultValue: 'Stops at the allowance' }));
  parts.push(Number(m.domains) > 0
    ? t('mail.facts.domains', { defaultValue: '{{n}} sending domain(s)', n: n(m.domains) })
    : t('mail.facts.unlimitedDomains', { defaultValue: 'Unlimited sending domains and credentials' }));
  if (Number(m.dedicated_ips) > 0) parts.push(t('mail.facts.dedicatedIncluded', { defaultValue: '{{n}} dedicated IP(s) included, warmed up for you', n: m.dedicated_ips }));
  else if (m.dedicated_ip_addon) parts.push(t('mail.facts.dedicatedAddon', { defaultValue: 'Dedicated IPs {{price}} a month each', price: formatPrimary(DEDICATED_IP_USD) }));
  else parts.push(t('mail.sharedPool', { defaultValue: 'Shared IP pool with automatic warm-up' }));
  return parts;
}

export function fmtBytes(n) {
  const v = Number(n || 0);
  if (v >= 1024 ** 3) return isolateLtr(`${(v / 1024 ** 3).toFixed(v >= 10 * 1024 ** 3 ? 0 : 1)} GB`);
  if (v >= 1024 ** 2) return isolateLtr(`${Math.round(v / 1024 ** 2)} MB`);
  return isolateLtr(`${v} B`);
}

/** When a waiting import goes on: the time alone on the same day, the date and time on another. */
export function nextTryTime(value) {
  const date = parseDate(value);
  if (!date) return '';
  return date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : dateTime(date);
}
