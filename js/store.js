// Clean Production Multi-Board Store (Zero Demo Data)
export const CLEAN_BOARDS_TEMPLATE = {
  "main": {
    "name": "Main Board",
    "ledgerTitle": "Main Collection Ledger",
    "ledgerSubtitle": "Verified voucher-by-voucher collection, office expense, given-out advances, and principal handover ledger with running cash balance.",
    "badge": "OPEN CYCLE SUMMARY • MAIN BOARD",
    "heading": "Pre-Accountability Settlement Summary (Open Cycle before Closing)",
    "subheading": "Live zero-leakage reconciliation before handing over cash and closing the current accountability cycle.",
    "labels": {
      "kpi1": "Total Collection",
      "kpi2": "Total Expenses",
      "kpi3": "Given Out / Pending",
      "kpi4": "Handed Over to Principal",
      "kpi5": "Cash With Me",
      "inc": "Collection",
      "exp": "Vouchers",
      "net": "Net Retained"
    },
    "suspectDayIdx": 0,
    "dockedAccounts": [
      {
        "name": "Hand Cash Drawer",
        "modeKey": "Hand Cash",
        "amount": 0,
        "isHandCash": true,
        "badge": "Primary",
        "color": "border-l-emerald-400"
      },
      {
        "name": "Mobile Banking (bKash/Nagad)",
        "modeKey": "bKash / Nagad",
        "amount": 0,
        "isHandCash": false,
        "badge": "Digital",
        "color": "border-l-pink-400"
      },
      {
        "name": "Bank Settlement Account",
        "modeKey": "Bank Account",
        "amount": 0,
        "isHandCash": false,
        "badge": "Verified",
        "color": "border-l-sky-400"
      }
    ],
    "physicalOffset": 0,
    "pendingAdvances": [],
    "days": []
  },
  "fine": {
    "name": "Fine Board",
    "ledgerTitle": "Fine & Penalty Collection Ledger",
    "ledgerSubtitle": "Detailed audit register of every late fine, library penalty, given-out adjustment, waiver, and welfare fund deposit.",
    "badge": "OPEN CYCLE SUMMARY • FINE BOARD",
    "heading": "Fine & Penalty Accountability Summary (Before Closing)",
    "subheading": "Track late fees, absence fines, pending dues, waivers, and exact fine-box cash before depositing.",
    "labels": {
      "kpi1": "Fines Collected",
      "kpi2": "Waivers / Refunds",
      "kpi3": "Given Out / Pending",
      "kpi4": "Deposited to Fund",
      "kpi5": "Cash In Fine Box",
      "inc": "Fines Collected",
      "exp": "Waivers/Refunds",
      "net": "Box Retained"
    },
    "suspectDayIdx": 0,
    "dockedAccounts": [
      {
        "name": "Fine Cash Box (Locked)",
        "modeKey": "Hand Cash",
        "amount": 0,
        "isHandCash": true,
        "badge": "Physical",
        "color": "border-l-amber-400"
      },
      {
        "name": "bKash Fine Merchant",
        "modeKey": "bKash / Nagad",
        "amount": 0,
        "isHandCash": false,
        "badge": "Digital",
        "color": "border-l-pink-400"
      },
      {
        "name": "Welfare Reserve Account",
        "modeKey": "Bank Account",
        "amount": 0,
        "isHandCash": false,
        "badge": "Reserve",
        "color": "border-l-orange-400"
      }
    ],
    "physicalOffset": 0,
    "pendingAdvances": [],
    "days": []
  },
  "personal": {
    "name": "Personal",
    "ledgerTitle": "Personal Wallet & Savings Ledger",
    "ledgerSubtitle": "Clean personal cashbook keeping private inflows, household expenses, money lent out, and savings separated from office cash.",
    "badge": "OPEN CYCLE SUMMARY • PERSONAL WALLET",
    "heading": "Personal Cash & Budget Accountability (Weekly Cycle)",
    "subheading": "Keep personal income, daily spending, lent money (to get back), and savings transfers 100% separate from office cash.",
    "labels": {
      "kpi1": "Personal Inflow",
      "kpi2": "Personal Spending",
      "kpi3": "Given Out / Pending",
      "kpi4": "Moved to Savings",
      "kpi5": "Cash In Wallet",
      "inc": "Inflow",
      "exp": "Spending",
      "net": "Wallet Net"
    },
    "suspectDayIdx": 0,
    "dockedAccounts": [
      {
        "name": "Personal Leather Wallet",
        "modeKey": "Hand Cash",
        "amount": 0,
        "isHandCash": true,
        "badge": "Pocket",
        "color": "border-l-violet-400"
      },
      {
        "name": "Personal bKash",
        "modeKey": "bKash / Nagad",
        "amount": 0,
        "isHandCash": false,
        "badge": "Mobile",
        "color": "border-l-fuchsia-400"
      },
      {
        "name": "DPS / Savings Bank",
        "modeKey": "Bank Account",
        "amount": 0,
        "isHandCash": false,
        "badge": "Locked",
        "color": "border-l-indigo-400"
      }
    ],
    "physicalOffset": 0,
    "pendingAdvances": [],
    "days": []
  },
  "team": {
    "name": "Team Holding",
    "ledgerTitle": "Team Vault & Custody Ledger",
    "ledgerSubtitle": "Full audit trail of pool funding, verified team vouchers, custodian floats given out, cash returns, and vault reserves.",
    "badge": "ZERO-LEAKAGE CUSTODY • TEAM HOLDING VAULT",
    "heading": "Team Holding & Custodian Float Accountability",
    "subheading": "Monitor every float issued to staff, verified vouchers submitted, and exact cash remaining in the Team Vault.",
    "labels": {
      "kpi1": "Vault Funded",
      "kpi2": "Verified Team Bills",
      "kpi3": "Given Out / Pending",
      "kpi4": "Returned to Main",
      "kpi5": "Cash In Vault",
      "inc": "Vault Inflow",
      "exp": "Team Bills",
      "net": "Vault Retained"
    },
    "suspectDayIdx": 0,
    "dockedAccounts": [
      {
        "name": "Team Holding Safe",
        "modeKey": "Hand Cash",
        "amount": 0,
        "isHandCash": true,
        "badge": "Vault",
        "color": "border-l-sky-400"
      },
      {
        "name": "Team Petty bKash",
        "modeKey": "bKash / Nagad",
        "amount": 0,
        "isHandCash": false,
        "badge": "Digital",
        "color": "border-l-cyan-400"
      },
      {
        "name": "Event Escrow Account",
        "modeKey": "Bank Account",
        "amount": 0,
        "isHandCash": false,
        "badge": "Escrow",
        "color": "border-l-indigo-400"
      }
    ],
    "physicalOffset": 0,
    "pendingAdvances": [],
    "custodians": [],
    "days": []
  }
};
