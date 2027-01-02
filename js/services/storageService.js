/**
 * storageService.js
 *
 * The ONLY module allowed to touch IndexedDB. UI code must go through these
 * functions so the backend can be swapped (e.g. cloud sync in Phase 2)
 * without rewriting components.
 */

import { addQuantities } from '../utils.js';

const DB_NAME = 'stockrune';
const DB_VERSION = 1;

export const SCHEMA_VERSION = 1;

const STORE = Object.freeze({
  items: 'items',
  groups: 'groups',
  restock: 'restock',
  settings: 'settings',
});

const SETTINGS_KEY = 'app';
const DEFAULT_SETTINGS = Object.freeze({ theme: 'system', schemaVersion: SCHEMA_VERSION });

/* ------------------------------------------------------------------ */
/* Connection                                                          */
/* ------------------------------------------------------------------ */

let dbPromise = null;

function upgrade(db, oldVersion) {
  if (oldVersion < 1) {
    const items = db.createObjectStore(STORE.items, { keyPath: 'id' });
    items.createIndex('groupId', 'groupId', { unique: false });

    db.createObjectStore(STORE.groups, { keyPath: 'id' });

    const restock = db.createObjectStore(STORE.restock, { keyPath: 'id' });
    restock.createIndex('itemId', 'itemId', { unique: false });

    db.createObjectStore(STORE.settings, { keyPath: 'key' });
  }
  // Future migrations: `if (oldVersion < 2) { ... }`
}

/** Opens (and memoizes) the database connection. */
export function openDB() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => upgrade(request.result, event.oldVersion);

    request.onsuccess = () => {
      const db = request.result;
      // Another tab is upgrading the schema: release our connection.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      console.warn('[storage] Database upgrade is waiting for other tabs to close.');
    };
  });

  // Allow a retry on the next call if opening failed.
  dbPromise.catch(() => {
    dbPromise = null;
  });

  return dbPromise;
}

/* ------------------------------------------------------------------ */
/* Internal helpers                                                    */
/* ------------------------------------------------------------------ */

/**
 * Runs a single request in its own transaction and resolves once the
 * transaction has completed (so writes are committed before resolving).
 */
async function run(storeName, mode, operation) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const request = operation(tx.objectStore(storeName));
    let result;
    request.onsuccess = () => {
      result = request.result;
    };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error ?? request.error);
    tx.onabort = () => reject(tx.error ?? new Error(`Transaction on "${storeName}" was aborted.`));
  });
}

/**
 * Runs `work(stores)` in one transaction spanning several stores. Resolves
 * after commit; any failed request or thrown error rolls everything back.
 */
async function runAtomic(storeNames, work) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    let workError = null;
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(workError ?? tx.error ?? new Error('Transaction was aborted.'));
    try {
      work(Object.fromEntries(storeNames.map((name) => [name, tx.objectStore(name)])));
    } catch (err) {
      workError = err;
      tx.abort();
    }
  });
}

/** Calls `visit(cursor)` for every record in `index` matching `key`. */
function eachMatch(index, key, visit) {
  const request = index.openCursor(IDBKeyRange.only(key));
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    visit(cursor);
    cursor.continue();
  };
}

const getAll = (storeName) => run(storeName, 'readonly', (s) => s.getAll());
const getOne = (storeName, key) =>
  run(storeName, 'readonly', (s) => s.get(key)).then((r) => r ?? null);
const putOne = (storeName, record) =>
  run(storeName, 'readwrite', (s) => s.put(record)).then(() => record);
const deleteOne = (storeName, key) => run(storeName, 'readwrite', (s) => s.delete(key));

function assertRecord(record, label) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) {
    throw new TypeError(`${label} must be an object.`);
  }
}

function assertAmount(value, label) {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(`${label} must be more than 0.`);
}

const inventoryListeners = new Set();

/** Calls `listener` after every committed change to items or groups in this tab. */
export function onInventoryChange(listener) {
  inventoryListeners.add(listener);
}

function notifyInventoryChange() {
  for (const listener of inventoryListeners) listener();
}

const nowIso = () => new Date().toISOString();

/** Generates a prefixed ID, e.g. `itm_6f1c…`. Requires a secure context. */
export function newId(prefix) {
  return `${prefix}_${crypto.randomUUID()}`;
}

/* ------------------------------------------------------------------ */
/* Items                                                               */
/* ------------------------------------------------------------------ */

export const getAllItems = () => getAll(STORE.items);
export const getItem = (id) => getOne(STORE.items, id);

/** Saves an item. A `groupId` that is empty or no longer exists is stored as `null`. */
export async function saveItem(item) {
  assertRecord(item, 'Item');
  const record = {
    ...item,
    id: item.id ?? newId('itm'),
    groupId: item.groupId || null,
    updatedAt: nowIso(),
  };
  await runAtomic([STORE.items, STORE.groups], ({ items, groups }) => {
    if (record.groupId === null) {
      items.put(record);
      return;
    }
    const lookup = groups.get(record.groupId);
    lookup.onsuccess = () => {
      if (!lookup.result) record.groupId = null;
      items.put(record);
    };
  });
  notifyInventoryChange();
  return record;
}

/** Deletes items and their restock entries in one all-or-nothing transaction. */
export async function deleteItems(ids) {
  await runAtomic([STORE.items, STORE.restock], ({ items, restock }) => {
    for (const id of ids) {
      items.delete(id);
      eachMatch(restock.index('itemId'), id, (entry) => entry.delete());
    }
  });
  notifyInventoryChange();
}

export const deleteItem = (id) => deleteItems([id]);

/* ------------------------------------------------------------------ */
/* Groups                                                              */
/* ------------------------------------------------------------------ */

export const getAllGroups = () => getAll(STORE.groups);
export const getGroup = (id) => getOne(STORE.groups, id);

export async function saveGroup(group) {
  assertRecord(group, 'Group');
  const record = {
    ...group,
    id: group.id ?? newId('grp'),
    createdAt: group.createdAt ?? nowIso(),
  };
  await putOne(STORE.groups, record);
  notifyInventoryChange();
  return record;
}

/**
 * Deletes a group in a single all-or-nothing transaction.
 * - Default: its items become ungrouped, keeping the reminder values they inherited.
 * - `deleteItems: true`: its items and their restock entries are deleted too.
 */
export async function deleteGroup(id, { deleteItems = false } = {}) {
  await runAtomic([STORE.items, STORE.groups, STORE.restock], ({ items, groups, restock }) => {
    const itemsInGroup = items.index('groupId');

    if (deleteItems) {
      eachMatch(itemsInGroup, id, (cursor) => {
        eachMatch(restock.index('itemId'), cursor.primaryKey, (entry) => entry.delete());
        cursor.delete();
      });
      groups.delete(id);
      return;
    }

    const lookup = groups.get(id);
    lookup.onsuccess = () => {
      const group = lookup.result;
      eachMatch(itemsInGroup, id, (cursor) => {
        const item = cursor.value;
        cursor.update({
          ...item,
          groupId: null,
          lowStockThreshold: item.lowStockThreshold ?? group?.defaultLowStockThreshold ?? null,
          expirationReminderDays:
            item.expirationReminderDays ?? group?.defaultExpirationReminderDays ?? null,
          updatedAt: nowIso(),
        });
      });
      groups.delete(id);
    };
  });
  notifyInventoryChange();
}

/* ------------------------------------------------------------------ */
/* Restock                                                             */
/* ------------------------------------------------------------------ */

export const getRestockList = () => getAll(STORE.restock);

/**
 * Adds `{ itemId, targetQuantity }` to the list, or updates an entry by `id`.
 * Resolves to the stored entry, or `null` if the item (or the entry being
 * updated) no longer exists. An item is listed once: adding it again returns
 * the existing entry unchanged.
 */
export async function saveRestockEntry(entry) {
  assertRecord(entry, 'Restock entry');
  assertAmount(entry.targetQuantity, 'Target quantity');
  let saved = null;
  await runAtomic([STORE.items, STORE.restock], ({ items, restock }) => {
    if (entry.id) {
      const current = restock.get(entry.id);
      current.onsuccess = () => {
        if (!current.result) return;
        saved = { ...current.result, ...entry };
        restock.put(saved);
      };
      return;
    }
    const item = items.get(entry.itemId);
    item.onsuccess = () => {
      if (!item.result) return;
      const existing = restock.index('itemId').get(entry.itemId);
      existing.onsuccess = () => {
        saved = existing.result ?? { checked: false, ...entry, id: newId('rst'), addedAt: nowIso() };
        if (!existing.result) restock.put(saved);
      };
    };
  });
  return saved;
}

/**
 * Adds `boughtQuantity` to the item's current stock and removes the entry, in
 * one transaction. Resolves to the updated item, or `null` if the entry or its
 * item is already gone (so repeating it can't add the stock twice).
 */
export async function markBought(entryId, boughtQuantity) {
  assertAmount(boughtQuantity, 'Bought quantity');
  let updated = null;
  await runAtomic([STORE.items, STORE.restock], ({ items, restock }) => {
    const entry = restock.get(entryId);
    entry.onsuccess = () => {
      if (!entry.result) return;
      restock.delete(entryId);
      const item = items.get(entry.result.itemId);
      item.onsuccess = () => {
        if (!item.result) return;
        updated = {
          ...item.result,
          quantity: addQuantities(item.result.quantity, boughtQuantity),
          updatedAt: nowIso(),
        };
        items.put(updated);
      };
    };
  });
  if (updated) notifyInventoryChange();
  return updated;
}

export const removeRestockEntry = (id) => deleteOne(STORE.restock, id);

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export async function getSettings() {
  const stored = await getOne(STORE.settings, SETTINGS_KEY);
  if (!stored) return { ...DEFAULT_SETTINGS };
  const { key: _key, ...settings } = stored;
  return { ...DEFAULT_SETTINGS, ...settings };
}

export async function saveSettings(partial) {
  assertRecord(partial, 'Settings');
  const merged = { ...(await getSettings()), ...partial };
  await putOne(STORE.settings, { ...merged, key: SETTINGS_KEY });
  return merged;
}

/* ------------------------------------------------------------------ */
/* Backup                                                              */
/* ------------------------------------------------------------------ */

export async function exportData() {
  const [items, groups, restock, settings] = await Promise.all([
    getAllItems(),
    getAllGroups(),
    getRestockList(),
    getSettings(),
  ]);
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: nowIso(),
    items,
    groups,
    restock,
    settings,
  };
}

export async function importData(payload) {
  assertRecord(payload, 'Backup payload');
  for (const field of ['items', 'groups', 'restock']) {
    if (!Array.isArray(payload[field])) {
      throw new TypeError(`Backup payload is missing a "${field}" array.`);
    }
  }
  throw new Error('importData is not implemented yet (planned for the Backup milestone).');
}

/* ------------------------------------------------------------------ */
/* Browser storage helpers                                             */
/* ------------------------------------------------------------------ */

/** Asks the browser to keep our data from being evicted. Resolves to a boolean. */
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch (err) {
    console.warn('[storage] Persistence request failed', err);
    return false;
  }
}

/** Returns `{ usage, quota }` in bytes, or `null` if unsupported. */
export async function getStorageEstimate() {
  try {
    if (!navigator.storage?.estimate) return null;
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota };
  } catch {
    return null;
  }
}
