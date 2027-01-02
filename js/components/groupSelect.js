import { escapeHtml } from '../utils.js';
import { createPopover } from './popover.js';

/**
 * Single-select dropdown with a search box, styled like the group filter.
 * `labelId` is the id of the element that names the field.
 *
 * `onSelect(value)` is called for the tapped option; the owner decides whether
 * to show it with `setValue()`.
 */
export function createGroupSelect({ container, id, labelId, onSelect }) {
  container.innerHTML = `
    <button type="button" id="${id}" class="filter__trigger" aria-expanded="false"
      aria-controls="${id}-panel" aria-labelledby="${labelId} ${id}-value"><span
      class="filter__label" id="${id}-value"></span></button>
    <div id="${id}-panel" class="filter__panel" role="group" aria-labelledby="${labelId}" hidden>
      <input class="search filter__search" type="search" placeholder="Search groups..."
        aria-label="Search groups" autocomplete="off">
      <div class="filter__options">
        <div data-options></div>
        <p class="muted filter__empty" role="status"></p>
      </div>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const trigger = $('.filter__trigger');
  const panel = $('.filter__panel');
  const search = $('.filter__search');
  const list = $('[data-options]');
  let options = [];
  let value = '';

  const visibleButtons = () => [...list.children].filter((button) => !button.hidden);

  function refresh() {
    const index = options.findIndex((option) => option.value === value);
    $('.filter__label').textContent = options[index]?.label ?? '';
    [...list.children].forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  function searchOptions() {
    const needle = search.value.trim().toLowerCase();
    [...list.children].forEach((button, i) => {
      // Actions such as "New group" stay available whatever is typed.
      button.hidden = !options[i].isAction && !options[i].label.toLowerCase().includes(needle);
    });
    const hasMatch = options.some(({ isAction }, i) => !isAction && !list.children[i].hidden);
    $('.filter__empty').textContent = hasMatch ? '' : 'No matching groups.';
  }

  const popover = createPopover({
    container,
    trigger,
    panel,
    reveal: true,
    onOpen() {
      search.value = '';
      searchOptions();
      // Not the search box: that would bring up the phone's keyboard.
      (list.querySelector('[aria-pressed="true"]') ?? list.firstElementChild)?.focus({ preventScroll: true });
    },
  });

  function pick(button) {
    popover.close({ restoreFocus: true });
    onSelect(options[[...list.children].indexOf(button)].value);
  }

  search.addEventListener('input', searchOptions);
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) pick(button);
  });
  trigger.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    popover.open();
  });
  panel.addEventListener('keydown', (event) => {
    const buttons = visibleButtons();
    const index = buttons.indexOf(document.activeElement);
    const inSearch = event.target === search;
    let target = null;
    if (event.key === 'ArrowDown') target = buttons[index + 1];
    else if (event.key === 'ArrowUp') target = index > 0 ? buttons[index - 1] : search;
    else if (event.key === 'Home' && !inSearch) target = buttons[0];
    else if (event.key === 'End' && !inSearch) target = buttons.at(-1);
    else if (event.key === 'Enter' && inSearch) {
      // Picks the first match; on its own, Enter would submit the surrounding form.
      event.preventDefault();
      const match = buttons.find((button) => !button.hasAttribute('data-action'));
      if (search.value.trim() && match) pick(match);
      return;
    } else return;
    event.preventDefault();
    target?.focus();
  });

  return {
    /** options: [{ value, label, isAction? }] */
    setOptions(next) {
      options = next;
      list.innerHTML = options
        .map(
          ({ label, isAction }) => `
          <button type="button" class="filter__option" ${isAction ? 'data-action' : ''}>
            ${isAction ? '' : '<span class="filter__check filter__check--radio" aria-hidden="true"></span>'}
            <span class="filter__option-label">${escapeHtml(label)}</span>
          </button>`
        )
        .join('');
      refresh();
    },
    setValue(next) {
      value = next;
      refresh();
    },
    setDisabled(isDisabled) {
      trigger.disabled = isDisabled;
    },
    focus: () => trigger.focus(),
  };
}
