/**
 * Small helpers for the content and settings tabs that read through the
 * panel's shared cache (`lib/panel-resource.js`).
 */
import { useRef } from '../vendor/hooks.mjs';

/**
 * The last value that was not null. A tab that asks for something new (another
 * page, a flag turned on) keeps drawing the old answer until the new one lands,
 * instead of swapping it for a loading box.
 */
export function useLastData(value) {
  const held = useRef(null);
  if (value != null) held.current = value;
  return value ?? held.current;
}
