import { escapeHtml } from '../utils.js';

const ALL_LABEL = 'All groups';
const PANEL_MARGIN = 12;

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
  let closePanel = null;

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

  function open() {
    const listeners = new AbortController();
    const { signal } = listeners;
    closePanel = () => {
      listeners.abort();
      closePanel = null;
      panel.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    };

    search.value = '';
    searchOptions();
    panel.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    // Long lists scroll inside the panel instead of running under the floating nav.
    const navTop = document.getElementById('bottom-nav').getBoundingClientRect().top;
    const space = navTop - panel.getBoundingClientRect().top - PANEL_MARGIN;
    panel.style.setProperty('--panel-space', `${Math.round(space)}px`);

    const closeIfOutside = ({ target }) => {
      if (!container.contains(target)) closePanel?.();
    };
    document.addEventListener('pointerdown', closeIfOutside, { signal });
    document.addEventListener(
      'focusin',
      (event) => {
        // Pressing a checkbox row first focuses the surrounding <main>; that isn't leaving.
        if (!event.target.contains(container)) closeIfOutside(event);
      },
      { signal }
    );
    window.addEventListener('hashchange', () => closePanel?.(), { signal });
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        closePanel?.();
        trigger.focus();
      },
      { signal }
    );
  }

  trigger.addEventListener('click', () => (closePanel ? closePanel() : open()));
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
