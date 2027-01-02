import { deleteItem, getItem } from '../services/storageService.js';
import { confirmDeleteItems } from '../components/confirmDialog.js';
import { createItemForm } from '../components/itemForm.js';

export const title = 'Edit item';

export async function render(container, { params, navigate, setLeaveGuard }) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Edit item</h1>
    </header>
    <div data-form></div>
    <section class="delete-section" data-delete-section hidden>
      <button type="button" class="button button--danger-outline" data-delete>Delete item</button>
      <p class="form-message" data-delete-message role="alert"></p>
    </section>`;

  const id = params.get('id');
  const item = id ? await getItem(id) : null;
  const slot = container.querySelector('[data-form]');
  if (!item) {
    slot.innerHTML = `
      <section class="card empty-state">
        <p>Item not found.</p>
        <p class="muted">It may have been deleted.</p>
        <a class="button button--primary" href="#/home">Back to Home</a>
      </section>`;
    return;
  }

  const form = await createItemForm({
    container: slot,
    item,
    onSaved: () => navigate('/home'),
    onCancel: () => {
      location.hash = '/home';
    },
  });
  setLeaveGuard(form.isDirty);

  const deleteButton = container.querySelector('[data-delete]');
  const message = container.querySelector('[data-delete-message]');
  container.querySelector('[data-delete-section]').hidden = false;
  deleteButton.addEventListener('click', async () => {
    message.textContent = '';
    if (!(await confirmDeleteItems([item.name]))) return;
    deleteButton.disabled = true;
    try {
      await deleteItem(item.id);
      // Skips "Discard changes?": there is nothing left to save them to.
      navigate('/home');
    } catch (err) {
      console.error('[items] Could not delete item', err);
      message.textContent = 'The item could not be deleted. Please try again.';
      deleteButton.disabled = false;
    }
  });
}
