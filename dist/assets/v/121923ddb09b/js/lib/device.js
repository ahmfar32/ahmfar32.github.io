/**
 * What a session's User-Agent says about the device, in words.
 *
 * The token row stores "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36
 * (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"; what a customer can
 * recognise as theirs on a signed-in devices list is "Computer · Linux ·
 * Chrome". Kind and platform are the two words that matter there, because a
 * phone you do not own is what raises the alarm and a build number never
 * does. Versions are dropped on purpose. They would also be wrong as often as
 * not: Windows 11 still reports NT 10.0, and Chrome froze macOS at 10_15_7
 * years ago.
 *
 * Pure string work, no DOM: `describeDevice` is driven under node by
 * `tests/js/device.test.mjs`. The kind is returned as a key rather than a
 * word so the page can translate it; platform and browser are product
 * names and stay as they are in every language.
 */

/** @typedef {'computer' | 'phone' | 'tablet'} DeviceKind */
/** @typedef {{ kind: DeviceKind | null, os: string | null, browser: string | null }} Device */

/** Order matters: Android carries "Linux", iPhone carries "like Mac OS X". */
const PLATFORMS = [
  [/\bWindows Phone\b/, 'Windows Phone', 'phone'],
  // Phone or tablet is decided below: Android tablets omit the Mobile token.
  [/\bAndroid\b/, 'Android', null],
  [/\b(?:iPhone|iPod)\b/, 'iOS', 'phone'],
  [/\biPad\b/, 'iPadOS', 'tablet'],
  [/\bCrOS\b/, 'ChromeOS', 'computer'],
  [/\bWindows\b/, 'Windows', 'computer'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS', 'computer'],
  [/\bFreeBSD\b/, 'FreeBSD', 'computer'],
  [/\bOpenBSD\b/, 'OpenBSD', 'computer'],
  [/\bLinux\b|\bX11\b|\bUbuntu\b/, 'Linux', 'computer'],
];

/**
 * Order matters here too: every Chromium browser carries "Chrome/" and
 * "Safari/", so the ones that add their own token come first, and Safari is
 * only Safari when Apple's "Version/" token is there as well. The tail is
 * the tools a customer signs in with from a script; there is no device to
 * name for those, and the tool's name is the honest label.
 */
const BROWSERS = [
  [/\bEdg(?:e|A|iOS)?\//, 'Edge'],
  [/\bOPR\/|\bOpera\b/, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bVivaldi\//, 'Vivaldi'],
  [/\bYaBrowser\//, 'Yandex Browser'],
  [/\bDuckDuckGo\//, 'DuckDuckGo'],
  [/\b(?:Firefox|FxiOS)\//, 'Firefox'],
  [/\bChromium\//, 'Chromium'],
  [/\b(?:Chrome|CriOS)\//, 'Chrome'],
  [/\bVersion\/[\d.]+.*\bSafari\//, 'Safari'],
  [/^curl\//, 'curl'],
  [/^Wget\//, 'Wget'],
  [/\bPostmanRuntime\//, 'Postman'],
  [/\b(?:python-requests|python-httpx|aiohttp|Python-urllib)\//i, 'Python'],
  [/^Go-http-client\//, 'Go'],
  [/\bokhttp\//i, 'OkHttp'],
  [/^Java\//, 'Java'],
  [/\b(?:node-fetch|undici|axios)\//i, 'Node.js'],
];

/**
 * @param {string | null | undefined} userAgent
 * @returns {Device}
 */
export function describeDevice(userAgent) {
  const ua = String(userAgent || '').trim();
  const device = { kind: null, os: null, browser: null };
  if (!ua) return device;

  for (const [pattern, os, kind] of PLATFORMS) {
    if (pattern.test(ua)) {
      device.os = os;
      device.kind = kind;
      break;
    }
  }
  if (!device.kind) {
    // Android, and anything whose platform is not in the table: the form
    // factor tokens still say what it is when they are present.
    if (/\bMobile\b/.test(ua)) device.kind = 'phone';
    else if (/\bTablet\b/.test(ua)) device.kind = 'tablet';
    else if (device.os === 'Android') device.kind = 'tablet';
  }

  for (const [pattern, browser] of BROWSERS) {
    if (pattern.test(ua)) {
      device.browser = browser;
      break;
    }
  }
  return device;
}

/**
 * `Computer · Linux · Chrome`, from what is known; the unknown label when
 * nothing is. `names` carries the translated kind labels and the unknown
 * label: `{ computer, phone, tablet, unknown }`.
 *
 * @param {Device} device
 * @param {Record<string, string>} names
 */
export function deviceLabel(device, names) {
  const parts = [device.kind ? names[device.kind] : '', device.os, device.browser].filter(Boolean);
  return parts.length ? parts.join(' · ') : names.unknown || '';
}

const ICONS = { computer: 'monitor', phone: 'smartphone', tablet: 'tablet' };

/** The icon name for a device's kind; a globe when the kind is unknown. */
export function deviceIcon(device) {
  return ICONS[device?.kind] || 'globe';
}
