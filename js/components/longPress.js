const HOLD_MS = 450;
const MOVE_TOLERANCE = 10;

/**
 * Calls `onLongPress(element)` when a child of `list` matching `selector` is
 * held. Moving or scrolling cancels it, and the click that follows a long
 * press is swallowed.
 */
export function enableLongPress(list, selector, onLongPress) {
  let press = null;
  let hasFired = false;
  let isTouch = false;

  function cancel() {
    if (!press) return;
    clearTimeout(press.timer);
    press.listeners.abort();
    press = null;
  }

  list.addEventListener('pointerdown', (event) => {
    cancel();
    hasFired = false;
    isTouch = event.pointerType !== 'mouse';
    const element = event.target.closest(selector);
    if (!element || !event.isPrimary || event.button !== 0) return;
    const listeners = new AbortController();
    window.addEventListener('scroll', cancel, { signal: listeners.signal, passive: true });
    press = {
      x: event.clientX,
      y: event.clientY,
      listeners,
      timer: setTimeout(() => {
        cancel();
        if (!element.isConnected) return;
        hasFired = true;
        onLongPress(element);
      }, HOLD_MS),
    };
  });
  list.addEventListener('pointermove', (event) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_TOLERANCE) cancel();
  });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) list.addEventListener(type, cancel);

  list.addEventListener(
    'click',
    (event) => {
      // `detail` is 0 for keyboard clicks, which never follow a long press.
      if (!hasFired || event.detail === 0) return;
      hasFired = false;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true }
  );
  // On touch, holding a link would otherwise open the browser's menu or drag it.
  list.addEventListener('contextmenu', (event) => {
    if (isTouch && (press || hasFired)) event.preventDefault();
  });
  list.addEventListener('dragstart', (event) => {
    if (isTouch) event.preventDefault();
    else cancel();
  });
}
