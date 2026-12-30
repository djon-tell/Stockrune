import { escapeHtml } from '../utils.js';

let openDialog = null;

/** Closes the open dialog, if any, as if it had been cancelled. */
export function closeDialog() {
  openDialog?.close();
}

/**
 * Shows a modal and resolves to the chosen action's `value`. Escape, the
 * phone's back button and backdrop taps resolve to `cancelValue`.
 *
 * actions: [{ value, label, variant?: 'primary' | 'danger', autofocus? }]
 */
export function confirmDialog({ title, message, note = '', actions, cancelValue = 'cancel' }) {
  closeDialog();

  const dialog = document.createElement('dialog');
  dialog.className = 'dialog';
  dialog.setAttribute('aria-labelledby', 'dialog-title');
  dialog.setAttribute('aria-describedby', 'dialog-message');
  dialog.innerHTML = `
    <div class="dialog__body">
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
      </div>
    </div>`;

  return new Promise((resolve) => {
    let result = cancelValue;
    dialog.addEventListener('click', (event) => {
      const button = event.target.closest('button[data-value]');
      if (button) result = button.dataset.value;
      // The body fills the dialog, so a click on the dialog itself is the backdrop.
      if (button || event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (openDialog === dialog) openDialog = null;
      dialog.remove();
      resolve(result);
    });
    document.body.append(dialog);
    openDialog = dialog;
    dialog.showModal();
  });
}
