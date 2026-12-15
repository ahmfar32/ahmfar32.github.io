/**
 * Shape helpers for the Modpacks marketplace tab.
 *
 * Search results come from Coritan `software/search`, fanned out over every
 * provider that carries modpacks (Modrinth, CurseForge); each row's
 * `source_uuid` is what the install goes back to.
 * Versions come from `software/versions/{source}/{identifier}`.
 * Install uses `mode: add | replace`. The client never wipes anything itself.
 */

export const MODPACK_PAGE_SIZE = 20;

export const MODPACK_SORTS = [
  { value: 'downloads', icon: 'download' },
  { value: 'updated', icon: 'clock' },
  { value: 'follows', icon: 'users' },
  { value: 'relevance', icon: 'search' },
];

export const FALLBACK_MODPACK_ICON = '/assets/images/resource_icon.png';

export function formatDownloads(value) {
  const num = Number(value) || 0;
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(num);
}

export function presentModpack(row) {
  const item = row && typeof row === 'object' ? row : {};
  const categories = Array.isArray(item.categories)
    ? item.categories.map(String)
    : Array.isArray(item.display_categories)
      ? item.display_categories.map(String)
      : [];
  return {
    identifier: String(item.identifier || item.project_id || item.slug || ''),
    name: item.name || item.title || item.identifier || '',
    description: item.description || '',
    icon_url: item.icon_url || '',
    author: item.author || '',
    downloads: Number(item.downloads) || 0,
    follows: Number(item.follows) || 0,
    categories,
    loaders: Array.isArray(item.loaders) ? item.loaders.map(String) : [],
    project_url: item.project_url || '',
    source_uuid: item.source_uuid || '',
    source_name: item.source_name || '',
    adapter_type: item.adapter_type || '',
    kind: item.kind || 'modpack',
    slug: item.slug || '',
  };
}

export function presentSearch(data) {
  const raw = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.results)
      ? data.results
      : [];
  const items = raw.map(presentModpack);
  const page = Number(data?.page) > 0 ? Number(data.page) : 1;
  const limit = Number(data?.limit) > 0 ? Number(data.limit) : MODPACK_PAGE_SIZE;
  const total = Number(data?.total) || items.length;
  return {
    items,
    page,
    limit,
    total,
    has_more: Boolean(data?.has_more) || total > page * limit,
  };
}

export function presentVersion(row) {
  const item = row && typeof row === 'object' ? row : {};
  return {
    version_id: String(item.version_id || item.id || ''),
    name: item.name || item.version_number || item.version_id || '',
    version_type: String(item.version_type || 'release').toLowerCase(),
    loaders: Array.isArray(item.loaders) ? item.loaders.map(String) : [],
    game_versions: Array.isArray(item.game_versions) ? item.game_versions.map(String) : [],
    release_date: item.release_date || item.date_published || '',
    installable: item.installable !== false,
  };
}

const LOADER_NAMES = {
  fabric: 'Fabric',
  forge: 'Forge',
  neoforge: 'NeoForge',
  quilt: 'Quilt',
  paper: 'Paper',
  purpur: 'Purpur',
  spigot: 'Spigot',
  bukkit: 'Bukkit',
  folia: 'Folia',
  pufferfish: 'Pufferfish',
  leaves: 'Leaves',
  leaf: 'Leaf',
  vanilla: 'Vanilla',
  arclight: 'Arclight',
  mohist: 'Mohist',
  magma: 'Magma',
};

/** Loaders a pack can run on; anything else in `loaders` is a tag, not a platform. */
const PACK_LOADERS = ['fabric', 'forge', 'neoforge', 'quilt'];

export function loaderName(slug) {
  const key = String(slug || '').toLowerCase().replace(/-loader$/, '');
  if (!key) return '';
  return LOADER_NAMES[key] || key.charAt(0).toUpperCase() + key.slice(1);
}

/** `{ loader, gameVersion, label }` a pack version runs on; empty fields when it names none. */
export function packPlatform(version) {
  const loaders = (version?.loaders || []).map((l) => String(l).toLowerCase().replace(/-loader$/, ''));
  const loader = loaders.find((l) => PACK_LOADERS.includes(l)) || loaders[0] || '';
  const gameVersion = String((version?.game_versions || [])[0] || '');
  return { loader, gameVersion, label: [loaderName(loader), gameVersion].filter(Boolean).join(' ') };
}

/**
 * What installing `version` does to the server's platform.
 *
 * A pack names its loader and Minecraft version, and the installer moves the
 * server to them (recipe, runtime image, startup command) as a software
 * change queued right after the pack's files land. `changes` is `null` when
 * the version names no loader, `true` when the loader or game version differs
 * from the server's (`{ loader, game_version }`), `false` when it already
 * runs them. `versionMoves` singles out a Minecraft version move, which is
 * what a kept world may not survive.
 */
export function platformChange(server, version) {
  const pack = packPlatform(version);
  const currentLoader = String(server?.loader || '').toLowerCase().replace(/-loader$/, '');
  const rawVersion = String(server?.game_version || '');
  const currentVersion = rawVersion.toLowerCase() === 'latest' ? '' : rawVersion;
  const current = [loaderName(currentLoader), currentVersion].filter(Boolean).join(' ');
  if (!pack.loader) return { target: '', current, changes: null, versionMoves: false };
  const versionMoves = Boolean(pack.gameVersion && currentVersion && pack.gameVersion !== currentVersion);
  const changes = !currentLoader || pack.loader !== currentLoader || versionMoves;
  return { target: pack.label, current, changes, versionMoves };
}

export function presentVersions(data) {
  const raw = Array.isArray(data?.versions)
    ? data.versions
    : Array.isArray(data)
      ? data
      : [];
  return raw.map(presentVersion).filter((row) => row.version_id);
}

export function totalPages(search) {
  const limit = search?.limit || MODPACK_PAGE_SIZE;
  const total = Number(search?.total) || 0;
  if (total > 0) return Math.max(1, Math.ceil(total / limit));
  if (search?.has_more) return (search.page || 1) + 1;
  return Math.max(1, search?.page || 1);
}

export function pickModrinthSource(sources) {
  const list = Array.isArray(sources)
    ? sources
    : Array.isArray(sources?.sources)
      ? sources.sources
      : [];
  return (
    list.find((row) => String(row.adapter_type || '').toLowerCase() === 'modrinth')
    || list.find((row) => /modrinth/i.test(String(row.slug || row.name || '')))
    || list[0]
    || null
  );
}

export function packIcon(item) {
  return item?.icon_url || FALLBACK_MODPACK_ICON;
}

export function versionTypeClass(type) {
  if (type === 'release') return 'mcsh-mp-type mcsh-mp-type--release';
  if (type === 'beta') return 'mcsh-mp-type mcsh-mp-type--beta';
  return 'mcsh-mp-type mcsh-mp-type--alpha';
}

export function installMode(reset) {
  return reset ? 'replace' : 'add';
}
