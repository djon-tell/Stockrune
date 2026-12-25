const icon = (paths) =>
  `<svg class="bottom-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
     stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;

const ICONS = {
  home: icon('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  status: icon('<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>'),
  plus: icon('<path d="M12 5v14M5 12h14"/>'),
  restock: icon(
    '<circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>' +
      '<path d="M2 3h2.5l2.7 12.4a2 2 0 0 0 2 1.6h8.6a2 2 0 0 0 2-1.6L21.5 8H5.4"/>'
  ),
  profile: icon('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
};

const TABS = [
  { path: '/home', label: 'Home', icon: ICONS.home },
  { path: '/status', label: 'Status', icon: ICONS.status, hasBadge: true },
  { path: '/add', label: 'Add item', icon: ICONS.plus, primary: true },
  { path: '/restock', label: 'Restock', icon: ICONS.restock },
  { path: '/profile', label: 'Profile', icon: ICONS.profile },
];

function tabMarkup(tab) {
  if (tab.primary) {
    return `
      <li class="bottom-nav__item bottom-nav__item--primary">
        <a class="bottom-nav__fab" href="#${tab.path}" data-path="${tab.path}">
          ${tab.icon}<span class="visually-hidden">${tab.label}</span>
        </a>
      </li>`;
  }
  const badge = tab.hasBadge ? '<span class="bottom-nav__badge" data-badge hidden aria-hidden="true"></span>' : '';
  return `
    <li class="bottom-nav__item">
      <a class="bottom-nav__link" href="#${tab.path}" data-path="${tab.path}">
        ${tab.icon}<span class="bottom-nav__label">${tab.label}</span>${badge}
      </a>
    </li>`;
}

export function renderBottomNav(navEl) {
  navEl.innerHTML = `<ul class="bottom-nav__list">${TABS.map(tabMarkup).join('')}</ul>`;
}

export function setActiveTab(navEl, path) {
  for (const link of navEl.querySelectorAll('a[data-path]')) {
    if (link.dataset.path === path) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

/** Shows an alert count on the Status tab (hidden when 0). Wired up in a later milestone. */
export function setStatusBadge(navEl, count) {
  const badge = navEl.querySelector('[data-badge]');
  const link = badge?.closest('a');
  if (!badge || !link) return;
  const n = Math.max(0, Math.floor(Number(count) || 0));
  badge.textContent = n > 99 ? '99+' : String(n);
  badge.hidden = n === 0;
  if (n > 0) link.setAttribute('aria-label', `Status, ${n} alert${n === 1 ? '' : 's'}`);
  else link.removeAttribute('aria-label');
}
