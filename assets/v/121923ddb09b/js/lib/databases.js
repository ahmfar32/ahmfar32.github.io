/**
 * Shape helpers for the Databases tab.
 *
 * The org portal lists a flat `host` string (admin and Minehost read it that
 * way). The live panel paints a nested `{ address, port }` plus
 * `connections_from`. Normalize here so shared list payloads stay untouched.
 */
import { hostPort } from './format.js';

const UNSETTLED = new Set(['provisioning', 'deleting', 'rotating']);

const PERM_FOR_CAP = {
  database_create: 'database.create',
  // Its own key on the API, not a synonym for reading the list.
  database_view_password: 'database.view_password',
  database_update: 'database.update',
  database_delete: 'database.delete',
};

export function presentDatabase(row) {
  if (!row || typeof row !== 'object') return null;
  const nested = row.host && typeof row.host === 'object' ? row.host : null;
  const address = String(
    (nested && (nested.address || nested.host))
      || (typeof row.host === 'string' ? row.host : '')
      || row.host_address
      || '',
  );
  const port = Number((nested && nested.port) || row.port || 3306) || 3306;
  const status = String(row.status || 'ready').toLowerCase();
  return {
    id: row.id,
    uuid: row.uuid,
    name: row.name || row.database_name || row.db_name || '',
    username: row.username || '',
    host: { address, port },
    connections_from: row.connections_from || row.remote || '%',
    max_connections: Number(row.max_connections ?? 0) || 0,
    status,
    status_message: row.status_message || '',
    last_error: row.last_error || '',
    busy: Boolean(row.busy) || UNSETTLED.has(status),
    colocated: row.colocated,
    uri: row.uri || '',
    jdbc: row.jdbc || '',
    password: row.password || '',
  };
}

export function asDatabaseList(data) {
  const raw = Array.isArray(data)
    ? data
    : Array.isArray(data?.data)
      ? data.data
      : Array.isArray(data?.items)
        ? data.items
        : [];
  return raw.map(presentDatabase).filter(Boolean);
}

export function isUnsettled(row) {
  const db = presentDatabase(row) || row;
  return UNSETTLED.has(String(db?.status || '').toLowerCase());
}

export function connectionString(row) {
  const db = presentDatabase(row);
  if (!db) return '';
  const secret = db.password || '[password]';
  return `mysql://${db.username}:${secret}@${hostPort(db.host.address, db.host.port)}/${db.name}`;
}

export function hostLabel(row) {
  const db = presentDatabase(row);
  if (!db) return '';
  return hostPort(db.host.address, db.host.port);
}

export function sanitizeDatabaseName(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 48);
}

function entitlementDenied(server, feature) {
  const list = Array.isArray(server?.entitlements) ? server.entitlements : [];
  const ent = list.find((e) => e.feature === feature);
  return Boolean(ent && ent.allowed === false);
}

function permissionDenied(server, cap) {
  if (server?.is_owner !== false) return false;
  const perms = Array.isArray(server?.permissions) ? server.permissions : null;
  if (!perms) return false;
  if (perms.includes('*')) return false;
  const needed = PERM_FOR_CAP[cap];
  return Boolean(needed && !perms.includes(needed));
}

/**
 * Live treats a missing capability as allowed (`!== false`). Entitlements
 * are the org-portal equivalent of a denied feature. Subusers carry
 * `permissions`, not `capabilities`.
 */
export function canDatabase(server, cap, entitlementFeature = 'databases') {
  if (entitlementDenied(server, entitlementFeature)) return false;
  if (permissionDenied(server, cap)) return false;
  if (server?.capabilities?.[cap] === false) return false;
  return true;
}

export function canCreateDatabase(server) {
  return canDatabase(server, 'database_create');
}

export function canViewConnection(server) {
  return canDatabase(server, 'database_view_password');
}

export function canRotateDatabase(server) {
  return canDatabase(server, 'database_update');
}

/**
 * The SQL editor connects as the database's own user, which amounts to using
 * the password on your behalf. So it opens for exactly the people who may
 * reveal the password.
 */
export function canQueryDatabase(server) {
  return canDatabase(server, 'database_view_password');
}

export function canDeleteDatabase(server) {
  return canDatabase(server, 'database_delete');
}

export function createIdempotencyKey(uuid, suffix) {
  const key = `mcsh-appdb-idem:${uuid}:${suffix || ''}`;
  try {
    const existing = sessionStorage.getItem(key);
    if (existing) return existing;
    const next = (crypto.randomUUID && crypto.randomUUID()) || `${Date.now()}-${Math.random()}`;
    sessionStorage.setItem(key, next);
    return next;
  } catch {
    return `${Date.now()}-${Math.random()}`;
  }
}

export function clearIdempotencyKey(uuid, suffix) {
  try { sessionStorage.removeItem(`mcsh-appdb-idem:${uuid}:${suffix || ''}`); } catch { /* ignore */ }
}
