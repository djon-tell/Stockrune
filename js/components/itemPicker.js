import { escapeHtml, formatQuantity } from '../utils.js';

/**
 * Searchable list of inventory items. Stays open after a pick, so several
 * items can be added in a row.
 *
 * `setEntries` takes `[{ item, isListed }]`, already sorted.
 */
export function createItemPicker({ container, onPick, onClose }) {
  container.innerHTML = `
    <div class="picker" role="group" aria-label="Add item to Restock">
      <input class="search" type="search" placeholder="Search items" aria-label="Search items to restock"
        autocomplete="off" data-search>
      <div class="picker__options" data-options></div>
      <p class="muted" data-none role="status"></p>
      <a class="button button--primary" href="#/add" data-create>Add to inventory</a>
      <button type="button" class="button" data-close>Done</button>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const search = $('[data-search]');
  const options = $('[data-options]');
  const closeButton = $('[data-close]');
  let entries = [];

  function show() {
    const needle = search.value.trim().toLowerCase();
    const visible = entries.filter(({ item }) => String(item.name ?? '').toLowerCase().includes(needle));
    options.hidden = visible.length === 0;
    options.innerHTML = visible
      .map(
        ({ item, isListed }) => `
        <button type="button" class="filter__option picker__option" data-pick="${escapeHtml(item.id)}"
          ${isListed ? 'disabled' : ''}>
          <span class="filter__option-label">${escapeHtml(item.name)}</span>
          <span class="picker__note">${isListed ? 'On list' : escapeHtml(formatQuantity(item))}</span>
        </button>`
      )
      .join('');
    search.hidden = entries.length === 0;
    $('[data-create]').hidden = entries.length > 0;
    if (entries.length === 0) $('[data-none]').textContent = 'No items in your inventory yet.';
    else $('[data-none]').textContent = visible.length === 0 ? 'No matching items.' : '';
  }

  search.addEventListener('input', show);
  options.addEventListener('click', (event) => {
    const button = event.target.closest('[data-pick]');
    if (button) onPick(button.dataset.pick);
  });
  closeButton.addEventListener('click', () => onClose());

  return {
    setEntries(next) {
      entries = next;
      const { scrollTop } = options;
      show();
      options.scrollTop = scrollTop;
    },
    focus: () => (search.hidden ? closeButton : search).focus(),
    focusClose: () => closeButton.focus({ preventScroll: true }),
  };
}
