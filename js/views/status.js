import {
  getAllGroups,
  getAllItems,
  getRestockList,
  saveRestockEntry,
} from '../services/storageService.js';
import { findAlerts, suggestRestockQuantity } from '../alerts.js';
import { escapeHtml, formatDate, formatQuantity, pluralize } from '../utils.js';
import { cardMarkup } from '../components/inventoryCard.js';

export const title = 'Status';

const ALERT_PILLS = {
  expired: (item) => ({ text: `Expired · ${formatDate(item.expirationDate)}`, tone: 'danger' }),
  expiring: (item) => ({ text: `Expiring soon · ${formatDate(item.expirationDate)}`, tone: 'warning' }),
  low: () => ({ text: 'Low stock', tone: 'primary' }),
};

function alertCard({ item, group, alerts }, isListed) {
  const name = escapeHtml(item.name);
  const id = escapeHtml(item.id);
  return cardMarkup({
    id: item.id,
    name: item.name,
    value: formatQuantity(item),
    pills: [...alerts.map((type) => ALERT_PILLS[type](item)), group ? group.name : 'Ungrouped'],
    href: `#/edit?id=${encodeURIComponent(item.id)}`,
    footer: isListed
      ? `<a class="button button--small" href="#/restock" data-listed="${id}"
           aria-label="${name} is on the Restock list">On Restock list</a>`
      : `<button type="button" class="button button--small" data-add="${id}"
           aria-label="Add ${name} to Restock">Add to Restock</button>`,
  });
}

export async function render(container) {
  container.innerHTML = `
    <header class="page-header">
      <h1>Status</h1>
    </header>
    <p class="muted" data-count role="status"></p>
    <p class="form-message" data-message role="alert"></p>
    <ul class="item-list" data-list></ul>
    <section class="card empty-state" data-empty></section>`;

  const $ = (selector) => container.querySelector(selector);
  const count = $('[data-count]');
  const list = $('[data-list]');
  const empty = $('[data-empty]');
  const message = $('[data-message]');
  let entries = [];

  async function load() {
    const [items, groups, restock] = await Promise.all([getAllItems(), getAllGroups(), getRestockList()]);
    const listedIds = new Set(restock.map(({ itemId }) => itemId));
    entries = findAlerts(items, groups);
    list.innerHTML = entries.map((entry) => alertCard(entry, listedIds.has(entry.item.id))).join('');
    list.hidden = entries.length === 0;
    count.hidden = entries.length === 0;
    count.textContent = `${pluralize(entries.length, 'item')} ${entries.length === 1 ? 'needs' : 'need'} attention`;
    empty.hidden = entries.length > 0;
    empty.innerHTML =
      items.length === 0
        ? `<p>No items yet.</p>
           <p class="muted">Alerts show up here once you have items to keep track of.</p>
           <a class="button button--primary" href="#/add">Add item</a>`
        : `<p>Nothing needs attention.</p>
           <p class="muted">Expired, expiring and low-stock items show up here.</p>`;
  }

  async function addToRestock(button) {
    const id = button.dataset.add;
    const entry = entries.find(({ item }) => item.id === id);
    if (!entry) return;
    button.disabled = true;
    message.textContent = '';
    try {
      const saved = await saveRestockEntry({
        itemId: id,
        targetQuantity: suggestRestockQuantity(entry.item, entry.group),
      });
      await load();
      if (saved) list.querySelector(`[data-listed="${CSS.escape(id)}"]`)?.focus();
      else message.textContent = 'That item no longer exists.';
    } catch (err) {
      console.error('[status] Could not add to Restock', err);
      message.textContent = 'The item could not be added to Restock. Please try again.';
      button.disabled = false;
    }
  }

  list.addEventListener('click', (event) => {
    const button = event.target.closest('[data-add]');
    if (button) addToRestock(button);
    // The second tap of a double tap on "Add to Restock" lands on the new link.
    else if (event.detail > 1 && event.target.closest('[data-listed]')) event.preventDefault();
  });

  // A reopened app may be showing yesterday's alerts.
  document.addEventListener('visibilitychange', function refresh() {
    if (!container.isConnected) document.removeEventListener('visibilitychange', refresh);
    else if (!document.hidden) load().catch((err) => console.error('[status] Could not refresh', err));
  });

  await load();
}
