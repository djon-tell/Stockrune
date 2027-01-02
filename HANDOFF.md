# Session Handoff

## Status
Milestones 1, 2 and 3 are complete. **Next: Milestone 4 (Photos, Compression & Barcode Scanning).** Start in Plan Mode.

## Completed

### Milestone 1: App shell
- Hash router, floating pill nav, Light/Dark/System theme, `storageService.js` (IndexedDB `stockrune` v1), PWA manifest and service worker.

### Milestone 2: Groups, Items & Home view
- **Groups and Items CRUD** with 3 built-in templates. Groups are flexible folders and can be created inline from the item form.
- **Ungrouped items** (`groupId: null`). An item whose group no longer exists counts as ungrouped.
- **Reminder inheritance**: item value → group default → app fallback (low stock ≤ 1, 30 days). Only `null` inherits; `0` is a real value.
- **Deleting a group** either keeps its items (they keep their reminder values) or deletes them and their restock entries.
- **Item form**: saving writes only the changed fields, so `barcode`, `imageDataUrl` and edits from other tabs are kept. "Discard changes?" guards unsaved edits.
- **Home**: search plus a searchable multi-select group filter.

### Milestone 3: Status Alerts & Restock List
- **Alert rules** (`alerts.js`): an item is Expired from its expiration date onward (`today >= expirationDate`, local calendar days), Expiring soon within its reminder window, and Low stock at or below its threshold.
- **Status**: one card per item, most urgent first, with all its alert pills together. The nav badge uses the same function, so the counts match. It refreshes after item or group changes and when the app is reopened.
- **Add to Restock** on Status is one tap. It suggests the smallest whole amount that clears the low-stock alert, at least 1.
- **Restock**: **Add item** opens a searchable picker (`itemPicker.js`). **Mark Bought** opens a pre-filled quantity, adds it to the current stock and removes the entry. The ⋯ menu only has **Remove**.
- **Storage**: `deleteItem()` / `deleteItems()`, `saveRestockEntry()` and `markBought()` are each one transaction. An item is listed once, and a repeated Mark Bought can't add stock twice.
- **Home**: the whole card opens Edit. Holding a card (~450 ms, cancelled by scrolling) starts selecting items to delete together, with a Cancel / Delete (N) bar in place of the nav.
- **Edit**: **Delete item** at the bottom, set apart from Save.
- **Item form**: custom group dropdown (`groupSelect.js`) and calendar (`datePicker.js`) replace the native controls. Both share `popover.js` with the group filter.
- **Units**: a quantity of exactly 1 shows the singular ("1 unit", "1 box").

Checked in headless Edge at 360 and 390 px, light and dark: all of the above, rollback after forced failures, simulated touch, keyboard use, v2 → v4 cache upgrade, offline, and no unexpected console errors. The test scripts were temporary and are not in the repo.

## Deferred on Purpose
Don't treat these as missing or add them without being asked:
- Quick -/+ quantity steppers
- Expiration countdowns ("days left")

## Current File Structure
```
/index.html  /manifest.json  /sw.js (cache v4)  /vercel.json  /.gitignore
/icons/      icon-192.png, icon-512.png, icon-maskable-512.png
/css/        tokens.css, base.css, nav.css, forms.css, inventory.css
/js/         app.js, router.js, theme.js, templates.js, utils.js, alerts.js
/js/components/  bottomNav.js, confirmDialog.js, datePicker.js, groupFilter.js,
                 groupForm.js, groupSelect.js, inventoryCard.js, itemForm.js,
                 itemPicker.js, longPress.js, popover.js
/js/services/    storageService.js
/js/views/       home.js, add.js, edit.js, groups.js, status.js, restock.js, profile.js
/PRD.md  /ARCHITECTURE.md  /CLAUDE.md  /HANDOFF.md  /LICENSE
```
In `profile.js`, only the theme setting and iOS install tip work.

## Key Decisions
- Vanilla JS, native ES modules, no build step, zero dependencies. Static deploy to Vercel (Hobby).
- Hash routing, so no server rewrites are needed and it works offline.
- Settings are a single IndexedDB record (`key: 'app'`). No `localStorage` anywhere.
- Images will be stored inline on the item as `imageDataUrl` (WebP).
- Home's search, group filter and selection are kept in memory only.

## Accepted Limitations
- **Saving from Edit returns to Home**, even when it was opened from Status or Restock.
- **Buying an expired or expiring item doesn't clear that alert**, because Mark Bought keeps the date. Restock says so and links to Edit.
- **Searching or filtering while selecting** drops any selected items it hides, so nothing unseen is deleted.
- **Dates can only be picked**, not typed.
- **Singular units** follow simple English rules, so an unusual custom unit may come out wrong.
- **Restock quantity** can't be edited after adding, only adjusted in Mark Bought. `saveRestockEntry()` still supports updating by `id`, but no screen uses it.
- **Theme flash**: a saved theme that differs from the OS setting can show briefly on startup. Accepted, to keep the theme in IndexedDB only.

## Starting Milestone 4

**Scope**: photo upload, client-side compression and offline barcode scanning. Backup import/export, storage usage and reset stay out.

**Reuse**
- `barcode` and `imageDataUrl` already exist on every item (`null` when added) and survive edits, but no screen shows or sets them yet.
- The image rules in `ARCHITECTURE.md`: JPEG/PNG/WebP only, ~10 MB max, canvas resize to 800–1024px, WebP output. `CLAUDE.md` requires them before any image is saved.
- The item form's `isDirty()` must also cover a new photo or barcode.

**Decide in planning**
- **Barcode support**: the built-in `BarcodeDetector` isn't available in every browser, notably iOS Safari. Check current support, then choose between a small library stored in the repo (and precached) and manual entry as the fallback. No online lookup.
- **WebP support**: some browsers can't export WebP from a canvas and return PNG instead. Check the output type and choose a fallback.
- **Loading cost**: `getAllItems()` returns whole records, and Home, Status, Restock, Groups and the badge all call it. With inline photos, every refresh would load every image. Consider a separate image store, which would need a DB version bump and a change to the inline decision above.
- Where photos appear (cards, Edit, or both), and how to replace or remove one.

**Watch for**: the camera needs HTTPS or localhost and a permission prompt, and must be stopped when leaving the screen. Views have no teardown hook today.

## Known Issues / Notes
- **Needs a real phone**: long press (phones have their own hold-a-link menus), the number keyboard over the Mark Bought dialog, back and swipe-back with unsaved changes, and the iOS "Add to Home Screen" tip.
- **SW updates**: bump `CACHE_VERSION` on every deploy that changes shell files, and always add new files to `PRECACHE`.
- **Update delay**: right after a deploy, an installed app may show the old version until it is reopened or reloaded.
- **One unexplained test failure**: early in Milestone 3, an item added from the Restock picker once didn't appear within 4 seconds. It never recurred in many later runs.
- **No backup yet**: deletes are permanent and `importData()` is a stub.
- Firefox may show a permission prompt for `navigator.storage.persist()` at startup.
