/**
 * storageService.js
 *
 * The ONLY module allowed to touch IndexedDB. UI code must go through these
 * functions so the backend can be swapped (e.g. cloud sync in Phase 2)
 * without rewriting components.
 */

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
  return record;
}

// Note: cascading cleanup (e.g. linked restock entries) is handled in a later milestone.
export const deleteItem = (id) => deleteOne(STORE.items, id);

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
  return putOne(STORE.groups, record);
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
}

/* ------------------------------------------------------------------ */
/* Restock                                                             */
/* ------------------------------------------------------------------ */

export const getRestockList = () => getAll(STORE.restock);

export async function saveRestockEntry(entry) {
  assertRecord(entry, 'Restock entry');
  const record = {
    checked: false,
    ...entry,
    id: entry.id ?? newId('rst'),
    addedAt: entry.addedAt ?? nowIso(),
  };
  return putOne(STORE.restock, record);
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
