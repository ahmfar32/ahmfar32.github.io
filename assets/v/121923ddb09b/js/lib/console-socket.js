/**
 * The console WebSocket.
 *
 * Wings speaks `{ event, args }`; the panel wants lines of text and a status.
 * That translation lives here so the console tab is a renderer and nothing
 * else, and so the reconnect logic exists once rather than per tab.
 *
 * A dropped socket is the common case and gets no error overlay. It happens
 * when the API recycles, a laptop sleeps, another tab signs out or Wings
 * restarts the container.
 *
 * The session has exactly two end states: the customer signed out, or the
 * component that owns it unmounted. Everything else reconnects. A tab left
 * in the background *pauses* (socket closed, reopened the moment the tab is
 * visible); a close the relay calls final still gets a quiet retry once a
 * minute; a relay whose daemon side has been gone for two minutes gets a
 * fresh session. The previous version used one flag for "we closed it" and
 * "we are done", and a tab left alone for a minute came back to a console
 * that would never reconnect without a page refresh.
 *
 * A server whose machine is not answering is on that same quiet retry, and on
 * nothing faster: a ticket the machine could not answer puts the session
 * there, and so does the page when the server's `outage` block says the
 * outage is confirmed (`hold()`). `reconnect()` opens a socket at once when
 * the block is gone.
 */
import { DAEMON_PREFIX, ERROR_PREFIX, stripAnsi } from './console-ansi.js';
import {
  CONSOLE_TIMING,
  MACHINE_AWAY,
  consoleBackoffMs,
  consoleClosePolicy,
  createReconnectDedupe,
  ticketFailurePolicy,
  upstreamFromControl,
  withTimeout,
} from './console-reliability.js';
import { AUTH_EVENT, onAuthStorageChange } from '../auth.js';

const MAX_LINES = 2000;
const COMMAND_QUEUE_MAX = 20;
const COMMAND_QUEUE_TTL_MS = 15000;

export { stripAnsi };

export function splitLines(chunk) {
  return String(chunk ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((line) => stripAnsi(line).trim().length > 0);
}

function ticketUrl(socket, token) {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  const path = socket && socket.startsWith('ws') ? socket : `${proto}://${window.location.host}${socket}`;
  return `${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`;
}

/**
 * Open a console socket.
 *
 * Pass `getTicket` for a session that can reconnect after the API or the
 * daemon bounce. `socket` + `token` alone is a one-shot used by tests and
 * callers that already fetched a ticket.
 *
 * Phases reported through `onPhase`: `connecting`, `connected`,
 * `reconnecting`, `paused` (hidden tab), `error` (API unreachable, retrying),
 * `ended` (signed out / not allowed / the machine is away; a quiet retry
 * continues unless signed out). `onUpstream(true|false)` says whether the
 * relay currently has the daemon: a connected socket over a daemon that is
 * being reconnected is not a live console, and the tab should say so.
 *
 * `held: true` opens the session already on the quiet retry, for a page that
 * knows before it asks that the machine is away.
 *
 * @param {{socket?: string, token?: string, getTicket?: () => Promise<{socket: string, token: string}>,
 *          onLines?: (lines: string[]) => void,
 *          onStatus: (status: string) => void, onStats: (stats: object) => void,
 *          onOpen?: () => void, onClose?: () => void, onPhase?: (phase: string) => void,
 *          onUpstream?: (up: boolean) => void,
 *          sendLogs?: boolean, autoReconnect?: boolean, held?: boolean}} options
 */
export function openConsole({
  socket,
  token,
  getTicket,
  onLines,
  onStatus,
  onStats,
  onOpen,
  onClose,
  onPhase,
  onUpstream,
  sendLogs = true,
  autoReconnect = true,
  held = false,
  timing = null,
}) {
  // Every timer this session keeps, overridable so a test can run the whole
  // state machine in milliseconds instead of minutes.
  const T = { ...CONSOLE_TIMING, ...(timing || {}) };
  let ws;
  // The three things that can stop a reconnect, kept apart on purpose.
  let disposed = false;      // close(): the owner is gone. Final.
  let paused = false;        // hidden tab: reopened on visibility. Not final.
  let fatal = null;          // relay said no / signed out: 'ended' in the UI, quiet retry.
  let attempt = 0;
  let generation = 0;
  let opening = false;
  let everOpened = false;
  let openingSince = 0;
  let attachedAt = 0;
  let retryTimer = null;
  let hiddenTimer = null;
  let lastFrameAt = 0;
  let upstreamDownSince = 0;
  let upstreamUp = null;
  let pending = [];
  const dedupe = createReconnectDedupe();
  const hiddenPauseMs = sendLogs ? T.hiddenPauseConsoleMs : T.hiddenPauseStatsMs;

  // `reason` rides along with `ended` so the tab can say which kind of end
  // this is: signed out (the login event reconnects), not allowed right now
  // (a quiet retry keeps checking), or the relay closing the session.
  const setPhase = (phase, reason = fatal) => {
    onPhase?.(phase, { reason: phase === 'ended' ? (reason || fatal || 'fatal') : null });
  };

  const setUpstream = (up) => {
    if (up === null || up === upstreamUp) return;
    upstreamUp = up;
    upstreamDownSince = up ? 0 : Date.now();
    onUpstream?.(up);
  };

  const clearRetry = () => {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  };

  const dropSocket = () => {
    const dying = ws;
    ws = null;
    if (dying) {
      // Detach first: this close is ours and must not be read as a drop.
      dying.onclose = null;
      dying.onmessage = null;
      dying.onerror = null;
      try { dying.close(); } catch { /* already gone */ }
      onClose?.();
    }
  };

  const flushCommands = () => {
    const now = Date.now();
    const queued = pending.splice(0);
    for (const item of queued) {
      if (now - item.at > COMMAND_QUEUE_TTL_MS) continue;
      send({ event: 'send command', args: [item.line] });
    }
  };

  const send = (payload) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  };

  /** Reopen later. `slowMs` is the quiet once-a-minute retry after a final-looking close. */
  const scheduleRetry = ({ extraMs = 0, slowMs = 0 } = {}) => {
    if (disposed || paused || !autoReconnect || retryTimer) return;
    if (fatal && !slowMs) return;
    const delay = slowMs || consoleBackoffMs(attempt, { extra: extraMs, min: T.backoffMinMs, max: T.backoffMaxMs });
    if (!slowMs) {
      attempt += 1;
      setPhase('reconnecting');
    }
    retryTimer = setTimeout(() => {
      retryTimer = null;
      connect();
    }, delay);
  };

  const attach = (next) => {
    ws = next;
    lastFrameAt = Date.now();
    attachedAt = lastFrameAt;

    ws.onopen = () => {
      attempt = 0;
      fatal = null;
      everOpened = true;
      lastFrameAt = Date.now();
      setPhase('connected');
      onOpen?.();
      // Wings will not replay history or start the ~1s stats clock unless asked.
      // The server list wants stats without pulling every console backlog.
      // The proxy also sends these after auth; a duplicate is dropped there.
      try {
        if (sendLogs) ws.send(JSON.stringify({ event: 'send logs', args: [null] }));
        ws.send(JSON.stringify({ event: 'send stats', args: [null] }));
      } catch {
        /* the socket closed between open and this line */
      }
      flushCommands();
    };

    ws.onclose = (ev) => {
      ws = null;
      onClose?.();
      if (disposed) return;
      if (paused) {
        setPhase('paused');
        return;
      }
      const policy = consoleClosePolicy(ev?.code);
      if (!policy.retry || !autoReconnect) {
        fatal = policy.reason || 'fatal';
        setPhase(fatal === 'fatal' ? 'ended' : 'error');
        if (autoReconnect) scheduleRetry({ slowMs: policy.slowRetryMs ? T.slowRetryMs : 0 } );
        return;
      }
      setPhase('reconnecting');
      scheduleRetry({ extraMs: policy.delayMs });
    };

    ws.onerror = () => {
      /* onclose always follows, and that is where the UI reacts */
    };

    ws.onmessage = (event) => {
      lastFrameAt = Date.now();
      let data = event.data;
      try {
        data = JSON.parse(event.data);
      } catch {
        const lines = splitLines(String(data)).filter((line) => dedupe.accept(line));
        if (lines.length) onLines?.(lines);
        return;
      }
      const name = data.event || data.type;
      const args = Array.isArray(data.args) ? data.args : [];
      switch (name) {
        case 'console output':
        case 'install output': {
          setUpstream(true);
          const lines = args
            .flatMap((arg) => splitLines(String(arg ?? '')))
            .filter((line) => dedupe.accept(line));
          if (lines.length) onLines?.(lines);
          break;
        }
        case 'daemon message': {
          const lines = args.flatMap((arg) => splitLines(`${DAEMON_PREFIX}${arg ?? ''}\x1b[0m`));
          if (lines.length) onLines?.(lines);
          break;
        }
        case 'daemon error': {
          const lines = args.flatMap((arg) => splitLines(`${ERROR_PREFIX}${arg ?? ''}\x1b[0m`));
          if (lines.length) onLines?.(lines);
          break;
        }
        case 'status':
          setUpstream(true);
          onStatus?.(String(args[0] || ''));
          break;
        case 'stats':
          setUpstream(true);
          try {
            onStats?.(typeof args[0] === 'string' ? JSON.parse(args[0]) : args[0]);
          } catch {
            /* a malformed stats frame is not worth breaking the console over */
          }
          break;
        case 'console control': {
          const info = args[0] && typeof args[0] === 'object' ? args[0] : {};
          setUpstream(upstreamFromControl(info));
          if (info.type === 'keepalive' || info.type === 'command_queued') break;
          if (info.type === 'session_end' && info.retry === false) {
            fatal = 'ended';
            setPhase('ended');
            dropSocket();
            scheduleRetry({ slowMs: T.slowRetryMs });
            break;
          }
          if (info.type === 'daemon_reconnect') {
            onLines?.(splitLines(`${DAEMON_PREFIX}Reconnecting to server process…\x1b[0m`));
          } else if (info.type === 'daemon_reconnected') {
            onLines?.(splitLines(`${DAEMON_PREFIX}Server process reconnected.\x1b[0m`));
          } else if (info.type === 'api_restart') {
            onLines?.(splitLines(`${DAEMON_PREFIX}Panel restarted. Reconnecting…\x1b[0m`));
          } else if (info.type === 'token_refresh_failed') {
            // The relay could not renew its daemon session; the daemon will
            // close it and the relay reconnects. Say so rather than staying
            // silent, and give up the socket for a fresh one if that drags on.
            onLines?.(splitLines(`${DAEMON_PREFIX}Could not renew the console session. Reconnecting…\x1b[0m`));
            setUpstream(false);
          }
          break;
        }
        default:
          if (typeof data.line === 'string') onLines?.(splitLines(data.line).filter((line) => dedupe.accept(line)));
          else if (typeof data.output === 'string') onLines?.(splitLines(data.output).filter((line) => dedupe.accept(line)));
          else if (typeof data.status === 'string') onStatus?.(data.status);
          break;
      }
    };
  };

  const connect = async () => {
    if (disposed || paused || opening) return;
    clearRetry();
    const gen = generation + 1;
    generation = gen;
    opening = true;
    openingSince = Date.now();
    setPhase(attempt > 0 ? 'reconnecting' : 'connecting');

    let nextSocket = socket;
    let nextToken = token;
    try {
      if (getTicket) {
        try {
          // Bounded: a fetch the browser never answers (a network change
          // mid-request) must not hold `opening` forever.
          const ticket = await withTimeout(getTicket(), T.ticketTimeoutMs);
          if (generation !== gen || disposed || paused) return;
          nextSocket = ticket?.socket || nextSocket;
          nextToken = ticket?.token || nextToken;
        } catch (err) {
          if (generation !== gen || disposed || paused) return;
          const policy = ticketFailurePolicy(err?.status, err?.code);
          if (policy.phase === 'ended') {
            fatal = policy.reason;
            setPhase('ended');
            onClose?.();
            // Not allowed right now: a quiet retry keeps checking. A 401 that
            // was only a token refresh in flight gets one more try a minute
            // later; a real sign-out is ended by the logout event, and the
            // login event reconnects at once. A machine that did not answer
            // is asked again a minute later and no sooner.
            scheduleRetry({ slowMs: policy.slowRetryMs ? T.slowRetryMs : 0 });
            return;
          }
          setPhase('error');
          scheduleRetry();
          return;
        }
      }

      if (!nextSocket || !nextToken) {
        setPhase('error');
        onClose?.();
        scheduleRetry();
        return;
      }

      // Only a *re*connect replays lines already on screen; a fresh console
      // must keep a line that genuinely repeats in its first seconds.
      if (everOpened) dedupe.arm();
      try {
        attach(new WebSocket(ticketUrl(nextSocket, nextToken)));
      } catch {
        scheduleRetry();
      }
    } finally {
      if (generation === gen) opening = false;
    }
  };

  /** The tab is in front again, or the machine woke: make sure a socket is open. */
  const resume = () => {
    if (disposed) return;
    clearTimeout(hiddenTimer);
    hiddenTimer = null;
    const wasPaused = paused;
    paused = false;
    // Signed out stays signed out until the login event; there is no point
    // asking for a ticket that will be refused.
    if (fatal === 'signed-out') return;
    // The machine is away and the once-a-minute retry is set: a window that
    // only got the focus back does not ask sooner.
    if (fatal === MACHINE_AWAY && retryTimer && !wasPaused) return;
    if (wasPaused || !ws) {
      attempt = 0;
      clearRetry();
      connect();
    }
  };

  const onOnline = () => {
    if (disposed) return;
    attempt = 0;
    clearRetry();
    dropSocket();
    if (!paused) connect();
  };

  const onPageShow = (ev) => {
    if (ev.persisted) onOnline();
  };

  const onAuthLogout = () => {
    fatal = 'signed-out';
    clearRetry();
    dropSocket();
    setPhase('ended');
  };

  const onAuthLogin = () => {
    if (disposed) return;
    fatal = null;
    attempt = 0;
    clearRetry();
    if (!paused) connect();
  };

  const onAuthEvent = (ev) => {
    if (ev.detail?.type === 'logout') onAuthLogout();
    if (ev.detail?.type === 'login') onAuthLogin();
  };

  const onVisibility = () => {
    if (typeof document === 'undefined' || disposed) return;
    if (document.hidden) {
      clearTimeout(hiddenTimer);
      hiddenTimer = setTimeout(() => {
        hiddenTimer = null;
        if (!document.hidden || disposed) return;
        // Pause, never close: the socket goes, the session stays, and the
        // next visibilitychange reopens it.
        paused = true;
        clearRetry();
        dropSocket();
        setPhase('paused');
      }, hiddenPauseMs);
      return;
    }
    resume();
  };

  const watchdog = setInterval(() => {
    if (disposed || paused) return;
    const now = Date.now();
    if (opening && now - openingSince > T.ticketTimeoutMs + T.watchdogTickMs) {
      // The bounded ticket should have settled this; if something else held
      // `opening`, abandon that attempt (a stale generation is ignored when
      // it finally answers) so the retry path is open again.
      opening = false;
      generation += 1;
    }
    if (!ws) {
      // Whatever ended the last socket, something must be scheduled to
      // replace it. A final-looking close retries quietly; anything else on
      // the normal backoff. A signed-out session waits for the login event.
      if (fatal === 'signed-out') return;
      if (!retryTimer && !opening && autoReconnect) {
        scheduleRetry(fatal ? { slowMs: T.slowRetryMs } : {});
      }
      return;
    }
    if (ws.readyState === WebSocket.CONNECTING) {
      // A handshake that never completes fires neither onopen nor onclose;
      // the browser's own timeout is minutes away. Give up and try again.
      if (now - attachedAt >= T.connectTimeoutMs) {
        dropSocket();
        scheduleRetry();
      }
      return;
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    if (now - lastFrameAt >= T.silenceLimitMs) {
      // The relay keeps alive every 20 s; nothing for 45 s is a dead socket
      // whatever readyState says (a laptop that slept, a NAT that forgot us).
      dropSocket();
      scheduleRetry();
      return;
    }
    if (upstreamUp === false && upstreamDownSince && now - upstreamDownSince >= T.upstreamDownResetMs) {
      // The relay has been waiting on its daemon for two minutes. A fresh
      // session re-resolves the node and mints a new daemon token; the relay
      // may simply be wedged behind one that will never answer.
      upstreamDownSince = now;
      dropSocket();
      scheduleRetry();
    }
  }, T.watchdogTickMs);

  let offAuthStorage = () => {};
  if (typeof window !== 'undefined') {
    window.addEventListener('online', onOnline);
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('focus', resume);
    window.addEventListener(AUTH_EVENT, onAuthEvent);
    offAuthStorage = onAuthStorageChange({ onLogout: onAuthLogout, onLogin: onAuthLogin });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibility);
    // Page Lifecycle: a frozen tab thawing is a wake, not a visibility change.
    document.addEventListener('resume', resume);
  }

  /** Give up the socket and any attempt in flight, and keep the quiet retry. */
  const holdFor = (reason) => {
    fatal = reason;
    attempt = 0;
    generation += 1;
    opening = false;
    clearRetry();
    dropSocket();
    setPhase('ended');
    scheduleRetry({ slowMs: T.slowRetryMs });
  };

  if (held) holdFor(MACHINE_AWAY);
  else connect();

  return {
    send,
    command: (line) => {
      if (send({ event: 'send command', args: [line] })) return true;
      if (disposed || fatal === 'signed-out') return false;
      pending.push({ line, at: Date.now() });
      if (pending.length > COMMAND_QUEUE_MAX) pending.shift();
      if (!ws) resume();
      return true;
    },
    power: (action) => send({ event: 'set state', args: [action] }),
    /** Open a new socket now, whatever happened to the last one. */
    reconnect() {
      if (disposed) return;
      fatal = null;
      attempt = 0;
      paused = false;
      clearRetry();
      dropSocket();
      connect();
    },
    /**
     * The machine the server lives on is away: stop asking it. The session
     * drops to the quiet once-a-minute retry, which is how it comes back if
     * nobody calls `reconnect()` first. Never final.
     */
    hold() {
      if (disposed || fatal === 'signed-out') return;
      // Already there: a second call must not push the retry a minute further.
      if (fatal === MACHINE_AWAY && !ws && retryTimer) return;
      holdFor(MACHINE_AWAY);
    },
    close() {
      disposed = true;
      clearRetry();
      clearTimeout(hiddenTimer);
      clearInterval(watchdog);
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline);
        window.removeEventListener('pageshow', onPageShow);
        window.removeEventListener('focus', resume);
        window.removeEventListener(AUTH_EVENT, onAuthEvent);
      }
      offAuthStorage();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('resume', resume);
      }
      dropSocket();
    },
  };
}

export { MAX_LINES };
