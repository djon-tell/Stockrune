import { getAllGroups, getItem, saveItem } from '../services/storageService.js';
import {
  METADATA_FIELDS,
  findItemGroup,
  getTemplate,
  indexGroups,
  metadataEntries,
  metadataLabel,
  resolveRules,
} from '../templates.js';
import {
  compareNames,
  escapeHtml,
  readNumber,
  renderUnitSuggestions,
  setFieldError,
} from '../utils.js';
import { createGroupForm } from './groupForm.js';

const NEW_GROUP = '__new__';
const META = 'meta:';

/**
 * Renders the Add/Edit item form into `container`.
 * Returns `isDirty()`, which is true while there are unsaved changes.
 */
export async function createItemForm({ container, item = null, onSaved, onCancel }) {
  let groups = await getAllGroups();
  let groupsById = indexGroups(groups);
  const startGroup = item ? findItemGroup(item, groupsById) : null;
  const savedMetadata = Object.fromEntries(metadataEntries(item));
  const metadataKeys = [...new Set([...Object.keys(METADATA_FIELDS), ...Object.keys(savedMetadata)])];

  const metadataField = (key, index) => `
    <div class="field" data-detail="${escapeHtml(META + key)}">
      <label for="item-meta-${index}">${escapeHtml(metadataLabel(key))}</label>
      <input id="item-meta-${index}" type="text" maxlength="200" autocomplete="off"
        placeholder="${escapeHtml(METADATA_FIELDS[key]?.placeholder)}" value="${escapeHtml(savedMetadata[key])}">
    </div>`;

  container.innerHTML = `
    <form class="item-form" novalidate>
      <section class="card form-fields">
        <div class="field">
          <label for="item-name">Name</label>
          <input id="item-name" type="text" maxlength="120" autocomplete="off"
            aria-describedby="item-name-error" value="${escapeHtml(item?.name)}">
          <p class="field__error" id="item-name-error"></p>
        </div>
        <div class="field">
          <label for="item-group">Group</label>
          <select id="item-group"></select>
        </div>
        <div class="inline-panel" data-group-panel hidden></div>
        <div class="field-row">
          <div class="field">
            <label for="item-quantity">Quantity</label>
            <input id="item-quantity" type="number" min="0" step="any" inputmode="decimal"
              aria-describedby="item-quantity-error" value="${escapeHtml(item ? item.quantity : 1)}">
            <p class="field__error" id="item-quantity-error"></p>
          </div>
          <div class="field">
            <label for="item-unit">Unit</label>
            <input id="item-unit" type="text" maxlength="20" autocomplete="off" autocapitalize="none"
              aria-describedby="item-unit-error" value="${escapeHtml(item?.unit)}">
            <p class="field__error" id="item-unit-error"></p>
          </div>
        </div>
        <div class="suggestions" data-units></div>
        <div class="form-fields" data-main></div>
      </section>

      <section class="card">
        <h2>Reminders</h2>
        <div class="field-row">
          <div class="field">
            <label for="item-low">Low stock at or below</label>
            <input id="item-low" type="number" min="0" step="any" inputmode="decimal"
              aria-describedby="item-low-error item-reminder-hint" value="${escapeHtml(item?.lowStockThreshold)}">
            <p class="field__error" id="item-low-error"></p>
          </div>
          <div class="field">
            <label for="item-days">Remind days before expiration</label>
            <input id="item-days" type="number" min="0" step="1" inputmode="numeric"
              aria-describedby="item-days-error item-reminder-hint" value="${escapeHtml(item?.expirationReminderDays)}">
            <p class="field__error" id="item-days-error"></p>
          </div>
        </div>
        <p class="field__hint" id="item-reminder-hint"></p>
      </section>

      <details class="card more-options" data-more-wrapper>
        <summary>More options</summary>
        <div class="form-fields" data-more>
          <div class="field" data-detail="expirationDate">
            <label for="item-expiration">Expiration date</label>
            <input id="item-expiration" type="date" max="9999-12-31"
              aria-describedby="item-expiration-error" value="${escapeHtml(item?.expirationDate)}">
            <p class="field__error" id="item-expiration-error"></p>
          </div>
          ${metadataKeys.map(metadataField).join('')}
        </div>
      </details>

      <p class="form-message" data-message role="alert"></p>
      <div class="form-actions">
        <button type="button" class="button" data-cancel>Cancel</button>
        <button type="submit" class="button button--primary" data-save>${item ? 'Save changes' : 'Add item'}</button>
      </div>
    </form>`;

  const $ = (selector) => container.querySelector(selector);
  const nameInput = $('#item-name');
  const groupSelect = $('#item-group');
  const groupPanel = $('[data-group-panel]');
  const quantityInput = $('#item-quantity');
  const unitInput = $('#item-unit');
  const lowInput = $('#item-low');
  const daysInput = $('#item-days');
  const expirationInput = $('#item-expiration');
  const saveButton = $('[data-save]');
  const message = $('[data-message]');

  /** Optional fields that move between the main section and "More options". */
  const details = [...container.querySelectorAll('[data-detail]')].map((element) => {
    const input = element.querySelector('input');
    return { key: element.dataset.detail, element, input, hadValue: input.value !== '' };
  });
  const metadataInputs = details
    .filter(({ key }) => key.startsWith(META))
    .map(({ key, input }) => [key.slice(META.length), input]);

  let groupId = startGroup?.id ?? '';
  let groupForm = null;
  const currentGroup = () => groupsById.get(groupId) ?? null;
  const suggestedUnit = (group) => group?.defaultUnit || getTemplate(group).units[0];

  function renderGroupOptions() {
    const option = (value, label) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`;
    groupSelect.innerHTML = [
      option('', 'None / Ungrouped'),
      ...[...groups].sort(compareNames).map((group) => option(group.id, group.name)),
      option(NEW_GROUP, '+ New group…'),
    ].join('');
    groupSelect.value = groupId;
  }

  /** Arranges fields, unit suggestions and placeholders for the selected group. */
  function applyGroup() {
    const group = currentGroup();
    const template = getTemplate(group);
    const upFront = template.fields.map((field) => (field === 'expirationDate' ? field : META + field));
    const rank = ({ key }) => (upFront.includes(key) ? upFront.indexOf(key) : upFront.length);

    for (const detail of [...details].sort((a, b) => rank(a) - rank(b))) {
      const { key, element, input, hadValue } = detail;
      const hasValue = hadValue || input.value !== '' || input.validity.badInput;
      $(upFront.includes(key) || hasValue ? '[data-main]' : '[data-more]').append(element);
    }
    $('[data-more-wrapper]').hidden = $('[data-more]').childElementCount === 0;

    renderUnitSuggestions($('[data-units]'), unitInput, [
      ...new Set([suggestedUnit(group), ...template.units]),
    ]);

    const inherited = resolveRules(null, group);
    lowInput.placeholder = inherited.lowStockThreshold;
    daysInput.placeholder = inherited.expirationReminderDays;
    $('#item-reminder-hint').textContent = group
      ? `Leave blank to use the defaults from "${group.name}".`
      : 'Leave blank to use the standard defaults.';
  }

  function selectGroup(nextId) {
    const previousUnit = suggestedUnit(currentGroup());
    groupId = nextId;
    groupSelect.value = nextId;
    // A new item follows the group's unit until the user picks their own.
    if (!item && unitInput.value.trim() === previousUnit) unitInput.value = suggestedUnit(currentGroup());
    applyGroup();
  }

  function closeGroupPanel() {
    groupForm = null;
    groupPanel.hidden = true;
    groupPanel.replaceChildren();
    groupSelect.disabled = false;
    message.textContent = '';
    groupSelect.focus();
  }

  function openGroupPanel() {
    groupSelect.value = groupId;
    groupSelect.disabled = true;
    groupPanel.hidden = false;
    groupForm = createGroupForm({
      container: groupPanel,
      onCancel: closeGroupPanel,
      onSaved: (group) => {
        groups = [...groups, group];
        groupsById = indexGroups(groups);
        renderGroupOptions();
        selectGroup(group.id);
        closeGroupPanel();
      },
    });
    groupForm.focus();
  }

  /** Current values, normalized so that equal content always compares equal. */
  function readValues() {
    const values = {
      name: nameInput.value.trim(),
      groupId: groupId || null,
      quantity: readNumber(quantityInput),
      unit: unitInput.value.trim(),
      expirationDate: expirationInput.validity.badInput ? NaN : expirationInput.value || null,
      lowStockThreshold: readNumber(lowInput),
      expirationReminderDays: readNumber(daysInput),
    };
    for (const [key, input] of metadataInputs) values[META + key] = input.value.trim();
    return values;
  }

  function changedKeys(values) {
    return Object.keys(values).filter((key) => !Object.is(values[key], initial[key]));
  }

  function validate(values) {
    const isAmount = (value) => value !== null && value >= 0;
    const checks = [
      [nameInput, values.name ? '' : 'Enter a name.'],
      [quantityInput, isAmount(values.quantity) ? '' : 'Enter 0 or more.'],
      [unitInput, values.unit ? '' : 'Enter a unit.'],
      [
        expirationInput,
        values.expirationDate === null || /^\d{4}-\d{2}-\d{2}$/.test(values.expirationDate)
          ? ''
          : 'Enter a full, valid date.',
      ],
      [
        lowInput,
        values.lowStockThreshold === null || isAmount(values.lowStockThreshold) ? '' : 'Enter 0 or more.',
      ],
      [
        daysInput,
        values.expirationReminderDays === null ||
        (Number.isInteger(values.expirationReminderDays) && values.expirationReminderDays >= 0)
          ? ''
          : 'Enter a whole number, 0 or more.',
      ],
    ];
    for (const [input, error] of checks) setFieldError(input, error);
    const firstInvalid = checks.find(([, error]) => error)?.[0];
    if (firstInvalid) {
      const more = firstInvalid.closest('details');
      if (more) more.open = true;
      firstInvalid.focus();
    }
    return !firstInvalid;
  }

  /** Applies only the edited fields, so everything else on the record is kept. */
  function mergeChanges(base, values) {
    const record = { ...base, metadata: { ...base.metadata } };
    for (const key of item ? changedKeys(values) : Object.keys(values)) {
      if (!key.startsWith(META)) record[key] = values[key];
      else if (values[key]) record.metadata[key.slice(META.length)] = values[key];
      else delete record.metadata[key.slice(META.length)];
    }
    return record;
  }

  async function submit(event) {
    event.preventDefault();
    if (saveButton.disabled) return;
    message.textContent = '';
    if (groupForm) {
      message.textContent = 'Create or cancel the new group before saving this item.';
      groupForm.focus();
      return;
    }
    const values = readValues();
    if (!validate(values)) return;

    saveButton.disabled = true;
    try {
      // Re-read first: the record may have changed in another tab.
      const base = item ? await getItem(item.id) : { barcode: null, imageDataUrl: null };
      if (!base) {
        message.textContent = 'This item was deleted elsewhere, so it can no longer be saved.';
        return;
      }
      await saveItem(mergeChanges(base, values));
      onSaved();
    } catch (err) {
      console.error('[items] Could not save item', err);
      message.textContent = 'The item could not be saved. Please try again.';
    } finally {
      saveButton.disabled = false;
    }
  }

  groupSelect.addEventListener('change', () => {
    if (groupSelect.value === NEW_GROUP) openGroupPanel();
    else selectGroup(groupSelect.value);
  });
  $('form').addEventListener('submit', submit);
  $('[data-cancel]').addEventListener('click', () => onCancel());

  renderGroupOptions();
  if (!item) unitInput.value = suggestedUnit(null);
  applyGroup();
  const initial = readValues();

  return {
    isDirty: () => changedKeys(readValues()).length > 0 || Boolean(groupForm?.isDirty()),
  };
}
