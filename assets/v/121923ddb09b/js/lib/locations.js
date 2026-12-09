/**
 * Storefront locations, with the same rules as Minehost's order form.
 *
 * The org API wraps the list as `{ locations }`. A row is orderable unless
 * `orderable` or `available` says otherwise. Unset means open. That is how
 * Budget CX regions stay clickable when they have capacity, and how a full
 * Performance DC stays locked.
 */

import { regionName } from './format.js';

/** Airport code → ISO country, copied from Minehost's location picker. */
const AIRPORT_COUNTRY = {
  bom: 'IN',
  fra: 'DE',
  iad: 'US',
  lhr: 'GB',
  pdx: 'US',
  sin: 'SG',
};

export function asLocationList(data) {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.locations)) return data.locations;
  if (Array.isArray(data?.items)) return data.items;
  return [];
}

export function locKey(loc) {
  return String(loc?.code || loc?.slug || loc?.id || '');
}

/** Same predicate Minehost uses on every region card. */
export function isLocOrderable(loc) {
  if (!loc) return false;
  if (loc.orderable != null) return loc.orderable !== false;
  if (loc.available != null) return loc.available !== false;
  return true;
}

/**
 * Open locations before full ones, and within each the least loaded first. A
 * location whose load is unknown follows the ones that report it. Equal rows
 * keep the order the API gave them.
 */
export function sortByLoad(list) {
  const rank = (loc) => {
    const pct = locUsagePercent(loc);
    return pct == null ? Infinity : pct;
  };
  return list
    .map((loc, index) => ({ loc, index }))
    .sort((a, b) => {
      const open = Number(isLocOrderable(b.loc)) - Number(isLocOrderable(a.loc));
      if (open) return open;
      const ra = rank(a.loc);
      const rb = rank(b.loc);
      if (ra !== rb) return ra < rb ? -1 : 1;
      return a.index - b.index;
    })
    .map((row) => row.loc);
}

export function normalizeLocations(list) {
  return sortByLoad(asLocationList(list).map((loc) => ({
    ...loc,
    orderable: isLocOrderable(loc),
  })));
}

export function pickDefaultLocation(list) {
  const rows = normalizeLocations(list);
  return rows.find((loc) => isLocOrderable(loc)) || null;
}

export function locUsagePercent(loc) {
  const n = Number(loc?.usage_percent ?? loc?.load_percent);
  return Number.isFinite(n) ? n : null;
}

export function locationFlagCode(loc) {
  const direct = String(loc?.country_code || loc?.short_code || '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 2);
  // ISO 3166 keeps XX and ZZ for "no country"; an anycast pool says XX.
  if (direct.length === 2 && direct !== 'XX' && direct !== 'ZZ') return direct;
  const airport = String(loc?.code || loc?.slug || loc?.region || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)[0];
  return AIRPORT_COUNTRY[airport] || '';
}

/** The state a US location sits in, which says more than "US" does. */
const AIRPORT_SUBDIVISION = {
  iad: 'Virginia',
  pdx: 'Oregon',
  lax: 'California',
};

/** Country names too long for a location card, by ISO code. */
const SHORT_COUNTRY = {
  GB: 'UK',
  US: 'US',
};

/**
 * Where a location is, for a picker card: `Frankfurt, Germany`,
 * `Ashburn, Virginia`, `London, UK`. A US location names its state when it
 * has one. A city that shares its country's name says it twice
 * (`Singapore, Singapore`).
 */
export function locationPlace(loc, locale) {
  const name = String(loc?.name || loc?.code || '').trim();
  if (!name) return '';
  const airport = String(loc?.code || loc?.slug || '').toLowerCase().split(/[^a-z0-9]+/)[0];
  const subdivision = AIRPORT_SUBDIVISION[airport];
  if (subdivision && subdivision !== name) return `${name}, ${subdivision}`;
  const code = locationFlagCode(loc);
  const country = SHORT_COUNTRY[code] || regionName(code, locale);
  if (!country) return name;
  return `${name}, ${country}`;
}

/** The flag asset for a country code, or '' when there is no country. */
export function locationFlagSrc(code) {
  return code ? `/assets/images/flags/${code}.svg` : '';
}

/** Country names a pool's `geo_label` may end in ("Frankfurt, Germany"). */
const COUNTRY_NAME_CODES = {
  germany: 'DE',
  deutschland: 'DE',
  'united states': 'US',
  usa: 'US',
  'united kingdom': 'GB',
  uk: 'GB',
  england: 'GB',
  singapore: 'SG',
  finland: 'FI',
  netherlands: 'NL',
  france: 'FR',
  canada: 'CA',
  australia: 'AU',
  poland: 'PL',
  japan: 'JP',
  spain: 'ES',
  italy: 'IT',
  sweden: 'SE',
  brazil: 'BR',
  india: 'IN',
};

/**
 * The ISO country of a floating-IP row (`portal/ips`), for its flag.
 *
 * The pool's `country_code` is the answer when the API sends it; older rows
 * only carry the pool's region or slug (an airport code, possibly suffixed
 * "fra1") or a `geo_label` that ends in the country. An anycast pool has no
 * country and returns ''.
 */
export function ipCountryCode(ip) {
  if (!ip) return '';
  const direct = locationFlagCode({ country_code: ip.pool_country_code || ip.country_code });
  if (direct) return direct;
  for (const hint of [ip.pool_region, ip.region, ip.pool_slug, ip.location]) {
    const airport = String(hint || '').toLowerCase().match(/^[a-z]+/)?.[0] || '';
    if (AIRPORT_COUNTRY[airport]) return AIRPORT_COUNTRY[airport];
  }
  const tail = String(ip.geo_label || ip.pool_geo_label || '').split(',').pop().trim();
  if (/^[A-Za-z]{2}$/.test(tail) && !/^(xx|zz)$/i.test(tail)) return tail.toUpperCase();
  return COUNTRY_NAME_CODES[tail.toLowerCase()] || '';
}

/**
 * The pool's region as a short code beside the label ("FRA"), or '' when it
 * would only repeat what the label already says.
 */
export function ipRegionCode(ip) {
  const raw = String(ip?.pool_region || ip?.region || '').trim();
  if (!raw || raw.length > 5) return '';
  const code = raw.toUpperCase();
  const label = String(ip?.geo_label || ip?.pool_geo_label || '').toUpperCase();
  return label.includes(code) ? '' : code;
}

export function locationQueryFor(product) {
  const query = {};
  if (!product) return query;
  const moduleName = String(product.module_name || 'container').toLowerCase();
  if (moduleName === 'vps' || moduleName === 'container') query.module = moduleName;
  const tierId = product.hardware_tier_id ?? product.hardware_tier?.id;
  if (tierId != null && tierId !== '') query.hardware_tier_id = tierId;
  return query;
}
