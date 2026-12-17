# Financial Accountability (Full Modular Project)

Open `index.html` in any modern browser. All data is stored locally in `localStorage` under `fa_full_state_v1`.

## Project Structure
- `index.html` — App shell and markup for all 6 tabs
- `manifest.json`, `service-worker.js`, `icons/icon.svg` — PWA offline support
- `css/base.css` — Theme variables, header, tabs, buttons, form controls
- `css/dashboard.css` — KPI cards, Verify Cash card, tables, history sub-tabs, calendar
- `js/store.js` — Default state and `localStorage` persistence
- `js/engine.js` — Financial calculation engine (totals, owed to Principal, variances)
- `js/ui/verify.js` — Reusable Verify Cash card & simple table renderer
- `js/ui/main-income.js` — Main collections, handovers, expenses, and holding advances
- `js/ui/fine-cases.js` — Standalone Fine Cases dashboard
- `js/ui/other-pools.js` — Other / Holding pools & Principal Direct Expenses
- `js/ui/principal-routing.js` — Owed to Principal & shortage routing table
- `js/ui/history.js` — All Together / Income / Expense history with search & stream filter
- `js/ui/calendar.js` — December 2026 read-only combined calendar
- `js/app.js` — App bootstrap, tab listeners, and service worker registration
- `tests/engine.test.mjs` — Calculation unit tests (`node tests/engine.test.mjs`)
