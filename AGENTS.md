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
- `js/ui/helpers.js`, `js/ui/dashboard.js`, `ledger.js`, `analytics.js`, `archive.js`, `settings.js` — Main view renderers.
- `js/ui/modals.js` — Barrel export for `modal-core.js`, `modal-entries.js`, `modal-cards.js`, `modal-functions.js`, `modal-sync.js`.
- `service-worker.js` — Offline PWA cache manifest (must be updated whenever files are added/renamed).

## 3. Domain & Security Rules
- Keep **Main** and **Fine** boards completely separate in all calculations and UI views.
- Escape all user-provided strings with `escapeHtml()` before template interpolation.
- Use soft-deletes (`deleted: true`) and record before/after history entries on mutations.
- Whenever files are added, renamed, or removed, update `service-worker.js` (`ASSETS` + `CACHE` version) and update the tree map in `README.md` and `AGENTS.md`.

## 4. Project Folder & File Tree Map

```text
financial-accountability/
├── .nojekyll                   # Prevents Jekyll processing on GitHub Pages
├── index.html                  # App shell: mounts #app, #modal-root, #toast-root, #xmas-layer; loads CSS + js/app.js
├── manifest.json               # PWA web app manifest (app name, theme colors, SVG icon reference)
├── service-worker.js           # Network-first offline PWA service worker (caches all CSS/JS modules, v7)
├── README.md                   # User guide, deployment steps, folder tree map, and architecture rules
├── AGENTS.md                   # Mandatory rules for AI coding assistants working on this repository
├── icons/
│   └── icon.svg                # Vector app icon & favicon
├── css/
│   ├── base.css                # CSS variables (dark/light themes), typography, buttons, forms, badges, toasts
│   ├── dashboard.css           # Top bar, board switchers, KPI summary cards, "Where the money stands" panel
│   ├── modals.css              # Modal backdrop, dialog container, tabs, ledger tables, cash counter grid
│   └── xmas-game.css           # Styling for the optional seasonal Santa mini-game overlay
└── js/
    ├── app.js                  # Entry point: registers Service Worker, wires GitHub Sync hooks, mounts UI
    ├── store.js                # State persistence (localStorage), non-destructive migrations, history & undo/restore
    ├── engine.js               # Pure financial math engine: balances, formula cards, function links, reconciliation
    ├── christmas-game.js       # Self-contained seasonal Santa/snow mini-game overlay controller
    ├── services/
    │   ├── crypto.js           # PBKDF2-SHA256 key derivation & AES-256-GCM encryption/decryption helpers
    │   ├── github-api.js       # Authenticated GitHub REST API client (getFile, putFile, blob fallback, SHA conflicts)
    │   └── github-sync.js      # Bidirectional cloud sync state machine, encrypted token vault, daily backups
    └── ui/
        ├── dashboard.js        # App shell, top bar, board switcher, view router & KPI card dashboard renderer
        ├── money-flow.js      # Board-aware Visual Money Flow map (active board in centre, shows missing money)
        ├── ledger.js           # Transaction ledger table, filters, search, inline status/settlement actions
        ├── analytics.js        # "Where the money stands" breakdown, event/holder summaries, reconciliation panel
        ├── archive.js          # Closing cycles history, archived snapshots, soft-deleted item recovery view
        ├── settings.js         # Settings panel: theme toggle, JSON/CSV export & restore, GitHub sync status
        ├── modals.js           # Barrel export re-exporting all modal modules for clean imports
        ├── modal-core.js       # Shared modal dialog lifecycle (open/close/Esc key), toast stack, HTML escaping
        ├── modal-entries.js    # Add/Edit transaction modal, Given-Out settlement modal, Cash Counter modal
        ├── modal-cards.js      # Custom formula card builder & card details drill-down modal
        ├── modal-functions.js  # Manage Functions & Headings modal, cross-function links, function history/restore
        └── modal-sync.js       # GitHub Cloud Sync setup, passphrase unlock, and portable connection.json export
```
