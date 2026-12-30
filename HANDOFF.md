# Session Handoff

## Status
Milestones 1 and 2 are complete. **Next: Milestone 3 (Status Alerts & Restock List).** Start in Plan Mode.

## Completed

### Milestone 1: App shell
- Hash router, floating pill nav with a hidden Status badge, Light/Dark/System theme, `storageService.js` (IndexedDB `stockrune` v1), PWA manifest and service worker.

### Milestone 2: Groups, Items & Home view
- **Groups and Items CRUD** through `storageService.js`, with 3 built-in templates. Groups are flexible folders that can mix item types, and can be created inline from the item form.
- **Ungrouped items** (`groupId: null`). An item whose group no longer exists counts as ungrouped, and `saveItem()` resets it to `null`.
- **Reminder inheritance**: item value → group default → app fallback (low stock ≤ 1, 30 days). Only `null` inherits; `0` is a real value.
- **Deleting a group** (one all-or-nothing transaction):
  - *Keep items*: copies the group's reminder values onto items without their own, then ungroups them.
  - *Delete group and its items*: also removes those items' restock entries.
- **Item form**: saved metadata is never hidden, whatever the template. Saving writes only the changed fields, so `barcode`, `imageDataUrl` and edits from other tabs are kept.
- **Discard guard**: "Discard changes?" on nav taps and Back/Forward with unsaved changes.
- **Home**: search, plus a custom searchable multi-select group filter.
- **Compact ⋯ cards** on Home and `#/groups`. Tapping a group card opens Home filtered to it (`#/?group=<id>`).

Checked in headless Edge at phone width: CRUD, both group-delete paths with forced rollback, discard guard, filter, v1 → v2 cache upgrade, offline, light and dark, no console errors. The test scripts were temporary and are not in the repo.

## Deferred on Purpose
Left out of Milestone 2; don't treat these as missing or add them without being asked:
- Quick -/+ quantity steppers
- Expiration countdowns ("days left")
- Press-and-hold multi-select

## Current File Structure
```
/index.html  /manifest.json  /sw.js (cache v2)  /vercel.json  /.gitignore
/icons/      icon-192.png, icon-512.png, icon-maskable-512.png
/css/        tokens.css, base.css, nav.css, forms.css, inventory.css
/js/         app.js, router.js, theme.js, templates.js, utils.js
/js/components/  bottomNav.js, confirmDialog.js, groupFilter.js, groupForm.js,
                 inventoryCard.js, itemForm.js
/js/services/    storageService.js
/js/views/       home.js, add.js, edit.js, groups.js, status.js, restock.js, profile.js
/PRD.md  /ARCHITECTURE.md  /CLAUDE.md  /HANDOFF.md  /LICENSE
```
`status.js` and `restock.js` are still placeholders. In `profile.js`, only the theme setting and iOS install tip work.

## Key Decisions
- Vanilla JS, native ES modules, no build step, zero dependencies. Static deploy to Vercel (Hobby).
- Hash routing, so no server rewrites are needed and it works offline.
- Settings are a single IndexedDB record (`key: 'app'`). No `localStorage` anywhere.
- Images will be stored inline on the item as `imageDataUrl` (WebP).
- Home's search and group filter are kept in memory only, so a reload resets them.

## Starting Milestone 3

**Reuse**
- `resolveRules(item, group)` and `findItemGroup(item, groupsById)` in `templates.js` for every alert decision.
- `setStatusBadge(navEl, count)` in `bottomNav.js`: built but not called yet. It needs refreshing whenever items or groups change.
- `getRestockList()`, `saveRestockEntry()` and `removeRestockEntry()`: working, but no screen uses them yet.
- `confirmDialog()`, the `.card` / `.pill` styles, and `escapeHtml()` for all user text in `innerHTML`.

**Must do**
- `deleteItem()` doesn't remove linked restock entries yet. Make it cascade in one transaction, as `deleteGroup()` does.
- "Mark Bought" changes both an item and a restock entry, so it should be one transaction in `storageService.js`.
- `expirationDate` is a local `YYYY-MM-DD` string. Compare it as a local date; `new Date(string)` reads it as UTC and can be a day off.

**Decide in planning**
- Does an item expire on its expiration date or the day after?
- Should an item that is both expiring and low on stock appear once or in both sections, and count once in the badge?
- How is `targetQuantity` chosen, and does "Mark Bought" add to the stock or set it?

## Known Issues / Notes
- **SW updates**: `v2` had not been deployed when this was written. After it is, bump `CACHE_VERSION` on every deploy that changes shell files, and always add new files to `PRECACHE`.
- **Update delay**: right after a deploy, an installed app may show the old version until it is reopened or reloaded. In one test run the new worker was still waiting after 8 seconds; it couldn't be reproduced, so check an installed copy after deploying.
- **Needs a real phone**: phone back and swipe-back with unsaved changes, the group filter, and the iOS "Add to Home Screen" tip.
- **No backup yet**: deletes are permanent and `importData()` is a stub.
- **Theme flash**: a saved theme that differs from the OS setting can show briefly on startup. Accepted, to keep the theme in IndexedDB only.
- Firefox may show a permission prompt for `navigator.storage.persist()` at startup.
