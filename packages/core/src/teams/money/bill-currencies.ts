/** What a company can be billed in. One price in Stripe holds an amount for each. */
export const BILL_CURRENCIES = ["usd", "brl", "eur", "gbp", "mxn"] as const;

export type BillCurrency = (typeof BILL_CURRENCIES)[number];
