/**
 * The customer's billing details as the invoice pages read and send them
 * (`portal/billing-details`): the form's values, the body of a save, and the
 * lines an invoice prints. Pure, so node runs it in the tests.
 */
import { pageLocale, regionName } from './format.js';

/** Every country `app/services/billing_geo.py` bills from, by ISO 3166-1 code. */
const COUNTRY_CODES = (
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ '
  + 'CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO '
  + 'FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE '
  + 'JM JO JP KE KG KH KI KM KN KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP '
  + 'MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY '
  + 'QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN '
  + 'TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS XK YE YT ZA ZM ZW'
).split(' ');
export const KNOWN_COUNTRY = new Set(COUNTRY_CODES);

/** The limits `BillingDetailsUpdate` and `BillingAddress` hold the fields to. */
export const LIMITS = { first_name: 100, last_name: 100, company: 255, line1: 200, line2: 200, city: 200, postal_code: 20, state: 100 };

let countryCache = { locale: '', rows: [] };

/** `[{ value, label }]` for every country, named and sorted in the page's language. */
export function countryOptions() {
  const locale = pageLocale();
  if (countryCache.locale === locale) return countryCache.rows;
  const rows = COUNTRY_CODES
    .map((code) => ({ value: code, label: regionName(code, locale) || code }))
    .sort((a, b) => a.label.localeCompare(b.label, locale));
  countryCache = { locale, rows };
  return rows;
}

function text(value) {
  return String(value ?? '').trim();
}

/** The form's values from an answer of `portal/billing-details`. */
export function formOf(details) {
  const address = details?.address && typeof details.address === 'object' ? details.address : {};
  const country = text(details?.country_code).toUpperCase();
  return {
    first_name: text(details?.first_name),
    last_name: text(details?.last_name),
    company: text(details?.company),
    country_code: KNOWN_COUNTRY.has(country) ? country : '',
    line1: text(address.line1),
    line2: text(address.line2),
    city: text(address.city),
    postal_code: text(address.postal_code),
    state: text(address.state),
  };
}

/** What `PATCH portal/billing-details` takes: empty clears a field, and an address with nothing in it is removed. */
export function billingBody(values) {
  const address = {
    line1: text(values.line1) || null,
    line2: text(values.line2) || null,
    city: text(values.city) || null,
    postal_code: text(values.postal_code) || null,
    state: text(values.state) || null,
  };
  return {
    first_name: text(values.first_name),
    last_name: text(values.last_name),
    company: text(values.company),
    country_code: values.country_code || null,
    address: Object.values(address).some(Boolean) ? address : null,
  };
}

/** The lines the details print as, the way the invoice PDF orders them: name, company, address, country. */
export function billingLines(details) {
  if (!details) return [];
  const form = formOf(details);
  const name = [form.first_name, form.last_name].filter(Boolean).join(' ');
  const place = [form.city, form.state, form.postal_code].filter(Boolean).join(', ');
  return [name, form.company, form.line1, form.line2, place, form.country_code ? regionName(form.country_code) : '']
    .filter(Boolean);
}
