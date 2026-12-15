/**
 * What the panel knows about a Bedrock Dedicated Server, from the software
 * context (`bedrock_update`, `bedrock_udp_window`) and from `status-ping`.
 *
 * Both context fields are null on any other server, and a missing field reads
 * as null, so an older API changes nothing on screen. No imports: the rules
 * here run under node in tests/js/bedrock-dedicated.test.mjs.
 */

/** How often the overview asks `status-ping` while the page is visible. */
export const PING_EVERY_MS = 15000;

/** How long the listener must fail without a break before the page says so. */
export const UNREACHABLE_AFTER_MS = 30000;

function versionOrNull(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  return text || null;
}

/** `{ installed, latest, available }`, or null when the server is not a Bedrock Dedicated Server. */
export function presentBedrockUpdate(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const latest = versionOrNull(raw.latest);
  return {
    installed: versionOrNull(raw.installed),
    latest,
    available: raw.available === true && Boolean(latest),
  };
}

/** `{ size, warning }`, or null when the server is not a Bedrock Dedicated Server. */
export function presentUdpWindow(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const size = Number(raw.size);
  return {
    size: Number.isFinite(size) && size > 0 ? Math.floor(size) : 0,
    warning: typeof raw.warning === 'string' && raw.warning.trim() ? raw.warning.trim() : null,
  };
}

/** True for a server whose context carries either Bedrock Dedicated field. */
export function isBedrockDedicated(context) {
  return Boolean(context) && (presentBedrockUpdate(context.bedrock_update) !== null
    || presentUdpWindow(context.bedrock_udp_window) !== null);
}

/**
 * The typed `max-players` when it is larger than the server's player slots,
 * else null. Only a window with a positive size can be exceeded.
 */
export function maxPlayersOverSlots(value, windowInfo) {
  const size = Number(windowInfo?.size);
  if (!Number.isFinite(size) || size <= 0) return null;
  const typed = Number(String(value ?? '').trim());
  if (String(value ?? '').trim() === '' || !Number.isFinite(typed)) return null;
  return typed > size ? typed : null;
}

/**
 * Folds one reading into the listener's state.
 *
 * `since` is when the current run of failures began, null while there is none.
 * A reading of `false` starts or extends the run, `true` ends it, and anything
 * else (a request that did not answer) leaves it alone. `show` is true once the
 * run is `UNREACHABLE_AFTER_MS` old, and `active` false (not running, or still
 * starting) clears everything.
 */
export function nextReachability(state, reachable, now, { active = true } = {}) {
  if (!active) return { since: null, show: false };
  let since = state?.since ?? null;
  if (reachable === true) since = null;
  else if (reachable === false && since === null) since = now;
  return { since, show: since !== null && now - since >= UNREACHABLE_AFTER_MS };
}
