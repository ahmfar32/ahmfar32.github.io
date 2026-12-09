/**
 * The "keep" and "reactivate" markers in a page address.
 *
 * The inactivity emails link to the server page with `?keep=1` (the reminder)
 * or `?reactivate=1` (the suspension notice). For a while the reminder's link
 * was built with a second question mark, after the campaign tags:
 * `?utm_source=..&utm_campaign=free_server_inactive_nudge?keep=1`. A browser
 * reads that as part of the campaign's value, so the page never saw `keep`.
 * Those emails are in inboxes, so both forms are read here.
 *
 * No imports: the storefront pages and the tests both load this file.
 */
export const KEEP_KEYS = ['keep', 'reactivate'];

const STRAY = new RegExp(`\\?(?:${KEEP_KEYS.join('|')})=1$`);

/** Whether a query string (`location.search`) asks us to hold on to the server. */
export function asksToKeep(search) {
  try {
    const params = new URLSearchParams(search || '');
    if (KEEP_KEYS.some((k) => params.get(k) === '1')) return true;
    for (const value of params.values()) {
      if (STRAY.test(value)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * The query string without the markers, in either form, so a refresh does not
 * ask again. Answers `search` itself when it holds no marker.
 */
export function withoutKeep(search) {
  if (!asksToKeep(search)) return search || '';
  const params = new URLSearchParams(search || '');
  KEEP_KEYS.forEach((k) => params.delete(k));
  const kept = new URLSearchParams();
  for (const [name, value] of params.entries()) kept.append(name, value.replace(STRAY, ''));
  const text = kept.toString();
  return text ? `?${text}` : '';
}
