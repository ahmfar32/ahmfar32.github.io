/**
 * The editor sidebar's file tree, as state.
 *
 * Rows nest under rows; a folder row carries `children`, whether its listing
 * has been fetched (`loaded`) or is being fetched (`loading`). Which folders
 * are open is a separate Set of paths, so a folder can stay open while its
 * parent is folded and come back open when the parent is.
 *
 * These are the rules the tree lives by, kept apart from the component so
 * they can be checked under node. They exist because the two places that
 * re-list a folder got them wrong. Revealing the current file replaced every
 * ancestor's children with its cached listing, which folded any other folder
 * open inside them but left its chevron pointing down. A save threw the whole
 * tree away and rebuilt only the current file's branch.
 */

/** Apply `fn` to the row at `path`, wherever it is. The same rows come back when nothing changed. */
export function patchRows(rows, path, fn) {
  let changed = false;
  const next = (rows || []).map((row) => {
    let out = row;
    if (row.path === path) {
      out = fn(row);
    } else if (row.children?.length) {
      const children = patchRows(row.children, path, fn);
      if (children !== row.children) out = { ...row, children };
    }
    if (out !== row) changed = true;
    return out;
  });
  return changed ? next : rows;
}

/** The folders above a path, shallowest first: `/a/b/c.txt` → `/a`, `/a/b`. */
export function ancestorDirs(filePath) {
  const parts = String(filePath || '').split('/').filter(Boolean);
  const dirs = [];
  let acc = '';
  for (let i = 0; i < parts.length - 1; i += 1) {
    acc += `/${parts[i]}`;
    dirs.push(acc);
  }
  return dirs;
}

/**
 * A folder's fresh listing, keeping what the tree already knew about the
 * folders in it. Re-listing a folder must not fold the ones open inside it.
 */
export function mergeRows(fresh, previous) {
  const known = new Map((previous || []).map((row) => [row.path, row]));
  return (fresh || []).map((row) => {
    const old = known.get(row.path);
    if (!old || !row.isDirectory || !old.isDirectory) return row;
    return { ...row, loaded: old.loaded, loading: old.loading, children: old.children };
  });
}

/** Give the folder at `dir` its listing. A folder that already has one keeps it unchanged. */
export function fillRows(rows, dir, children) {
  return patchRows(rows, dir, (row) => (
    row.loaded ? row : { ...row, children, loaded: true, loading: false }
  ));
}

/** Replace the folder at `dir`'s listing with a fresh one, keeping its open subfolders. `/` is the tree itself. */
export function relistRows(rows, dir, fresh) {
  if (dir === '/') return mergeRows(fresh, rows);
  return patchRows(rows, dir, (row) => ({
    ...row,
    children: mergeRows(fresh, row.children),
    loaded: true,
    loading: false,
  }));
}

/**
 * The open folders that can be seen: `/` and every one whose parents are all
 * open too. The same Set comes back when nothing is hidden.
 */
export function visibleDirs(expanded) {
  const next = new Set();
  for (const dir of expanded) {
    if (dir === '/' || ancestorDirs(dir).every((above) => expanded.has(above))) next.add(dir);
  }
  return next.size === expanded.size ? expanded : next;
}

/**
 * Drop the listing of every folder that is not open. After a save those
 * listings are stale and nothing on screen shows them; a folder opened later
 * lists itself again. Open folders keep theirs, to be re-listed in place.
 */
export function forgetFolded(rows, expanded) {
  let changed = false;
  const next = (rows || []).map((row) => {
    if (!row.isDirectory) return row;
    let out = row;
    if (!expanded.has(row.path)) {
      if (row.loaded || row.children?.length) out = { ...row, children: [], loaded: false, loading: false };
    } else if (row.children?.length) {
      const children = forgetFolded(row.children, expanded);
      if (children !== row.children) out = { ...row, children };
    }
    if (out !== row) changed = true;
    return out;
  });
  return changed ? next : rows;
}

/** Shallowest first, so a folder is listed before the folders in it; then by name. */
export function byDepth(a, b) {
  const da = a.split('/').filter(Boolean).length;
  const db = b.split('/').filter(Boolean).length;
  if (da !== db) return da - db;
  return a < b ? -1 : a > b ? 1 : 0;
}
