/**
 * Path and listing helpers for the MCServerHost file manager.
 *
 * Written here rather than imported from the admin or Minehost managers.
 * Those UIs are a different product, and sharing them is how the last Files
 * tab ended up a grey table.
 */
import { allows } from './subusers.js';
import { hostPort, parseDate } from './format.js';

export const SFTP_PORT = '2022';

export const RESTRICTED_NAMES = [
  'server.jar',
  'bedrock_server',
  'fabric-server-launch.jar',
  'bungeecord.jar',
  'velocity.jar',
  'pumpkin',
];

const EDITABLE_EXTS = new Set([
  'txt', 'log', 'md', 'markdown', 'json', 'jsonc', 'xml', 'yaml', 'yml', 'properties',
  'conf', 'config', 'cfg', 'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'css', 'scss', 'less',
  'html', 'htm', 'java', 'py', 'rb', 'go', 'rs', 'c', 'cpp', 'h', 'hpp', 'cs',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd', 'sql', 'toml', 'ini', 'env',
  'gitignore', 'dockerignore', 'editorconfig', 'dockerfile', 'makefile', 'gradle',
  'kt', 'kts', 'swift', 'php', 'pl', 'r', 'lua', 'vim', 'mcfunction', 'mcmeta', 'sk',
  'csv', 'svg', 'service', 'timer', 'nft', 'rules', 'pem', 'crt', 'pub',
]);

const TEXT_BASENAMES = new Set([
  'dockerfile', 'makefile', 'procfile', 'gemfile', 'rakefile',
  '.env', '.htaccess', '.gitignore', '.dockerignore', '.editorconfig',
  'eula', 'license', 'licence', 'readme', 'authors', 'changelog', 'copying',
  'notice', 'credits', 'contributors',
]);

const ARCHIVE_EXTS = ['zip', 'tar', 'gz', 'tgz', 'tar.gz', 'rar', '7z', 'bz2', 'xz'];

/** Full class tokens so the CSS check can see every tone. */
export const FILE_ICON_CLASS = {
  folder: 'mcsh-fm-icon mcsh-fm-icon--blue',
  orange: 'mcsh-fm-icon mcsh-fm-icon--orange',
  red: 'mcsh-fm-icon mcsh-fm-icon--red',
  yellow: 'mcsh-fm-icon mcsh-fm-icon--yellow',
  cyan: 'mcsh-fm-icon mcsh-fm-icon--cyan',
  sky: 'mcsh-fm-icon mcsh-fm-icon--sky',
  emerald: 'mcsh-fm-icon mcsh-fm-icon--emerald',
  green: 'mcsh-fm-icon mcsh-fm-icon--green',
  gray: 'mcsh-fm-icon mcsh-fm-icon--gray',
  amber: 'mcsh-fm-icon mcsh-fm-icon--amber',
  pink: 'mcsh-fm-icon mcsh-fm-icon--pink',
  teal: 'mcsh-fm-icon mcsh-fm-icon--teal',
  silver: 'mcsh-fm-icon mcsh-fm-icon--silver',
};

export function normalizePath(path) {
  if (!path || path === '/') return '/';
  const parts = String(path).split('/').filter((part) => part && part !== '.');
  const out = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.length ? `/${out.join('/')}` : '/';
}

export function joinPath(dir, name) {
  if (!name) return normalizePath(dir || '/');
  if (!dir || dir === '/') return normalizePath(`/${name}`);
  return normalizePath(`${String(dir).replace(/\/$/, '')}/${name}`);
}

export function parentPath(path) {
  const normalized = normalizePath(path);
  if (normalized === '/') return '/';
  const parts = normalized.split('/').filter(Boolean);
  parts.pop();
  return parts.length ? `/${parts.join('/')}` : '/';
}

export function pathFromDirParam(dir) {
  if (!dir) return '/';
  const trimmed = String(dir).replace(/^\/+/, '').replace(/\/+$/, '');
  return trimmed ? `/${trimmed}` : '/';
}

export function directoryHref(uuid, path) {
  const normalized = normalizePath(path);
  return normalized === '/'
    ? `/servers/${uuid}?tab=files`
    : `/servers/${uuid}/directory${normalized}`;
}

/**
 * The editor's address: the listing it was opened over, plus `?edit=<path>`
 * for a file or `?new=1` for one that does not exist yet.
 *
 * The editor is a place the customer can be, not a mode the listing is in, so
 * it gets a history entry of its own. Before it had one, Back changed the
 * address underneath the full-screen editor and left the editor exactly where
 * it was: the URL moved and the screen did not.
 */
export function editorHref(uuid, dir, target) {
  const base = directoryHref(uuid, dir);
  const joiner = base.includes('?') ? '&' : '?';
  if (target?.isNew) return `${base}${joiner}new=1`;
  const path = normalizePath(target?.path);
  if (path === '/') return base;
  // `URLSearchParams` would write the slashes as %2F; a path reads better as one.
  return `${base}${joiner}edit=${encodeURIComponent(path).replace(/%2F/g, '/')}`;
}

/** `{ path, isNew }` for the editor a search string opens, or `null`. */
export function editorTargetFromSearch(search) {
  const params = new URLSearchParams(String(search || '').replace(/^\?/, ''));
  if (params.get('new') === '1') return { path: '', isNew: true };
  const raw = params.get('edit');
  if (!raw) return null;
  const path = normalizePath(raw);
  if (path === '/') return null;
  return { path, isNew: false };
}

export function breadcrumbs(dir) {
  const parts = normalizePath(dir).split('/').filter(Boolean);
  const items = [{ label: '/', path: '/' }];
  let acc = '';
  for (const part of parts) {
    acc += `/${part}`;
    items.push({ label: part, path: acc });
  }
  return items;
}

export function extOf(name) {
  const base = String(name || '').split('/').pop() || '';
  const lower = base.toLowerCase();
  if (lower.endsWith('.tar.gz')) return 'tar.gz';
  const i = lower.lastIndexOf('.');
  if (i <= 0) return '';
  return lower.slice(i + 1);
}

export function unwrapEntry(entry) {
  if (!entry || typeof entry !== 'object') return entry;
  const attrs = entry.attributes;
  if (attrs && typeof attrs === 'object' && entry.name == null) return { ...attrs };
  return entry;
}

export function listingEntries(data) {
  const raw = Array.isArray(data)
    ? data
    : Array.isArray(data?.files)
      ? data.files
      : Array.isArray(data?.entries)
        ? data.entries
        : Array.isArray(data?.data)
          ? data.data
          : [];
  return raw.map(unwrapEntry).filter((row) => row && typeof row === 'object');
}

export function entryName(entry) {
  if (typeof entry === 'string') return entry;
  const row = unwrapEntry(entry) || {};
  return String(row.name || '');
}

export function isDirectory(entry) {
  if (!entry) return false;
  const row = unwrapEntry(entry) || {};
  if (row.directory === true) return true;
  if (row.file === false) return true;
  const mode = row.mode;
  if (typeof mode === 'string' && mode.startsWith('d')) return true;
  if (typeof mode === 'string' && mode.startsWith('-')) return false;
  if (row.is_file === false) return true;
  if (row.is_file === true) return false;
  const mime = String(row.mime || row.mimetype || row.mime_type || '').toLowerCase();
  return mime === 'inode/directory';
}

export function isArchive(name) {
  const lower = String(name || '').toLowerCase();
  return ARCHIVE_EXTS.some((ext) => lower.endsWith(`.${ext}`));
}

export function isEditable(entryOrName) {
  if (entryOrName == null) return false;
  const row = typeof entryOrName === 'string' ? { name: entryOrName } : unwrapEntry(entryOrName);
  if (!row || isDirectory(row)) return false;
  const name = entryName(row);
  const mime = String(row.mimetype || row.mime_type || row.mime || '').toLowerCase();
  if (mime.startsWith('text/')) return true;
  if (mime.includes('json') || mime.includes('xml') || mime.includes('javascript') || mime.includes('yaml')) {
    return true;
  }
  const ext = extOf(name);
  if (EDITABLE_EXTS.has(ext)) return true;
  return TEXT_BASENAMES.has(name.toLowerCase());
}

export function isRestrictedName(name) {
  return RESTRICTED_NAMES.includes(String(name || '').trim());
}

/** A missing capability means allowed, because the live panel treats undefined as yes. */
export function capabilityAllowed(server, key) {
  return server?.capabilities?.[key] !== false;
}

export function canReadContent(server) {
  // Owners are serialized as permissions: ['*']. A literal file.read-content
  // check treated that as "no", so every Files-tab click downloaded instead;
  // `allows` reads the owner, `*`, the key and `file.*` alike.
  return allows(server, 'file.read-content');
}

export function fileIconClass(name, directory) {
  if (directory) return FILE_ICON_CLASS.folder;
  switch (extOf(name)) {
    case 'jar':
    case 'java':
    case 'class':
    case 'html':
    case 'htm':
    case 'xml':
    case 'mcmeta':
      return FILE_ICON_CLASS.orange;
    case 'yml':
    case 'yaml':
      return FILE_ICON_CLASS.red;
    case 'json':
    case 'jsonc':
    case 'js':
    case 'jsx':
    case 'mjs':
      return FILE_ICON_CLASS.yellow;
    case 'properties':
    case 'conf':
    case 'config':
    case 'cfg':
    case 'ini':
    case 'toml':
      return FILE_ICON_CLASS.cyan;
    case 'ts':
    case 'tsx':
    case 'lua':
    case 'sk':
    case 'mcfunction':
      return FILE_ICON_CLASS.sky;
    case 'py':
      return FILE_ICON_CLASS.emerald;
    case 'sh':
    case 'bash':
    case 'zsh':
    case 'bat':
    case 'cmd':
    case 'gradle':
    case 'kt':
    case 'kts':
      return FILE_ICON_CLASS.green;
    case 'zip':
    case 'tar':
    case 'gz':
    case 'tgz':
    case 'rar':
    case '7z':
    case 'bz2':
    case 'xz':
      return FILE_ICON_CLASS.amber;
    case 'png':
    case 'jpg':
    case 'jpeg':
    case 'gif':
    case 'webp':
    case 'svg':
    case 'ico':
      return FILE_ICON_CLASS.pink;
    case 'css':
    case 'scss':
    case 'sass':
      return FILE_ICON_CLASS.sky;
    case 'sql':
    case 'db':
    case 'sqlite':
      return FILE_ICON_CLASS.teal;
    case 'md':
    case 'markdown':
      return FILE_ICON_CLASS.silver;
    case 'log':
    case 'txt':
    default:
      return FILE_ICON_CLASS.gray;
  }
}

export function formatFileSize(value, t) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n === 0) return `0 ${t('files.bytes')}`;
  const units = [t('files.bytes'), 'KiB', 'MiB', 'GiB', 'TiB'];
  const exp = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1);
  if (exp === 0) return `${n} ${units[0]}`;
  const scaled = n / 1024 ** exp;
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  return `${scaled.toFixed(digits)} ${units[exp]}`;
}

function asDate(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number' || /^\d+$/.test(String(value))) {
    const n = Number(value);
    const ms = n < 1e12 ? n * 1000 : n;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return parseDate(value);
}

/**
 * Live relative time. `translate()` only auto-picks `_other` when count !== 1,
 * so the `_one` keys have to be named when the count is 1.
 */
export function formatFileTime(value, t) {
  const date = asDate(value);
  if (!date) return '';
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return t('files.lessThanMinuteAgo');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) {
    return minutes === 1
      ? t('files.minutesAgo_one', { count: 1 })
      : t('files.minutesAgo', { count: minutes });
  }
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return hours === 1
      ? t('files.hoursAgo_one', { count: 1 })
      : t('files.hoursAgo', { count: hours });
  }
  const days = Math.floor(hours / 24);
  if (days < 7) {
    return days === 1
      ? t('files.daysAgo_one', { count: 1 })
      : t('files.daysAgo', { count: days });
  }
  const opts = { month: 'short', day: 'numeric' };
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return date.toLocaleDateString(undefined, opts);
}

export function itemCountLabel(t, count) {
  return count === 1
    ? t('files.itemCount_one', { count: 1 })
    : t('files.itemCount', { count });
}

export function sftpShortId(server, uuid) {
  return server?.uuidShort
    || (uuid ? String(uuid).slice(0, 8) : '')
    || (server?.uuid ? String(server.uuid).slice(0, 8) : '');
}

export function sftpHost(server) {
  return server?.node_fqdn
    || server?.node_hostname
    || server?.node_name
    || '';
}

/**
 * The username as `{email}.{uuidShort}`, which is the only shape Wings
 * forwards to the panel.
 *
 * Wings matches the username against `^(?i)(.+)\.([a-z0-9]{8})$` before it
 * calls us, so the `#` this used to emit was rejected on the node and never
 * reached authentication. Only a fallback: the panel serves the authoritative
 * value from `portal/servers/{uuid}/sftp`.
 */
export function sftpUsername(email, server, uuid) {
  const id = sftpShortId(server, uuid);
  const who = String(email || '').trim();
  return who && id ? `${who}.${id}` : '';
}

/**
 * The username holds an `@`. RFC 3986 says to escape it inside the userinfo,
 * but FileZilla's quickconnect bar does not decode `%40` and then tries to log
 * in as `user%40mail.tld…`. Both FileZilla and WinSCP split the userinfo on
 * the last `@`, so the raw form is the one a customer can actually paste.
 */
export function sftpConnectionString(username, host, port = SFTP_PORT) {
  if (!username || !host) return '';
  return `sftp://${username}@${hostPort(host, port)}`;
}

/**
 * Which rows belong under this breadcrumb, and whether they may be touched.
 *
 * A listing read from this directory is the answer. Failing that, one
 * remembered from an earlier visit, which is still this directory's rows.
 * Failing that, the directory you came from. Those rows are shown, because
 * blanking the list on every step is its own kind of jitter, but `inert`,
 * because every action reads the current path and a click on those rows would
 * name a file from the folder you left inside the folder you are in.
 *
 * `own` is the question the manager actually asks of the answer: are these
 * rows this directory's? A failed refresh may keep rows it owns; a failed step
 * into a directory has nothing true to show and must say so.
 */
export function resolveListing({ dir, listing, remembered = null }) {
  if (listing && listing.dir === dir) return { rows: listing.rows, own: true, inert: false };
  if (remembered) return { rows: remembered, own: true, inert: false };
  if (listing) return { rows: listing.rows, own: false, inert: true };
  return { rows: null, own: false, inert: false };
}

export function sortEntries(entries) {
  return [...(entries || [])].sort((a, b) => {
    const aDir = isDirectory(a);
    const bDir = isDirectory(b);
    if (aDir !== bDir) return aDir ? -1 : 1;
    return String(a.name || '').localeCompare(String(b.name || ''), undefined, {
      sensitivity: 'base',
    });
  });
}

export const MAX_EDITOR_BYTES = 5 * 1024 * 1024;

export function looksBinary(content) {
  const s = String(content ?? '');
  if (!s) return false;
  if (s.includes('\u0000')) return true;
  const sample = s.slice(0, Math.min(s.length, 8192));
  let bad = 0;
  for (let i = 0; i < sample.length; i += 1) {
    const code = sample.charCodeAt(i);
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) bad += 1;
  }
  return bad / sample.length > 0.08;
}

export function canAttemptOpen(entry) {
  if (!entry || isDirectory(entry)) return false;
  const size = Number(entry.size || 0);
  if (Number.isFinite(size) && size > MAX_EDITOR_BYTES) return false;
  return true;
}
