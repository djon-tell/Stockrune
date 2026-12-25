# Technical Architecture

## Stack & Hosting

- **Frontend**: Vanilla HTML, CSS, and JavaScript (native ES modules, no build step, zero dependencies)
- **Persistence**: IndexedDB (via a single `storageService` abstraction layer)
- **Offline Support**: Service Worker (app shell caching) + Web App Manifest
- **Hosting**: Vercel (Hobby / static HTTPS deployment; required for Service Workers, camera access, and `navigator.storage.persist()`)

## Storage Abstraction Layer

All reads and writes go through a single module (`storageService.js`) rather than calling IndexedDB directly from UI components:

- `getAllItems()`, `getItem(id)`, `saveItem(item)`, `deleteItem(id)`
- `getAllGroups()`, `saveGroup(group)`, `deleteGroup(id)`
- `getRestockList()`, `saveRestockEntry(entry)`, `removeRestockEntry(id)`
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

_Rule_: If `lowStockThreshold` or `expirationReminderDays` is `null`, inherit the parent Group's default. If `expirationDate` is `null`, the item is treated as non-perishable.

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

### Settings

```json
{
  "theme": "dark",
  "schemaVersion": 1
}
```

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
