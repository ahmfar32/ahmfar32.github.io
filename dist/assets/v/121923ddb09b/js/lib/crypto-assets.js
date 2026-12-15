/**
 * Grouping helpers for crypto asset pickers.
 *
 * This file used to re-sort the asset list in the browser, by a ranking of its
 * own that disagreed with the backend's. Two consequences, both bad: the order
 * differed between this storefront and Minehost, and it differed between the
 * dropdown and anything server-rendered.
 *
 * The order now comes from the API and is left alone. It is stored in
 * `crypto_assets.sort_order` and computed by `asset_display_rank`, so every
 * surface (both storefronts, the org portal, the admin console) lists the same
 * assets in the same places.
 *
 * The old ranking also sorted by *fee*, cheapest chain first. That reorders the
 * list whenever gas moves, so the entry a returning customer reaches for is
 * never twice in the same place. Cheapest-first still chooses the *default*
 * (see `crypto/plan`), but that is a preselection and leaves the list order
 * alone.
 */

/** The API order, defensively copied so callers cannot mutate state. */
export function sortCryptoAssets(assets) {
  return [...(assets || [])];
}

/**
 * Group an asset list by coin, preserving API order within and between groups.
 *
 * Used by the full picker, which offers a coin and then a network. Insertion
 * order is what keeps "Tether USD (ERC20)" ahead of "Tether USD (TRC20)"
 * without re-deriving why.
 */
export function groupCryptoAssets(assets) {
  const map = new Map();
  for (const asset of assets || []) {
    if (!map.has(asset.asset)) map.set(asset.asset, []);
    map.get(asset.asset).push(asset);
  }
  return [...map.entries()].map(([symbol, rows]) => ({
    asset: symbol,
    // The coin's name without the network qualifier: "Tether USD" for a group
    // whose members are "Tether USD (ERC20)" and "Tether USD (TRC20)".
    display_name: coinName(rows[0]),
    is_stablecoin: rows.some((r) => r.is_stablecoin),
    networks: rows,
  }));
}

/**
 * The coin name with any network qualifier stripped.
 *
 * Parsed off `display_name` rather than mapped from the ticker here, so the
 * names stay defined in exactly one place: the backend.
 */
export function coinName(asset) {
  const name = String((asset && asset.display_name) || '');
  const open = name.indexOf(' (');
  return open > 0 ? name.slice(0, open) : (name || (asset && asset.asset) || '');
}

/**
 * Whether this asset's name carries a network qualifier.
 *
 * A native coin on its home chain does not: it is "Bitcoin", not "Bitcoin
 * (BITCOIN)". A picker that always renders a second line would show "Bitcoin"
 * twice, once under the other.
 */
export function hasNetworkQualifier(asset) {
  return / \([^)]+\)\s*$/.test(String((asset && asset.display_name) || ''));
}

/** The network qualifier alone: "ERC20" for "Tether USD (ERC20)". */
export function networkLabel(asset) {
  const name = String((asset && asset.display_name) || '');
  const match = name.match(/\(([^)]+)\)\s*$/);
  if (match) return match[1];
  return (asset && asset.network_name) || (asset && asset.network) || '';
}

/**
 * First in the canonical order.
 *
 * Only the pick before `crypto/plan` answers; once it does, the panels take its
 * recommendation, which accounts for the actual network fee.
 */
export function pickDefaultAsset(assets) {
  return (assets || [])[0] || null;
}

/**
 * The chain a customer lands on before they choose one.
 *
 * Ethereum, deliberately, and it is worth saying why since it is not the
 * cheapest. `crypto/plan` ranks by network fee, and its recommendation would
 * open on whichever chain costs least that day: Solana, XRP, a rollup. That
 * is the right answer to "what should this cost" and the wrong one to "what
 * will somebody recognise". Most people arriving with crypto to spend hold ETH
 * on mainnet, and a picker that opens on Tether-on-Solana asks them to identify
 * a chain before they can pay.
 *
 * The fee is not hidden by this. An Ethereum deposit over 5% fee still shows
 * the warning naming the figure and the share, and the cheaper chains are one
 * click away in the same list.
 */
export const PREFERRED_DEFAULT = { network: 'ethereum', asset: 'ETH' };

/**
 * The asset to open on: the preferred one when this deployment offers it,
 * otherwise whatever `crypto/plan` recommends, otherwise the first row.
 *
 * Falling back matters. A deployment with Ethereum disabled, or with Ethereum
 * enabled but unpriceable so the plan drops it, must still open on something a
 * customer can pay with.
 */
export function pickPreferredAsset(assets, recommended) {
  const list = assets || [];
  const preferred = list.find(
    (a) => a.network === PREFERRED_DEFAULT.network
      && a.asset === PREFERRED_DEFAULT.asset,
  );
  if (preferred) return preferred;
  if (recommended) {
    const match = list.find(
      (a) => a.network === recommended.network && a.asset === recommended.asset,
    );
    if (match) return match;
  }
  return list[0] || null;
}
