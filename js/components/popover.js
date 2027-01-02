const MARGIN = 12;

/**
 * Open/close behaviour shared by the dropdown panels: closes on an outside
 * tap, on tabbing away, on Escape and on navigation.
 *
 * `container` holds both `trigger` and `panel`. With `reveal`, the page
 * scrolls (or the panel flips above the trigger) so the floating nav doesn't
 * cover the panel.
 */
export function createPopover({ container, trigger, panel, reveal = false, onOpen }) {
  let listeners = null;

  function close({ restoreFocus = false } = {}) {
    if (!listeners) return;
    listeners.abort();
    listeners = null;
    panel.hidden = true;
    panel.classList.remove('popover--up');
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  function place() {
    const navTop = document.getElementById('bottom-nav').getBoundingClientRect().top;
    const overlap = () => panel.getBoundingClientRect().bottom + MARGIN - navTop;
    if (reveal && overlap() > 0) {
      window.scrollBy(0, Math.min(overlap(), trigger.getBoundingClientRect().top - MARGIN));
      // The end of the page was reached: open upwards if the page has room there.
      const roomAbove = window.scrollY + trigger.getBoundingClientRect().top;
      if (overlap() > 0 && roomAbove > panel.offsetHeight + 2 * MARGIN) {
        panel.classList.add('popover--up');
        window.scrollBy(0, Math.min(0, panel.getBoundingClientRect().top - MARGIN));
      }
    }
    // Long lists scroll inside the panel instead of running under the nav.
    const space = navTop - panel.getBoundingClientRect().top - MARGIN;
    panel.style.setProperty('--panel-space', `${Math.round(space)}px`);
  }

  function open() {
    if (listeners) return;
    listeners = new AbortController();
    const { signal } = listeners;
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    onOpen?.();
    place();

    const closeIfOutside = ({ target }) => {
      if (!container.contains(target)) close();
    };
    document.addEventListener('pointerdown', closeIfOutside, { signal });
    document.addEventListener(
      'focusin',
      (event) => {
        // Pressing a checkbox row first focuses the surrounding <main>; that isn't leaving.
        if (!event.target.contains(container)) closeIfOutside(event);
      },
      { signal }
    );
    window.addEventListener('hashchange', () => close(), { signal });
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        close({ restoreFocus: true });
      },
      { signal }
    );
  }

  trigger.addEventListener('click', () => (listeners ? close() : open()));
  return { open, close };
}
