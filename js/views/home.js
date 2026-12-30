import { deleteItem, getAllGroups, getAllItems } from '../services/storageService.js';
import { findItemGroup, indexGroups, metadataEntries, metadataLabel } from '../templates.js';
import { compareNames, formatDate, pluralize } from '../utils.js';
import { confirmDialog } from '../components/confirmDialog.js';
import { createGroupFilter } from '../components/groupFilter.js';
import { cardMarkup, enableCardMenus } from '../components/inventoryCard.js';

export const title = 'Home';

// Kept while the app is open, so editing an item doesn't reset the list.
let query = '';
/** Group ids to show, with `null` for ungrouped items. Empty shows everything. */
const selectedGroups = new Set();

const formatQuantity = (item) =>
  `${Number(item.quantity ?? 0).toLocaleString(undefined, { maximumFractionDigits: 6 })} ${item.unit ?? ''}`.trim();

function itemCard({ item, group, metadata }) {
  return cardMarkup({
    id: item.id,
    name: item.name,
    value: formatQuantity(item),
    pills: [
      group ? group.name : 'Ungrouped',
      ...(item.expirationDate ? [`Expires ${formatDate(item.expirationDate)}`] : []),
      ...metadata.map(([key, value]) => `${metadataLabel(key)}: ${value}`),
    ],
    editHref: `#/edit?id=${encodeURIComponent(item.id)}`,
  });
}

export async function render(container, { params, replaceUrl }) {
  // A group link (`#/?group=<id>`) sets the filter once. The address then goes
  // back to plain Home, so returning here later keeps whatever was picked since.
  if (params.has('group')) {
    selectedGroups.clear();
    selectedGroups.add(params.get('group'));
    query = '';
    replaceUrl('/home');
  }

  container.innerHTML = `
    <header class="page-header page-header--split">
      <h1>Home</h1>
      <a class="button button--small" href="#/groups">Manage groups</a>
    </header>
    <div class="inventory-tools" data-tools>
      <div class="search-row">
        <input id="home-search" class="search" type="search" placeholder="Search items"
          aria-label="Search items" autocomplete="off">
        <div class="filter" data-filter></div>
      </div>
      <p class="muted" data-count role="status" tabindex="-1"></p>
    </div>
    <p class="form-message" data-message role="alert"></p>
    <ul class="item-list" data-list></ul>
    <section class="card empty-state" data-empty></section>`;

  const $ = (selector) => container.querySelector(selector);
  const search = $('#home-search');
  const count = $('[data-count]');
  const list = $('[data-list]');
  const empty = $('[data-empty]');
  const message = $('[data-message]');

  /** Items with their resolved group, sorted by name. */
  let entries = [];

  function showList() {
    const needle = query.trim().toLowerCase();
    const visible = entries.filter(
      ({ group, searchText }) =>
        (selectedGroups.size === 0 || selectedGroups.has(group?.id ?? null)) &&
        searchText.includes(needle)
    );
    list.innerHTML = visible.map(itemCard).join('');
    list.hidden = visible.length === 0;
    count.textContent = pluralize(visible.length, 'item');
    empty.hidden = visible.length > 0;
    if (visible.length > 0) return;
    empty.innerHTML =
      entries.length === 0
        ? `<p>No items yet.</p>
           <p class="muted">Add the first thing you want to keep track of.</p>
           <a class="button button--primary" href="#/add">Add item</a>`
        : `<p>No matching items.</p>
           <p class="muted">Try another search or group.</p>
           <button type="button" class="button" data-clear>Clear search and filter</button>`;
  }

  const groupFilter = createGroupFilter({
    container: $('[data-filter]'),
    selected: selectedGroups,
    onChange: showList,
  });

  async function load() {
    const [items, groups] = await Promise.all([getAllItems(), getAllGroups()]);
    const groupsById = indexGroups(groups);
    entries = items.sort(compareNames).map((item) => {
      const group = findItemGroup(item, groupsById);
      const metadata = metadataEntries(item);
      const searchText = [item.name, group?.name, ...metadata.map(([, value]) => value)]
        .filter(Boolean)
        .join('\n')
        .toLowerCase();
      return { item, group, metadata, searchText };
    });

    const options = groups.sort(compareNames).map(({ id, name }) => ({ id, label: name }));
    if (entries.some(({ group }) => !group)) options.push({ id: null, label: 'Ungrouped' });
    groupFilter.setOptions(options);

    $('[data-tools]').hidden = entries.length === 0;
    showList();
  }

  async function confirmDelete(id) {
    const entry = entries.find(({ item }) => item.id === id);
    if (!entry) return;
    const choice = await confirmDialog({
      title: `Delete "${entry.item.name}"?`,
      message: "This can't be undone.",
      actions: [
        { value: 'cancel', label: 'Cancel', autofocus: true },
        { value: 'delete', label: 'Delete', variant: 'danger' },
      ],
    });
    if (choice !== 'delete') return;
    message.textContent = '';
    try {
      await deleteItem(id);
      await load();
      count.focus();
    } catch (err) {
      console.error('[home] Could not delete item', err);
      message.textContent = 'The item could not be deleted. Please try again.';
    }
  }

  search.value = query;
  search.addEventListener('input', () => {
    query = search.value;
    showList();
  });
  enableCardMenus(list);
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-delete]');
    if (button) confirmDelete(button.dataset.delete);
  });
  empty.addEventListener('click', (event) => {
    if (!event.target.closest('[data-clear]')) return;
    query = '';
    selectedGroups.clear();
    search.value = '';
    groupFilter.refresh();
    showList();
    search.focus();
  });

  await load();
}
