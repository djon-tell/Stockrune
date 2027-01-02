import {
  getAllGroups,
  getAllItems,
  onInventoryChange,
  openDB,
  requestPersistence,
} from './services/storageService.js';
import { findAlerts } from './alerts.js';
import { initTheme } from './theme.js';
import { renderBottomNav, setActiveTab, setStatusBadge } from './components/bottomNav.js';
import { startRouter } from './router.js';

/** Screens without their own tab highlight the one they belong to. */
const PARENT_TAB = { '/edit': '/home', '/groups': '/home' };

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const register = () =>
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.error('[sw] Registration failed', err));

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}

/** Keeps the alert count on the Status tab current. */
function startStatusBadge(nav) {
  let latest = 0;
  const refresh = async () => {
    const token = ++latest;
    try {
      const [items, groups] = await Promise.all([getAllItems(), getAllGroups()]);
      // A newer refresh has started since.
      if (token === latest) setStatusBadge(nav, findAlerts(items, groups).length);
    } catch (err) {
      console.error('[status] Could not update the badge', err);
    }
  };
  onInventoryChange(refresh);
  // Covers a new day and edits made in another tab.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  refresh();
}

async function boot() {
  const view = document.getElementById('view');
  const nav = document.getElementById('bottom-nav');

  try {
    await openDB();
  } catch (err) {
    console.error('[storage] Could not open the database', err);
  }

  await initTheme();

  renderBottomNav(nav);
  startStatusBadge(nav);
  startRouter({ container: view, onChange: (path) => setActiveTab(nav, PARENT_TAB[path] ?? path) });

  requestPersistence();
  registerServiceWorker();
}

boot();
