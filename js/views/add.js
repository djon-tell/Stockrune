import { createItemForm } from '../components/itemForm.js';

export const title = 'Add item';

export async function render(container, { navigate, setLeaveGuard }) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Add item</h1>
    </header>
    <div data-form></div>`;

  const form = await createItemForm({
    container: container.querySelector('[data-form]'),
    onSaved: () => navigate('/home'),
    onCancel: () => {
      location.hash = '/home';
    },
  });
  setLeaveGuard(form.isDirty);
}
