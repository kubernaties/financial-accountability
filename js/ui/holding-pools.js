// Given Out / Pending & Team Holding Custodian Tracker
export function pendingBalance(p) { return Math.max(0, p.amount - p.returned - p.convertedToExpense); }
