/**
 * Shape helpers for the Mods marketplace tab (and the Datapacks, Resource
 * Pack and Bedrock Add-Ons tabs that reuse it).
 *
 * Search results come from Coritan `software/search`, which fans out over
 * every configured provider (Modrinth, CurseForge); each row carries its
 * `source_uuid` / `source_name` / `adapter_type` so the card can say where
 * it came from and the install goes back to the same source. Versions come
 * from `software/versions/{source}/{identifier}`.
 */

export const MOD_PAGE_SIZE = 20;

export const MOD_SORTS = [
  { value: 'downloads', icon: 'download' },
  { value: 'updated', icon: 'clock' },
  { value: 'follows', icon: 'users' },
  { value: 'relevance', icon: 'search' },
];

export const FALLBACK_MOD_ICON = '/assets/images/resource_icon.png';

export function formatDownloads(value) {
  const num = Number(value) || 0;
  if (num >= 1e6) return `${(num / 1e6).toFixed(1)}M`;
  if (num >= 1e3) return `${(num / 1e3).toFixed(1)}K`;
  return String(num);
}

export function presentMod(row) {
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
    kind: item.kind || 'mod',
    slug: item.slug || '',
  };
}

export function presentSearch(data) {
  const raw = Array.isArray(data?.items)
    ? data.items
    : Array.isArray(data?.results)
      ? data.results
      : [];
  const items = raw.map(presentMod);
  const page = Number(data?.page) > 0 ? Number(data.page) : 1;
  const limit = Number(data?.limit) > 0 ? Number(data.limit) : MOD_PAGE_SIZE;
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
    release_date: item.release_date || item.date_published || '',
    installable: item.installable !== false,
    // Why the source will not hand this build out (a CurseForge author who
    // opted out of third-party downloads), already worded by the API.
    reason_text: item.installable === false ? String(item.reason_text || '') : '',
  };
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
  const limit = search?.limit || MOD_PAGE_SIZE;
  const total = Number(search?.total) || 0;
  if (total > 0) return Math.max(1, Math.ceil(total / limit));
  if (search?.has_more) return (search.page || 1) + 1;
  return Math.max(1, search?.page || 1);
}

export function pickModrinthSource(sources) {
  const list = Array.isArray(sources) ? sources : [];
  return (
    list.find((row) => String(row.adapter_type || '').toLowerCase() === 'modrinth')
    || list.find((row) => /modrinth/i.test(String(row.slug || row.name || '')))
    || list[0]
    || null
  );
}

export function modIcon(item) {
  return item?.icon_url || FALLBACK_MOD_ICON;
}

export function versionTypeClass(type) {
  if (type === 'release') return 'mcsh-mod-type mcsh-mod-type--release';
  if (type === 'beta') return 'mcsh-mod-type mcsh-mod-type--beta';
  return 'mcsh-mod-type mcsh-mod-type--alpha';
}
