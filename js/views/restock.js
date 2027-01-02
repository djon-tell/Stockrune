import {
  getAllGroups,
  getAllItems,
  getRestockList,
  markBought,
  removeRestockEntry,
  saveRestockEntry,
} from '../services/storageService.js';
import { getAlerts, suggestRestockQuantity } from '../alerts.js';
import { findItemGroup, indexGroups } from '../templates.js';
import { addQuantities, compareNames, escapeHtml, formatDate, formatQuantity } from '../utils.js';
import { quantityDialog } from '../components/confirmDialog.js';
import { cardMarkup, enableCardMenus } from '../components/inventoryCard.js';
import { createItemPicker } from '../components/itemPicker.js';

export const title = 'Restock';

const ITEM_GONE = 'That item is no longer on your list. It may have been bought, removed or deleted elsewhere.';

const withQuantity = (item, quantity) => formatQuantity({ ...item, quantity });
const inStock = (item) => `In stock: ${formatQuantity(item)}`;

function restockCard({ entry, item, group }) {
  return cardMarkup({
    id: entry.id,
    name: item.name,
    value: `Buy ${withQuantity(item, entry.targetQuantity)}`,
    pills: [inStock(item), group ? group.name : 'Ungrouped'],
    menu: [{ action: 'delete', label: 'Remove' }],
    footer: `<button type="button" class="button button--small button--primary" data-bought="${escapeHtml(entry.id)}"
      aria-label="Mark ${escapeHtml(item.name)} bought">Mark Bought</button>`,
  });
}

export async function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Restock</h1>
    </header>
    <button type="button" class="button button--primary" data-open>Add item</button>
    <section class="card" data-picker hidden></section>
    <p class="form-message" data-message role="alert"></p>
    <section class="card notice" data-notice role="status" tabindex="-1" hidden></section>
    <ul class="item-list" data-list></ul>
    <section class="card empty-state" data-empty>
      <p>Your restock list is empty.</p>
      <p class="muted">Add items here or from Status, then mark them bought to update your stock.</p>
    </section>`;

  const $ = (selector) => container.querySelector(selector);
  const openButton = $('[data-open]');
  const pickerSlot = $('[data-picker]');
  const message = $('[data-message]');
  const notice = $('[data-notice]');
  const list = $('[data-list]');
  const empty = $('[data-empty]');

  let inventory = [];
  let groupsById = new Map();
  /** Restock entries with their item and group, sorted by item name. */
  let rows = [];
  let picker = null;

  async function load() {
    const [items, groups, restock] = await Promise.all([getAllItems(), getAllGroups(), getRestockList()]);
    inventory = items.sort(compareNames);
    groupsById = indexGroups(groups);
    const itemsById = new Map(items.map((item) => [item.id, item]));
    rows = restock
      .filter(({ itemId }) => itemsById.has(itemId))
      .map((entry) => {
        const item = itemsById.get(entry.itemId);
        return { entry, item, group: findItemGroup(item, groupsById) };
      })
      .sort((a, b) => compareNames(a.item, b.item));
    list.innerHTML = rows.map(restockCard).join('');
    list.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    updatePicker();
  }

  function updatePicker() {
    const listedIds = new Set(rows.map(({ item }) => item.id));
    picker?.setEntries(inventory.map((item) => ({ item, isListed: listedIds.has(item.id) })));
  }

  function clearMessages() {
    message.textContent = '';
    notice.hidden = true;
  }

  /** Runs a change, showing `failure` if it doesn't go through. */
  async function attempt(failure, change) {
    clearMessages();
    try {
      await change();
    } catch (err) {
      console.error(`[restock] ${failure}`, err);
      message.textContent = `${failure} Please try again.`;
    }
  }

  function closePicker() {
    picker = null;
    pickerSlot.hidden = true;
    pickerSlot.replaceChildren();
    openButton.hidden = false;
    openButton.focus();
  }

  function openPicker() {
    clearMessages();
    openButton.hidden = true;
    pickerSlot.hidden = false;
    picker = createItemPicker({ container: pickerSlot, onPick: addItem, onClose: closePicker });
    updatePicker();
    picker.focus();
  }

  async function addItem(itemId) {
    const item = inventory.find(({ id }) => id === itemId);
    if (!item) return;
    const quantity = await quantityDialog({
      title: `Add "${item.name}"`,
      label: item.unit ? `Quantity to buy (${item.unit})` : 'Quantity to buy',
      value: suggestRestockQuantity(item, findItemGroup(item, groupsById)),
      confirmLabel: 'Add to Restock',
      describe: () => inStock(item),
    });
    if (quantity === null) return;
    await attempt('The item could not be added.', async () => {
      const saved = await saveRestockEntry({ itemId, targetQuantity: quantity });
      await load();
      if (!saved) message.textContent = 'That item no longer exists.';
      picker?.focusClose();
    });
  }

  async function remove({ entry }) {
    await attempt('The item could not be removed.', async () => {
      await removeRestockEntry(entry.id);
      await load();
      if (picker) picker.focusClose();
      else openButton.focus({ preventScroll: true });
    });
  }

  function showBought(item, quantity) {
    const alerts = getAlerts(item, findItemGroup(item, groupsById));
    const isExpired = alerts.includes('expired');
    const needsDate = isExpired || alerts.includes('expiring');
    notice.innerHTML = `
      <p>Added ${escapeHtml(withQuantity(item, quantity))} to ${escapeHtml(item.name)}. You now have ${escapeHtml(formatQuantity(item))}.</p>
      ${
        needsDate
          ? `<p class="muted">Its expiration date is still ${escapeHtml(formatDate(item.expirationDate))}, so it stays on Status as ${isExpired ? 'expired' : 'expiring soon'}.</p>
             <a class="button button--small" href="#/edit?id=${escapeHtml(encodeURIComponent(item.id))}">Update expiration date</a>`
          : ''
      }`;
    notice.hidden = false;
    notice.focus();
  }

  async function buy({ entry, item }) {
    const quantity = await quantityDialog({
      title: `Bought "${item.name}"`,
      label: item.unit ? `Quantity bought (${item.unit})` : 'Quantity bought',
      value: entry.targetQuantity,
      confirmLabel: 'Mark Bought',
      describe: (bought) =>
        bought === null
          ? inStock(item)
          : `${inStock(item)} → ${withQuantity(item, addQuantities(item.quantity, bought))}`,
    });
    if (quantity === null) return;
    await attempt('The purchase could not be saved.', async () => {
      const updated = await markBought(entry.id, quantity);
      await load();
      if (updated) showBought(updated, quantity);
      else message.textContent = ITEM_GONE;
    });
  }

  openButton.addEventListener('click', openPicker);
  enableCardMenus(list);
  list.addEventListener('click', (event) => {
    const { delete: removed, bought } = event.target.closest('button')?.dataset ?? {};
    const row = rows.find(({ entry }) => entry.id === (removed ?? bought));
    if (!row) return;
    if (removed) remove(row);
    else buy(row);
  });

  await load();
}
