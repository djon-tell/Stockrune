import { getSettings, saveSettings } from './services/storageService.js';

export const THEMES = Object.freeze(['light', 'dark', 'system']);

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
let currentTheme = 'system';

/** Mirrors the active background token into <meta name="theme-color">. */
function syncThemeColorMeta() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const color = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim();
  if (color) meta.setAttribute('content', color);
}

/** Applies a theme to the document without persisting it. */
export function applyTheme(theme) {
  const root = document.documentElement;
  currentTheme = THEMES.includes(theme) ? theme : 'system';
  if (currentTheme === 'system') {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = currentTheme;
  }
  syncThemeColorMeta();
}

export function getTheme() {
  return currentTheme;
}

/** Loads the saved theme from storage and applies it. Never throws. */
export async function initTheme() {
  try {
    const { theme } = await getSettings();
    applyTheme(theme);
  } catch (err) {
    console.warn('[theme] Could not load saved theme; using system preference.', err);
    applyTheme('system');
  }

  darkQuery.addEventListener('change', () => {
    if (currentTheme === 'system') syncThemeColorMeta();
  });
}

/** Applies and persists a theme choice. */
export async function setTheme(theme) {
  if (!THEMES.includes(theme)) throw new TypeError(`Unknown theme: ${theme}`);
  applyTheme(theme);
  await saveSettings({ theme });
}
