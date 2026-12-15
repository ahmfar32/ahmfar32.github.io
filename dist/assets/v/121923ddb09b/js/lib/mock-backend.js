/**
 * Mightycraft demo backend.
 *
 * GitHub Pages serves static files only: it cannot run PHP, a database or a
 * Minecraft process. So this module answers the site's API in the browser,
 * keeping accounts, services and files in localStorage, and simulates the
 * panel's Wings socket. It is installed by `api.js` before the app boots, so
 * every `/api/v1/orgs/mcserverhost/*` call lands here instead of the network.
 *
 * What is real: sign-up, sign-in, sessions, the catalogue, checkout, created
 * services/servers, the panel, the file manager (`server.properties`), power
 * buttons and the console text. What is simulated: the Minecraft process
 * itself, resource stats and the join address. The console says so in its
 * first line, and the panel shows a small "simulated" badge.
 *
 * The storefront catalogue is the original public catalogue, rebranded by the
 * rest of the site (`mock-catalog.js`). Free servers use the same free plan.
 */
import { PRODUCTS } from './mock-catalog.js';

const DB_KEY = '__mightycraft_demo_db_v1';
const DB_VERSION = 1;
const ORG_PATH = '/api/v1/orgs/mcserverhost';
const BASE_DOMAIN = 'mightycraft.gg';
const MB = 1024 * 1024;
// This module is also the server's API (see `server/backend.js`). There the
// shim answers `/api`; in a browser it only answers it on the static hosts,
// where no server exists. On the Cloudflare deployment the real backend does.
const SERVER_SIDE = globalThis.__MIGHTY_SERVER === true;
const STATIC_HOSTS = /(^|\.)github\.io$|^(localhost|127\.0\.0\.1|\[::1\]|::1)$/i;
const INTERCEPT_API = SERVER_SIDE
  || (typeof location !== 'undefined' && STATIC_HOSTS.test(location.hostname));
const DEMO_EMAIL = 'mightmess150@gmail.com';
const DEMO_PASSWORD = '25802580';
const DEMO_USERNAME = 'MightyAdmin';
const DEMO_UUID = 'd3f1a2b4-5c6d-4e7f-8a9b-0c1d2e3f4a5b';
// The address of the real Paper server that runs outside Cloudflare. On the
// Cloudflare Worker this is published by the cloud VM into D1; the fallback is
// for the static/local clone.
const REAL_JOIN_ADDRESS = globalThis.__MIGHTY_JOIN_ADDRESS || 'cheerleader-destined.tun.ply.gg';
const REAL_CONSOLE_URL = 'wss://adjacent-cables-predictions-outdoors.trycloudflare.com';
const REAL_CONSOLE_TOKEN = 'mct_25802580_mighty_real_console';
const DEMO_SERVER = {
  uuid: DEMO_UUID,
  name: 'Mightycraft Elite',
  hostname: 'Mightycraft Elite',
  subdomain: 'mightcraft',
  productId: 155,
  pricingId: 459,
  planLabel: 'Mightycraft Elite',
  complimentary: true,
  locationId: 1,
  specialization: 'minecraft-paper',
  version: '26.4',
  joinAddress: REAL_JOIN_ADDRESS,
  description: 'A real Paper 26.4 server, 64 GB Mightycraft Elite plan, free for this Mightycraft account.',
  gift: true,
};
const WRITE_AT_HEADER = 'Coritan-Wrote-At';

/* â”€â”€ storage â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function storage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function readStored() {
  try {
    const raw = storage()?.getItem(DB_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function randomId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function hashContent(text) {
  let h = 5381;
  const value = String(text ?? '');
  for (let i = 0; i < value.length; i += 1) h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  return `h${value.length.toString(36)}${h.toString(36)}`;
}

/* â”€â”€ default server content â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const SERVER_PROPERTIES = `#Minecraft server properties
#Mightycraft demo server - served from your browser
server-port=25565
motd=Mightycraft Free Server
max-players=20
online-mode=true
pvp=true
difficulty=easy
gamemode=survival
level-name=world
level-seed=
allow-flight=false
allow-nether=true
enable-command-block=false
spawn-protection=16
view-distance=10
simulation-distance=10
white-list=false
enforce-whitelist=false
`;

function initialFiles(server) {
  return {
    '/server.properties': SERVER_PROPERTIES,
    '/eula.txt': 'eula=true\n',
    '/bukkit.yml': 'settings:\n  connection-throttle: -1\n',
    '/ops.json': '[]\n',
    '/plugins/.keep': '',
    '/logs/latest.log': `[00:00:00] [Server thread/INFO]: Starting minecraft server version ${server.version}\n[00:00:00] [Server thread/INFO]: Loading properties\n[00:00:02] [Server thread/INFO]: Preparing level "world"\n[00:00:04] [Server thread/INFO]: Done (4.812s)! For help, type "help"\n`,
    '/world/level.dat': '',
  };
}

/* â”€â”€ seed â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function freshDb() {
  return {
    version: DB_VERSION,
    seeded: false,
    seq: { user: 1000, service: 5000 },
    users: [],
    servers: [],
    files: {},
    tokens: {},
  };
}

function findProduct(id) {
  return PRODUCTS.find((p) => String(p.id) === String(id)) || PRODUCTS.find((p) => p.metadata?.free_tier) || PRODUCTS[0];
}

function planNumbers(product) {
  const meta = product?.metadata || {};
  const schema = product?.config_schema || {};
  return {
    ramMb: Number(schema.ram_mb) || (Number(meta.ram_gb) || 4) * 1024,
    vcpu: Number(meta.vcpu) || Number(schema.vcpu) || 2,
    diskMb: Number(schema.disk_mb) || (Number(meta.disk_gb) || 10) * 1024,
  };
}

function createServer(db, user, options = {}) {
  const product = findProduct(options.productId);
  const numbers = planNumbers(product);
  const uuid = options.uuid || randomId();
  const subdomain = uniqueSubdomain(db, options.subdomain || slugify(options.name || 'my-server'));
  const createdAt = nowIso();
  db.seq.service += 1;
  const location = locationById(options.locationId) || locationById(1);
  const server = {
    uuid,
    ownerId: user.id,
    serviceId: db.seq.service,
    name: options.name || 'My Server',
    hostname: options.hostname || options.name || 'My Server',
    subdomain,
    baseDomain: BASE_DOMAIN,
    joinAddress: options.joinAddress || `${subdomain}.${BASE_DOMAIN}`,
    productId: product?.id ?? 135,
    pricingId: options.pricingId ?? (product?.metadata?.free_tier ? 401 : 459),
    planName: options.planLabel || product?.name || 'Free',
    productSlug: product?.slug || 'mcs-minecraft-cx-free',
    free: Boolean(product?.metadata?.free_tier),
    ramMb: numbers.ramMb,
    vcpu: numbers.vcpu,
    diskMb: numbers.diskMb,
    locationId: location.id,
    locationName: location.name,
    locationCode: location.code,
    nodeName: `mighty-${location.code}-01`,
    specialization: options.specialization || 'minecraft-paper',
    version: options.version || '26.4',
    edition: 'java',
    description: options.description || 'A Mightycraft demo server.',
    power: 'running',
    startedAt: Date.now(),
    sleepPolicy: product?.metadata?.free_tier ? 'free' : 'none',
    createdAt,
    updatedAt: createdAt,
    gift: Boolean(options.gift),
    comped: Boolean(options.complimentary),
  };
  db.servers.push(server);
  db.files[uuid] = initialFiles(server);
  return server;
}

function uniqueSubdomain(db, base) {
  const wanted = slugify(base) || 'my-server';
  let candidate = wanted;
  let n = 1;
  const taken = new Set(db.servers.map((s) => String(s.subdomain || '').toLowerCase()));
  while (taken.has(candidate.toLowerCase())) {
    n += 1;
    candidate = `${wanted}-${n}`;
  }
  return candidate;
}

function slugify(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
}

const LOCATIONS = [
  { id: 1, code: 'fra', name: 'Frankfurt', country_code: 'DE', timezone: 'Europe/Berlin', sort_order: 10, is_active: 1, usage_percent: 38 },
  { id: 2, code: 'iad', name: 'Ashburn', country_code: 'US', timezone: 'America/New_York', sort_order: 20, is_active: 1, usage_percent: 54 },
  { id: 3, code: 'lhr', name: 'London', country_code: 'GB', timezone: 'Europe/London', sort_order: 30, is_active: 1, usage_percent: 29 },
  { id: 4, code: 'pdx', name: 'Portland', country_code: 'US', timezone: 'America/Los_Angeles', sort_order: 40, is_active: 1, usage_percent: 33 },
  { id: 5, code: 'sin', name: 'Singapore', country_code: 'SG', timezone: 'Asia/Singapore', sort_order: 50, is_active: 1, usage_percent: 47 },
  { id: 130190, code: 'bom', name: 'Mumbai', country_code: 'IN', timezone: 'Asia/Kolkata', sort_order: 70, is_active: 1, usage_percent: 41 },
];

function locationById(id) {
  return LOCATIONS.find((row) => String(row.id) === String(id)) || null;
}

function seedIfNeeded(db) {
  if (!db.seeded) {
    db.seq.user += 1;
    const user = {
      id: db.seq.user,
      uuid: randomId(),
      email: DEMO_EMAIL,
      username: DEMO_USERNAME,
      password: DEMO_PASSWORD,
      first_name: 'Mighty',
      last_name: 'Craft',
      email_verified: true,
      has_password: true,
      root_admin: false,
      marketing_consent: false,
      created_at: nowIso(),
    };
    db.users.push(user);
    createServer(db, user, DEMO_SERVER);
    db.seeded = true;
  }
  // A database from an older run may have lost the demo account; the servers
  // are left alone, because a deleted server must not come back.
  if (!db.users.some((u) => String(u.email).toLowerCase() === DEMO_EMAIL)) {
    db.seq.user += 1;
    db.users.push({
      id: db.seq.user,
      uuid: randomId(),
      email: DEMO_EMAIL,
      username: DEMO_USERNAME,
      password: DEMO_PASSWORD,
      first_name: 'Mighty',
      last_name: 'Craft',
      email_verified: true,
      has_password: true,
      root_admin: false,
      marketing_consent: false,
      created_at: nowIso(),
    });
  }
}

/** Repair servers saved by an older demo build: a comped plan is not the free tier. */
function normaliseServers(db) {
  for (const server of db.servers) {
    const product = findProduct(server.productId);
    server.free = Boolean(product?.metadata?.free_tier);
    server.sleepPolicy = server.free ? 'free' : 'none';
    if (server.gift) server.comped = true;
    // The first demo seed was 16 GB. Anyone who still has it gets the best
    // plan instead, without touching a server they created themselves.
    if (String(server.uuid) === DEMO_UUID && String(server.productId) === '146') {
      const best = findProduct(155);
      const numbers = planNumbers(best);
      server.productId = 155;
      server.pricingId = 459;
      server.planName = 'Mightycraft Elite';
      server.productSlug = best?.slug || server.productSlug;
      server.ramMb = numbers.ramMb;
      server.vcpu = numbers.vcpu;
      server.diskMb = numbers.diskMb;
      server.description = 'The 64 GB Mightycraft Elite plan, free for this Mightycraft account.';
    }
  }
}

function loadDb() {
  const stored = readStored();
  const db = stored && stored.version === DB_VERSION ? stored : freshDb();
  db.users = Array.isArray(db.users) ? db.users : [];
  db.servers = Array.isArray(db.servers) ? db.servers : [];
  db.files = db.files && typeof db.files === 'object' ? db.files : {};
  db.tokens = db.tokens && typeof db.tokens === 'object' ? db.tokens : {};
  db.seq = db.seq && typeof db.seq === 'object' ? db.seq : { user: 1000, service: 5000 };
  seedIfNeeded(db);
  normaliseServers(db);
  // A power transition left behind by a reload settles to its end state.
  for (const server of db.servers) {
    if (server.power === 'starting' || server.power === 'restarting') server.power = 'running';
    if (server.power === 'stopping') server.power = 'stopped';
    server.power = server.power || 'running';
  }
  return db;
}

const db = loadDb();

function save() {
  try {
    storage()?.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* Private mode: the session lasts for this page. */
  }
}

/* â”€â”€ small helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function lower(value) {
  return String(value || '').toLowerCase();
}

function userById(id) {
  return db.users.find((row) => Number(row.id) === Number(id)) || null;
}

function userByLogin(value) {
  const wanted = lower(value).trim();
  return db.users.find((row) => lower(row.email) === wanted || lower(row.username) === wanted) || null;
}

function publicUser(user) {
  return {
    id: user.id,
    uuid: user.uuid || randomId(),
    email: user.email,
    username: user.username,
    chat_handle: user.username,
    first_name: user.first_name || '',
    last_name: user.last_name || '',
    name_first: user.first_name || '',
    name_last: user.last_name || '',
    email_verified: user.email_verified !== false,
    is_verified: user.email_verified !== false,
    has_password: true,
    root_admin: Boolean(user.root_admin),
    marketing_consent: Boolean(user.marketing_consent),
    created_at: user.created_at || nowIso(),
    credit_currency: 'USD',
    credit_balance: 0,
    new_account_notice: null,
    two_factor_enabled: false,
  };
}

function headerFrom(init, name) {
  const headers = init?.headers;
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  const wanted = lower(name);
  for (const key of Object.keys(headers)) if (lower(key) === wanted) return String(headers[key]);
  return '';
}

function tokenUser(init) {
  const auth = headerFrom(init, 'Authorization');
  const match = /^Bearer\s+mc_at_(\d+)_/i.exec(auth);
  if (!match) return null;
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  const row = db.tokens[token];
  if (!row || row.kind !== 'access') return null;
  return userById(row.userId);
}

function issueTokens(user) {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 9)}`;
  const access = `mc_at_${user.id}_${stamp}`;
  const refresh = `mc_rt_${user.id}_${stamp}`;
  db.tokens[access] = { userId: user.id, kind: 'access', at: Date.now() };
  db.tokens[refresh] = { userId: user.id, kind: 'refresh', at: Date.now() };
  // Keep the store small; old sessions are not worth remembering in a demo.
  const rows = Object.entries(db.tokens).filter(([, row]) => row.userId === user.id);
  rows.sort((a, b) => a[1].at - b[1].at);
  while (rows.length > 12) {
    const [key] = rows.shift();
    delete db.tokens[key];
  }
  save();
  return {
    access_token: access,
    refresh_token: refresh,
    token_type: 'Bearer',
    expires_in: 3600,
    refresh_token_expires_in: 60 * 60 * 24 * 30,
  };
}

function fail(status, detail, code) {
  const err = new Error(typeof detail === 'string' ? detail : (detail?.message || 'Request failed'));
  err.status = status;
  err.detail = detail;
  if (code) err.code = code;
  throw err;
}

function requireUser(init) {
  const user = tokenUser(init);
  if (!user) fail(401, 'Sign in to continue.');
  return user;
}

/* â”€â”€ service / server projections â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function toServiceRow(server) {
  const join = server.joinAddress;
  return {
    id: server.serviceId,
    org_service_id: server.serviceId,
    org_customer_id: server.ownerId,
    server_uuid: server.uuid,
    uuid: server.uuid,
    status: 'active',
    name: server.name,
    hostname: server.hostname,
    product_name: server.planName,
    product_slug: server.productSlug,
    product: {
      id: server.productId,
      name: server.planName,
      slug: server.productSlug,
      metadata: { module_name: 'container', game: 'minecraft', free_tier: server.free },
    },
    module_name: 'container',
    config: {
      server_uuid: server.uuid,
      location_id: server.locationId,
      specialization_slug: server.specialization,
      software_version: server.version,
      free_tier: server.free,
      billing_cycle: 'monthly',
      gameproxy_fqdn: join,
      base_domain: server.baseDomain,
      demo: true,
    },
    resource: {
      uuid: server.uuid,
      type: 'container',
      label: server.name,
      address: join,
      detail: {
        join_address: join,
        location: server.locationName,
        node: server.nodeName,
        edition: 'java',
      },
    },
    join_address: join,
    subdomain: server.subdomain,
    base_domain: server.baseDomain,
    memory_mb: server.ramMb,
    cpu_percent: server.vcpu * 100,
    disk_mb: server.diskMb,
    org_product_id: server.productId,
    org_pricing_id: server.pricingId,
    price: 0,
    currency: 'USD',
    billing_cycle: 'monthly',
    created_at: server.createdAt,
    updated_at: server.updatedAt,
    termination_date: null,
    suspension_reason: null,
    open_invoice_id: null,
    awaiting_payment: false,
    is_owner: true,
    permissions: ['*'],
    sleep_policy: server.sleepPolicy,
    is_free: server.free,
    comped: Boolean(server.gift) || Boolean(server.comped),
    description: server.description,
    location_name: server.locationName,
    node_name: server.nodeName,
    version: server.version,
  };
}

function powerBlock(server) {
  return {
    state: server.power,
    age_seconds: 1,
    observed_at: nowIso(),
    stale: false,
    source: 'daemon',
  };
}

function toServerDetail(server) {
  const row = toServiceRow(server);
  const memoryLimit = server.ramMb * MB;
  return {
    ...row,
    is_free: server.free,
    limits: {
      cpu_percent: server.vcpu * 100,
      memory_mb: server.ramMb,
      disk_mb: server.diskMb,
      memory_limit_bytes: memoryLimit,
      disk_limit_bytes: server.diskMb * MB,
    },
    power: powerBlock(server),
    install: null,
    lock: { locked: false },
    sleep: { policy: server.sleepPolicy || 'free', phase: server.power === 'running' ? 'awake' : 'sleeping' },
    software: {
      specialization_slug: server.specialization,
      game_version: server.version,
      edition: 'java',
    },
    edition: 'java',
    players_online: 0,
    max_players: 20,
    features: { snapshots: false, backups: false, databases: false, subusers: false },
    capabilities: {
      'file.read-content': true,
      'control.console': true,
      'control.start': true,
      'control.stop': true,
      'control.restart': true,
    },
    outage: null,
    demo: true,
  };
}

function serverForUser(uuid, user) {
  const server = db.servers.find((row) => String(row.uuid) === String(uuid));
  if (!server) fail(404, 'Server not found.');
  if (Number(server.ownerId) !== Number(user.id)) fail(403, 'You do not have permission to view this server.');
  return server;
}

function serviceForUser(id, user) {
  const server = db.servers.find((row) => String(row.serviceId) === String(id));
  if (!server) fail(404, 'Service not found.');
  if (Number(server.ownerId) !== Number(user.id)) fail(403, 'You do not have permission to view this service.');
  return server;
}

function refreshUpdated(server) {
  server.updatedAt = nowIso();
  save();
}

/* â”€â”€ console simulation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const consoleHistory = new Map();
const openSockets = new Map();

function consoleLines(uuid) {
  if (!consoleHistory.has(uuid)) {
    consoleHistory.set(uuid, [
      '[Mightycraft] This panel is simulated; commands and files are demo actions.',
      `[Mightycraft] The real Paper ${DEMO_SERVER.version} server is online at ${REAL_JOIN_ADDRESS}.`,
    ]);
  }
  return consoleHistory.get(uuid);
}

function pushConsole(uuid, lines) {
  const history = consoleLines(uuid);
  for (const line of lines) history.push(line);
  while (history.length > 400) history.shift();
  for (const socket of openSockets.get(uuid) || []) {
    for (const line of lines) socket.emit('console output', [line]);
  }
}

function startupLines(server) {
  return [
    `[Server thread/INFO]: Starting minecraft server version ${server.version}`,
    '[Server thread/INFO]: Loading properties',
    '[Server thread/INFO]: Preparing level "world"',
    '[Server thread/INFO]: Preparing spawn area: 100%',
    '[Server thread/INFO]: Done (4.812s)! For help, type "help"',
  ];
}

function transitionPower(server, next) {
  const was = server.power;
  if (next === 'start' || next === 'wake') {
    if (was === 'running') return { state: 'running' };
    server.power = 'starting';
    refreshUpdated(server);
    pushConsole(server.uuid, ['[Mightycraft] Starting the server...']);
    setTimeout(() => {
      server.power = 'running';
      server.startedAt = Date.now();
      refreshUpdated(server);
      pushConsole(server.uuid, startupLines(server));
      for (const socket of openSockets.get(server.uuid) || []) socket.emit('status', ['running']);
    }, 1500);
    return { state: 'starting' };
  }
  if (next === 'restart') {
    server.power = 'starting';
    refreshUpdated(server);
    pushConsole(server.uuid, ['[Mightycraft] Restarting the server...', '[Server thread/INFO]: Stopping server']);
    setTimeout(() => {
      server.power = 'running';
      server.startedAt = Date.now();
      refreshUpdated(server);
      pushConsole(server.uuid, startupLines(server));
      for (const socket of openSockets.get(server.uuid) || []) socket.emit('status', ['running']);
    }, 1800);
    return { state: 'starting' };
  }
  if (next === 'stop' || next === 'kill' || next === 'sleep') {
    if (was === 'stopped') return { state: 'stopped' };
    server.power = 'stopping';
    refreshUpdated(server);
    pushConsole(server.uuid, ['[Server thread/INFO]: Stopping server']);
    setTimeout(() => {
      server.power = 'stopped';
      refreshUpdated(server);
      pushConsole(server.uuid, ['[Server thread/INFO]: Saving worlds', '[Server thread/INFO]: ThreadedAnvilChunkStorage: All dimensions are saved']);
      for (const socket of openSockets.get(server.uuid) || []) socket.emit('status', ['stopped']);
    }, 1200);
    return { state: 'stopping' };
  }
  return { state: server.power };
}

function runCommand(server, command) {
  const text = String(command || '').trim();
  if (!text) return;
  const uuid = server.uuid;
  pushConsole(uuid, [`> ${text}`]);
  const [name, ...rest] = text.replace(/^\//, '').split(/\s+/);
  const arg = rest.join(' ');
  switch (lower(name)) {
    case 'list':
      pushConsole(uuid, ['[Server thread/INFO]: There are 0 of a max of 20 players online:']);
      break;
    case 'help':
      pushConsole(uuid, [
        '[Server thread/INFO]: /list /say <message> /stop /help /seed /time /weather /whitelist',
        '[Mightycraft] This is a simulated console. Commands are answered locally.',
      ]);
      break;
    case 'say':
      pushConsole(uuid, [`[Server] ${arg || ''}`]);
      break;
    case 'seed':
      pushConsole(uuid, ['[Server thread/INFO]: Seed: [1234567890123456789]']);
      break;
    case 'time':
      pushConsole(uuid, ['[Server thread/INFO]: The time is 1000']);
      break;
    case 'weather':
      pushConsole(uuid, ['[Server thread/INFO]: Set the weather to clear']);
      break;
    case 'whitelist':
      pushConsole(uuid, ['[Server thread/INFO]: There are no whitelisted players']);
      break;
    case 'stop':
      transitionPower(server, 'stop');
      break;
    default:
      pushConsole(uuid, [`[Server thread/INFO]: Unknown command. Type "help" for help.`]);
  }
}

class DemoConsoleSocket {
  constructor(url) {
    this.url = String(url || '');
    this.readyState = 0;
    this.CONNECTING = 0;
    this.OPEN = 1;
    this.CLOSING = 2;
    this.CLOSED = 3;
    this.onopen = null;
    this.onmessage = null;
    this.onclose = null;
    this.onerror = null;
    this._timers = [];
    this._closed = false;
    const token = new URL(this.url, window.location.href).searchParams.get('token') || '';
    this._uuid = decodeURIComponent(token);
    this._openTimer = setTimeout(() => {
      if (this._closed) return;
      this.readyState = 1;
      try {
        this.onopen?.({ type: 'open' });
      } catch {
        /* the caller's problem */
      }
      const set = openSockets.get(this._uuid) || new Set();
      set.add(this);
      openSockets.set(this._uuid, set);
      const server = db.servers.find((row) => row.uuid === this._uuid);
      if (!server) return;
      this.emit('status', [server.power === 'running' ? 'running' : server.power]);
      for (const line of consoleLines(this._uuid).slice(-120)) this.emit('console output', [line]);
      this._timers.push(setInterval(() => this._sendStats(), 1000));
      this._timers.push(setInterval(() => {
        this.emitEvent('console control', [{ type: 'keepalive' }]);
      }, 15000));
    }, 40);
  }

  emit(event, args) {
    if (this._closed || this.readyState !== 1) return;
    try {
      this.onmessage?.({ data: JSON.stringify({ event, args }) });
    } catch {
      /* one bad listener must not stop the next frame */
    }
  }

  emitEvent(event, args) {
    this.emit(event, args);
  }

  _sendStats() {
    const server = db.servers.find((row) => row.uuid === this._uuid);
    if (!server) return;
    const running = server.power === 'running';
    const memLimit = server.ramMb * MB;
    const memory = running ? Math.round(memLimit * (0.54 + Math.random() * 0.12)) : 0;
    const cpu = running ? 8 + Math.random() * 18 : 0;
    const uptime = running ? Math.max(1000, Date.now() - (server.startedAt || Date.now())) : 0;
    this.emit('stats', [{
      state: running ? 'running' : (server.power === 'stopped' ? 'stopped' : server.power),
      utilization: {
        cpu_absolute: Number(cpu.toFixed(2)),
        memory_bytes: memory,
        memory_limit_bytes: memLimit,
        disk_bytes: Math.round(server.diskMb * MB * 0.12),
        disk_limit_bytes: server.diskMb * MB,
        uptime,
        network: { rx_bytes: 1024 * 512, tx_bytes: 1024 * 640 },
      },
    }]);
  }

  send(data) {
    if (this._closed || this.readyState !== 1) return;
    let payload = null;
    try {
      payload = JSON.parse(String(data));
    } catch {
      return;
    }
    const event = payload?.event;
    const args = Array.isArray(payload?.args) ? payload.args : [];
    const server = db.servers.find((row) => row.uuid === this._uuid);
    if (!server) return;
    if (event === 'send logs') {
      this.emit('status', [server.power === 'running' ? 'running' : server.power]);
      for (const line of consoleLines(this._uuid).slice(-120)) this.emit('console output', [line]);
      return;
    }
    if (event === 'send stats') {
      this._sendStats();
      return;
    }
    if (event === 'send command') {
      runCommand(server, args[0]);
      return;
    }
    if (event === 'set state') {
      transitionPower(server, lower(args[0]));
      return;
    }
    if (event === 'ping') {
      this.emit('pong', []);
    }
  }

  close() {
    this._closed = true;
    clearTimeout(this._openTimer);
    for (const timer of this._timers) {
      clearInterval(timer);
      clearTimeout(timer);
    }
    this._timers = [];
    const set = openSockets.get(this._uuid);
    if (set) {
      set.delete(this);
      if (!set.size) openSockets.delete(this._uuid);
    }
    const was = this.readyState;
    this.readyState = 3;
    if (was !== 3) {
      try {
        this.onclose?.({ code: 1000, reason: 'closed' });
      } catch {
        /* ignore */
      }
    }
  }

  addEventListener(type, listener) {
    if (type === 'open') this.onopen = listener;
    if (type === 'message') this.onmessage = listener;
    if (type === 'close') this.onclose = listener;
    if (type === 'error') this.onerror = listener;
  }

  removeEventListener() {}
}

/* â”€â”€ storefront shapes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

const SOFTWARE = [
  { slug: 'minecraft-paper', name: 'Paper', description: 'A high-performance Spigot fork. The recommended choice for plugins and survival servers.', group: 'recommended', family: 'paper', mcjars: 'PAPER', edition: 'java', icon: 'https://s3.mcjars.app/icons/paper.png', color: '#444444', versioned: true },
  { slug: 'minecraft-vanilla', name: 'Vanilla', description: 'The official Minecraft Java server, unmodified.', group: 'recommended', family: 'vanilla', mcjars: 'VANILLA', edition: 'java', icon: 'https://s3.mcjars.app/icons/vanilla.png', color: '#6f6f6f', versioned: true },
  { slug: 'minecraft-fabric', name: 'Fabric', description: 'A lightweight mod loader with fast updates and a huge mod catalogue.', group: 'recommended', family: 'fabric', mcjars: 'FABRIC', edition: 'java', icon: 'https://s3.mcjars.app/icons/fabric.png', color: '#dbd0b4', versioned: true },
  { slug: 'minecraft-forge', name: 'Forge', description: 'The classic mod loader for large modpacks.', group: 'recommended', family: 'forge', mcjars: 'FORGE', edition: 'java', icon: 'https://s3.mcjars.app/icons/forge.png', color: '#8a6a4a', versioned: true },
  { slug: 'minecraft-purpur', name: 'Purpur', description: 'Paper with extra configuration and performance options.', group: 'recommended', family: 'purpur', mcjars: 'PURPUR', edition: 'java', icon: 'https://s3.mcjars.app/icons/purpur.png', color: '#a06bd4', versioned: true },
  { slug: 'minecraft-neoforge', name: 'NeoForge', description: 'The modern fork of Forge for current modpacks.', group: 'recommended', family: 'neoforge', mcjars: 'NEOFORGE', edition: 'java', icon: 'https://s3.mcjars.app/icons/neoforge.png', color: '#cc7a2e', versioned: true },
  { slug: 'minecraft-pumpkin', name: 'Pumpkin', description: 'A fast, lightweight Minecraft server written in Rust.', group: 'other', family: 'pumpkin', mcjars: 'PUMPKIN', edition: 'java', icon: 'https://s3.mcjars.app/icons/pumpkin.png', color: '#e39b2f', versioned: true },
  { slug: 'minecraft-velocity', name: 'Velocity', description: 'A modern, high-performance proxy for Minecraft networks.', group: 'proxies', family: 'velocity', mcjars: 'VELOCITY', edition: 'java', icon: 'https://s3.mcjars.app/icons/velocity.png', color: '#3ec6d8', versioned: true },
  { slug: 'minecraft-waterfall', name: 'Waterfall', description: 'A BungeeCord fork with better performance.', group: 'proxies', family: 'waterfall', mcjars: 'WATERFALL', edition: 'java', icon: 'https://s3.mcjars.app/icons/waterfall.png', color: '#4d8fd1', versioned: true },
  { slug: 'minecraft-bungeecord', name: 'BungeeCord', description: 'The original Minecraft proxy for linking servers together.', group: 'proxies', family: 'bungeecord', mcjars: 'BUNGEECORD', edition: 'java', icon: 'https://s3.mcjars.app/icons/bungeecord.png', color: '#d0a43b', versioned: true },
  { slug: 'minecraft-bedrock', name: 'Bedrock', description: 'Bedrock Dedicated Server for phones, consoles and Windows.', group: 'bedrock', family: 'bedrock', mcjars: 'BEDROCK', edition: 'bedrock', icon: 'https://s3.mcjars.app/icons/bedrock.png', color: '#4caf50', versioned: true },
  { slug: 'minecraft-geyser', name: 'Geyser', description: 'Let Bedrock players join a Java server.', group: 'bedrock', family: 'geyser', mcjars: 'GEYSER', edition: 'bedrock', icon: 'https://s3.mcjars.app/icons/geyser.png', color: '#6ab04c', versioned: true },
];

function specializationRow(item) {
  return {
    uuid: randomId(),
    slug: item.slug,
    name: item.name,
    description: item.description,
    runtime_template_slug: 'java-25',
    org_id: null,
    default_variables: { SERVER_JARFILE: 'server.jar', MC_VERSION: 'latest' },
    metadata: {
      category: 'games',
      game: 'minecraft',
      mcjars_type: item.mcjars,
      kind: 'server',
      version_source: 'mcjars',
      version_variable: 'MC_VERSION',
      runtime_family: item.family,
      source_identifier: item.mcjars,
    },
    category: 'games',
    versioned: item.versioned,
    version_variable: 'MC_VERSION',
    version_source_slug: 'mcjars',
    software_identifier: item.mcjars,
    runtime_family: item.family,
    icon_url: item.icon,
    color: item.color,
    group: item.group,
    deprecated: false,
  };
}

const VERSIONS = [
  '26.4', '26.3', '26.2', '26.1',
  '1.21.11', '1.21.9', '1.21.8', '1.21.7', '1.21.6', '1.21.5', '1.21.4', '1.21.3', '1.21.1',
  '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5', '1.12.2', '1.8.9',
];

function versionRows() {
  return VERSIONS.map((name, index) => ({
    version_id: name,
    name,
    required_java: index < 12 ? 25 : 21,
    supported: true,
    build_number: 1,
    recommended_runtime_name: index < 12 ? 'Java 25' : 'Java 21',
    recommended_runtime_slug: index < 12 ? 'java-25' : 'java-21',
  }));
}

const SUGGESTION_WORDS = ['ember', 'willow', 'comet', 'harbor', 'maple', 'quartz', 'falcon', 'meadow', 'atlas', 'thunder'];

function nameSuggestions(count) {
  const out = [];
  for (let i = 0; i < Math.max(1, Math.min(8, count || 5)); i += 1) {
    const word = SUGGESTION_WORDS[(Math.floor(Math.random() * SUGGESTION_WORDS.length) + i) % SUGGESTION_WORDS.length];
    const sub = `${word}${Math.floor(10 + Math.random() * 89)}`;
    out.push({ display_name: `${word[0].toUpperCase()}${word.slice(1)} ${Math.floor(10 + Math.random() * 89)}`, subdomain: sub, fqdn: `${sub}.${BASE_DOMAIN}` });
  }
  return out;
}

function productList(query) {
  const category = lower(query.get('category'));
  let rows = PRODUCTS.slice();
  if (category === 'external') rows = rows.filter((p) => lower(p.metadata?.product_kind) === 'external_server');
  else if (category) rows = rows.filter((p) => lower(p.metadata?.storefront_category) === category);
  const game = lower(query.get('game'));
  if (game) rows = rows.filter((p) => !p.metadata?.game || lower(p.metadata.game) === game);
  const search = lower(query.get('q') || query.get('search'));
  if (search) rows = rows.filter((p) => lower(`${p.name} ${p.slug} ${p.description}`).includes(search));
  const perPage = Number(query.get('per_page'));
  if (Number.isFinite(perPage) && perPage > 0) rows = rows.slice(0, perPage);
  return { products: rows, items: rows, total: rows.length };
}

const branding = {
  org_slug: 'mcserverhost',
  org_name: 'Mightycraft',
  company_name: 'Mightycraft',
  logo_url: '/assets/images/logo-128.png',
  favicon_url: '/assets/images/favicon.png',
  primary_color: '#1AD76F',
  secondary_color: '#060606',
  support_email: 'support@mcserverhost.com',
  legal_name: 'Mightycraft',
  registered_address: '',
  terms_url: '/tos',
  privacy_url: '/privacy',
  default_currency: 'USD',
  turnstile: { enabled: false, site_key: '' },
  free_tier: { signups_enabled: true, ads: { enabled: false, provider: null, client_id: null, frame_origin: null, placements: [], free_only: true } },
  coupons: { enabled: false },
  community_forum: { enabled: false },
  community_chat: { enabled: false, invite_url: 'https://discord.gg/z6NbNNf59B' },
  public_server_list: {
    enabled: true,
    path_prefix: '/community',
    categories: ['Java', 'Bedrock'],
    editions: ['Java', 'Bedrock'],
    tags: ['SMP', 'PvP', 'Survival', 'Skyblock', 'Creative', 'Hardcore', 'Vanilla', 'Economy'],
  },
  demo: true,
};

const STATUS_NODES = LOCATIONS.map((loc, index) => ({
  id: index + 1,
  name: `mighty-${loc.code}-01`,
  location_code: loc.code,
  location_name: loc.name,
  country_code: loc.country_code,
  status: 'operational',
  load_percent: loc.usage_percent,
  memory_percent: 34 + index * 4,
  disk_percent: 28 + index * 3,
  queued_starts: 0,
}));

/* â”€â”€ WebSocket replacement â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function installWebSocket() {
  const Native = window.WebSocket;
  if (!Native || Native.__mightycraftDemo) return;
  // Workers have no browser WebSocket constructor; the console socket only
  // exists in the panel, so there is nothing to replace on the server.
  function DemoWebSocket(url, protocols) {
    if (typeof url === 'string' && url.includes('/t/session')) return new DemoConsoleSocket(url);
    return protocols === undefined ? new Native(url) : new Native(url, protocols);
  }
  DemoWebSocket.prototype = Native.prototype;
  for (const [key, value] of Object.entries({ CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 })) {
    Object.defineProperty(DemoWebSocket, key, { value, enumerable: true });
  }
  DemoWebSocket.__mightycraftDemo = true;
  window.WebSocket = DemoWebSocket;
}

/* â”€â”€ Turnstile without Cloudflare â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function installTurnstile() {
  if (window.turnstile) return;
  const widgets = new Map();
  let seq = 0;
  window.turnstile = {
    render(element, options) {
      seq += 1;
      const id = `demo-turnstile-${seq}`;
      widgets.set(id, options || {});
      const fire = () => {
        try {
          options?.callback?.('demo-turnstile-token');
        } catch {
          /* ignore */
        }
      };
      setTimeout(fire, 20);
      return id;
    },
    remove(id) {
      widgets.delete(id);
    },
    reset(id) {
      const options = widgets.get(id);
      setTimeout(() => {
        try {
          options?.callback?.('demo-turnstile-token');
        } catch {
          /* ignore */
        }
      }, 10);
    },
    ready(callback) {
      if (typeof callback === 'function') callback();
    },
  };
}

/* â”€â”€ demo badge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function installBadge() {
  if (typeof document === 'undefined' || !document?.body) return;
  const add = () => {
    if (document.getElementById('mc-demo-badge')) return;
    const path = window.location.pathname;
    if (!/^\/(servers|services|account|checkout|login|signup)/.test(path)) return;
    const badge = document.createElement('div');
    badge.id = 'mc-demo-badge';
    badge.textContent = 'Mightycraft demo - Elite server runs on a real Paper backend';
    badge.style.cssText = [
      'position:fixed', 'left:14px', 'bottom:14px', 'z-index:2147483000',
      'padding:7px 11px', 'border-radius:999px', 'pointer-events:none',
      'font:600 11px/1.2 system-ui,-apple-system,Segoe UI,sans-serif',
      'letter-spacing:.01em', 'color:#d9ffe9', 'background:rgba(6,12,9,.88)',
      'border:1px solid rgba(26,215,111,.45)',
      'box-shadow:0 8px 24px rgba(0,0,0,.35)',
    ].join(';');
    document.body.appendChild(badge);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add, { once: true });
  else add();
}

/* â”€â”€ routes â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function parseBody(init) {
  if (!init || init.body == null) return {};
  if (typeof init.body === 'string') {
    try {
      return JSON.parse(init.body);
    } catch {
      return {};
    }
  }
  if (typeof FormData !== 'undefined' && init.body instanceof FormData) {
    const out = {};
    for (const [key, value] of init.body.entries()) out[key] = value;
    return out;
  }
  return {};
}

function ok(body, status = 200) {
  return { status, body };
}

function noContent() {
  return { status: 204, body: null };
}

function routeAuth(rel, method, query, body, init) {
  if (rel === 'auth/register' && method === 'POST') {
    const email = lower(body.email).trim();
    const username = String(body.username || '').trim();
    if (!email.includes('@')) fail(422, 'Enter a valid email address.');
    if (!username || username.length < 3) fail(422, 'Choose a username of at least 3 characters.');
    if (userByLogin(email)) fail(409, { code: 'email_taken', message: 'An account with this email already exists.' }, 'email_taken');
    if (db.users.some((u) => lower(u.username) === lower(username))) fail(409, { code: 'username_taken', message: 'That username is already taken.' }, 'username_taken');
    db.seq.user += 1;
    const user = {
      id: db.seq.user,
      uuid: randomId(),
      email,
      username,
      password: String(body.password || ''),
      first_name: String(body.first_name || ''),
      last_name: String(body.last_name || ''),
      email_verified: true,
      has_password: true,
      root_admin: false,
      marketing_consent: Boolean(body.marketing_consent),
      created_at: nowIso(),
    };
    db.users.push(user);
    save();
    return ok({ ...issueTokens(user), user: publicUser(user) });
  }

  if (rel === 'auth/login' && method === 'POST') {
    const identifier = body.identifier ?? body.email ?? body.username ?? '';
    const user = userByLogin(identifier);
    if (!user || String(user.password) !== String(body.password ?? '')) {
      fail(401, { code: 'invalid_credentials', message: 'The email or password is incorrect.' }, 'invalid_credentials');
    }
    return ok({ ...issueTokens(user), user: publicUser(user), legacy: null });
  }

  if (rel === 'auth/refresh' && method === 'POST') {
    const refresh = String(body.refresh_token || '');
    const row = db.tokens[refresh];
    const user = row && row.kind === 'refresh' ? userById(row.userId) : null;
    if (!user) fail(401, 'Your session has expired. Sign in again.');
    delete db.tokens[refresh];
    return ok({ ...issueTokens(user), user: publicUser(user) });
  }

  if (rel === 'auth/logout' && method === 'POST') {
    const auth = headerFrom(init, 'Authorization').replace(/^Bearer\s+/i, '').trim();
    if (auth) delete db.tokens[auth];
    save();
    return noContent();
  }

  if (rel === 'auth/username-available' && method === 'GET') {
    const wanted = lower(query.get('username')).trim();
    const taken = db.users.some((u) => lower(u.username) === wanted);
    return ok(taken
      ? { available: false, reason: 'That username is already taken.' }
      : { available: true, reason: null });
  }

  if (rel === 'auth/forgot-password' && method === 'POST') {
    return ok({ sent: true, resend_after: 30, expires_in: 900 });
  }

  if (rel === 'auth/reset-password' && method === 'POST') {
    const user = userByLogin(body.email || '');
    if (user && body.password) {
      user.password = String(body.password);
      save();
    }
    return ok({ ok: true, email: user?.email || body.email || '' });
  }

  if (rel === 'auth/reset-password/resend' && method === 'POST') {
    return ok({ sent: true, resend_after: 30 });
  }

  if (rel === 'auth/verify-email' && method === 'POST') {
    return ok({ verified: true });
  }

  if (rel === 'auth/resend-verification' && method === 'POST') {
    return ok({ sent: true });
  }

  if (rel === 'auth/code/request' && method === 'POST') {
    return ok({
      challenge: `demo-${Date.now().toString(36)}`,
      email_hint: 'm***@gmail.com',
      expires_in: 600,
      resend_after: 30,
    });
  }

  if (rel === 'auth/code/verify' && method === 'POST') {
    const user = db.users.find((u) => lower(u.email) === DEMO_EMAIL) || db.users[0];
    if (!user) fail(401, 'No demo account is available.');
    return ok({ ...issueTokens(user), user: publicUser(user) });
  }

  if (rel === 'auth/me' && method === 'GET') {
    const user = requireUser(init);
    return ok(publicUser(user));
  }

  if (rel === 'auth/me' && method === 'PATCH') {
    const user = requireUser(init);
    if (body.marketing_consent != null) user.marketing_consent = Boolean(body.marketing_consent);
    if (body.first_name != null) user.first_name = String(body.first_name);
    if (body.last_name != null) user.last_name = String(body.last_name);
    save();
    return ok(publicUser(user));
  }

  if (rel === 'auth/me/new-account-notice/dismiss' && method === 'POST') {
    requireUser(init);
    return ok({ dismissed: true });
  }

  if (rel === 'auth/sessions' && method === 'GET') {
    requireUser(init);
    return ok({
      sessions: [{
        id: 'demo-session',
        created_at: nowIso(),
        last_seen_at: nowIso(),
        ip_address: '127.0.0.1',
        user_agent: globalThis.navigator?.userAgent || 'mightycraft',
        current: true,
      }],
    });
  }

  if (rel === 'auth/sessions' && method === 'DELETE') {
    requireUser(init);
    return ok({ ok: true });
  }

  if (rel === 'auth/mfa' && method === 'GET') {
    requireUser(init);
    return ok({ enabled: false, methods: [], recovery_codes_remaining: 0 });
  }

  if ((rel === 'auth/connections' || rel === 'auth/providers') && method === 'GET') {
    requireUser(init);
    return ok({ connections: [], providers: [] });
  }

  return null;
}

function routeStorefront(rel, method, query, body, init) {
  if (rel === 'storefront/products' && method === 'GET') return ok(productList(query));
  if (rel === 'storefront/branding' && method === 'GET') return ok(branding);

  const productMatch = /^storefront\/products\/([^/]+)$/.exec(rel);
  if (productMatch && method === 'GET') {
    const wanted = decodeURIComponent(productMatch[1]);
    const product = PRODUCTS.find((row) => row.slug === wanted || String(row.id) === wanted);
    if (product) return ok(product);
    fail(404, 'Product not found.');
  }

  if (rel === 'storefront/locations' && method === 'GET') {
    const rows = LOCATIONS.map((row) => ({ ...row, available: true, orderable: true }));
    return ok({ locations: rows, items: rows });
  }

  if (rel === 'storefront/currencies' && method === 'GET') return ok([]);

  if (rel === 'storefront/specializations' && method === 'GET') {
    return ok({ specializations: SOFTWARE.map(specializationRow) });
  }

  const composeMatch = /^storefront\/specializations\/([^/]+)\/compose$/.exec(rel);
  if (composeMatch && method === 'GET') {
    const slug = decodeURIComponent(composeMatch[1]);
    const item = SOFTWARE.find((row) => row.slug === slug) || SOFTWARE[0];
    return ok({
      ...specializationRow(item),
      name: `Minecraft ${item.name}`,
      config_files: {
        'server.properties': {
          parser: 'properties',
          find: {
            'server-ip': '0.0.0.0',
            'server-port': '{{server.build.default.port}}',
            'query.port': '{{server.build.default.port}}',
          },
        },
        'eula.txt': { parser: 'properties', find: { eula: 'true' } },
      },
      startup_config: { done: [')! For help, type "'], user_interaction: [], strip_ansi: false },
      effective_startup_config: { done: [')! For help, type "'], user_interaction: [], strip_ansi: false },
      effective_stop_command: 'stop',
      versioned: item.versioned,
      versions: versionRows(),
      current_version: '26.4',
      defaults: { software_version: '26.4', runtime_template_slug: 'java-25' },
      runtimes: [{ slug: 'java-25', name: 'Java 25', java: 25 }, { slug: 'java-21', name: 'Java 21', java: 21 }, { slug: 'java-17', name: 'Java 17', java: 17 }],
    });
  }

  if (rel === 'storefront/gameproxy/name-suggestions' && (method === 'POST' || method === 'GET')) {
    const count = Number(query.get('count')) || 5;
    return ok({ suggestions: nameSuggestions(count), base_domain: BASE_DOMAIN });
  }

  if (rel === 'storefront/gameproxy/availability' && (method === 'POST' || method === 'GET')) {
    const wanted = lower(query.get('subdomain') || body.subdomain).trim();
    const valid = /^(?=.{3,28}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(wanted);
    const taken = db.servers.some((row) => lower(row.subdomain) === wanted);
    return ok({
      available: valid && !taken,
      is_available: valid && !taken,
      base_domain: BASE_DOMAIN,
      subdomain: wanted,
      fqdn: wanted ? `${wanted}.${BASE_DOMAIN}` : '',
      reason: taken ? 'taken' : (valid ? null : 'invalid'),
    });
  }

  if (rel === 'storefront/server-addons' && method === 'GET') {
    return ok({ offers: [], extras: [] });
  }

  if (rel === 'storefront/coupons/preview' && method === 'GET') {
    return ok({ valid: false, message: 'Coupons are not available in the demo backend.' });
  }

  if (rel === 'storefront/status' && method === 'GET') {
    return ok({ nodes: STATUS_NODES, status: 'operational' });
  }

  if (rel === 'storefront/timezones' && method === 'GET') {
    return ok(['UTC', 'Europe/Berlin', 'Europe/London', 'America/New_York', 'America/Los_Angeles', 'Asia/Singapore', 'Asia/Kolkata']);
  }

  if (rel === 'storefront/community/servers' && method === 'GET') {
    return ok({ items: [], servers: [], total: 0 });
  }

  if (rel.startsWith('storefront/community/') && method === 'GET') {
    return ok({ items: [], servers: [], total: 0, profile: null });
  }

  if (rel === 'storefront/order' && method === 'POST') {
    const user = requireUser(init);
    const product = findProduct(body.org_product_id ?? body.product_id);
    const config = body.config && typeof body.config === 'object' ? body.config : {};
    const gift = lower(user.email) === DEMO_EMAIL;
    // Nothing on GitHub Pages can take a payment, so every demo order is
    // provisioned as a complimentary server. The plan the customer picked is
    // kept, and the panel's demo badge says the machine is simulated.
    const free = true;
    const name = String(body.hostname || config.hostname || product?.name || 'My Server').trim().slice(0, 48) || 'My Server';
    const server = createServer(db, user, {
      name,
      hostname: name,
      subdomain: config.subdomain || slugify(name),
      productId: product?.id ?? 135,
      pricingId: body.org_pricing_id ?? (product?.metadata?.free_tier ? 401 : 432),
      planLabel: product?.name || 'Free',
      complimentary: free,
      locationId: config.location_id,
      specialization: config.specialization_slug || 'minecraft-paper',
      version: config.software_version || '26.4',
      description: config.description || '',
      gift,
    });
    save();
    return ok({
      server_uuid: server.uuid,
      service_id: server.serviceId,
      uuid: server.uuid,
      status: 'active',
      requires_payment: false,
      free_tier: true,
      demo: true,
    });
  }

  return null;
}

function routePortal(rel, method, query, body, init) {
  if (rel === 'portal/geo-currency' && method === 'GET') return ok({ suggested_currency: 'USD', country_code: 'US' });
  if (rel === 'portal/currencies' && method === 'GET') return ok([]);

  const user = requireUser(init);

  if (rel === 'portal/services' && method === 'GET') {
    const rows = db.servers.filter((s) => Number(s.ownerId) === Number(user.id)).map(toServiceRow);
    return ok({ items: rows, services: rows });
  }

  if (rel === 'portal/services/live' && method === 'GET') {
    const rows = db.servers
      .filter((s) => Number(s.ownerId) === Number(user.id))
      .map((server) => {
        const running = server.power === 'running';
        return {
          service_id: server.serviceId,
          server_uuid: server.uuid,
          cpu_percent: running ? 12.4 : 0,
          memory_bytes: running ? Math.round(server.ramMb * MB * 0.62) : 0,
          disk_bytes: Math.round(server.diskMb * MB * 0.12),
          state: server.power === 'stopped' ? 'offline' : server.power,
        };
      });
    return ok({ items: rows });
  }

  if (rel === 'portal/credit' && method === 'GET') {
    return ok({ balance: 0, credit_balance: 0, credit_currency: 'USD' });
  }

  if (rel === 'portal/crypto/deposits' && method === 'GET') {
    return ok({ items: [], summary: { confirming: [], confirmed: [] } });
  }

  if (rel === 'portal/invoices' && method === 'GET') return ok({ items: [], invoices: [] });
  if (/^portal\/invoices\/[^/]+$/.test(rel) && method === 'GET') fail(404, 'Invoice not found.');
  if (rel === 'portal/refund-requests' && method === 'GET') return ok({ items: [] });
  if (rel === 'portal/payment-methods' && method === 'GET') return ok({ items: [], methods: [] });
  if (rel === 'portal/billing-details' && method === 'GET') {
    return ok({ first_name: user.first_name || '', last_name: user.last_name || '', email: user.email, address: null });
  }
  if (rel === 'portal/payment-preference' && method === 'GET') {
    return ok({ currency_source: 'default', preferred_payment_currency: 'USD' });
  }
  if (rel === 'portal/payment-preference' && method === 'PATCH') {
    return ok({ currency_source: 'user', preferred_payment_currency: String(body.currency || 'USD').toUpperCase() });
  }
  if (rel === 'portal/community/profile' && method === 'GET') {
    return ok({ profile: null });
  }
  if (rel === 'portal/snapshots' && method === 'GET') return ok({ snapshots: [], items: [] });
  if (rel === 'portal/snapshots/allowance' && method === 'GET') {
    return ok({ used_bytes: 0, allowance_bytes: 10 * 1024 * MB, over: false, retained_until: null });
  }

  if (rel === 'portal/services/keep' && method === 'POST') return ok({ ok: true });

  const serviceMatch = /^portal\/services\/([^/]+)(?:\/(.*))?$/.exec(rel);
  if (serviceMatch) {
    const id = decodeURIComponent(serviceMatch[1]);
    const tail = serviceMatch[2] || '';
    const server = serviceForUser(id, user);
    if (!tail && method === 'GET') return ok(toServiceRow(server));
    if (tail === 'plans' && method === 'GET') return ok({ items: [] });
    if (tail === 'cancel-preview' && method === 'GET') return ok({ refund: 0, immediate: false, free: server.free });
    if (tail === 'cancel' && method === 'POST') {
      if (body?.immediate) {
        db.servers = db.servers.filter((row) => row.uuid !== server.uuid);
        save();
        return ok({ status: 'terminated', immediate: true });
      }
      return ok({ status: 'active', moved_to_free: true, termination_date: null });
    }
    if (tail === 'cancel-plan-change' && method === 'POST') return ok({ ok: true });
    if (tail === 'change-plan' && method === 'POST') return ok({ ok: true, status: 'active' });
    if (tail === 'keep' && method === 'POST') return ok({ ok: true });
    if (tail === 'community-listing' && method === 'GET') return ok({ listing: null });
    if (tail === 'community-listing' && (method === 'PUT' || method === 'POST')) return ok({ listing: null });
    return ok({ items: [], ok: true });
  }

  if (rel === 'chat/support-tier' && method === 'GET') return ok({ tier: 'free', managed: false });
  if (rel === 'chat/managed-servers' && method === 'GET') return ok({ items: [], servers: [] });
  if (rel === 'chat/meta' && method === 'GET') return ok({ enabled: true, online: false, hours: '' });
  if (rel === 'chat/conversations' && method === 'GET') return ok({ items: [], conversations: [] });
  if (rel === 'chat/conversations' && method === 'POST') {
    db.seq.service += 1;
    return ok({ id: db.seq.service, status: 'open', subject: body.subject || 'Support request', created_at: nowIso() });
  }

  const serverMatch = /^portal\/servers\/([^/]+)(?:\/(.*))?$/.exec(rel);
  if (serverMatch) {
    const uuid = decodeURIComponent(serverMatch[1]);
    const tail = serverMatch[2] || '';
    const server = serverForUser(uuid, user);

    if (!tail && method === 'GET') return ok(toServerDetail(server));

    if (tail === 'resources' && method === 'GET') {
      const running = server.power === 'running';
      const memLimit = server.ramMb * MB;
      return ok({
        state: server.power === 'stopped' ? 'offline' : server.power,
        utilization: {
          cpu_absolute: running ? 12.5 : 0,
          memory_bytes: running ? Math.round(memLimit * 0.61) : 0,
          memory_limit_bytes: memLimit,
          disk_bytes: Math.round(server.diskMb * MB * 0.12),
          disk_limit_bytes: server.diskMb * MB,
          uptime: running ? Math.max(1000, Date.now() - (server.startedAt || Date.now())) : 0,
          network: { rx_bytes: 1024 * 512, tx_bytes: 1024 * 640 },
        },
        demo: true,
      });
    }

    if (tail === 'power' && method === 'POST') {
      const signal = lower(body.signal || body.action || body.state || 'start');
      return ok(transitionPower(server, signal));
    }
    if (tail === 'wake' && method === 'POST') {
      const out = transitionPower(server, 'start');
      return ok({ ...out, sleep: { policy: server.sleepPolicy, phase: 'awake' } });
    }
    if ((tail === 'sleep' || tail === 'stop') && method === 'POST') {
      const out = transitionPower(server, 'stop');
      return ok({ ...out, sleep: { policy: server.sleepPolicy, phase: 'sleeping' } });
    }
    if (tail === 'keep' && method === 'POST') return ok({ ok: true });

    if (tail === 'websocket' && method === 'GET') {
      // The comped real server drives the actual Paper process: route its panel console to the live RCON bridge.
      if (server.uuid === DEMO_UUID && REAL_CONSOLE_URL) return ok({ socket: REAL_CONSOLE_URL, token: REAL_CONSOLE_TOKEN });
      return ok({ socket: '/t/session', token: server.uuid });
    }

    if (tail === 'settings' && method === 'PATCH') {
      if (body.name != null) server.name = String(body.name).slice(0, 64) || server.name;
      refreshUpdated(server);
      return ok(toServerDetail(server));
    }

    if (tail === 'subdomain' && method === 'PATCH') {
      const next = slugify(body.subdomain);
      if (!next) fail(422, 'Choose a subdomain with letters, digits or dashes.');
      const previous = `${server.subdomain}.${server.baseDomain}`;
      server.subdomain = uniqueSubdomain({ servers: db.servers.filter((row) => row.uuid !== server.uuid) }, next);
      // Only rename the join address when it is the generated subdomain one;
      // an external tunnel/custom address stays as it is.
      if (server.joinAddress === previous) server.joinAddress = `${server.subdomain}.${server.baseDomain}`;
      refreshUpdated(server);
      return ok({ subdomain: server.subdomain, base_domain: server.baseDomain, join_address: server.joinAddress, fqdn: server.joinAddress });
    }

    if (tail === 'command' && method === 'POST') {
      runCommand(server, body.command);
      return ok({ ok: true });
    }

    if (tail === 'reinstall' && method === 'POST') {
      pushConsole(server.uuid, ['[Mightycraft] Reinstall simulated. Files were kept.']);
      return ok({ ok: true, status: 'queued', job_id: `demo-${Date.now().toString(36)}` });
    }

    if (tail === 'files/list' && method === 'GET') {
      const dir = String(query.get('directory') || '/').replace(/\/+$/g, '') || '/';
      const files = db.files[server.uuid] || {};
      const prefix = dir === '/' ? '/' : `${dir}/`;
      const entries = new Map();
      for (const path of Object.keys(files)) {
        if (!path.startsWith(prefix)) continue;
        const rest = path.slice(prefix.length);
        if (!rest) continue;
        const cut = rest.indexOf('/');
        if (cut === -1) {
          entries.set(rest, { name: rest, directory: false, size: files[path].length, mode: '-rw-r--r--', mime: mimeOf(rest), modified_at: server.updatedAt });
        } else {
          const folder = rest.slice(0, cut);
          entries.set(folder, { name: folder, directory: true, size: 0, mode: 'drwxr-xr-x', mime: 'inode/directory', modified_at: server.updatedAt });
        }
      }
      const rows = [...entries.values()].sort((a, b) => (a.directory === b.directory ? a.name.localeCompare(b.name) : a.directory ? -1 : 1));
      return ok({ directory: dir, entries: rows, files: rows });
    }

    if (tail === 'files/contents' && method === 'GET') {
      const path = String(query.get('path') || '');
      const files = db.files[server.uuid] || {};
      if (!Object.prototype.hasOwnProperty.call(files, path)) fail(404, 'File not found.');
      const content = files[path];
      return ok({ path, content, contents: content, hash: hashContent(content), size: content.length });
    }

    if (tail === 'files/write' && method === 'POST') {
      const path = String(body.path || '');
      if (!path) fail(422, 'A file path is required.');
      const files = db.files[server.uuid] || (db.files[server.uuid] = {});
      files[path] = String(body.content ?? '');
      refreshUpdated(server);
      return ok({ path, hash: hashContent(files[path]), size: files[path].length });
    }

    if (tail === 'files/mkdir' && method === 'POST') {
      const files = db.files[server.uuid] || (db.files[server.uuid] = {});
      const root = String(body.root || '/').replace(/\/+$/g, '');
      files[`${root}/${body.name || 'new-folder'}/.keep`] = '';
      refreshUpdated(server);
      return ok({ ok: true });
    }

    if (tail === 'files/delete' && method === 'POST') {
      const files = db.files[server.uuid] || {};
      const root = String(body.root || '/').replace(/\/+$/g, '');
      for (const name of Array.isArray(body.files) ? body.files : []) {
        const target = `${root}/${name}`;
        for (const path of Object.keys(files)) {
          if (path === target || path.startsWith(`${target}/`)) delete files[path];
        }
      }
      refreshUpdated(server);
      return ok({ ok: true });
    }

    if (tail === 'files/rename' && method === 'POST') {
      const files = db.files[server.uuid] || {};
      const from = String(body.from || body.path || '');
      const to = String(body.to || body.new_path || '');
      if (from && to && files[from] != null) {
        files[to] = files[from];
        delete files[from];
      }
      refreshUpdated(server);
      return ok({ ok: true });
    }

    if (tail === 'files/chmod' && method === 'POST') return ok({ ok: true });
    if (tail === 'files/copy' && method === 'POST') return ok({ ok: true });
    if (tail === 'files/compress' && method === 'POST') return ok({ ok: true });
    if (tail === 'files/decompress' && method === 'POST') return ok({ ok: true });
    if (tail === 'files/pull' && method === 'POST') return ok({ ok: true, status: 'done' });
    if (tail === 'files/pull/status' && method === 'GET') return ok({ status: 'done', progress: 100 });
    if (tail === 'files/pull/cancel' && method === 'POST') return ok({ ok: true });

    if (tail === 'software/context' && method === 'GET') {
      return ok(softwareContext(server));
    }

    if (tail === 'software/catalog' && method === 'GET') {
      const items = SOFTWARE.map(catalogItem);
      const groups = [
        { key: 'recommended', label: 'Recommended', items: items.filter((item) => SOFTWARE.find((s) => s.slug === item.key)?.group === 'recommended') },
        { key: 'proxies', label: 'Proxies', items: items.filter((item) => SOFTWARE.find((s) => s.slug === item.key)?.group === 'proxies') },
        { key: 'bedrock', label: 'Bedrock', items: items.filter((item) => SOFTWARE.find((s) => s.slug === item.key)?.group === 'bedrock') },
        { key: 'other', label: 'Other', items: items.filter((item) => SOFTWARE.find((s) => s.slug === item.key)?.group === 'other') },
      ];
      const current = items.find((item) => item.key === server.specialization) || items[0];
      return ok({ current, groups, items });
    }

    const versionsMatch = /^software\/catalog\/([^/]+)\/versions$/.exec(tail);
    if (versionsMatch && method === 'GET') {
      return ok({
        versions: versionRows(),
        current_version: server.version,
        defaults: { software_version: '26.4', runtime_template_slug: 'java-25' },
        runtimes: [{ slug: 'java-25', name: 'Java 25', java: 25 }, { slug: 'java-21', name: 'Java 21', java: 21 }, { slug: 'java-17', name: 'Java 17', java: 17 }],
      });
    }

    if (tail === 'software/change' && method === 'POST') {
      const target = SOFTWARE.find((item) => item.slug === body.target_key) || SOFTWARE[0];
      server.specialization = target.slug;
      if (body.version && body.version !== 'latest') server.version = String(body.version);
      refreshUpdated(server);
      pushConsole(server.uuid, [`[Mightycraft] Software change to ${target.name} simulated.`]);
      return ok({ uuid: `demo-job-${Date.now().toString(36)}`, id: `demo-job-${Date.now().toString(36)}`, status: 'succeeded', succeeded: true });
    }

    const installMatch = /^software\/installs\/([^/]+)$/.exec(tail);
    if (installMatch && method === 'GET') {
      return ok({ uuid: installMatch[1], status: 'succeeded', stages: [] });
    }

    if (tail === 'software/game-settings' && method === 'GET') {
      return ok({ values: gameSettings(server) });
    }
    if (tail === 'software/game-settings' && method === 'PATCH') {
      const files = db.files[server.uuid] || (db.files[server.uuid] = {});
      const current = files['/server.properties'] || SERVER_PROPERTIES;
      const values = body.values && typeof body.values === 'object' ? body.values : {};
      let text = current;
      for (const [key, value] of Object.entries(values)) {
        const line = `${key}=${value}`;
        const re = new RegExp(`^${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}=.*$`, 'm');
        text = re.test(text) ? text.replace(re, line) : `${text.replace(/\n?$/, '\n')}${line}\n`;
      }
      files['/server.properties'] = text;
      refreshUpdated(server);
      return ok({ values: gameSettings(server) });
    }

    if ((tail === 'software/bedrock' || tail === 'software/via') && method === 'POST') {
      return ok({ ok: true, enabled: Boolean(body.enabled), state: body.enabled ? 'installing' : 'off' });
    }

    if (tail === 'allocations' && method === 'GET') {
      return ok({ items: [{ id: 1, ip: '203.0.113.10', ip_alias: null, port: 25565, notes: 'Primary', is_primary: true }] });
    }
    if (tail === 'allocations/request' && method === 'GET') return ok({ items: [] });
    if (tail === 'allocations/request' && method === 'POST') return ok({ items: [] });
    if (tail === 'allocations' && method === 'POST') return ok({ items: [] });

    if (tail === 'custom-domain' && method === 'GET') {
      return ok({ domain: null, fqdn: null, status: 'none', records: [], verified: false });
    }
    if (tail === 'custom-domain' && (method === 'POST' || method === 'DELETE')) return ok({ ok: true, status: 'none' });
    if (tail === 'custom-domain/verify' && method === 'POST') return ok({ verified: false, status: 'none' });

    if (tail === 'addons' && method === 'GET') {
      return ok({ server: { uuid: server.uuid, name: server.name, free: server.free, cycle: 'monthly' }, offers: [], attached: [] });
    }
    if (tail === 'addons/preview' && method === 'POST') return ok({ total: 0, items: [] });
    if (tail === 'auto-backups' && method === 'GET') return ok({ enabled: false, schedule: null });

    if (tail === 'schedules' && method === 'GET') return ok({ items: [], schedules: [] });
    if (tail === 'databases' && method === 'GET') return ok({ items: [], databases: [] });
    if (tail === 'subusers' && method === 'GET') return ok({ items: [], users: [] });
    if (tail === 'backups' && method === 'GET') return ok({ items: [], backups: [] });
    if (tail === 'snapshots' && method === 'GET') return ok({ items: [], snapshots: [] });
    if (tail === 'boosts' && method === 'GET') return ok({ items: [], boosts: [], available: [] });

    return ok({ items: [], ok: true });
  }

  return null;
}

function mimeOf(name) {
  const ext = lower(name).split('.').pop();
  if (ext === 'json') return 'application/json';
  if (ext === 'txt' || ext === 'properties' || ext === 'yml' || ext === 'log' || ext === 'keep') return 'text/plain';
  if (ext === 'jar') return 'application/java-archive';
  if (ext === 'png') return 'image/png';
  return 'application/octet-stream';
}

function softwareContext(server) {
  const item = SOFTWARE.find((row) => row.slug === server.specialization) || SOFTWARE[0];
  return {
    edition: item.edition || 'java',
    loader: item.family,
    loader_family: item.family,
    mcjars_type: item.mcjars,
    game_version: server.version,
    specialization_slug: item.slug,
    specialization_name: item.name,
    installed_software: { slug: item.slug, name: item.name, version: server.version },
    needs_software_change: false,
    startup_mismatch: false,
    active_installs: [],
    install_busy: false,
    runtime_template_slug: 'java-25',
    runtime_template_name: 'Java 25',
    runtime_java: 25,
    loader_build: '',
    supported_kinds: ['plugin', 'mod', 'datapack', 'resourcepack'],
    bedrock_bridge: { enabled: false, state: 'off', join: null },
    via_plugins: { enabled: true, state: 'off' },
    demo: true,
  };
}

function catalogItem(item) {
  return {
    key: item.slug,
    name: item.name,
    description: item.description,
    icon_url: item.icon,
    color: item.color,
    edition: item.edition,
    loader_family: item.family,
    mcjars_type: item.mcjars,
    group: item.group,
    is_current: false,
    experimental: false,
    deprecated: false,
    version_count: VERSIONS.length,
    categories: ['minecraft'],
    specialization_slug: item.slug,
    versioned: true,
  };
}

function gameSettings(server) {
  const files = db.files[server.uuid] || {};
  const text = files['/server.properties'] || SERVER_PROPERTIES;
  const out = {};
  for (const line of String(text).split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('=');
    if (at === -1) continue;
    out[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return out;
}

/* â”€â”€ fetch interception â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

function jsonResponse(status, body) {
  if (status === 204) {
    return new Response(null, { status: 204, headers: { [WRITE_AT_HEADER]: String(Date.now()) } });
  }
  return new Response(JSON.stringify(body ?? {}), {
    status,
    headers: {
      'Content-Type': 'application/json',
      [WRITE_AT_HEADER]: String(Date.now()),
    },
  });
}

function handle(method, url, init) {
  const pathname = url.pathname;
  if (!pathname.startsWith(`${ORG_PATH}/`) && pathname !== ORG_PATH) return null;
  const rel = pathname.slice(ORG_PATH.length).replace(/^\/+/, '').replace(/\/+$/, '');
  const query = url.searchParams;
  const body = parseBody(init);
  const upper = method.toUpperCase();
  try {
    const attempted = [
      () => routeAuth(rel, upper, query, body, init),
      () => routeStorefront(rel, upper, query, body, init),
      () => routePortal(rel, upper, query, body, init),
    ];
    for (const run of attempted) {
      const answer = run();
      if (answer) return jsonResponse(answer.status, answer.body);
    }
    if (upper === 'GET') return jsonResponse(200, { items: [] });
    return jsonResponse(200, { ok: true });
  } catch (err) {
    const status = Number(err?.status) || 500;
    return jsonResponse(status, {
      detail: err?.detail ?? err?.message ?? 'Request failed',
      ...(err?.code ? { code: err.code } : {}),
    });
  }
}

function installFetch() {
  if (typeof window.fetch !== 'function' || window.fetch.__mightycraftDemo) return;
  const nativeFetch = window.fetch.bind(window);
  async function demoFetch(input, init) {
    try {
      const raw = typeof input === 'string' ? input : (input?.url || String(input));
      const url = new URL(raw, window.location.href);
      if (INTERCEPT_API && url.origin === window.location.origin && (url.pathname === ORG_PATH || url.pathname.startsWith(`${ORG_PATH}/`))) {
        const answer = handle(init?.method || (typeof input === 'object' && input?.method) || 'GET', url, init || {});
        if (answer) return answer;
      }
      // The storefront's own `/t/*` endpoints (consent, telemetry, session
      // probes) have no server behind them on GitHub Pages. Answer them here
      // so the page never shows a 404 for a request it cannot avoid.
      if (url.origin === window.location.origin && url.pathname.startsWith('/t/')) {
        if (url.pathname === '/t/consent') {
          return jsonResponse(200, { required: false, default: { analytics: true, marketing: false }, gpc: false });
        }
        return jsonResponse(204, null);
      }
    } catch {
      /* fall through to the network */
    }
    return nativeFetch(input, init);
  }
  demoFetch.__mightycraftDemo = true;
  window.fetch = demoFetch;
}

/* â”€â”€ install â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */

installTurnstile();
installWebSocket();
installFetch();
installBadge();
save();

/**
 * The comped Elite server belongs to the demo account, so it is restored when a
 * saved database has lost it (deleted from the panel, or a database that was
 * seeded before the 64 GB plan existed). `server/backend.js` calls this on every
 * request, which keeps the live deployment's account on its best plan.
 */
export function ensureDemoAccount() {
  let changed = false;
  let user = db.users.find((u) => lower(u.email) === DEMO_EMAIL);
  if (!user) {
    db.seq.user += 1;
    user = {
      id: db.seq.user,
      uuid: randomId(),
      email: DEMO_EMAIL,
      username: DEMO_USERNAME,
      password: DEMO_PASSWORD,
      first_name: 'Mighty',
      last_name: 'Craft',
      email_verified: true,
      has_password: true,
      root_admin: false,
      marketing_consent: false,
      created_at: nowIso(),
    };
    db.users.push(user);
    changed = true;
  }
  let demo = db.servers.find((s) => String(s.uuid) === DEMO_UUID);
  if (!demo) {
    demo = createServer(db, user, DEMO_SERVER);
    changed = true;
  }
  // Keep the comped server pointed at the real, running server and the newest
  // version even on databases that were seeded earlier.
  if (demo) {
    if (demo.joinAddress !== DEMO_SERVER.joinAddress) {
      demo.joinAddress = DEMO_SERVER.joinAddress;
      changed = true;
    }
    if (demo.version !== DEMO_SERVER.version) {
      demo.version = DEMO_SERVER.version;
      changed = true;
    }
    if (demo.hostname !== DEMO_SERVER.hostname) {
      demo.hostname = DEMO_SERVER.hostname;
      changed = true;
    }
  }
  if (changed) save();
  return changed;
}

export const mockBackend = db;



