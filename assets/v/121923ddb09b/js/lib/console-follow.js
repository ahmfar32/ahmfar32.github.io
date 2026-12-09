/**
 * Keeps a log view on its last line until the reader scrolls away from it.
 *
 * The view is "pinned" while the reader is at the bottom. Every change to the
 * lines then snaps it back down, synchronously after the DOM commit, so a
 * burst of output never gets a frame ahead of the scroll. Only the reader can
 * unpin it, and their intent is read from the input itself (a wheel tick up, a
 * finger dragging down, PageUp) before the browser has moved anything.
 *
 * The scroll event alone is not enough for either half. It is delivered a
 * frame after the position changed, and it does not fire when the log grows.
 * The console used to measure the distance to the bottom inside that
 * handler: a burst that grew the log between a programmatic scroll and the
 * event it raised read as "scrolled away", the view stayed on whatever line
 * it happened to be on, and the output ran on underneath it. The effect that
 * scrolled was also keyed on the line count, which stops changing once the
 * buffer is full, and a full buffer is the first thing a burst produces.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from '../vendor/hooks.mjs';

/** How close to the bottom still counts as at it: about two lines of text. */
export const PIN_SLACK_PX = 40;

/** A finger has to travel this far down before it reads as a scroll up. */
const TOUCH_SLACK_PX = 8;

const KEYS_UP = new Set(['ArrowUp', 'PageUp', 'Home']);

/**
 * What one scroll event means for the pin.
 *
 * `gap` is what is left below the viewport, `top` the position now and `last`
 * the position at the previous event. Reaching the bottom by any route pins.
 * Moving up unpins: the log growing and a programmatic scroll to the bottom
 * can only ever move the position down, so an upward move is the reader's.
 * Anything else leaves the pin as it was (`null`): moving down without
 * arriving, or the log growing under a scroll that is still on its way down.
 */
export function pinAfterScroll({ gap, top, last, slack = PIN_SLACK_PX }) {
  if (gap <= slack) return true;
  if (top < last) return false;
  return null;
}

/**
 * @param {{ current: HTMLElement | null }} ref the scrolling log element
 * @param {unknown} lines re-snaps whenever this changes identity
 */
export function useFollowLog(ref, lines) {
  const [pinned, setPinnedState] = useState(true);
  const pinnedRef = useRef(true);
  const lastTopRef = useRef(0);
  // The primary button is down inside the log: a thumb drag or a text
  // selection. Snapping under either fights the hand, so it waits.
  const holdRef = useRef(false);
  const touchStartRef = useRef(null);

  const setPinned = useCallback((next) => {
    if (pinnedRef.current === next) return;
    pinnedRef.current = next;
    setPinnedState(next);
  }, []);

  const snap = useCallback(() => {
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ref]);

  const pin = useCallback(() => {
    setPinned(true);
    snap();
  }, [setPinned, snap]);

  const unpin = useCallback(() => setPinned(false), [setPinned]);

  // Before paint rather than a frame later, and on every change to the lines
  // rather than to their count, which a full buffer holds constant.
  useLayoutEffect(() => {
    if (pinnedRef.current && !holdRef.current) snap();
  }, [lines, snap]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // A log that fits its box has nowhere to scroll away to.
    const scrollable = () => el.scrollHeight - el.clientHeight > PIN_SLACK_PX;

    const onWheel = (e) => {
      if (e.deltaY < 0 && scrollable()) unpin();
    };
    const onTouchStart = (e) => {
      touchStartRef.current = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e) => {
      const start = touchStartRef.current;
      const y = e.touches[0]?.clientY;
      if (start != null && y != null && y - start > TOUCH_SLACK_PX && scrollable()) unpin();
    };
    const onMouseDown = (e) => {
      if (e.button === 0) holdRef.current = true;
    };
    const release = () => {
      if (!holdRef.current) return;
      holdRef.current = false;
      // Text the reader just selected is text they are reading.
      const sel = window.getSelection?.();
      if (sel && !sel.isCollapsed && sel.anchorNode && el.contains(sel.anchorNode)) {
        unpin();
        return;
      }
      if (pinnedRef.current) snap();
    };
    // A scrollbar drag that ends outside the window never sends mouseup; the
    // next move without the button down says the same thing.
    const onMouseMove = (e) => {
      if (holdRef.current && (e.buttons & 1) === 0) release();
    };

    el.addEventListener('wheel', onWheel, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: true });
    el.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', release);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('blur', release);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => {
        if (pinnedRef.current && !holdRef.current) snap();
      });
      observer.observe(el);
    }
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', release);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('blur', release);
      observer?.disconnect();
    };
  }, [ref, snap, unpin]);

  const onScroll = useCallback(
    (e) => {
      const el = e.currentTarget;
      const top = el.scrollTop;
      const next = pinAfterScroll({ gap: el.scrollHeight - el.clientHeight - top, top, last: lastTopRef.current });
      lastTopRef.current = top;
      if (next != null) setPinned(next);
    },
    [setPinned],
  );

  const onKeyDown = useCallback(
    (e) => {
      const el = ref.current;
      if (KEYS_UP.has(e.key) && el && el.scrollHeight - el.clientHeight > PIN_SLACK_PX) unpin();
    },
    [ref, unpin],
  );

  return { pinned, pin, unpin, onScroll, onKeyDown };
}
