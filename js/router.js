import * as home from './views/home.js';
import * as status from './views/status.js';
import * as add from './views/add.js';
import * as restock from './views/restock.js';
import * as profile from './views/profile.js';

const ROUTES = Object.freeze({
  '/home': home,
  '/status': status,
  '/add': add,
  '/restock': restock,
  '/profile': profile,
});

export const DEFAULT_ROUTE = '/home';

function resolvePath() {
  const path = location.hash.replace(/^#/, '');
  return Object.hasOwn(ROUTES, path) ? path : null;
}

/**
 * Starts the hash router. Each view module exports `title` and
 * `render(container)` (sync or async).
 */
export function startRouter({ container, onChange }) {
  let renderToken = 0;
  let isFirstRender = true;

  async function handleRoute() {
    const path = resolvePath();
    if (!path) {
      // Fires another hashchange, which renders the default route.
      location.replace(`#${DEFAULT_ROUTE}`);
      return;
    }

    const token = ++renderToken;
    const view = ROUTES[path];
    onChange?.(path);
    document.title = view.title ? `${view.title} · Stockrune` : 'Stockrune';

    const fragment = document.createElement('div');
    fragment.className = 'view';
    try {
      await view.render(fragment);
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

  window.addEventListener('hashchange', handleRoute);
  handleRoute();
}
