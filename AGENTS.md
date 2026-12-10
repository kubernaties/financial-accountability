# AGENTS.md — Financial Accountability Studio (FAS)

## Clean Production 34-Entry Architecture (Zero Demo Data)
- `index.html`: Self-contained colorful SPA shell (Main, Fine, Personal, Team Holding boards) with Top Quick Entry Bar & Given Out / Pending tracker.
- `css/`: Adaptive board color themes (`base.css`, `dashboard.css`, `modals.css`, `xmas-game.css`).
- `js/store.js` & `js/engine.js`: Multi-board clean state (zero demo records), `localStorage` persistence, Taka (৳) reconciliation math.
- `js/ui/dashboard.js`: Top Quick Entry Bar, Settlement banner, KPI tiles, Given Out / Pending tracker, and Cashflow Distribution bar.
- `js/ui/analytics.js`: Animated SVG Pulse Lines, Daily Bars, Money Bridge Waterfall, Walkthrough.
- `js/ui/ledger.js`: Structured Day-by-Day Summary statements + Main Collection Ledger table with Voucher #, Category, Session, Mode, and Running Balance.
- `js/services/`: AES-GCM crypto & GitHub Gist sync.