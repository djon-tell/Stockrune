import { escapeHtml, readNumber, setFieldError } from '../utils.js';

let openDialog = null;

/** Names listed when confirming a delete, before "and N more". */
const NAMES_SHOWN = 3;

/** Closes the open dialog, if any, as if it had been cancelled. */
export function closeDialog() {
  openDialog?.close();
}

/**
 * Shows a modal and resolves to the value passed to `finish`. Escape, the
 * phone's back button and backdrop taps resolve to `cancelValue`.
 * `setup(dialog, finish)` wires up the content before it is shown.
 */
function showDialog({ body, cancelValue, setup }) {
  closeDialog();

  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.setAttribute('aria-describedby', 'dialog-message');
  dialog.innerHTML = `<div class="dialog__body">${body}</div>`;

  return new Promise((resolve) => {
    let result = cancelValue;
    let pressedBackdrop = false;
    const finish = (value) => {
      result = value;
      dialog.close();
    };
    // The body fills the dialog, so a press on the dialog itself is the backdrop.
    // Both ends are checked: selecting text can start inside and end outside.
    dialog.addEventListener('pointerdown', (event) => {
      pressedBackdrop = event.target === dialog;
    });
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog && pressedBackdrop) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (openDialog === dialog) openDialog = null;
      dialog.remove();
      resolve(result);
    });
    setup(dialog, finish);
    document.body.append(dialog);
    openDialog = dialog;
    dialog.showModal();
  });
}

/**
 * Asks a question and resolves to the chosen action's `value`.
 *
 * actions: [{ value, label, variant?: 'primary' | 'danger', autofocus? }]
 */
export function confirmDialog({ title, message, note = '', actions, cancelValue = 'cancel' }) {
  return showDialog({
    cancelValue,
    body: `
      <h2 id="dialog-title">${escapeHtml(title)}</h2>
      <div id="dialog-message">
        <p>${escapeHtml(message)}</p>
        ${note ? `<p class="muted">${escapeHtml(note)}</p>` : ''}
      </div>
      <div class="dialog__actions">
        ${actions
          .map(
            ({ value, label, variant, autofocus }) => `
          <button type="button" class="button ${variant ? `button--${variant}` : ''}"
            data-value="${escapeHtml(value)}" ${autofocus ? 'autofocus' : ''}>${escapeHtml(label)}</button>`
          )
          .join('')}
      </div>`,
    setup(dialog, finish) {
      dialog.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-value]');
        if (button) finish(button.dataset.value);
      });
    },
  });
}

/** Asks before deleting the named items. Resolves to `true` if confirmed. */
export async function confirmDeleteItems(names) {
  const extra = names.length - NAMES_SHOWN;
  const listed = `${names.slice(0, NAMES_SHOWN).join(', ')}${extra > 0 ? ` and ${extra} more` : ''}`;
  const isSingle = names.length === 1;
  const choice = await confirmDialog({
    title: isSingle ? `Delete "${names[0]}"?` : `Delete ${names.length} items?`,
    message: isSingle ? "This can't be undone." : `${listed}. This can't be undone.`,
    note: 'Any matching Restock entries are removed too.',
    actions: [
      { value: 'cancel', label: 'Cancel', autofocus: true },
      { value: 'delete', label: 'Delete', variant: 'danger' },
    ],
  });
  return choice === 'delete';
}

/**
 * Asks for an amount above 0 and resolves to it, or to `null` if cancelled.
 * `describe(quantity)` returns the line under the title; it is called with
 * `null` while the input isn't a valid amount.
 */
export function quantityDialog({ title, label, value, confirmLabel, describe }) {
  return showDialog({
    cancelValue: null,
    body: `
      <form class="form-fields" novalidate>
        <div>
          <h2 id="dialog-title">${escapeHtml(title)}</h2>
          <p class="muted" id="dialog-message" aria-live="polite"></p>
        </div>
        <div class="field">
          <label for="dialog-quantity">${escapeHtml(label)}</label>
          <input id="dialog-quantity" type="number" min="0" step="any" inputmode="decimal" autocomplete="off"
            autofocus aria-describedby="dialog-quantity-error" value="${escapeHtml(value)}">
          <p class="field__error" id="dialog-quantity-error"></p>
        </div>
        <div class="dialog__actions">
          <button type="submit" class="button button--primary">${escapeHtml(confirmLabel)}</button>
          <button type="button" class="button" data-cancel>Cancel</button>
        </div>
      </form>`,
    setup(dialog, finish) {
      const input = dialog.querySelector('input');
      const message = dialog.querySelector('#dialog-message');
      const read = () => {
        const quantity = readNumber(input);
        return Number.isFinite(quantity) && quantity > 0 ? quantity : null;
      };
      const update = () => {
        message.textContent = describe(read());
      };
      update();
      input.addEventListener('input', () => {
        setFieldError(input, '');
        update();
      });
      dialog.querySelector('[data-cancel]').addEventListener('click', () => dialog.close());
      dialog.querySelector('form').addEventListener('submit', (event) => {
        event.preventDefault();
        const quantity = read();
        if (quantity !== null) {
          finish(quantity);
          return;
        }
        setFieldError(input, 'Enter more than 0.');
        input.focus();
      });
    },
  });
}
