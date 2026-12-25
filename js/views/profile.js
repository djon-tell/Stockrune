import { getTheme, setTheme } from '../theme.js';

export const title = 'Profile';

const THEME_OPTIONS = [
  ['light', 'Light'],
  ['dark', 'Dark'],
  ['system', 'System'],
];

function isIosBrowserNotInstalled() {
  const isIos =
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  return isIos && !isStandalone;
}

export function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Profile</h1>
    </header>

    <section class="card ios-tip" data-ios-tip hidden>
      <h2>Install Stockrune</h2>
      <p class="muted">
        Tap <strong>Share</strong> then <strong>Add to Home Screen</strong> so Safari keeps your data
        stored reliably and the app works offline.
      </p>
    </section>

    <section class="card">
      <h2>Appearance</h2>
      <fieldset class="segmented">
        <legend class="visually-hidden">Theme</legend>
        ${THEME_OPTIONS.map(
          ([value, label]) => `
          <label class="segmented__option">
            <input type="radio" name="theme" value="${value}">
            <span>${label}</span>
          </label>`
        ).join('')}
      </fieldset>
      <p class="form-message" data-theme-message role="status"></p>
    </section>

    <section class="card">
      <h2>Backup</h2>
      <p class="muted">Export and import of JSON backups arrive in a later milestone.</p>
    </section>

    <section class="card">
      <h2>Storage</h2>
      <p class="muted">Storage usage and reset options arrive in a later milestone.</p>
    </section>`;

  const selected = container.querySelector(`input[name="theme"][value="${getTheme()}"]`);
  if (selected) selected.checked = true;

  const message = container.querySelector('[data-theme-message]');
  container.querySelector('.segmented').addEventListener('change', async (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.name !== 'theme') return;
    message.textContent = '';
    try {
      await setTheme(input.value);
    } catch (err) {
      console.error('[profile] Could not save theme', err);
      message.textContent = 'Theme applied, but it could not be saved on this device.';
    }
  });

  if (isIosBrowserNotInstalled()) {
    container.querySelector('[data-ios-tip]').hidden = false;
  }
}
