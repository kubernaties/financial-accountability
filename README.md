# Financial Accountability Studio (GitHub Pages Ready)

A static, zero-build web application for managing **Main** and **Fine** financial boards separately, with fully customizable functions, headings, formula cards, mobile banking transfers (bKash/Nagad/Rocket), daily voucher counting, full accountability closing & reset cycles, permanent history with version restore, and optional encrypted GitHub cloud sync.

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

## Backup & Restore

- **Settings & Backup** → Download Full JSON Backup (includes all data, custom settings, relationships, and history)
- Restore validates the file, asks for confirmation, and **automatically downloads a fresh backup of the current database** before applying the restore
- Existing local database is never deleted or recreated by feature updates; migrations are non-destructive

## Deploy on GitHub Pages

1. Upload all files inside this folder to your GitHub repository (`main` branch, root `/` folder).
2. Go to **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / `/root`)**.
3. Open your published GitHub Pages URL (`https://<username>.github.io/<repo>/`).
4. Optional Cloud Sync: Click **☁ Local Only** in the top bar and connect a private GitHub repository (`owner/repo`) with a fine-grained Personal Access Token (`Contents: Read & Write`).

## Changelog (bug-fix pass)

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

## Hold (someone is holding money)

- **Someone Holding Money** quick button (or Entry Type → Hold) records collection money that a named person holds for you.
- It leaves the cash/mobile/bank balance but **stays in Available Balance** (it is still part of the collection) and is not an expense or income.
- **Received Back** records a full or partial hand-back, restoring the cash/mobile/bank balance.
- The **Money Held by Others** card and the *Who Is Holding Money* table show each holder's outstanding amount on both boards.
