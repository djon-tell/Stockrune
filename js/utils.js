const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Escapes text for use in `innerHTML` templates (content and quoted attributes). */
export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => HTML_ENTITIES[char]);
}

/** Formats `YYYY-MM-DD` as a local date (`new Date(string)` would parse it as UTC). */
export function formatDate(isoDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate ?? '');
  if (!match) return String(isoDate ?? '');
  const [, year, month, day] = match.map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, { dateStyle: 'medium' });
}

/** "1 item", "3 items" */
export const pluralize = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export const compareNames = (a, b) =>
  String(a.name ?? '').localeCompare(String(b.name ?? ''), undefined, {
    sensitivity: 'base',
    numeric: true,
  });

/** Reads a number input: a number, `null` if blank, or `NaN` if invalid. */
export function readNumber(input) {
  if (input.validity.badInput) return NaN;
  return input.value.trim() === '' ? null : Number(input.value);
}

/** Shows or clears a field's error text and links it for screen readers. */
export function setFieldError(input, message) {
  const error = input.closest('.field').querySelector('.field__error');
  error.textContent = message ?? '';
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

/** Fills `container` with tappable unit suggestions for `input`. */
export function renderUnitSuggestions(container, input, units) {
  container.innerHTML = units
    .map((unit) => `<button type="button" class="chip chip--small">${escapeHtml(unit)}</button>`)
    .join('');
  container.onclick = (event) => {
    const button = event.target.closest('button');
    if (button) input.value = button.textContent;
  };
}
