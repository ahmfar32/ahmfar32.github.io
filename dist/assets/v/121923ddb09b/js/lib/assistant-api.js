/**
 * The storefront assistant's API (`/api/v1/orgs/<org>/assistant`, see
 * docs/architecture/ASSISTANT.md).
 *
 * The message and decision routes answer with server-sent events, which
 * `EventSource` cannot send with a bearer token or a body, so they are read
 * here from a `fetch` stream. The customer's token goes with every request
 * when they are signed in; without one the assistant answers product
 * questions only.
 */
import { ORG_SLUG, refreshAccessToken, withReadAfter } from '../api.js';
import { getToken } from '../auth.js';

const BASE = `/api/v1/orgs/${ORG_SLUG}/assistant`;
const STORE_KEY = 'mcsh-assistant-conversation';

/**
 * A signed-out visitor's chat is opened by the key the API gave when it was
 * started (sent as `X-Assistant-Key`), never by the visitor's address, which
 * changes between requests (IPv4 and IPv6, several edges).
 */
const KEY_HEADER = 'X-Assistant-Key';

/**
 * The keys of chats a host chose (`startConversation({ remember: false })`), by uuid. They live as long as the
 * page and are never stored, so the tab's own remembered chat keeps its place.
 */
const hostKeys = new Map();

/**
 * `stream` asks for server-sent events: the API's gzip leaves an event stream
 * alone only when the request says it wants one, and a gzipped stream reached
 * the browser in one piece at the end, keepalives included.
 */
function headers({ body = false, stream = false, chat = null } = {}) {
  const out = withReadAfter({ Accept: stream ? 'text/event-stream' : 'application/json' });
  if (body) out['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) out.Authorization = `Bearer ${token}`;
  // A signed-in customer's chat belongs to the account, so the token opens it and no key is read.
  const key = token ? null : (chat && hostKeys.get(chat)) || rememberedKey();
  if (key) out[KEY_HEADER] = key;
  return out;
}

/** An error with the HTTP status and the API's sentence. */
export class AssistantError extends Error {
  constructor(status, message) {
    super(message || `HTTP ${status}`);
    this.status = status;
  }
}

async function send(path, init, retried = false) {
  const { stream, chat, ...rest } = init;
  const res = await fetch(`${BASE}${path}`, { cache: 'no-store', ...rest, headers: headers({ body: rest.body != null, stream, chat }) });
  if (res.status === 401 && getToken() && !retried) {
    const ok = await refreshAccessToken().catch(() => false);
    if (ok) return send(path, init, true);
  }
  if (!res.ok) {
    let detail = '';
    try {
      const body = await res.json();
      detail = typeof body.detail === 'string' ? body.detail : (body.detail && body.detail.message) || '';
    } catch { /* no body */ }
    throw new AssistantError(res.status, detail);
  }
  return res;
}

/** `{enabled, name, signed_in, can_change}`. A visitor's answer when `signedOut` is set, so it can be cached for everyone. */
export async function assistantConfig({ signedOut = false } = {}) {
  if (signedOut) {
    const res = await fetch(`${BASE}/config`, { headers: { Accept: 'application/json' } });
    if (!res.ok) return { enabled: false };
    return res.json();
  }
  return (await send('/config', { method: 'GET' })).json();
}

/**
 * Start a chat and remember it (and a visitor's key) for this tab. Answers its uuid.
 *
 * `body` is the JSON a host sends with the request (`{ server }` links the chat to a server). Without it the
 * request has no body, as it always had. `remember: false` is for a host that chooses the chat itself: the tab's
 * remembered chat is left alone, and a visitor's key is kept for the page's life only.
 */
export async function startConversation({ body = null, remember = true } = {}) {
  if (remember) rememberConversation(null);
  const init = { method: 'POST' };
  if (body != null) init.body = JSON.stringify(body);
  const made = await (await send('/conversations', init)).json();
  if (remember) rememberConversation(made.uuid, made.visitor_key || null);
  else if (made.visitor_key) hostKeys.set(made.uuid, made.visitor_key);
  return made.uuid;
}

export async function loadConversation(uuid) {
  return (await send(`/conversations/${encodeURIComponent(uuid)}`, { method: 'GET', chat: uuid })).json();
}

async function readEvents(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf('\n\n')) >= 0) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const data = chunk.split('\n').filter((line) => line.startsWith('data: ')).map((line) => line.slice(6)).join('\n');
      if (!data) continue;
      try {
        onEvent(JSON.parse(data));
      } catch { /* a broken frame is skipped */ }
    }
  }
}

/** Send a message; `onEvent` gets each event (`text`, `tool`, `confirm`, `link`, `ticket`, `locked`, `error`, `done`). */
export async function sendMessage(uuid, { text, page, server, cloud_server: cloudServer }, onEvent) {
  const res = await send(`/conversations/${encodeURIComponent(uuid)}/messages`, {
    method: 'POST',
    stream: true,
    chat: uuid,
    // `cloud_server` goes only when the host named one, so a store without cloud servers sends what it always has.
    body: JSON.stringify({ text, page: page || null, server: server || null, ...(cloudServer ? { cloud_server: cloudServer } : {}) }),
  });
  await readEvents(res, onEvent);
}

/** Thumbs up (`up`) or down (`down`) on the reply with `seq`. A second press changes it. */
export async function rateReply(uuid, seq, rating) {
  await send(`/conversations/${encodeURIComponent(uuid)}/feedback`, { method: 'POST', chat: uuid, body: JSON.stringify({ seq, rating }) });
}

/** Confirm or cancel a change the assistant proposed. `typed` is the name a wipe, delete or cancellation asks for. */
export async function decide(uuid, actionId, confirm, onEvent, typed = null) {
  const res = await send(`/conversations/${encodeURIComponent(uuid)}/actions/${encodeURIComponent(actionId)}`, {
    method: 'POST',
    stream: true,
    chat: uuid,
    body: JSON.stringify({ decision: confirm ? 'confirm' : 'cancel', typed: confirm && typed ? typed : null }),
  });
  await readEvents(res, onEvent);
}

/** One task of the chat: its steps and their state (`GET .../tasks/{id}`). */
export async function loadTask(uuid, taskId) {
  return (await send(`/conversations/${encodeURIComponent(uuid)}/tasks/${encodeURIComponent(taskId)}`, { method: 'GET', chat: uuid })).json();
}

/** Confirm, resume or cancel a task. Answers the task at once; it then runs on in the background. */
export async function decideTask(uuid, taskId, decision, { typed = null, turnstileToken = null } = {}) {
  return (await send(`/conversations/${encodeURIComponent(uuid)}/tasks/${encodeURIComponent(taskId)}`, {
    method: 'POST',
    chat: uuid,
    body: JSON.stringify({ decision, typed: typed || null, turnstile_token: turnstileToken || null }),
  })).json();
}

/** The open conversation of this tab, kept apart for signed-in and signed-out use. Kept in memory as well, so a
 * browser that refuses sessionStorage still keeps its visitor key for the page's life. */
let memory = null;

function saved() {
  let value = memory;
  try {
    value = JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null') || memory;
  } catch { /* private mode: memory only */ }
  return value && value.signedIn === Boolean(getToken()) ? value : null;
}

export function rememberedConversation() {
  const value = saved();
  return value ? value.uuid : null;
}

function rememberedKey() {
  const value = saved();
  return value ? value.key || null : null;
}

export function rememberConversation(uuid, key = null) {
  memory = uuid ? { uuid, key, signedIn: Boolean(getToken()) } : null;
  try {
    if (memory) sessionStorage.setItem(STORE_KEY, JSON.stringify(memory));
    else sessionStorage.removeItem(STORE_KEY);
  } catch { /* private mode: the chat lasts as long as the page */ }
}
