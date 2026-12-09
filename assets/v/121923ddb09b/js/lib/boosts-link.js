/**
 * Where a link to a server's Boosts panel goes, and how it gets there.
 *
 * It imports nothing at load: the sleep panel reaches it through
 * lib/server-power.js, which runs where there is no document, so the router
 * is loaded only when such a link is clicked.
 */

/** The dashboard address that opens a server's Boosts panel. */
export function boostsHref(serverRef) {
  const ref = serverRef && typeof serverRef === 'object' ? serverRef.uuid : serverRef;
  const id = String(ref ?? '').trim();
  return id ? `/servers/${encodeURIComponent(id)}?boosts=1` : '';
}

/** `lib/nav.js` `go`, with the router loaded on the click. */
export function goLater(path) {
  return (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    import('../router.js').then(({ navigate }) => navigate(path));
  };
}
