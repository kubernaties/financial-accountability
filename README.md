# Financial Accountability Studio (GitHub Pages Ready)

A static, zero-build web application for managing **Main** and **Fine** financial boards separately, with fully customizable functions, headings, formula cards, mobile banking transfers (bKash/Nagad/Rocket), daily voucher counting, full accountability closing & reset cycles, permanent history with version restore, and optional encrypted GitHub cloud sync.

## Why this website exists

A college staff member collects money (fees, fines, event money) on behalf of the institution and hands it to the principal. Money that passes through one person's hands can easily be questioned later — so this site is that person's **personal proof record** (in Bangladeshi Taka ৳).

- Every taka collected, spent, held for someone, lent between pools, or handed over is recorded with a date, a channel (cash / bKash / bank) and a note.
- **Main** money and **Fine** money are separate boards and are never mixed.
- The dashboard counts physical cash against what the records say should be there, and the **Visual Money Flow & Accountability Map** shows exactly **where money is missing** (cash short, or a ledger gap).
- Nothing is permanently deleted; every edit keeps a before/after history.
- It only *records and checks*. It is not a bank or payment system and never moves real money.

## Customization (Manage Functions)

Use the **⚙ Manage Functions** button in the top bar to:

- Enable / disable / rename / create / soft-delete any function (Main Income, Expenses, Money on Hold, Fines, Principal, custom ones…)
- Create multiple versions of any function (e.g. two “Main Income” categories with any names)
- Create custom **headings / sections** (e.g. “Money to Give to Principal”) that organize records without treating them as personal income
- Choose how each function affects balances: **personal**, **separate**, or **tracking only**
- Link functions together with add / subtract / multiply / divide / transfer / track operations
- Open a one-click **Details** view for any function or heading (transactions, totals, links, calculation rules, full history, version restore)

## History & Recovery

- **📜 History** button opens searchable permanent history of every change (transactions, renames, deletes, config, restores)
- Soft-delete only — records and previous values are never permanently erased
- Restore any earlier version of a function, heading, or transaction; restore creates a new history entry and keeps later history
- Every edit stores before/after snapshots

## Tracking every penny and every case

- **Spending without recorded income is allowed.** If an expense, handover or give-out is bigger than the recorded balance, the app asks *where the money came from*: your own pocket, someone/other source, a forgotten income, or “source unknown”. Nothing is refused — the truth is recorded and shown on the Money Flow map.
- **Cash count history:** every physical count is saved forever (expected vs counted vs difference). A count is never turned into a false shortage by entries recorded afterwards.
- **Principal handovers** can carry *Received by* and a *Receipt / reference no.* as proof.
- **⚖ Fine Cases:** one record per student fine; payments become Fine-board collection entries; only student + amount are needed (reason is optional).
- Tests: `node --test tests/engine.test.mjs`

## Backup & Restore

- Backups are stored **only in your private GitHub repo** (folder `backups/`) — the app never downloads backup files to the device.
- **Settings & Backup → ☁ Back up to GitHub now** saves a full timestamped backup; the first sync of each day also saves a daily backup automatically.
- **↩ Restore from GitHub backup** lists the backups in the repo; before restoring, the current data is saved to GitHub as a safety backup.
- Backups use the same optional AES-256-GCM encryption as cloud sync. The browser keeps one working copy so the app runs offline; that is not a backup.
- Existing local data is never deleted by feature updates; migrations are non-destructive.

## Deploy on GitHub Pages

1. Upload all files inside this folder to your GitHub repository (`main` branch, root `/` folder).
2. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `/root`)**.
3. Open your published GitHub Pages URL (`https://<username>.github.io/<repo>/`).
4. Optional Cloud Sync: Click **☁ Local Only** in the top bar and connect a private GitHub repository (`owner/repo`) with a fine-grained Personal Access Token (`Contents: Read & Write`).

## Changelog

### Theme (cache v21)
- Dark theme only (light mode removed by preference). UI stays the original dark charcoal look.

### College-real categories (v5)
- Main fee categories expanded from real monthly registers: Monthly Fee, Admission, Online Admission, Examination, Session, Admit & Registration, Form Fill-up, ID Card, Certificate / Testimonial / Marksheet, Prospectus, Syllabus, ICT / Practical, Software / App, Board Fee Collection, Retake, FDR & Interest, Event income, Old Bokeya, Miscellaneous.
- Expense categories matched to real expense books: Teacher Salary, Photocopy, Stationery, Office Equipment, Mobile Recharge, Tea / Hospitality, Transport, Board Travel, Home Visit, Guardian Meeting, Room Rent, Wi-Fi, Electricity & Gas, Repair & Renovation, Sanitary Service, ID Card Printing, Banner / Leaflet / Crest, Meeting Entertainment, Eid Bonus, Centre Visit, Event / Farewell, Bank Charge, Online Ads, Staff Allowance, Miscellaneous.
- Events & given-out reasons enriched (Home Visit, Centre Visit, Eid, OMR, Guardian Meeting, Bank charge, Banner work…).
- Migrations are additive: existing custom categories are kept; new defaults are merged in. Nothing is deleted. All labels are English.

### Earlier bug-fix pass
- Added the missing `icons/icon.svg` (favicon / PWA icon returned 404 before).
- Disabling a custom function now really excludes its entries from balances.
- Function links now work on system functions too; Multiply / Divide now have a Factor field (before they always used 1).
- Entry form: Function and Entry Type stay in sync; transfers must use two different channels; amounts must be > 0.
- Closing a cycle: entries get a fresh `updatedAt` so GitHub sync no longer re-opens them; deleted entries are not listed; Money on Hold / Lent is now carried forward.
- Cash Counter no longer loses keyboard focus after every digit.
- All user text (notes, names, categories) is HTML-escaped (prevents broken pages / script injection).
- "Today" uses the local date (was UTC, wrong before 6 AM in Bangladesh).
- CSV export is properly quoted and opens correctly in Excel.
- Restore buttons for deleted entries, archived functions and headings.
- Confirmations for removing cards, resetting cards and disconnecting sync; Esc closes dialogs.
- Reconciliation now cross-checks channel balances against the collection arithmetic instead of comparing a number to itself.

## Pending returns (money given out)

- Use **Give Money (Pending Return)** (or Entry Type → Pending Return) on the Main or Fine board.
- It lowers that board's Available Balance, but is **not** an expense and does **not** change Total Collection.
- **Record Return** on the entry accepts a full or partial amount; it restores Available on the *same* board and is not counted as income or an expense.
- The dedicated **Pending Returns (Given Out)** card on both boards shows Given · Returned · Outstanding.

Main and Fine collections are fully separate: separate entries, balances, cards, closings and cash counters. Nothing is combined across boards.

## Update: "Where the money stands" + Given Out / Settle

- New panel at the top of the Dashboard shows **Main and Fine side by side, never added together**:
  Total amount I had − Expenses − Handed over − Given out (to get back) − Student/Principal change = **Left with me now**,
  then **Still to get back**, **Left after it all comes back**, who has the money, and a per-event breakdown.
- **Given Out / Change** entries (work advance, shopping, Principal's order, etc.) now have a **Who has it**, **Reason** and **Event** field.
  Reasons and events come with college-ready lists (Admission, Exams, Sports, Cultural Program, Farewell, Repair…) and any new one you type is remembered.
- **Settle** a given-out entry with two numbers: *came back* (returns to Available) and *spent on the work* (becomes an expense of the same board).
  Anything neither returned nor spent stays as "still to get back".
- Expenses by someone from given-out money are counted in Expenses and in the per-event totals.
- Existing data is untouched; new fields are optional. Service-worker cache bumped to v3 so browsers load the new files.

## Project Folder & File Tree Map

This repository uses a **strictly modular, zero-build ES Module architecture** (no bundler required; runs directly on GitHub Pages or any static server). Every file has a single, well-defined responsibility:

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
    ├── legacy-import.js        # One-click, duplicate-safe import of the old app's data (localStorage / bundled seed / JSON)
    ├── legacy-seed.js          # Entries that shipped inside the old app, used by the import button
    ├── christmas-game.js       # Self-contained seasonal Santa/snow mini-game overlay controller
    ├── services/
    │   ├── crypto.js           # PBKDF2-SHA256 key derivation & AES-256-GCM encryption/decryption helpers
    │   ├── github-api.js       # Authenticated GitHub REST API client (getFile, putFile, blob fallback, SHA conflicts)
    │   └── github-sync.js      # Bidirectional cloud sync state machine, encrypted token vault, daily backups
    └── ui/
        ├── dashboard.js        # App shell, top bar, board switcher, view router & KPI card dashboard renderer
        ├── expense-division.js # Expense division by category + "how much I still have" (zero rows hidden)
        ├── calendar.js         # Month calendar of collections, expenses, handovers, given-out and team money
        ├── missing-money.js    # "Where is the missing money?" panel: narrows a shortage to the entries that can explain it
        ├── modal-legacy.js     # Import-from-old-app dialog
        ├── money-flow.js      # Board-aware Visual Money Flow map (active board in centre, shows missing money)
        ├── fine-cases.js      # Fine Cases register: per-student fine, payments (linked ledger entries), waivers with reason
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

## AI & Developer Architecture Rules (Read Before Editing)

To keep this codebase clean, maintainable, and safe from regressions, **all human developers and AI assistants must follow these rules**:

1. **Never Collapse Into One File:** Do **not** merge HTML, CSS, and JavaScript into a single monolithic file or inline `<script>`/`<style>` blocks. Always preserve the modular directory layout above.
2. **Edit the Right Module:**
   - Financial calculations, balance formulas, and reconciliation belong in `js/engine.js` (keep it pure—no DOM access).
   - State mutations, `localStorage` persistence, history logging, and schema migrations belong in `js/store.js`.
   - New modal dialogs belong in their corresponding `js/ui/modal-*.js` module and must be re-exported via `js/ui/modals.js`.
3. **Update `service-worker.js` When Adding Files:** Whenever you create a new `.js`, `.css`, or asset file, add its path to `ASSETS` in `service-worker.js` and increment the `CACHE` version string.
4. **Update This Tree Map:** If you add, rename, or remove any file or directory, update the **Project Folder & File Tree Map** in both `README.md` and `AGENTS.md`.
5. **Preserve Core Financial Invariants:**
   - **Main** and **Fine** boards are strictly isolated—never combine their balances or totals.
   - Never hard-delete financial records or functions; always use soft-delete (`deleted: true`) with history snapshots.
   - Always escape user-entered strings (`escapeHtml`) before rendering into HTML templates.


## Update: narrowed-down missing money, calmer dashboard, import from old app

- **Where is the missing money?** (top of the dashboard) no longer just says "short". It only looks at entries recorded since the last count that *matched*, flags any entry (or pair) whose amount equals the shortage, points out wrong-direction and swapped-digit typos, and lists money that is *not* missing (given out, lent to Main, change owed). Entries added after a count are never counted as missing.
- **Dashboard order:** Main Income → Fine → everything else. Team pools, trends/balances and the daily log are collapsed; the duplicate "Pending Returns" list and the empty "no borrows" box were removed.
- **⬇ Import from old app** (empty dashboard or Settings): brings over collections, handovers, expenses, advances, change logs, temporary events (as team pools), personal rows and the old cash count. Safe to press twice. Old "they return to me" change logs and old inter-stream transfers are listed, not guessed.

## Update: dynamic map, expense division, calendar

- **Visual Money Flow & Accountability Map is now dynamic:** a box appears only when its amount is not zero. "Principal Owes Me", missing cash, ledger gap, no-known-source money, own pocket, lent/borrowed cash and change to give back are shown only when they exist. Below it, **Where everything stands** lists Main, Fine and each team pool side by side (never netted), with missing money named per pool.
- **Expenses & what I still have:** expense division by category with percentages, then Collected − Spent − Handed over − Given out − Change owed = Still with me.
- **📅 Calendar** (from the old app) for any month, including team-pool money.
- Old "Principal Direct" / "Principal routing" screens are not brought over.
