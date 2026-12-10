// Personal Wallet & Savings Rate Insight Module
export function savingsRate(inflow, saved) { return inflow > 0 ? Math.round((saved / inflow) * 100) : 0; }
