/**
 * Entries that shipped inside the OLD app (financial-accountability v5 default data).
 * Used only by the one-click "Import from old app" button when the old browser data cannot be read.
 */
export const LEGACY_SEED = {
  "main": {
    "openingBalance": 0,
    "collections": [
      {
        "id": 1,
        "date": "2026-12-03",
        "note": "Collection",
        "amount": 700
      },
      {
        "id": 2,
        "date": "2026-12-07",
        "note": "Collection",
        "amount": 5500
      },
      {
        "id": 3,
        "date": "2026-12-08",
        "note": "Collection",
        "amount": 11800
      },
      {
        "id": 4,
        "date": "2026-12-09",
        "note": "Collection (A)",
        "amount": 3000
      },
      {
        "id": 5,
        "date": "2026-12-09",
        "note": "Collection (B)",
        "amount": 2500
      },
      {
        "id": 6,
        "date": "2026-12-10",
        "note": "Collection",
        "amount": 60500
      },
      {
        "id": 7,
        "date": "2026-12-12",
        "note": "Collection",
        "amount": 14600
      },
      {
        "id": 8,
        "date": "2026-12-13",
        "note": "Collection",
        "amount": 8700
      },
      {
        "id": 9,
        "date": "2026-12-14",
        "note": "Collection",
        "amount": 1900
      },
      {
        "id": 10,
        "date": "2026-12-15",
        "note": "Collection",
        "amount": 2000
      }
    ],
    "handovers": [
      {
        "id": 11,
        "date": "2026-12-08",
        "note": "Handover to Sir (03–08)",
        "amount": 18000
      },
      {
        "id": 12,
        "date": "2026-12-10",
        "note": "Handover to Sir (09–10)",
        "amount": 64500
      },
      {
        "id": 13,
        "date": "2026-12-12",
        "note": "Handover to Sir (12)",
        "amount": 13000
      },
      {
        "id": 14,
        "date": "2026-12-14",
        "note": "Handover to Sir (13–14)",
        "amount": 9600
      }
    ],
    "expenses": [
      {
        "id": 15,
        "date": "2026-12-15",
        "note": "General Expense (from sheet)",
        "amount": 2490
      }
    ],
    "advances": [
      {
        "id": 16,
        "date": "2026-12-15",
        "person": "Khala",
        "given": 2000,
        "returned": 0
      }
    ],
    "changeLogs": [],
    "verify": {
      "actual": 2000,
      "lastChecked": "12/17/2026, 11:15:12 AM"
    }
  },
  "fine": {
    "openingBalance": 0,
    "collections": [],
    "expenses": [],
    "changeLogs": [],
    "verify": {
      "actual": 0,
      "lastChecked": "Not checked yet"
    }
  },
  "temporary": {
    "openingBalance": 0,
    "events": [],
    "verify": {
      "actual": 0,
      "lastChecked": "Not checked yet"
    }
  },
  "personal": {
    "entries": []
  },
  "principalDirect": [],
  "transfers": []
};
