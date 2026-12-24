/** Where Stripe sends whoever paid back, so the page can say it's being confirmed. */
export const PAID_PARAM = "paid";

/** The owner's place for what the company pays. */
export function getBillingPath(address: string): string {
  return `/c/${address}/settings/billing`;
}
