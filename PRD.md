# Product Requirements Document (PRD)

## Overview
An offline-first Progressive Web App (PWA) for tracking any personal, household, hobby, or gear inventory—such as medications, consumables, tools, electronics, or emergency supplies—including quantities, expiration dates, photos, and restock reminders, with zero recurring hosting or database costs.

## Goals
- Work reliably offline (installable to mobile Home Screen via Service Worker + IndexedDB).
- Keep data entry fast across completely different item types using one flexible data model and group templates.
- Prevent accidental storage bloat or crashes from raw or oversized image uploads.
- Keep data portable across devices via manual JSON backup Export/Import.
- Maintain strict v1 scope to ship a clean, portfolio-ready build.

## Navigation Layout
Floating pill-style bottom navigation bar with a centered circular action button:
`Home | Status | (+) | Restock | Profile`

- **Home**: Search bar, searchable multi-select group filter dropdown (including "Ungrouped" when ungrouped items exist), and a list of compact item cards: name and quantity on top; group, expiration date and saved details as muted pills underneath. Tapping a card opens Edit, which also has **Delete item**. A long press starts selecting several items to delete at once.
  - **Manage groups** (Home header) opens the **Groups** screen: an A–Z list of matching compact cards. Tapping a card opens Home filtered to that group.
- **Status**: Alert center showing **Expired**, **Expiring Soon**, and **Low Stock** items (with a subtle count badge on the tab icon). Includes one-tap action to send items to `Restock`.
- **(+) Center Button**: Opens the Add Item flow (manual entry, optional camera/barcode scan, optional photo upload).
- **Restock**: Shopping/replenishment list linked to inventory items. Checking off an item as "Bought" prompts or auto-updates the item's stock quantity.
- **Profile**: App settings—Light/Dark theme toggle, Backup Export/Import (JSON), storage usage info, and clear/reset data option.

## Core User Flows
1. **Add Item**: Tap `(+)` → optionally choose or create a Group (or leave it as None / Ungrouped) → form adapts which fields come first and unit suggestions based on the group's template (ungrouped items use `General / Non-Perishable`) → optionally scan barcode (reads code offline; manual name entry fallback) or attach photo (validated & compressed client-side) → save to IndexedDB.
2. **Group & Reminder Rules**: Groups are optional, flexible folders that can mix item types (e.g., Advil and tuna in "Emergency Items"); the template never limits what an item can store, and saved details are never hidden. Each Group defines a default template (`Consumables / Perishables`, `Medication / Personal Care`, `General / Non-Perishable`) and default reminder window (e.g., notify 30 days before expiration, or when quantity ≤ threshold). Individual items inherit group rules by default, with an optional per-item override. Ungrouped items use fallback reminders (30 days before expiration, or quantity ≤ 1) and can be overridden the same way.
   - **Deleting a Group** that has items offers: **Keep items** (they become ungrouped and keep their current reminder settings), **Delete group and its items** (also removes their restock entries), or **Cancel**.
3. **Monitor & Restock**: Open `Status` → review flagged items → tap **Add to Restock** → open `Restock` while shopping → tap **Mark Bought** to increment stock.
4. **Backup & Move Devices**: Open `Profile` → tap **Export Backup** to download a JSON file (groups, items, restock list, and compressed image data) → open on another device and tap **Import Backup**.

## v1 Scope (MVP — Build Now)
- Offline-first PWA shell (Service Worker, `manifest.json`, `navigator.storage.persist()`)
- Floating pill bottom navigation bar + responsive mobile-first layout
- CRUD for Items (grouped or ungrouped) and Groups with 3 built-in templates (`Consumables / Perishables`, `Medication / Personal Care`, `General / Non-Perishable`)
- Per-group reminder defaults + per-item overrides
- Client-side safe image pipeline (MIME allowlist, size limit, canvas resize to WebP)
- In-app `Status` alert logic + `Restock` queue connected to item quantities
- Camera barcode scanning (reads UPC/EAN string offline; manual product info entry)
- Dark/Light theme persistence in `Profile`
- Manual Export/Import backup file (JSON)

## Out of Scope for v1 (Phase 2 — Do Not Build Yet)
- Cloud database, user authentication, or real-time multi-device sync
- Background push notifications when the app is closed
- External barcode product-name lookup APIs (e.g., Open Food Facts / OpenFDA)
- Custom user-defined template builders
- Multi-user sharing
