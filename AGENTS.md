# AGENTS.md — Repository Architecture & Coding Rules

This file defines mandatory conventions for any AI assistant modifying **Financial Accountability Studio**.

## 1. Multi-File Modular Structure (Never Single-File)
- Never combine HTML, CSS, and JS into a single file or inline tags.
- Keep zero build dependencies: plain ES2022+ native ES Modules (`import`/`export`) that run directly on GitHub Pages.

## 2. File Responsibility Map
- `index.html` — Root HTML mount points (`#app`, `#modal-root`, `#toast-root`, `#xmas-layer`) only.
- `css/base.css`, `css/dashboard.css`, `css/modals.css`, `css/xmas-game.css` — Domain-separated stylesheets.
- `js/app.js` — Application bootstrapper (Service Worker, Sync init, initial render).
- `js/store.js` — Application state, `localStorage` persistence, non-destructive migrations, audit history, soft-delete/restore.
- `js/engine.js` — Pure financial calculation engine (no DOM manipulation).
- `js/services/crypto.js` — Web Crypto PBKDF2 + AES-256-GCM encryption.
- `js/services/github-api.js` — GitHub Contents REST API wrapper.
- `js/services/github-sync.js` — Cloud sync state machine & encrypted vault.
- `js/ui/dashboard.js`, `ledger.js`, `analytics.js`, `archive.js`, `settings.js` — Main view renderers.
- `js/ui/modals.js` — Barrel export for `modal-core.js`, `modal-entries.js`, `modal-cards.js`, `modal-functions.js`, `modal-sync.js`.
- `service-worker.js` — Offline PWA cache manifest (must be updated whenever files are added/renamed).

## 3. Domain & Security Rules
- Keep **Main** and **Fine** boards completely separate in all calculations and UI views.
- Escape all user-provided strings with `escapeHtml()` before template interpolation.
- Use soft-deletes (`deleted: true`) and record before/after history entries on mutations.
- Whenever files are added, renamed, or removed, update `service-worker.js` (`ASSETS` + `CACHE` version) and update the tree map in `README.md` and `AGENTS.md`.
