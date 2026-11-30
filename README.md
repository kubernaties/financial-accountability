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
