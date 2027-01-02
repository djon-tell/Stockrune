import { escapeHtml, formatDate } from '../utils.js';
import { createPopover } from './popover.js';

const MIN_YEAR = 1900;
const MAX_YEAR = 9999;
const CELLS = 42;

const pad = (number, length) => String(number).padStart(length, '0');
/** Local `YYYY-MM-DD` (`toISOString()` would convert to UTC). */
const toIso = (date) => `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`;

/** Local date for a real `YYYY-MM-DD` day, otherwise `null`. */
function parseIso(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? '');
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const date = new Date(2000, 0, 1);
  date.setFullYear(year, month - 1, day);
  return toIso(date) === isoDate ? date : null;
}

/** The same day `months` later, or the last day of a shorter month. */
function addMonths(date, months) {
  const first = new Date(date.getFullYear(), date.getMonth() + months, 1);
  const lastDay = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(date.getDate(), lastDay));
  return first;
}

const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** First day of the week for the user's region: 0 (Sunday) to 6. */
function firstWeekday() {
  try {
    const locale = new Intl.Locale(navigator.language);
    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7;
  } catch {
    return 0;
  }
}

/**
 * Date field with a calendar popover. The value lives in a hidden input as a
 * local `YYYY-MM-DD` string, or '' for no date. `labelId` names the field.
 */
export function createDatePicker({ container, id, labelId, value = '' }) {
  const weekStart = firstWeekday();
  const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });

  const step = (months, label, symbol) => `
    <button type="button" class="calendar__step" data-step="${months}" aria-label="${label}"><span
      aria-hidden="true">${symbol}</span></button>`;

  container.innerHTML = `
    <input type="hidden" value="${escapeHtml(parseIso(value) ? value : '')}">
    <button type="button" id="${id}" class="filter__trigger" aria-expanded="false"
      aria-controls="${id}-panel" aria-labelledby="${labelId} ${id}-value"><span
      class="filter__label" id="${id}-value"></span></button>
    <div id="${id}-panel" class="calendar" role="group" aria-labelledby="${labelId}" hidden>
      <div class="calendar__header">
        ${step(-12, 'Previous year', '«')}${step(-1, 'Previous month', '‹')}
        <p class="calendar__title" aria-live="polite"></p>
        ${step(1, 'Next month', '›')}${step(12, 'Next year', '»')}
      </div>
      <div class="calendar__grid calendar__weekdays" aria-hidden="true">
        ${Array.from(
          { length: 7 },
          // 1 January 2023 was a Sunday.
          (_, i) => `<span>${escapeHtml(weekday.format(new Date(2023, 0, 1 + weekStart + i)))}</span>`
        ).join('')}
      </div>
      <div class="calendar__grid" data-days></div>
      <div class="calendar__footer">
        <button type="button" class="button button--small" data-clear>Clear date</button>
        <button type="button" class="button button--small" data-close>Close</button>
      </div>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const input = $('input');
  const trigger = $('.filter__trigger');
  const panel = $('.calendar');
  const days = $('[data-days]');
  /** The day reached by Tab and moved by the arrow keys. Its month is shown. */
  let active = new Date();

  function showValue() {
    $('.filter__label').textContent = input.value ? formatDate(input.value) : 'No date';
    trigger.classList.toggle('filter__trigger--empty', !input.value);
  }

  function showMonth() {
    const [year, month] = [active.getFullYear(), active.getMonth()];
    const today = toIso(new Date());
    const activeIso = toIso(active);
    const blanks = (new Date(year, month, 1).getDay() - weekStart + 7) % 7;
    $('.calendar__title').textContent = monthName.format(active);
    days.innerHTML = Array.from({ length: CELLS }, (_, i) => {
      const date = new Date(year, month, 1 + i - blanks);
      // Blank cells keep the height the same for every month.
      if (date.getMonth() !== month) return '<span class="calendar__blank"></span>';
      const iso = toIso(date);
      return `<button type="button" class="calendar__day" data-date="${iso}"
        aria-label="${escapeHtml(fullDate.format(date))}" aria-pressed="${iso === input.value}"
        ${iso === today ? 'aria-current="date"' : ''} tabindex="${iso === activeIso ? 0 : -1}">${date.getDate()}</button>`;
    }).join('');
  }

  function moveTo(date) {
    const year = date.getFullYear();
    if (year < MIN_YEAR || year > MAX_YEAR) return;
    active = date;
    showMonth();
  }

  const focusActive = () => days.querySelector('[tabindex="0"]').focus({ preventScroll: true });

  const popover = createPopover({
    container,
    trigger,
    panel,
    reveal: true,
    onOpen() {
      const selected = parseIso(input.value);
      active = selected && selected.getFullYear() >= MIN_YEAR ? selected : new Date();
      showMonth();
      $('[data-clear]').disabled = !input.value;
      focusActive();
    },
  });

  function choose(iso) {
    input.value = iso;
    showValue();
    popover.close({ restoreFocus: true });
  }

  panel.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.date) choose(button.dataset.date);
    else if (button.dataset.step) moveTo(addMonths(active, Number(button.dataset.step)));
    else if (button.hasAttribute('data-clear')) choose('');
    else popover.close({ restoreFocus: true });
  });

  days.addEventListener('keydown', (event) => {
    const offset = (active.getDay() - weekStart + 7) % 7;
    const target = {
      ArrowLeft: () => addDays(active, -1),
      ArrowRight: () => addDays(active, 1),
      ArrowUp: () => addDays(active, -7),
      ArrowDown: () => addDays(active, 7),
      Home: () => addDays(active, -offset),
      End: () => addDays(active, 6 - offset),
      PageUp: () => addMonths(active, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(active, event.shiftKey ? 12 : 1),
    }[event.key];
    if (!target) return;
    event.preventDefault();
    moveTo(target());
    focusActive();
  });

  showValue();
}
