import { deleteItems, getAllGroups, getAllItems } from '../services/storageService.js';
import { findItemGroup, indexGroups, metadataEntries, metadataLabel } from '../templates.js';
import { compareNames, formatDate, formatQuantity, pluralize } from '../utils.js';
import { confirmDeleteItems } from '../components/confirmDialog.js';
import { createGroupFilter } from '../components/groupFilter.js';
import { cardMarkup } from '../components/inventoryCard.js';
import { enableLongPress } from '../components/longPress.js';

export const title = 'Home';

// Kept while the app is open, so editing an item doesn't reset the list.
let query = '';
/** Group ids to show, with `null` for ungrouped items. Empty shows everything. */
const selectedGroups = new Set();

/** `isSelected` is `null` outside selection mode, where the card opens Edit. */
function itemCard({ item, group, metadata }, isSelected) {
  return cardMarkup({
    id: item.id,
    name: item.name,
    value: formatQuantity(item),
    pills: [
      group ? group.name : 'Ungrouped',
      ...(item.expirationDate ? [`Expires ${formatDate(item.expirationDate)}`] : []),
      ...metadata.map(([key, value]) => `${metadataLabel(key)}: ${value}`),
    ],
    href: `#/edit?id=${encodeURIComponent(item.id)}`,
    isSelected,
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
    <ul class="item-list item-list--pressable" data-list></ul>
    <section class="card empty-state" data-empty></section>
    <div class="selection-bar" role="group" aria-label="Selected items" data-bar hidden>
      <button type="button" class="button button--small" data-cancel>Cancel</button>
      <button type="button" class="button button--small button--danger" data-delete></button>
    </div>`;

  const $ = (selector) => container.querySelector(selector);
  const search = $('#home-search');
  const count = $('[data-count]');
  const list = $('[data-list]');
  const empty = $('[data-empty]');
  const message = $('[data-message]');
  const deleteButton = $('[data-delete]');

  let isSelecting = false;
  /** Ids picked in selection mode. Only ever holds items that are on screen. */
  const picked = new Set();

  /** Items with their resolved group, sorted by name. */
  let entries = [];

  /** Updates everything around the cards that depends on the selection. */
  function showSelection() {
    const shown = pluralize(list.childElementCount, 'item');
    count.textContent = isSelecting ? `${shown} · ${picked.size} selected` : shown;
    $('[data-bar]').hidden = !isSelecting;
    deleteButton.textContent = `Delete (${picked.size})`;
    deleteButton.disabled = picked.size === 0;
  }

  function setSelecting(next, firstId = null) {
    isSelecting = next;
    picked.clear();
    if (firstId) picked.add(firstId);
    message.textContent = '';
    showList();
  }

  // Changes the card in place, so it keeps keyboard focus.
  function togglePicked(id) {
    if (!picked.delete(id)) picked.add(id);
    list.querySelector(`[data-select="${CSS.escape(id)}"]`).setAttribute('aria-pressed', String(picked.has(id)));
    showSelection();
  }

  function showList() {
    const needle = query.trim().toLowerCase();
    const visible = entries.filter(
      ({ group, searchText }) =>
        (selectedGroups.size === 0 || selectedGroups.has(group?.id ?? null)) &&
        searchText.includes(needle)
    );
    // Never delete something that a search or filter has hidden.
    const visibleIds = new Set(visible.map(({ item }) => item.id));
    for (const id of [...picked]) if (!visibleIds.has(id)) picked.delete(id);
    list.innerHTML = visible
      .map((entry) => itemCard(entry, isSelecting ? picked.has(entry.item.id) : null))
      .join('');
    list.hidden = visible.length === 0;
    showSelection();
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

  async function confirmDelete() {
    const ids = [...picked];
    const names = entries.filter(({ item }) => picked.has(item.id)).map(({ item }) => item.name);
    if (names.length === 0) return;
    if (!(await confirmDeleteItems(names))) return;
    message.textContent = '';
    deleteButton.disabled = true;
    try {
      await deleteItems(ids);
      setSelecting(false);
      await load();
      count.focus();
    } catch (err) {
      console.error('[home] Could not delete items', err);
      message.textContent = 'The items could not be deleted. Please try again.';
      showSelection();
    }
  }

  search.value = query;
  search.addEventListener('input', () => {
    query = search.value;
    showList();
  });
  enableLongPress(list, '[data-card]', ({ dataset }) => {
    if (isSelecting) togglePicked(dataset.card);
    else setSelecting(true, dataset.card);
  });
  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-select]');
    if (button) togglePicked(button.dataset.select);
  });
  const cancelSelection = () => {
    setSelecting(false);
    count.focus({ preventScroll: true });
  };
  $('[data-cancel]').addEventListener('click', cancelSelection);
  deleteButton.addEventListener('click', confirmDelete);
  container.addEventListener('keydown', (event) => {
    // With the group filter open, Escape closes that first.
    if (event.key === 'Escape' && isSelecting && !$('.filter__panel:not([hidden])')) cancelSelection();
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
