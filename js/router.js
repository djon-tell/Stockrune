import * as home from './views/home.js';
import * as status from './views/status.js';
import * as add from './views/add.js';
import * as edit from './views/edit.js';
import * as groups from './views/groups.js';
import * as restock from './views/restock.js';
import * as profile from './views/profile.js';
import { closeDialog, confirmDialog } from './components/confirmDialog.js';

const ROUTES = Object.freeze({
  '/home': home,
  '/status': status,
  '/add': add,
  '/edit': edit,
  '/groups': groups,
  '/restock': restock,
  '/profile': profile,
});

export const DEFAULT_ROUTE = '/home';

function parseHash() {
  let [path, query = ''] = location.hash.replace(/^#/, '').split('?');
  if (path === '/') path = DEFAULT_ROUTE;
  return { path: Object.hasOwn(ROUTES, path) ? path : null, params: new URLSearchParams(query) };
}

/**
 * Starts the hash router. Each view module exports `title` and
 * `render(container, { params, navigate, setLeaveGuard, replaceUrl })` (sync or async).
 *
 * - `navigate(path)` replaces the current history entry, so Back skips it.
 * - `setLeaveGuard(isDirty)` asks "Discard changes?" before leaving the view
 *   whenever `isDirty()` returns true.
 * - `replaceUrl(path)` changes the address without rendering again.
 */
export function startRouter({ container, onChange }) {
  let renderToken = 0;
  let isFirstRender = true;

  let isDirty = null;
  let promptToken = 0;
  let isPrompting = false;

  // `hashchange` can't be cancelled, so staying on a view means travelling back
  // to its history entry. Numbering the entries tells us which way that is.
  let position = 0;
  let shown = { position: -1, hash: null };

  function syncPosition() {
    const known = history.state?.position;
    if (Number.isInteger(known)) {
      position = known;
    } else {
      position += 1;
      history.replaceState({ position }, '');
    }
  }

  function warnBeforeUnload(event) {
    if (isDirty?.()) event.preventDefault();
  }

  function setGuard(guard) {
    isDirty = guard;
    // Registered only while needed: this listener can block the back/forward cache.
    if (guard) window.addEventListener('beforeunload', warnBeforeUnload);
    else window.removeEventListener('beforeunload', warnBeforeUnload);
  }

  async function renderRoute() {
    let { path, params } = parseHash();
    if (!path) {
      history.replaceState({ position }, '', `#${DEFAULT_ROUTE}`);
      ({ path, params } = parseHash());
    }

    const token = ++renderToken;
    const view = ROUTES[path];
    shown = { position, hash: location.hash };
    setGuard(null);
    onChange?.(path);
    document.title = view.title ? `${view.title} · Stockrune` : 'Stockrune';

    // Calls from a view that has since been left are ignored.
    const context = {
      params,
      navigate: (target) => {
        if (token === renderToken) replaceRoute(target);
      },
      setLeaveGuard: (guard) => {
        if (token === renderToken) setGuard(guard);
      },
      replaceUrl: (target) => {
        if (token !== renderToken) return;
        history.replaceState({ position }, '', `#${target}`);
        shown = { position, hash: location.hash };
      },
    };

    const fragment = document.createElement('div');
    fragment.className = 'view';
    try {
      await view.render(fragment, context);
    } catch (err) {
      console.error(`[router] Failed to render ${path}`, err);
      fragment.replaceChildren();
      const message = document.createElement('p');
      message.className = 'card';
      message.textContent = 'Something went wrong loading this screen.';
      fragment.append(message);
    }

    // A newer navigation started while this one was rendering.
    if (token !== renderToken) return;

    container.replaceChildren(fragment);
    window.scrollTo(0, 0);
    if (!isFirstRender) container.focus({ preventScroll: true });
    isFirstRender = false;
  }

  function replaceRoute(path) {
    promptToken += 1;
    closeDialog();
    history.replaceState({ position }, '', `#${path}`);
    renderRoute();
  }

  async function handleHashChange() {
    syncPosition();

    // Back on the entry already on screen, e.g. after "Keep editing".
    if (position === shown.position && location.hash === shown.hash) {
      if (isPrompting) closeDialog();
      return;
    }

    // Already asking: the answer will apply to wherever we are by then.
    if (isPrompting) return;

    if (isDirty?.()) {
      const token = ++promptToken;
      isPrompting = true;
      const choice = await confirmDialog({
        title: 'Discard changes?',
        message: 'Your unsaved changes will be lost.',
        actions: [
          { value: 'keep', label: 'Keep editing', variant: 'primary', autofocus: true },
          { value: 'discard', label: 'Discard', variant: 'danger' },
        ],
        cancelValue: 'keep',
      });
      isPrompting = false;
      if (token !== promptToken) return;
      if (choice !== 'discard') {
        const distance = shown.position - position;
        if (distance !== 0) history.go(distance);
        return;
      }
    } else {
      closeDialog();
    }

    renderRoute();
  }

  window.addEventListener('hashchange', handleHashChange);
  syncPosition();
  renderRoute();
}
