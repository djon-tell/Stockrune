import { openDB, requestPersistence } from './services/storageService.js';
import { initTheme } from './theme.js';
import { renderBottomNav, setActiveTab } from './components/bottomNav.js';
import { startRouter } from './router.js';

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const register = () =>
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => console.error('[sw] Registration failed', err));

  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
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
  startRouter({ container: view, onChange: (path) => setActiveTab(nav, path) });

  requestPersistence();
  registerServiceWorker();
}

boot();
