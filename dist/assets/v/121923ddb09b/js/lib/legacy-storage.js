/**
 * Moves browser storage keys from their old `mcs` spelling to `mcsh`.
 *
 * Every key this app keeps used to start with `mcs` (`_mcs_at`, `mcsTabLanguage`,
 * `mcs-support-draft:…`). They now start with `mcsh`. A browser that still holds
 * the old keys keeps its session, drafts and settings because this module runs
 * before any other module reads storage: it is the first import of `app.js`.
 *
 * A key is moved, not copied, so a sign-out that clears the new keys cannot be
 * undone by an old one left behind. When the new key already exists it wins
 * and the old one is dropped. A value that cannot be written stays under its
 * old key, and the next load tries again.
 *
 * Delete this module, its import and its test once the sessions that began
 * before the rename have expired.
 */
const LEGACY_KEY = /^(_?)mcs(?=[_.:-]|[A-Z])/;

function stores() {
  const found = [];
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      if (globalThis[name]) found.push(globalThis[name]);
    } catch {
      /* Safari private mode and blocked cookies throw on access. */
    }
  }
  return found;
}

function legacyKeys(store) {
  const keys = [];
  for (let i = 0; i < store.length; i += 1) {
    const key = store.key(i);
    if (key && LEGACY_KEY.test(key)) keys.push(key);
  }
  return keys;
}

export function migrateLegacyStorage(list = stores()) {
  let moved = 0;
  for (const store of list) {
    let keys = [];
    try {
      keys = legacyKeys(store);
    } catch {
      continue;
    }
    for (const key of keys) {
      try {
        const next = key.replace(LEGACY_KEY, '$1mcsh');
        const value = store.getItem(key);
        if (value !== null && store.getItem(next) === null) {
          store.setItem(next, value);
          moved += 1;
        }
        store.removeItem(key);
      } catch {
        /* A full or locked store: this key waits for the next load. */
      }
    }
  }
  return moved;
}

migrateLegacyStorage();
