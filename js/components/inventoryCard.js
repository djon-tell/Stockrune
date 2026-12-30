import { escapeHtml } from '../utils.js';

/**
 * Compact card shared by Home and Groups: name, value and a ⋯ menu on top,
 * details as pills underneath. With `href`, the whole card is a link.
 *
 * `editHref` makes Edit a link; otherwise it is a button with `data-edit`.
 */
export function cardMarkup({ id, name, value, pills, href = '', editHref = '' }) {
  const safeId = escapeHtml(id);
  const safeName = escapeHtml(name);
  const editAttributes = `class="card-menu__action" aria-label="Edit ${safeName}"`;
  return `
    <li class="card item-card ${href ? 'item-card--link' : ''}">
      <div class="item-card__header">
        <h2 class="item-card__name">${href ? `<a href="${escapeHtml(href)}">${safeName}</a>` : safeName}</h2>
        <p class="item-card__value">${escapeHtml(value)}</p>
        <div class="card-menu">
          <button type="button" class="card-menu__toggle" data-menu="${safeId}" aria-expanded="false"
            aria-label="Actions for ${safeName}"><span aria-hidden="true">⋯</span></button>
          <div class="card-menu__panel" hidden>
            ${
              editHref
                ? `<a ${editAttributes} href="${escapeHtml(editHref)}">Edit</a>`
                : `<button type="button" ${editAttributes} data-edit="${safeId}">Edit</button>`
            }
            <button type="button" class="card-menu__action card-menu__action--danger"
              data-delete="${safeId}" aria-label="Delete ${safeName}">Delete</button>
          </div>
        </div>
      </div>
      <ul class="pills">
        ${pills.map((text) => `<li class="pill">${escapeHtml(text)}</li>`).join('')}
      </ul>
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
