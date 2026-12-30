import { getAllGroups, saveGroup } from '../services/storageService.js';
import { DEFAULT_TEMPLATE, TEMPLATES } from '../templates.js';
import { escapeHtml, readNumber, renderUnitSuggestions, setFieldError } from '../utils.js';

const RESERVED_NAME = 'ungrouped';
const normalizeName = (name) => String(name ?? '').trim().toLowerCase();

/**
 * Renders the create/edit group fields into `container`. Deliberately not a
 * <form>, because it is also shown inside the item form.
 */
export function createGroupForm({ container, group = null, onSaved, onCancel }) {
  let template = Object.hasOwn(TEMPLATES, group?.template ?? '') ? group.template : DEFAULT_TEMPLATE;
  const defaults = TEMPLATES[template];

  container.innerHTML = `
    <div class="form-fields" role="group" aria-label="${group ? 'Edit group' : 'New group'}">
      <div class="field">
        <label for="group-name">Group name</label>
        <input id="group-name" type="text" maxlength="80" autocomplete="off"
          placeholder="e.g. Emergency Items" aria-describedby="group-name-error"
          value="${escapeHtml(group?.name)}">
        <p class="field__error" id="group-name-error"></p>
      </div>
      <div class="field">
        <label for="group-template">Template</label>
        <select id="group-template" aria-describedby="group-template-hint">
          ${Object.entries(TEMPLATES)
            .map(
              ([key, { label }]) =>
                `<option value="${key}" ${key === template ? 'selected' : ''}>${escapeHtml(label)}</option>`
            )
            .join('')}
        </select>
        <p class="field__hint" id="group-template-hint">Sets starting defaults. A group can hold any kind of item.</p>
      </div>
      <div class="field">
        <label for="group-unit">Default unit</label>
        <input id="group-unit" type="text" maxlength="20" autocomplete="off" autocapitalize="none"
          aria-describedby="group-unit-error" value="${escapeHtml(group?.defaultUnit ?? defaults.units[0])}">
        <div class="suggestions" data-units></div>
        <p class="field__error" id="group-unit-error"></p>
      </div>
      <div class="field-row">
        <div class="field">
          <label for="group-low">Low stock at or below</label>
          <input id="group-low" type="number" min="0" step="any" inputmode="decimal"
            aria-describedby="group-low-error"
            value="${escapeHtml(group?.defaultLowStockThreshold ?? defaults.lowStockThreshold)}">
          <p class="field__error" id="group-low-error"></p>
        </div>
        <div class="field">
          <label for="group-days">Remind days before expiration</label>
          <input id="group-days" type="number" min="0" step="1" inputmode="numeric"
            aria-describedby="group-days-error"
            value="${escapeHtml(group?.defaultExpirationReminderDays ?? defaults.expirationReminderDays)}">
          <p class="field__error" id="group-days-error"></p>
        </div>
      </div>
      <p class="form-message" data-message role="alert"></p>
      <div class="form-actions">
        <button type="button" class="button" data-cancel>Cancel</button>
        <button type="button" class="button button--primary" data-save>${group ? 'Save group' : 'Create group'}</button>
      </div>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const nameInput = $('#group-name');
  const templateSelect = $('#group-template');
  const unitInput = $('#group-unit');
  const lowInput = $('#group-low');
  const daysInput = $('#group-days');
  const saveButton = $('[data-save]');
  const message = $('[data-message]');

  const showUnits = () => renderUnitSuggestions($('[data-units]'), unitInput, TEMPLATES[template].units);
  showUnits();

  templateSelect.addEventListener('change', () => {
    const previous = TEMPLATES[template];
    template = templateSelect.value;
    const next = TEMPLATES[template];
    // Only replace values the user hasn't customised.
    if (unitInput.value.trim() === previous.units[0]) unitInput.value = next.units[0];
    if (readNumber(lowInput) === previous.lowStockThreshold) lowInput.value = next.lowStockThreshold;
    if (readNumber(daysInput) === previous.expirationReminderDays) {
      daysInput.value = next.expirationReminderDays;
    }
    showUnits();
  });

  const snapshot = () =>
    JSON.stringify([
      nameInput.value.trim(),
      templateSelect.value,
      unitInput.value.trim(),
      lowInput.validity.badInput ? 'invalid' : lowInput.value,
      daysInput.validity.badInput ? 'invalid' : daysInput.value,
    ]);
  const initial = snapshot();

  async function validate() {
    const name = normalizeName(nameInput.value);
    const low = readNumber(lowInput);
    const days = readNumber(daysInput);
    let nameError = '';
    if (!name) nameError = 'Enter a group name.';
    else if (name === RESERVED_NAME) nameError = '"Ungrouped" is reserved. Choose another name.';
    else if ((await getAllGroups()).some((g) => g.id !== group?.id && normalizeName(g.name) === name)) {
      nameError = 'A group with this name already exists.';
    }

    const checks = [
      [nameInput, nameError],
      [unitInput, unitInput.value.trim() ? '' : 'Enter a unit.'],
      [lowInput, low !== null && low >= 0 ? '' : 'Enter 0 or more.'],
      [daysInput, Number.isInteger(days) && days >= 0 ? '' : 'Enter a whole number, 0 or more.'],
    ];
    for (const [input, error] of checks) setFieldError(input, error);
    const firstInvalid = checks.find(([, error]) => error)?.[0];
    firstInvalid?.focus();
    return !firstInvalid;
  }

  async function save() {
    if (saveButton.disabled) return;
    saveButton.disabled = true;
    message.textContent = '';
    try {
      if (!(await validate())) return;
      const saved = await saveGroup({
        ...group,
        name: nameInput.value.trim(),
        template: templateSelect.value,
        defaultUnit: unitInput.value.trim(),
        defaultLowStockThreshold: readNumber(lowInput),
        defaultExpirationReminderDays: readNumber(daysInput),
      });
      await onSaved(saved);
    } catch (err) {
      console.error('[groups] Could not save group', err);
      message.textContent = 'The group could not be saved. Please try again.';
    } finally {
      saveButton.disabled = false;
    }
  }

  saveButton.addEventListener('click', save);
  $('[data-cancel]').addEventListener('click', () => onCancel());
  $('.form-fields').addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT') return;
    // Inside the item form, Enter would otherwise submit the item.
    event.preventDefault();
    save();
  });

  return { focus: () => nameInput.focus(), isDirty: () => snapshot() !== initial };
}
