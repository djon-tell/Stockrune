import { escapeHtml } from '../utils.js';
import { createPopover } from './popover.js';

const ALL_LABEL = 'All groups';

/**
 * Multi-select group filter: a button that opens a popover with a search box
 * and checkboxes. It edits the `selected` set in place (group ids, or `null`
 * for ungrouped; empty means everything) and calls `onChange()` after a change.
 */
export function createGroupFilter({ container, selected, onChange }) {
  container.innerHTML = `
    <button type="button" id="home-group" class="filter__trigger" aria-expanded="false"
      aria-controls="home-group-panel"><span class="filter__label"></span></button>
    <div id="home-group-panel" class="filter__panel" role="group" aria-label="Filter by group" hidden>
      <input class="search filter__search" type="search" placeholder="Search groups..."
        aria-label="Search groups" autocomplete="off">
      <div class="filter__options">
        <button type="button" class="filter__option" data-all>
          <span class="filter__check" aria-hidden="true"></span>
          <span class="filter__option-label">${ALL_LABEL}</span>
        </button>
        <div data-options></div>
        <p class="muted filter__empty" role="status"></p>
      </div>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const trigger = $('.filter__trigger');
  const panel = $('.filter__panel');
  const search = $('.filter__search');
  const allButton = $('[data-all]');
  const list = $('[data-options]');

  /** `{ id, label }` for every group, plus `id: null` for ungrouped items. */
  let options = [];

  /** Shows the current selection on the button and checkboxes. */
  function refresh() {
    let label = ALL_LABEL;
    if (selected.size === 1) label = options.find(({ id }) => selected.has(id))?.label ?? ALL_LABEL;
    else if (selected.size > 1) label = `${selected.size} groups`;
    $('.filter__label').textContent = label;
    trigger.setAttribute('aria-label', `Filter by group: ${label}`);
    trigger.classList.toggle('filter__trigger--active', selected.size > 0);
    allButton.setAttribute('aria-pressed', String(selected.size === 0));
    for (const input of list.querySelectorAll('input')) {
      input.checked = selected.has(options[input.value].id);
    }
  }

  function searchOptions() {
    const needle = search.value.trim().toLowerCase();
    let matches = 0;
    for (const row of list.children) {
      row.hidden = !row.textContent.toLowerCase().includes(needle);
      if (!row.hidden) matches += 1;
    }
    $('.filter__empty').textContent = needle && matches === 0 ? 'No matching groups.' : '';
  }

  /** Replaces the choices and drops selections that no longer exist. */
  function setOptions(nextOptions) {
    options = nextOptions;
    const ids = new Set(options.map(({ id }) => id));
    for (const id of [...selected]) if (!ids.has(id)) selected.delete(id);
    list.innerHTML = options
      .map(
        ({ label }, index) => `
        <label class="filter__option">
          <input type="checkbox" class="filter__check" value="${index}">
          <span class="filter__option-label">${escapeHtml(label)}</span>
        </label>`
      )
      .join('');
    searchOptions();
    refresh();
  }

  createPopover({
    container,
    trigger,
    panel,
    onOpen() {
      search.value = '';
      searchOptions();
    },
  });

  search.addEventListener('input', searchOptions);
  allButton.addEventListener('click', () => {
    selected.clear();
    refresh();
    onChange();
  });
  list.addEventListener('change', ({ target }) => {
    const { id } = options[target.value];
    if (target.checked) selected.add(id);
    else selected.delete(id);
    refresh();
    onChange();
  });

  return { setOptions, refresh };
}
