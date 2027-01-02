import { escapeHtml } from '../utils.js';

function pillMarkup(pill) {
  const { text, tone } = typeof pill === 'object' ? pill : { text: pill };
  return `<li class="pill ${tone ? `pill--${tone}` : ''}">${escapeHtml(text)}</li>`;
}

/**
 * Compact card shared by every list: name, value and an optional ⋯ menu on
 * top, details as pills underneath.
 *
 * - `href` makes the whole card a link.
 * - `isSelected` (true or false) makes the whole card a toggle instead.
 * - `pills`: text, or `{ text, tone: 'danger' | 'warning' | 'primary' }`.
 * - `menu`: `[{ action: 'edit' | 'delete', label }]`. The buttons carry the id
 *   in `data-edit` or `data-delete`.
 * - `footer`: trusted HTML for an action under the pills. Escape user text in it.
 */
export function cardMarkup({ id, name, value, pills, href = '', isSelected = null, menu = [], footer = '' }) {
  const safeId = escapeHtml(id);
  const safeName = escapeHtml(name);
  const isSelectable = isSelected !== null;

  let heading = safeName;
  if (isSelectable) {
    heading = `<button type="button" class="item-card__select" data-select="${safeId}" aria-pressed="${isSelected}"><span
      class="filter__check" aria-hidden="true"></span><span>${safeName}</span></button>`;
  } else if (href) heading = `<a href="${escapeHtml(href)}">${safeName}</a>`;

  const menuMarkup = `
        <div class="card-menu">
          <button type="button" class="card-menu__toggle" data-menu="${safeId}" aria-expanded="false"
            aria-label="Actions for ${safeName}"><span aria-hidden="true">⋯</span></button>
          <div class="card-menu__panel" hidden>
            ${menu
              .map(
                ({ action, label }) => `
            <button type="button" class="card-menu__action ${action === 'delete' ? 'card-menu__action--danger' : ''}"
              data-${action}="${safeId}" aria-label="${label} ${safeName}">${label}</button>`
              )
              .join('')}
          </div>
        </div>`;
  return `
    <li class="card item-card ${href || isSelectable ? 'item-card--link' : ''}" data-card="${safeId}">
      <div class="item-card__header">
        <h2 class="item-card__name">${heading}</h2>
        <p class="item-card__value">${escapeHtml(value)}</p>
        ${menu.length > 0 ? menuMarkup : ''}
      </div>
      <ul class="pills">
        ${pills.map(pillMarkup).join('')}
      </ul>
      ${footer ? `<div class="item-card__footer">${footer}</div>` : ''}
    </li>`;
}

/** Opens a card's menu. Returns a function that closes it. */
function openMenu(toggle) {
  const menu = toggle.closest('.card-menu');
  const panel = menu.querySelector('.card-menu__panel');
  const listeners = new AbortController();
  const { signal } = listeners;
  let isPointer = false;

  const close = () => {
    listeners.abort();
    panel.hidden = true;
    menu.classList.remove('card-menu--open', 'card-menu--up');
    toggle.setAttribute('aria-expanded', 'false');
  };

  panel.hidden = false;
  menu.classList.add('card-menu--open');
  toggle.setAttribute('aria-expanded', 'true');
  // Open upwards when the floating nav would cover the menu.
  const navTop = document.getElementById('bottom-nav').getBoundingClientRect().top;
  if (panel.getBoundingClientRect().bottom > navTop) menu.classList.add('card-menu--up');

  const cardLink = (target) => target.closest('.item-card--link a');
  const on = (target, type, handler, options) =>
    target.addEventListener(type, handler, { ...options, signal });

  on(document, 'pointerdown', ({ target }) => {
    isPointer = true;
    if (!menu.contains(target) && !cardLink(target)) close();
  });
  // Tapping a card link only dismisses the menu instead of opening that card.
  on(
    document,
    'click',
    (event) => {
      if (menu.contains(event.target)) return;
      if (cardLink(event.target)) event.preventDefault();
      close();
    },
    { capture: true }
  );
  // Tabbing out closes it; focus moved by a tap is handled above.
  on(document, 'focusin', ({ target }) => {
    if (!isPointer && !menu.contains(target)) close();
  });
  on(window, 'hashchange', close);
  on(menu, 'keydown', (event) => {
    isPointer = false;
    if (event.key !== 'Escape') return;
    close();
    toggle.focus();
  });
  return close;
}

/** Wires up the menus of all cards in `list`, including ones rendered later. */
export function enableCardMenus(list) {
  let closeMenu = null;
  list.addEventListener('click', (event) => {
    const toggle = event.target.closest('[data-menu]');
    if (toggle) {
      if (toggle.getAttribute('aria-expanded') === 'true') closeMenu();
      else closeMenu = openMenu(toggle);
    } else if (event.target.closest('.card-menu__action')) {
      closeMenu?.();
      focusCardMenu(list, event.target.closest('.card-menu').querySelector('[data-menu]').dataset.menu);
    }
  });
}

/** Focuses a card's ⋯ button, e.g. after its dialog was cancelled. */
export function focusCardMenu(list, id) {
  list.querySelector(`[data-menu="${CSS.escape(id)}"]`)?.focus();
}
