# Session Handoff

## Completed
- Planning docs: `PRD.md`, `ARCHITECTURE.md`, `CLAUDE.md`.
- **Milestone 1**:
  - App shell with a hash router (`#/home`, `#/status`, `#/add`, `#/restock`, `#/profile`). Views are placeholders, except Profile.
  - Floating pill bottom nav (`Home | Status | (+) | Restock | Profile`) with a raised center button and a hidden Status badge (`setStatusBadge()`).
  - Light/Dark/System theme toggle in Profile. Colors are CSS variables in `css/tokens.css` only. The choice is saved via `storageService` (IndexedDB `settings` store).
  - `storageService.js`: IndexedDB `stockrune` v1 with stores `items`, `groups`, `restock`, `settings`, and the full API from ARCHITECTURE.md. `importData()` is a stub. Also has `requestPersistence()`, `getStorageEstimate()` and `newId()`.
  - PWA: `manifest.json`, placeholder icons, `sw.js` (network-first page loads, stale-while-revalidate assets), `vercel.json` (`sw.js` no-cache).
  - Verified in headless Edge: all routes work, theme persists across reload, offline reload works, no console errors.
- `.gitignore` added.

## Current File Structure
```
/index.html  /manifest.json  /sw.js  /vercel.json  /.gitignore
/icons/      icon-192.png, icon-512.png, icon-maskable-512.png
/css/        tokens.css, base.css, nav.css
/js/         app.js, router.js, theme.js
/js/components/  bottomNav.js
/js/services/    storageService.js
/js/views/       home.js, status.js, add.js, restock.js, profile.js
/PRD.md  /ARCHITECTURE.md  /CLAUDE.md  /HANDOFF.md  /LICENSE
```

## Key Decisions
- Vanilla JS, native ES modules, no build step, zero dependencies. Static deploy to Vercel (Hobby).
- Hash routing, so no server rewrites are needed and it works offline.
- Settings are a single IndexedDB record (`key: 'app'`). No `localStorage` anywhere.
- Three group templates (`Consumables / Perishables`, `Medication / Personal Care`, `General / Non-Perishable`). Images are stored inline on the item as `imageDataUrl` (WebP).

## Known Issues / Notes
- **SW updates:** on every deploy that changes shell files, bump `CACHE_VERSION` in `sw.js` and add any new files to `PRECACHE`. Otherwise installed clients may serve stale assets.
- **Theme flash:** a saved theme that differs from the OS setting can briefly show the OS theme on startup while IndexedDB is read. Accepted to keep the theme in IndexedDB only.
- **iOS "Add to Home Screen" tip** (Profile) is untested on a real iOS device.
- Firefox may show a permission prompt for `navigator.storage.persist()` at startup.
- `deleteItem` / `deleteGroup` don't cascade yet (linked restock entries, items in a group).

## Next Milestone
- **Milestone 2**: Groups & Items CRUD with the 3 built-in templates (template-driven form fields and unit suggestions) and per-group reminder defaults with per-item overrides. Start in Plan Mode.
