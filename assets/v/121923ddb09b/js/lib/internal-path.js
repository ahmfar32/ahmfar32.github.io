/**
 * A same-site path read from a query value such as `from`, or '' for anything
 * else. A link that says where to come back to must never leave the site: a
 * full address, a protocol-relative one (`//host`) and a backslash (which
 * browsers read as a slash) all become '' and the caller uses its own default.
 */
export function internalPath(raw) {
  const value = String(raw ?? '').trim();
  if (!value.startsWith('/') || value.startsWith('//')) return '';
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return '';
  return value;
}
