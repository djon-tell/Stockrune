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

/** Units whose singular isn't just the plural without its ending. */
const SINGULAR_UNITS = { pcs: 'pc', lbs: 'lb', loaves: 'loaf', cookies: 'cookie', lens: 'lens', series: 'series' };

/** "pills" → "pill". Units are free text, so anything unclear is left alone ("kg", "glass"). */
function singularUnit(unit) {
  if (Object.hasOwn(SINGULAR_UNITS, unit.toLowerCase())) return SINGULAR_UNITS[unit.toLowerCase()];
  if (unit.length < 4 || !/[^sui]s$/i.test(unit)) return unit;
  if (/[^aeiou]ies$/i.test(unit) && unit.length > 4) return `${unit.slice(0, -3)}y`;
  return /(x|ch|sh|ss)es$/i.test(unit) ? unit.slice(0, -2) : unit.slice(0, -1);
}

/** "24 pills", "1 pill" */
export function formatQuantity(item) {
  const quantity = Number(item.quantity ?? 0);
  const unit = String(item.unit ?? '').trim();
  const shown = quantity.toLocaleString(undefined, { maximumFractionDigits: 6 });
  return `${shown} ${quantity === 1 ? singularUnit(unit) : unit}`.trim();
}

/** Adds two amounts without float noise (0.1 + 0.2 is 0.3). */
export const addQuantities = (a, b) => Number((Number(a ?? 0) + Number(b ?? 0)).toPrecision(15));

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
