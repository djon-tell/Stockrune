# Claude Code Instructions

## Project Rules
- Always use IndexedDB strictly through `storageService.js`. Do NOT use `localStorage` for items, groups, or images.
- Do NOT add paid services, backend servers, cloud auth, or external barcode lookup APIs (keep v1 zero-cost and offline-first).
- Keep dependencies minimal; prefer native browser APIs where practical.
- Always enforce the image pipeline (MIME allowlist: JPEG/PNG/WebP, ~10 MB max raw size, canvas resize to WebP) before saving any image.
- Stay strictly within the requested milestone—do not add out-of-scope features from Phase 2.

## Workflow
- Start every new milestone in Plan Mode before writing code.
- Use CSS variables for light/dark themes; never hard-code hex colors in components.
- Verify there are no syntax or console/build errors before finishing a task.
- Update `HANDOFF.md` concisely at the end of a session when asked.
