/**
 * The Geyser port of an external Java server, checked the way the API checks it
 * (a whole number from 1024 to 65535, and not the Java port). Pure, with no
 * imports, so node can run it (tests/js/mcserverhost-geyser-port.test.mjs).
 */

export const GEYSER_PORT_DEFAULT = 19132;
export const GEYSER_PORT_MIN = 1024;
export const GEYSER_PORT_MAX = 65535;

function whole(value) {
  if (typeof value === 'number') return Number.isInteger(value) ? value : null;
  const text = String(value ?? '').trim();
  return /^\d{1,6}$/.test(text) ? Number(text) : null;
}

/**
 * What is wrong with a Geyser port, as the suffix of an i18n key under
 * `geyserPortProblem`: `whole`, `range` or `same`. An empty string means the
 * port is fine. `javaPort` is the Java port the form holds, in any form.
 */
export function geyserPortProblem(value, javaPort) {
  const port = whole(value);
  if (port === null) return 'whole';
  if (port < GEYSER_PORT_MIN || port > GEYSER_PORT_MAX) return 'range';
  if (port === whole(javaPort)) return 'same';
  return '';
}

/**
 * The `geyser_port` the API is sent: the port as an integer while Geyser is on
 * for a Java server, `null` otherwise, so turning Geyser off clears it.
 */
export function geyserPortBody(on, isBedrock, value) {
  if (!on || isBedrock) return null;
  return whole(value);
}

/** The port a form starts with: the server's own, or the default. */
export function geyserPortStart(value) {
  const port = whole(value);
  return String(port !== null && port >= GEYSER_PORT_MIN ? port : GEYSER_PORT_DEFAULT);
}
