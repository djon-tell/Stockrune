# Technical Architecture

## Stack & Hosting

- **Frontend**: Vanilla HTML, CSS, and JavaScript (native ES modules, no build step, zero dependencies)
- **Persistence**: IndexedDB (via a single `storageService` abstraction layer)
- **Offline Support**: Service Worker (app shell caching) + Web App Manifest
- **Hosting**: Vercel (Hobby / static HTTPS deployment; required for Service Workers, camera access, and `navigator.storage.persist()`)

## Storage Abstraction Layer

All reads and writes go through a single module (`storageService.js`) rather than calling IndexedDB directly from UI components:

- `getAllItems()`, `getItem(id)`, `saveItem(item)`, `deleteItem(id)`, `deleteItems(ids)`
- `getAllGroups()`, `getGroup(id)`, `saveGroup(group)`, `deleteGroup(id, { deleteItems = false })`
- `getRestockList()`, `saveRestockEntry(entry)`, `removeRestockEntry(id)`, `markBought(entryId, boughtQuantity)`
- `onInventoryChange(listener)`: called after item or group writes commit (keeps the Status badge current)
- `getSettings()`, `saveSettings(settings)`
- `exportData()`, `importData(payload)`

_Goal_: Allows swapping in a cloud backend (e.g., Supabase) in Phase 2 without rewriting UI components.

## Unified Data Schema

### Group

```json
{
  "id": "grp_uuid",
  "name": "Medication / Personal Care",
  "template": "medication",
  "defaultExpirationReminderDays": 30,
  "defaultLowStockThreshold": 5,
  "defaultUnit": "units",
  "createdAt": "2026-12-24T00:00:00Z"
}
```

A Group is a flexible folder and may mix item types. Its `template` only decides which item fields come first and the starting defaults:

| `template` | Name | Default unit | Remind days | Low stock | Fields up front |
|---|---|---|---|---|---|
| `consumables` | Consumables / Perishables | pcs | 7 | 2 | Expiration, location |
| `medication` | Medication / Personal Care | pills | 30 | 5 | Expiration, dosage |
| `general` | General / Non-Perishable | units | 30 | 1 | Location |

_Deleting a Group_ runs in a single transaction over `items`, `groups` and `restock`:

- **Default (keep items)**: copies the group's reminder defaults onto items without their own override, sets their `groupId` to `null`, then deletes the group.
- **`deleteItems: true`**: deletes the group, its items, and every restock entry linked to those items.

### Item

```json
{
  "id": "itm_uuid",
  "name": "Advil Liqui-Gels",
  "groupId": "grp_uuid",
  "quantity": 24,
  "unit": "pills",
  "barcode": "305730169201",
  "expirationDate": "2027-08-15",
  "lowStockThreshold": null,
  "expirationReminderDays": null,
  "imageDataUrl": "data:image/webp;base64,...",
  "metadata": {
    "dosage": "200mg"
  },
  "updatedAt": "2026-12-24T00:00:00Z"
}
```

_Rules_:

- **Ungrouped items**: `groupId` may be `null`. A `groupId` whose group no longer exists is also treated as ungrouped, and `saveItem()` resets it to `null`. Ungrouped items use the `general` template.
- **Reminders**: `lowStockThreshold` and `expirationReminderDays` each resolve as item value → Group default → app fallback (1 and 30). Only `null` inherits; `0` is a real value.
- **Expiration**: if `expirationDate` is `null`, the item is treated as non-perishable. Otherwise it is expired from that local calendar date onward (`today >= expirationDate`).
- **Metadata**: `dosage` and `location` are shared keys, available on every item regardless of template. A metadata field with a saved value is always shown.
- **Finding ungrouped items**: IndexedDB leaves `null` keys out of indexes, so filter `getAllItems()` instead of using the `groupId` index.

### Restock Entry

```json
{
  "id": "rst_uuid",
  "itemId": "itm_uuid",
  "targetQuantity": 40,
  "checked": false,
  "addedAt": "2026-12-24T00:00:00Z"
}
```

_Rules_:

- **One entry per item**: `saveRestockEntry({ itemId, targetQuantity })` returns the existing entry unchanged if the item is already listed, and `null` if the item no longer exists. Passing an `id` updates that entry instead, or returns `null` if it is gone. The check and the write share one transaction.
- **Amounts** must be finite and above 0; `saveRestockEntry()` and `markBought()` reject anything else. Decimals are allowed.
- **`targetQuantity`** is the amount to buy, not the stock level to reach. The suggestion is the smallest whole amount that clears the low-stock alert, at least 1.
- **Mark Bought** adds the bought amount to the item's stored quantity and deletes the entry in one transaction. Apart from `updatedAt`, nothing else on the item changes, including its expiration date. `markBought()` returns the updated item, or `null` if the entry or item is already gone, so repeating it can't add stock twice. Bought entries are deleted rather than ticked off, so `checked` is always `false` for now.
- **Deleting items**: `deleteItems(ids)` deletes the items and their restock entries in one all-or-nothing transaction. `deleteItem(id)` is the same for one item.

### Settings

```json
{
  "theme": "dark",
  "schemaVersion": 1
}
```

## Routing & Shared UI

- **Routes** (hash-based): `#/home`, `#/status`, `#/add`, `#/edit?id=<itemId>`, `#/groups`, `#/restock`, `#/profile`. `#/?group=<groupId>` opens Home with only that group selected, then the address becomes `#/home`.
- **Views** export `title` and `render(container, { params, navigate, setLeaveGuard, replaceUrl })`. `setLeaveGuard(isDirty)` makes the router ask "Discard changes?" before leaving a view with unsaved changes.
- **Group filter** (`groupFilter.js`): the selection is a set of group ids, with `null` for ungrouped items. An empty set shows everything. It is kept in memory only.
- **Cards** (`inventoryCard.js`): Home, Groups, Status and Restock share one compact card. On Home, Status and Groups the whole card is a link; Groups and Restock add a ⋯ menu, and Status and Restock a footer button.
- **Selection mode** (Home): a long press (`longPress.js`) turns cards into toggles for deleting several items at once. Items hidden by a search or filter are dropped from the selection. Single items can also be deleted from Edit; both use `confirmDeleteItems()` (`confirmDialog.js`).
- **Dropdowns** (`popover.js`): open/close behaviour shared by the group filter, the form's group selector (`groupSelect.js`) and the calendar (`datePicker.js`), which outputs a local `YYYY-MM-DD` string.
- **Alerts** (`alerts.js`): Status and its badge both use `findAlerts()`, which returns one entry per item, most urgent first.
- **Group lookup**: always resolve an item's group with `findItemGroup()` and its reminders with `resolveRules()` (`templates.js`), so missing groups are handled the same way everywhere.

## Client-Side Image Pipeline (Safety & Storage)

1. **Allowlist check**: Accept only `image/jpeg`, `image/png`, `image/webp`. Reject all other file types before decoding.
2. **File size cap**: Reject raw input files larger than ~10 MB before processing.
3. **Canvas resize & compress**: Draw onto an off-screen `<canvas>`, cap max width/height at `800–1024px`, and export as `image/webp` (quality `~0.75–0.8`). Strips metadata, reduces storage bloat, and prevents mobile memory crashes.

## Offline & Cache Reliability

- Call `navigator.storage.persist()` on startup to reduce browser storage eviction risk.
- Use a **network-first** strategy for `index.html` and a **cache-first** (or stale-while-revalidate) strategy for static assets so Vercel deployments update cleanly on devices without getting stuck on stale builds.
- Include a subtle in-app tip encouraging iOS users to "Add to Home Screen" for persistent storage.

## Theming

Use CSS custom properties defined on `:root` and `[data-theme="dark"]` / `[data-theme="light"]` for all colors, surfaces, borders, and shadows—no hard-coded hex values in components.
