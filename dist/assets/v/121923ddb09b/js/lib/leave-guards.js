/**
 * Leave guards: the question asked before a move would lose unsaved edits or
 * cut off transfers in flight.
 *
 * The router and `LeaveGuardHost` load on every page, so these live apart from
 * the file manager's session helpers, which only the server panel needs.
 * `file-session.js` re-exports them for the panel pages that register guards.
 */

const leaveGuards = new Set();

/**
 * The move a guard is asked about.
 *
 * `from` and `to` are hrefs (pathname plus search); `leavingPanel` says
 * whether `to` is outside the server panel `from` is in. A guard that only
 * cares about the panel being torn down reads it. Running transfers, for
 * example, survive a tab switch, since the Files tab stays mounted behind the
 * others. A guard over unsaved edits blocks any move that would close the
 * editor. Callers that cannot describe the move (`beforeunload`) pass nothing,
 * and a guard treats that as leaving.
 */
export function leaveContext(ctx) {
  const from = String(ctx?.from || '');
  const to = String(ctx?.to || '');
  return {
    from,
    to,
    leavingPanel: ctx ? Boolean(ctx.leavingPanel) : true,
    reason: ctx?.reason || '',
  };
}

/**
 * Register a guard. It receives the `leaveContext` and answers falsy to allow
 * the move, or a reason (`'editor'`, `'transfers'`, or `true`) to block it.
 * The reason picks the words the customer is asked with.
 */
export function registerLeaveGuard(shouldBlock) {
  leaveGuards.add(shouldBlock);
  return () => leaveGuards.delete(shouldBlock);
}

/** The first guard's reason for blocking this move, or `false`. */
export function shouldBlockLeave(ctx) {
  const context = leaveContext(ctx);
  for (const fn of leaveGuards) {
    try {
      const answer = fn(context);
      if (answer) return answer;
    } catch { /* ignore */ }
  }
  return false;
}

const LEAVE_MESSAGE = 'You have unsaved file changes or transfers in progress. Leave anyway?';
const DISCARD_MESSAGE = 'You have unsaved changes. Discard them?';

function fallbackMessage(context) {
  return context.reason === 'editor' && !context.leavingPanel ? DISCARD_MESSAGE : LEAVE_MESSAGE;
}

// The app mounts one `LeaveGuardHost`, which hands over an async prompter
// backed by `useConfirm`. Until it does (or in a test) the browser dialog is
// the fallback, so a guard is never silently skipped.
let leavePrompter = null;

export function setLeavePrompter(fn) {
  leavePrompter = typeof fn === 'function' ? fn : null;
  return () => {
    if (leavePrompter === fn) leavePrompter = null;
  };
}

/** Synchronous answer; only for callers that cannot await (beforeunload). */
export function confirmLeave(message) {
  if (!shouldBlockLeave()) return true;
  return window.confirm(message || LEAVE_MESSAGE);
}

/**
 * The in-app dialog when one is mounted, otherwise the browser's.
 *
 * `ctx` is the move being asked about (see `leaveContext`); the guards are
 * consulted again here, since the one that blocked may have cleared while the
 * caller was on its way.
 */
export async function confirmLeaveAsync(ctx) {
  const reason = shouldBlockLeave(ctx);
  if (!reason) return true;
  const context = leaveContext({ ...(ctx || {}), reason: ctx?.reason || reason });
  if (leavePrompter) {
    try {
      return Boolean(await leavePrompter(context));
    } catch {
      return false;
    }
  }
  return window.confirm(fallbackMessage(context));
}
