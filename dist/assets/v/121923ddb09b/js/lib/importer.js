/**
 * Helpers for the Server Importer tab.
 *
 * Field names match the Coritan import API (`type`, `remote_host`, …).
 * Presentation only. The page owns fetching and polling.
 */

export const PROTOCOLS = ['sftp', 'ftp'];
export const DEFAULT_PORTS = { sftp: '22', ftp: '21' };
export const POLL_MS = 1500;
/** The pace a poll slows to while the API cannot be reached. */
export const MAX_POLL_MS = 8000;
/** Failed polls in a row before the panel says it cannot reach the server. */
export const OFFLINE_AFTER = 3;

export function defaultPort(type) {
  return type === 'ftp' ? DEFAULT_PORTS.ftp : DEFAULT_PORTS.sftp;
}

const UNSUPPORTED_SCHEME = /^(ftps|ftpes):\/\//i;

export function normalizeHost(value) {
  let host = String(value || '').trim();
  // The API refuses these with a sentence that says what to use instead, so
  // they go through as typed rather than as a host that was never meant.
  if (UNSUPPORTED_SCHEME.test(host)) return host;
  host = host.replace(/^(sftp|ftp|ssh):\/\//i, '');
  host = host.split('/')[0];
  return host.replace(/\/+$/, '');
}

export function buildPayload({
  type,
  remoteHost,
  remotePort,
  username,
  password,
  basePath,
  truncate,
  confirmServerName,
  hostKeyFingerprint,
  skipExisting,
}) {
  const payload = {
    type: type === 'ftp' ? 'ftp' : 'sftp',
    remote_host: normalizeHost(remoteHost),
    username: String(username || '').trim(),
    password: String(password || ''),
    base_path: String(basePath || '').trim() || '/',
  };
  const port = String(remotePort || '').trim();
  if (port) payload.remote_port = parseInt(port, 10);
  if (truncate !== undefined) payload.truncate = Boolean(truncate);
  // The API asks for the server's name only for a wipe, and ignores it otherwise.
  if (payload.truncate) payload.confirm_server_name = String(confirmServerName || '').trim();
  // The key the customer saw after a test. The API then refuses any other key.
  const fingerprint = String(hostKeyFingerprint || '').trim();
  if (fingerprint) payload.host_key_fingerprint = fingerprint;
  // A wipe empties the server first, so there is nothing to skip; the API ignores it too.
  if (skipExisting && !payload.truncate) payload.skip_existing = true;
  return payload;
}

export function canSubmit({ remoteHost, username, password }) {
  return Boolean(String(remoteHost || '').trim() && String(username || '').trim() && password);
}

export const ACTIVE_STATUSES = ['pending', 'in_progress', 'cancelling'];
export const TERMINAL_STATUSES = ['completed', 'failed', 'cancelled'];
export const MAX_POLL_MISSES = 15;

export function isActiveStatus(status) {
  return ACTIVE_STATUSES.includes(status);
}

export function isTerminalStatus(status) {
  return TERMINAL_STATUSES.includes(status);
}

export function isAuthError(err) {
  return Boolean(err && (err.status === 401 || err.status === 403));
}

export function isConflict(err) {
  return Boolean(err && err.status === 409);
}

export function conflictImportId(err) {
  const detail = err && err.detail;
  if (detail && typeof detail === 'object' && detail.import_id) {
    return String(detail.import_id);
  }
  return '';
}

export function unwrapCurrent(raw) {
  if (!raw || typeof raw !== 'object') return null;
  if (raw.import && typeof raw.import === 'object') return raw.import;
  if (raw.import_id || raw.status) return raw;
  return null;
}

/** True for a failed poll that says nothing about the import: no answer, or a server error. */
export function isTransientError(err) {
  if (!err || isAuthError(err)) return false;
  return err.status !== 404;
}

/** How long to wait before the next poll after `failures` failed ones in a row. */
export function nextPollDelay(failures) {
  if (!(failures >= OFFLINE_AFTER)) return POLL_MS;
  return Math.min(POLL_MS * 2 ** (failures - OFFLINE_AFTER + 1), MAX_POLL_MS);
}

export function shouldKeepPolling(err) {
  if (!err) return true;
  if (isAuthError(err)) return false;
  return true;
}

export function progressPercent(done, total) {
  const transferred = Number(done);
  const all = Number(total);
  if (!Number.isFinite(transferred) || !Number.isFinite(all) || all <= 0) return 0;
  return Math.round((transferred / all) * 100);
}

/** The key an SFTP host showed, or null: FTP has none, and a failed test shows none. */
export function presentHostKey(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const algorithm = String(raw.algorithm || '').trim();
  const fingerprint = String(raw.fingerprint || '').trim();
  if (!fingerprint) return null;
  return { algorithm, fingerprint };
}

export function presentTest(raw) {
  const row = raw && typeof raw === 'object' ? raw : {};
  const success = Boolean(row.success);
  return {
    success,
    files: Number(row.files) || 0,
    directories: Number(row.directories) || 0,
    message: row.message ? String(row.message) : '',
    hostKey: success ? presentHostKey(row.host_key) : null,
  };
}

export function presentStatus(raw) {
  const row = raw && typeof raw === 'object' ? raw : {};
  const errors = Array.isArray(row.errors)
    ? row.errors
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          file: String(item.file || ''),
          error: String(item.error || ''),
        }))
    : [];
  const skipped = Array.isArray(row.skipped)
    ? row.skipped
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          file: String(item.file || ''),
          reason: String(item.reason || ''),
        }))
    : [];
  return {
    import_id: row.import_id ? String(row.import_id) : '',
    status: String(row.status || ''),
    files_transferred: Number(row.files_transferred) || 0,
    total_files: Number(row.total_files) || 0,
    bytes_transferred: Number(row.bytes_transferred) || 0,
    total_bytes: Number(row.total_bytes) || 0,
    current_file: row.current_file ? String(row.current_file) : '',
    cancel_requested: Boolean(row.cancel_requested),
    stopped_server: Boolean(row.stopped_server),
    errors,
    skipped,
  };
}

/** Split a finished import's errors into the one reason it failed and the per-file rows. */
export function splitErrors(status, errors) {
  if (status !== 'failed') return { reasons: [], files: errors };
  return {
    reasons: errors.filter((row) => !row.file).map((row) => row.error).filter(Boolean),
    files: errors.filter((row) => row.file),
  };
}

export function resultKind(status, errorCount) {
  if (status === 'completed' && errorCount === 0) return 'ok';
  if (status === 'completed') return 'warn';
  if (status === 'cancelled') return 'muted';
  return 'err';
}
