import { deleteGroup, getAllGroups, getAllItems } from '../services/storageService.js';
import { findItemGroup, getTemplate, indexGroups } from '../templates.js';
import { compareNames, pluralize } from '../utils.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { createGroupForm } from '../components/groupForm.js';
import { cardMarkup, enableCardMenus, focusCardMenu } from '../components/inventoryCard.js';

export const title = 'Groups';

/** Groups sorted by name, each with the number of items in it. */
async function loadGroups() {
  const [groups, items] = await Promise.all([getAllGroups(), getAllItems()]);
  const groupsById = indexGroups(groups);
  const counts = new Map();
  for (const item of items) {
    const id = findItemGroup(item, groupsById)?.id;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return groups.sort(compareNames).map((group) => ({ group, count: counts.get(group.id) ?? 0 }));
}

function askHowToDelete(group, count) {
  const heading = `Delete "${group.name}"?`;
  if (count === 0) {
    return confirmDialog({
      title: heading,
      message: 'This group is empty.',
      actions: [
        { value: 'cancel', label: 'Cancel', autofocus: true },
        { value: 'keep', label: 'Delete', variant: 'danger' },
      ],
    });
  }
  return confirmDialog({
    title: heading,
    message: `This group has ${pluralize(count, 'item')}. If you keep them, they become ungrouped. Items will keep their current reminder settings.`,
    note: "Deleting can't be undone.",
    actions: [
      { value: 'keep', label: `Keep item${count === 1 ? '' : 's'}`, variant: 'primary', autofocus: true },
      { value: 'delete-items', label: `Delete group and its ${pluralize(count, 'item')}`, variant: 'danger' },
      { value: 'cancel', label: 'Cancel' },
    ],
  });
}

export async function render(container) {
  container.innerHTML = `
    <header class="page-header page-header--split">
      <h1>Groups</h1>
      <a class="button button--small" href="#/home">Back to Home</a>
    </header>
    <button type="button" class="button button--primary" data-new>New group</button>
    <section class="card" data-form hidden></section>
    <p class="form-message" data-message role="alert"></p>
    <ul class="item-list" data-list></ul>
    <section class="card empty-state" data-empty>
      <p>No groups yet.</p>
      <p class="muted">Groups are folders for your items. They can mix different kinds of items.</p>
    </section>`;

  const $ = (selector) => container.querySelector(selector);
  const newButton = $('[data-new]');
  const formSlot = $('[data-form]');
  const list = $('[data-list]');
  const message = $('[data-message]');
  let entries = [];

  async function refresh() {
    entries = await loadGroups();
    $('[data-empty]').hidden = entries.length > 0;
    list.hidden = entries.length === 0;
    list.innerHTML = entries
      .map(({ group, count }) =>
        cardMarkup({
          id: group.id,
          name: group.name,
          value: pluralize(count, 'item'),
          pills: [getTemplate(group).label],
          href: `#/?group=${encodeURIComponent(group.id)}`,
          menu: [
            { action: 'edit', label: 'Edit' },
            { action: 'delete', label: 'Delete' },
          ],
        })
      )
      .join('');
  }

  function closeForm() {
    formSlot.hidden = true;
    formSlot.replaceChildren();
    newButton.hidden = false;
    newButton.focus();
  }

  function openForm(group = null) {
    message.textContent = '';
    formSlot.hidden = false;
    newButton.hidden = true;
    const form = createGroupForm({
      container: formSlot,
      group,
      onCancel: closeForm,
      onSaved: async () => {
        await refresh();
        closeForm();
      },
    });
    formSlot.scrollIntoView({ block: 'center' });
    form.focus();
  }

  async function confirmDelete(id) {
    message.textContent = '';
    try {
      // Count again now, in case items changed in another tab.
      await refresh();
      const entry = entries.find(({ group }) => group.id === id);
      if (!entry) return;
      const choice = await askHowToDelete(entry.group, entry.count);
      if (choice === 'cancel') {
        focusCardMenu(list, id);
        return;
      }
      await deleteGroup(id, { deleteItems: choice === 'delete-items' });
      await refresh();
      closeForm();
    } catch (err) {
      console.error('[groups] Could not delete group', err);
      message.textContent = 'The group could not be deleted. Nothing was changed.';
    }
  }

  newButton.addEventListener('click', () => openForm());
  enableCardMenus(list);
  list.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button?.dataset.edit) openForm(entries.find(({ group }) => group.id === button.dataset.edit)?.group);
    else if (button?.dataset.delete) confirmDelete(button.dataset.delete);
  });

  await refresh();
}
