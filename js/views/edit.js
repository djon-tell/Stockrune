import { getItem } from '../services/storageService.js';
import { createItemForm } from '../components/itemForm.js';

export const title = 'Edit item';

export async function render(container, { params, navigate, setLeaveGuard }) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Edit item</h1>
    </header>
    <div data-form></div>`;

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
}
