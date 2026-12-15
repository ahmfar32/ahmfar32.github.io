/**
 * The real backend, on Cloudflare.
 *
 * The site's API is answered by `assets/v/.../js/lib/mock-backend.js`, the same
 * module the browser uses on GitHub Pages. Here it runs inside a Worker: the
 * localStorage it expects is a small in-memory shim, and the whole database is
 * persisted to D1 after each request. That keeps one source of truth for the
 * routes, so the panel behaves exactly as it does elsewhere.
 */

const DB_KEY = '__mightycraft_demo_db_v1';
const REAL_CONSOLE_KEY = '__mightycraft_real_console_url';
const REAL_JOIN_KEY = '__mightycraft_real_join_address';
const REAL_UUID = 'd3f1a2b4-5c6d-4e7f-8a9b-0c1d2e3f4a5b';
const REAL_TOKEN = 'mct_25802580_mighty_real_console';

/* ── browser shims ───────────────────────────────────────────────────── */

const memory = new Map();

const localStorageShim = {
  get length() {
    return memory.size;
  },
  key(index) {
    return Array.from(memory.keys())[index] ?? null;
  },
  getItem(key) {
    return memory.has(String(key)) ? memory.get(String(key)) : null;
  },
  setItem(key, value) {
    memory.set(String(key), String(value));
  },
  removeItem(key) {
    memory.delete(String(key));
  },
  clear() {
    memory.clear();
  },
};

if (!globalThis.window) globalThis.window = globalThis;
globalThis.localStorage = localStorageShim;
globalThis.__MIGHTY_SERVER = true;

let backendPromise = null;
let backendDb = null;
let ensureDemoAccount = null;

async function loadBackend() {
  if (!backendPromise) {
    backendPromise = import('../assets/v/121923ddb09b/js/lib/mock-backend.js').then((mod) => {
      backendDb = mod.mockBackend;
      ensureDemoAccount = mod.ensureDemoAccount;
      return mod;
    });
  }
  return backendPromise;
}

/* ── D1 ──────────────────────────────────────────────────────────────── */

async function readDb(env) {
  try {
    const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(DB_KEY).first();
    return row && typeof row.v === 'string' ? row.v : null;
  } catch (err) {
    // A missing table is repaired by `wrangler d1 execute`; make the failure
    // visible instead of silently starting from an empty database.
    throw new Error(`D1 read failed: ${err?.message || err}`);
  }
}

async function writeDb(env, value) {
  await env.DB.prepare(
    'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
  ).bind(DB_KEY, value).run();
}

function replaceContents(target, source) {
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

/* ── request handling ────────────────────────────────────────────────── */

function setLocation(url) {
  globalThis.window.location = {
    href: url.href,
    origin: url.origin,
    hostname: url.hostname,
    pathname: url.pathname,
    search: url.search,
    hash: url.hash,
  };
}

function serverError(err) {
  return new Response(JSON.stringify({
    detail: err?.detail || err?.message || 'Request failed',
  }), {
    status: Number(err?.status) || 500,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function processRequest(request, env) {
  const url = new URL(request.url);
  setLocation(url);

  const stored = await readDb(env);
  if (stored) {
    try {
      replaceContents(backendDb, JSON.parse(stored));
    } catch {
      /* A corrupt row is replaced by the seeded database below. */
    }
  }
  // The cloud VM publishes its public join address here. It must be set before
  // the backend module is imported because DEMO_SERVER captures it at load time.
  const joinRow = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(REAL_JOIN_KEY).first();
  const joinAddress = String(joinRow?.v || '').trim();
  if (joinAddress) globalThis.__MIGHTY_JOIN_ADDRESS = joinAddress;
  await loadBackend();

  // The demo account keeps its comped 64 GB server even if a saved database
  // lost it, so the account never silently drops to the free tier.
  ensureDemoAccount?.();

  // The live console agent publishes its current quick-tunnel URL here so a
  // watchdog restart (new URL) does not need a site redeploy.
  if (url.pathname === '/api/mighty/console-url') {
    const token = request.headers.get('x-mighty-token') || '';
    if (token !== REAL_TOKEN) {
      return new Response(JSON.stringify({ detail: 'Unauthorized' }), {
        status: 401, headers: { 'Content-Type': 'application/json' },
      });
    }
    if (request.method === 'POST') {
      const body = await request.json().catch(() => ({}));
      const next = String(body.url || '').trim().replace(/\/+$/, '');
      if (!/^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i.test(next)) {
        return new Response(JSON.stringify({ detail: 'Invalid tunnel URL' }), {
          status: 422, headers: { 'Content-Type': 'application/json' },
        });
      }
      await env.DB.prepare(
        'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
      ).bind(REAL_CONSOLE_KEY, next).run();
      return new Response(JSON.stringify({ ok: true, url: next }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (request.method === 'GET') {
      const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(REAL_CONSOLE_KEY).first();
      return new Response(JSON.stringify({ url: row?.v || '' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  // The Oracle VM has a public IP, so it publishes the address players should
  // use here. The panel reads it through DEMO_SERVER on the next request.
  if (url.pathname === '/api/mighty/join-address') {
    if (request.method === 'GET') {
      return new Response(JSON.stringify({ address: joinAddress }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (request.method === 'POST') {
      const token = request.headers.get('x-mighty-token') || '';
      if (token !== REAL_TOKEN) {
        return new Response(JSON.stringify({ detail: 'Unauthorized' }), {
          status: 401, headers: { 'Content-Type': 'application/json' },
        });
      }
      const body = await request.json().catch(() => ({}));
      const next = String(body.address || '').trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
      if (!/^[a-z0-9][a-z0-9.-]*(?::\d{1,5})?$/i.test(next)) {
        return new Response(JSON.stringify({ detail: 'Invalid join address' }), {
          status: 422, headers: { 'Content-Type': 'application/json' },
        });
      }
      await env.DB.prepare(
        'INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v',
      ).bind(REAL_JOIN_KEY, next).run();
      return new Response(JSON.stringify({ ok: true, address: next }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const init = { method: request.method, headers: request.headers };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    const body = await request.text();
    if (body) init.body = body;
  }

  // The Elite server is a real Paper process. Pass its settings, files, power
  // actions and commands through to the authenticated local bridge.
  const realMatch = /\/servers\/([^/]+)\/(software\/game-settings|files\/(?:list|contents|write)|power|command)$/.exec(url.pathname);
  if (realMatch && decodeURIComponent(realMatch[1]) === REAL_UUID) {
    const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(REAL_CONSOLE_KEY).first();
    const base = String(row?.v || '').replace(/\/+$/, '');
    if (base) {
      const tail = realMatch[2];
      let bridgePath = tail;
      let bridgeMethod = request.method;
      let bridgeBody = init.body;
      if (tail === 'software/game-settings') {
        bridgePath = 'api/settings';
        if (bridgeMethod === 'GET') {
          const res = await fetch(`${base}/${bridgePath}?token=${REAL_TOKEN}`);
          const data = await res.json().catch(() => ({}));
          return new Response(JSON.stringify({ values: data.values || {} }), {
            status: res.status, headers: { 'Content-Type': 'application/json' },
          });
        }
        if (bridgeMethod === 'PATCH') {
          let payload = {};
          try { payload = JSON.parse(String(bridgeBody || '{}')); } catch {}
          const res = await fetch(`${base}/${bridgePath}?token=${REAL_TOKEN}`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ values: payload.values || payload }),
          });
          const data = await res.json().catch(() => ({}));
          return new Response(JSON.stringify({ values: data.values || {} }), {
            status: res.status, headers: { 'Content-Type': 'application/json' },
          });
        }
      } else if (tail === 'power') {
        bridgePath = 'api/power';
      } else if (tail === 'files/list') {
        bridgePath = 'api/files';
        const rowUrl = new URL(url.href);
        bridgeBody = undefined;
        const dir = rowUrl.searchParams.get('directory') || '/';
        const res = await fetch(`${base}/${bridgePath}?token=${REAL_TOKEN}&dir=${encodeURIComponent(dir)}`);
        const data = await res.json().catch(() => ({}));
        return new Response(JSON.stringify({
          directory: dir,
          entries: data.entries || data.files || [],
          files: data.entries || data.files || [],
        }), { status: res.status, headers: { 'Content-Type': 'application/json' } });
      } else if (tail === 'files/contents') {
        bridgePath = 'api/file';
        const rowUrl = new URL(url.href);
        const path = rowUrl.searchParams.get('path') || '';
        const res = await fetch(`${base}/${bridgePath}?token=${REAL_TOKEN}&path=${encodeURIComponent(path)}`);
        const text = await res.text();
        return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } });
      } else if (tail === 'files/write') {
        bridgePath = 'api/file';
        try {
          const payload = JSON.parse(String(bridgeBody || '{}'));
          bridgeBody = JSON.stringify({ path: payload.path || '', content: payload.content ?? '' });
        } catch {}
      } else if (tail === 'command') {
        bridgePath = 'api/cmd';
        try {
          const payload = JSON.parse(String(bridgeBody || '{}'));
          bridgeBody = JSON.stringify({ cmd: payload.command || payload.cmd || '' });
        } catch {}
      }
      const headers = { 'x-mighty-token': REAL_TOKEN };
      if (bridgeBody && !String(init.headers.get?.('content-type') || '').includes('json')) headers['Content-Type'] = 'application/json';
      const res = await fetch(`${base}/${bridgePath}?token=${REAL_TOKEN}`, {
        method: bridgeMethod === 'PATCH' ? 'POST' : bridgeMethod,
        headers,
        body: bridgeBody,
      });
      const text = await res.text();
      return new Response(text, { status: res.status, headers: { 'Content-Type': 'application/json' } });
    }
  }

  let response;
  try {
    response = await globalThis.fetch(url.href, init);
  } catch (err) {
    response = serverError(err);
  }

  // Point the demo server's console ticket at the live tunnel recorded by the
  // local agent, so the panel always drives the real Paper process.
  if (url.pathname.includes(`/servers/${REAL_UUID}/websocket`) && response.ok) {
    const row = await env.DB.prepare('SELECT v FROM kv WHERE k = ?').bind(REAL_CONSOLE_KEY).first();
    if (row?.v) {
      const payload = await response.json().catch(() => null);
      if (payload && typeof payload === 'object') {
        payload.socket = String(row.v).replace(/^https:\/\//, 'wss://');
        payload.token = REAL_TOKEN;
        response = new Response(JSON.stringify(payload), {
          status: response.status,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }
  }

  const current = JSON.stringify(backendDb);
  if (current !== stored) {
    try {
      await writeDb(env, current);
    } catch (err) {
      // The answer is still useful; surface the write failure in the header so
      // the panel's next request can retry from a fresh read.
      const merged = new Headers(response.headers);
      merged.set('X-Mightycraft-Storage', `error: ${err?.message || err}`);
      response = new Response(response.body, { status: response.status, headers: merged });
    }
  }
  return response;
}

// One database object is shared by every request in this isolate, so requests
// are queued to keep a read-modify-write from interleaving with another.
let queue = Promise.resolve();

export function handleApi(request, env) {
  const run = queue.then(
    () => processRequest(request, env),
    () => processRequest(request, env),
  );
  queue = run.then(() => {}, () => {});
  return run;
}
